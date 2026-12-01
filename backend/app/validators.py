import re


_EMAIL_RE = re.compile(
    r"^(?=.{3,254}$)(?=.{1,64}@)(?!.*\.\.)"
    r"[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@"
    r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$",
    re.IGNORECASE,
)


def normalize_email(value: str) -> str:
    email = value.strip().lower()
    if not _EMAIL_RE.fullmatch(email):
        raise ValueError("Укажите корректный email")
    return email


def required_text(value: str) -> str:
    text = value.strip()
    if not text:
        raise ValueError("Поле не может быть пустым")
    return text


def nonblank_password(value: str) -> str:
    if not value.strip():
        raise ValueError("Пароль не может состоять только из пробелов")
    return value


def six_digit_code(value: str) -> str:
    if not re.fullmatch(r"\d{6}", value):
        raise ValueError("Код должен состоять из шести цифр")
    return value
