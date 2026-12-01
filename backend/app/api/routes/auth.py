import hashlib
import hmac
import json
import logging
import os
import secrets
import smtplib
import ssl
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import create_access_token, get_current_user
from app.db.database import get_db
from app.models.model import AuthEvent, RefreshToken, User
from app.validators import nonblank_password, normalize_email, required_text, six_digit_code

router = APIRouter(prefix="/auth", tags=["auth"])
password_hash = PasswordHash.recommended()
REFRESH_DAYS = 7
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"
log = logging.getLogger(__name__)


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return normalize_email(value)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        return nonblank_password(value)


class Registration(Credentials):
    name: str = Field(min_length=1, max_length=150)
    code: str = Field(pattern=r"^\d{6}$")

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return required_text(value)

    @field_validator("code")
    @classmethod
    def validate_code(cls, value: str) -> str:
        return six_digit_code(value)


class RegistrationCodeRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return normalize_email(value)


class PasswordReset(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    code: str = Field(pattern=r"^\d{6}$")
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return normalize_email(value)

    @field_validator("code")
    @classmethod
    def validate_code(cls, value: str) -> str:
        return six_digit_code(value)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        return nonblank_password(value)


class PasswordChangeCode(BaseModel):
    code: str = Field(pattern=r"^\d{6}$")
    password: str = Field(min_length=8, max_length=128)

    @field_validator("code")
    @classmethod
    def validate_code(cls, value: str) -> str:
        return six_digit_code(value)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        return nonblank_password(value)


class ProfileUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=150)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return required_text(value)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _send_registration_code(email: str, code: str, *, password_reset: bool = False) -> None:
    subject = "Код сброса пароля AI Research Notebook" if password_reset else "Код подтверждения AI Research Notebook"
    purpose = "сброса пароля" if password_reset else "подтверждения"
    provider = os.getenv("EMAIL_PROVIDER", "mock").strip().lower()
    if provider == "mock":
        app_env = os.getenv("APP_ENV", "production").strip().lower()
        if app_env in {"development", "dev", "local", "test"}:
            log.warning("DEV ONLY %s code | email=%s | code=%s", purpose, email, code)
        else:
            log.warning("Mock email provider is active in %s; verification code suppressed", app_env or "production")
        return
    if provider == "brevo":
        host = os.getenv("EMAIL_SMTP_HOST", "smtp-relay.brevo.com").strip()
        user = os.getenv("EMAIL_SMTP_USER", "").strip()
        password = os.getenv("EMAIL_SMTP_PASSWORD", "").strip()
        sender = os.getenv("EMAIL_FROM", "").strip()
        try:
            port = int(os.getenv("EMAIL_SMTP_PORT", "587"))
        except ValueError as exc:
            raise HTTPException(status_code=503, detail="EMAIL_SMTP_PORT должен быть числом") from exc
        if port not in {465, 587}:
            raise HTTPException(status_code=503, detail="Для Brevo укажи порт 587 или 465")
        if not all((host, user, password, sender)):
            raise HTTPException(
                status_code=503,
                detail="Для Brevo задайте EMAIL_SMTP_USER, EMAIL_SMTP_PASSWORD и EMAIL_FROM",
            )
        from email.message import EmailMessage

        message = EmailMessage()
        message["From"] = sender
        message["To"] = email
        message["Subject"] = subject
        message.set_content(f"Ваш код для {purpose}: {code}. Он действует 10 минут.")
        try:
            if port == 465:
                smtp_client = smtplib.SMTP_SSL(host, port, timeout=10, context=ssl.create_default_context())
            else:
                smtp_client = smtplib.SMTP(host, port, timeout=10)
            with smtp_client as smtp:
                if port == 587:
                    smtp.ehlo()
                    smtp.starttls(context=ssl.create_default_context())
                smtp.ehlo()
                smtp.login(user, password)
                smtp.send_message(message)
        except (OSError, smtplib.SMTPException, TimeoutError) as exc:
            log.warning("Registration email delivery failed (%s)", type(exc).__name__)
            raise HTTPException(status_code=502, detail="Не удалось отправить письмо с кодом через Brevo") from exc
        return
    if provider != "resend":
        raise HTTPException(status_code=503, detail="Неизвестный почтовый провайдер")
    api_key, sender = os.getenv("EMAIL_API_KEY", "").strip(), os.getenv("EMAIL_FROM", "").strip()
    if not api_key or not sender:
        raise HTTPException(status_code=503, detail="Для отправки почты задайте EMAIL_API_KEY и EMAIL_FROM")
    body = json.dumps({
        "from": sender,
        "to": [email],
        "subject": subject,
        "text": f"Ваш код для {purpose}: {code}. Он действует 10 минут.",
    }).encode()
    request = urllib.request.Request(
        "https://api.resend.com/emails", data=body,
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            if response.status >= 300:
                raise RuntimeError("Email provider rejected the message")
    except (urllib.error.URLError, TimeoutError, RuntimeError) as exc:
        log.warning("Registration email delivery failed (%s)", type(exc).__name__)
        raise HTTPException(status_code=502, detail="Не удалось отправить письмо с кодом") from exc


def _store_registration_code(email: str, code: str, namespace: str = "register") -> None:
    try:
        from redis import Redis
        redis = Redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0"), socket_timeout=1)
        requests_key = f"auth:{namespace}:requests:{email}"
        requests = redis.incr(requests_key)
        if requests == 1:
            redis.expire(requests_key, 900)
        if requests > 3:
            raise HTTPException(status_code=429, detail="Слишком много запросов кода. Попробуйте позже.")
        redis.set(f"auth:{namespace}:code:{email}", _token_hash(f"{email}:{code}"), ex=600)
        redis.delete(f"auth:{namespace}:attempts:{email}")
    except HTTPException:
        raise
    except Exception as exc:
        log.warning("Registration code storage unavailable (%s)", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Сервис отправки кода временно недоступен") from exc


def _consume_registration_code(email: str, code: str, namespace: str = "register") -> bool:
    try:
        from redis import Redis
        redis = Redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0"), socket_timeout=1)
        code_key = f"auth:{namespace}:code:{email}"
        attempts_key = f"auth:{namespace}:attempts:{email}"
        attempts = redis.incr(attempts_key)
        if attempts == 1:
            redis.expire(attempts_key, 600)
        if attempts > 8:
            redis.delete(code_key)
            return False
        expected = redis.get(code_key)
        if expected is None or not hmac.compare_digest(expected.decode(), _token_hash(f"{email}:{code}")):
            return False
        redis.delete(code_key, attempts_key)
        return True
    except HTTPException:
        raise
    except Exception as exc:
        log.warning("Registration code verification unavailable (%s)", type(exc).__name__)
        raise HTTPException(status_code=503, detail="Сервис проверки кода временно недоступен") from exc


def _audit(db: Session, request: Request, event: str, user_id=None) -> None:
    db.add(AuthEvent(
        user_id=user_id,
        event=event,
        ip=request.client.host if request.client else None,
        user_agent=request.headers.get("user-agent", "")[:300] or None,
    ))


def _set_refresh(response: Response, db: Session, user: User, old: RefreshToken | None = None) -> str:
    now = datetime.now(timezone.utc)
    if old is not None:
        old.revoked_at = now
    raw = secrets.token_urlsafe(48)
    db.add(RefreshToken(
        user_id=user.id,
        token_hash=_token_hash(raw),
        expires_at=now + timedelta(days=REFRESH_DAYS),
    ))
    response.set_cookie(
        key="refresh_token",
        value=raw,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        max_age=REFRESH_DAYS * 24 * 60 * 60,
        path="/api/auth",
    )
    return create_access_token(user.id)


def _session(user: User, access_token: str) -> dict:
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": str(user.id),
            "email": user.email,
            "name": " ".join(part for part in (user.first_name, user.surname) if part).strip(),
        },
    }


def _rate_limit(request: Request) -> None:
    """Apply a shared Redis limit when Redis is reachable; keep local dev usable otherwise."""
    try:
        from redis import Redis

        client = Redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0"), socket_timeout=0.25)
        key = f"auth:login:{request.client.host if request.client else 'unknown'}"
        count = client.incr(key)
        if count == 1:
            client.expire(key, 60)
        if count > 10:
            raise HTTPException(status_code=429, detail="Слишком много попыток. Повторите позже.")
    except HTTPException:
        raise
    except Exception:
        return


@router.post("/register/code", status_code=202)
def request_registration_code(payload: RegistrationCodeRequest):
    email = payload.email
    code = f"{secrets.randbelow(1_000_000):06d}"
    _store_registration_code(email, code)
    _send_registration_code(email, code)
    return {"detail": "Если адрес доступен для регистрации, код отправлен. В локальном mock-режиме он отображается в логах backend."}


@router.post("/password/reset/code", status_code=202)
def request_password_reset_code(payload: RegistrationCodeRequest, db: Session = Depends(get_db)):
    email = payload.email
    code = f"{secrets.randbelow(1_000_000):06d}"
    # Одинаковый ответ для существующих и неизвестных адресов не раскрывает наличие аккаунта.
    _store_registration_code(email, code, namespace="password_reset")
    if db.scalar(select(User.id).where(User.email == email)):
        _send_registration_code(email, code, password_reset=True)
    return {"detail": "Если аккаунт с таким адресом существует, код сброса отправлен. В локальном mock-режиме проверьте логи backend."}


@router.post("/password/reset")
def reset_password(payload: PasswordReset, request: Request, db: Session = Depends(get_db)):
    if not _consume_registration_code(payload.email, payload.code, namespace="password_reset"):
        raise HTTPException(status_code=400, detail="Код неверный, истёк или превышено число попыток")
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None:
        raise HTTPException(status_code=400, detail="Код неверный, истёк или превышено число попыток")
    user.password_hash = password_hash.hash(payload.password)
    now = datetime.now(timezone.utc)
    active_sessions = db.scalars(select(RefreshToken).where(
        RefreshToken.user_id == user.id,
        RefreshToken.revoked_at.is_(None),
    )).all()
    for session in active_sessions:
        session.revoked_at = now
    _audit(db, request, "password_reset", user.id)
    db.commit()
    return {"detail": "Пароль изменён. Войдите с новым паролем."}


@router.post("/password/change/code")
def change_password_with_code(
    payload: PasswordChangeCode,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if not user.email or not user.password_hash or not _consume_registration_code(
        user.email, payload.code, namespace="password_reset"
    ):
        raise HTTPException(status_code=400, detail="Код неверный, истёк или превышено число попыток")
    user.password_hash = password_hash.hash(payload.password)
    now = datetime.now(timezone.utc)
    sessions = db.scalars(select(RefreshToken).where(
        RefreshToken.user_id == user.id,
        RefreshToken.revoked_at.is_(None),
    )).all()
    for session in sessions:
        session.revoked_at = now
    _audit(db, request, "password_change", user.id)
    _set_refresh(response, db, user)
    db.commit()
    return {"detail": "Пароль изменён"}


@router.post("/register", status_code=201)
def register(payload: Registration, response: Response, db: Session = Depends(get_db)):
    email = payload.email
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status_code=409, detail="Аккаунт с таким email уже существует")
    if not _consume_registration_code(email, payload.code):
        raise HTTPException(status_code=400, detail="Код неверный, истёк или превышено число попыток")
    first_name, _, surname = payload.name.strip().partition(" ")
    user = User(
        id=uuid.uuid4(),
        first_name=first_name,
        surname=surname,
        email=email,
        password_hash=password_hash.hash(payload.password),
    )
    db.add(user)
    db.flush()
    access = _set_refresh(response, db, user)
    db.commit()
    return _session(user, access)


@router.post("/login")
def login(payload: Credentials, request: Request, response: Response, db: Session = Depends(get_db)):
    _rate_limit(request)
    email = payload.email
    user = db.scalar(select(User).where(User.email == email))
    if user is None or user.password_hash is None or not password_hash.verify(payload.password, user.password_hash):
        _audit(db, request, "login_failed", user.id if user else None)
        db.commit()
        raise HTTPException(status_code=401, detail="Неверный email или пароль")
    _audit(db, request, "login_ok", user.id)
    access = _set_refresh(response, db, user)
    db.commit()
    return _session(user, access)


@router.post("/refresh")
def refresh(request: Request, response: Response, db: Session = Depends(get_db)):
    raw = request.cookies.get("refresh_token")
    if not raw:
        raise HTTPException(status_code=401, detail="Сессия истекла")
    token = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == _token_hash(raw)))
    now = datetime.now(timezone.utc)
    if token is None or token.revoked_at is not None or token.expires_at <= now:
        response.delete_cookie("refresh_token", path="/api/auth", httponly=True, secure=COOKIE_SECURE, samesite="lax")
        raise HTTPException(status_code=401, detail="Сессия истекла")
    user = db.get(User, token.user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="Пользователь не найден")
    access = _set_refresh(response, db, user, old=token)
    db.commit()
    return _session(user, access)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    raw = request.cookies.get("refresh_token")
    if raw:
        token = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == _token_hash(raw)))
        if token is not None and token.revoked_at is None:
            token.revoked_at = datetime.now(timezone.utc)
            _audit(db, request, "logout", token.user_id)
            db.commit()
    response.delete_cookie("refresh_token", path="/api/auth", httponly=True, secure=COOKIE_SECURE, samesite="lax")


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return {"id": str(user.id), "email": user.email, "name": " ".join(part for part in (user.first_name, user.surname) if part).strip()}


@router.patch("/me")
def update_profile(payload: ProfileUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    name = payload.name
    user.first_name, _, user.surname = name.partition(" ")
    db.commit()
    db.refresh(user)
    return {"id": str(user.id), "email": user.email, "name": " ".join(part for part in (user.first_name, user.surname) if part).strip()}
