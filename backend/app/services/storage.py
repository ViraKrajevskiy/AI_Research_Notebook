import os
import tempfile
import time
from contextlib import contextmanager
from uuid import uuid4

S3_ENDPOINT = os.getenv("S3_ENDPOINT_URL")
S3_BUCKET = os.getenv("S3_BUCKET", "ai-research-notebook")


def _s3_client():
    if not S3_ENDPOINT:
        return None
    import boto3

    return boto3.client(
        "s3",
        endpoint_url=S3_ENDPOINT,
        aws_access_key_id=os.getenv("S3_ACCESS_KEY", "minioadmin"),
        aws_secret_access_key=os.getenv("S3_SECRET_KEY", "minioadmin"),
        region_name=os.getenv("S3_REGION", "us-east-1"),
    )


def _key_path(key: str) -> str:
    return os.path.join("uploads", *key.split("/"))


def _ensure_bucket(client) -> None:
    if client is None:
        return
    for attempt in range(10):
        try:
            client.head_bucket(Bucket=S3_BUCKET)
            return
        except Exception:
            try:
                client.create_bucket(Bucket=S3_BUCKET)
                return
            except Exception as exc:
                if attempt == 9:
                    raise RuntimeError("S3 bucket is not ready") from exc
                time.sleep(1)


def store_upload(data: bytes, suffix: str) -> str:
    key = f"sources/{uuid4().hex}{suffix}"
    client = _s3_client()
    if client is not None:
        _ensure_bucket(client)
        client.put_object(Bucket=S3_BUCKET, Key=key, Body=data)
        return f"s3://{S3_BUCKET}/{key}"
    path = _key_path(key)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as target:
        target.write(data)
    return path


def store_bytes(key: str, data: bytes) -> str:
    client = _s3_client()
    if client is not None:
        _ensure_bucket(client)
        client.put_object(Bucket=S3_BUCKET, Key=key, Body=data)
        return f"s3://{S3_BUCKET}/{key}"
    path = _key_path(key)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as target:
        target.write(data)
    return path


def read_bytes(location: str) -> bytes:
    if location.startswith("s3://"):
        _, _, rest = location.partition("s3://")
        bucket, _, key = rest.partition("/")
        result = _s3_client().get_object(Bucket=bucket, Key=key)
        return result["Body"].read()
    with open(location, "rb") as source:
        return source.read()


def exists(location: str) -> bool:
    if location.startswith("s3://"):
        _, _, rest = location.partition("s3://")
        bucket, _, key = rest.partition("/")
        try:
            _s3_client().head_object(Bucket=bucket, Key=key)
            return True
        except Exception:
            return False
    return os.path.isfile(location)


def remove(location: str) -> None:
    if location.startswith("s3://"):
        _, _, rest = location.partition("s3://")
        bucket, _, key = rest.partition("/")
        _s3_client().delete_object(Bucket=bucket, Key=key)
    elif os.path.isfile(location):
        os.remove(location)


@contextmanager
def local_copy(location: str):
    if not location.startswith("s3://"):
        yield location
        return
    suffix = os.path.splitext(location)[1]
    target = tempfile.NamedTemporaryFile(suffix=suffix, delete=False)
    path = target.name
    try:
        target.write(read_bytes(location))
        target.close()
        yield path
    finally:
        if not target.closed:
            target.close()
        try:
            os.remove(path)
        except FileNotFoundError:
            pass
