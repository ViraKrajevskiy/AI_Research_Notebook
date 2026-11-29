from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from sqlalchemy.orm import DeclarativeBase

from app.db.config import DATABASE_URL, ECHO_SQL

engine = create_engine(
    DATABASE_URL,
    echo=ECHO_SQL,
    connect_args={"options": "-c lc_messages=C"},
)
Session = sessionmaker(autoflush=False, bind=engine)


def get_db():
    db = Session()
    try:
        yield db
    finally:
        db.close()


class Base(DeclarativeBase):
    pass