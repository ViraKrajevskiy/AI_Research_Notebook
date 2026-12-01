import pytest

from app.validators import nonblank_password, normalize_email, required_text, six_digit_code


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("  Person.Name+tag@Example.COM  ", "person.name+tag@example.com"),
        ("x@y.z", None),
        ("first..last@example.com", None),
        ("no-at-sign.example.com", None),
        ("a" * 65 + "@example.com", None),
    ],
)
def test_email_validation(raw, expected):
    if expected is None:
        with pytest.raises(ValueError):
            normalize_email(raw)
    else:
        assert normalize_email(raw) == expected


@pytest.mark.parametrize("raw, expected", [("  Notebook title  ", "Notebook title"), ("  \t ", None)])
def test_required_text(raw, expected):
    if expected is None:
        with pytest.raises(ValueError):
            required_text(raw)
    else:
        assert required_text(raw) == expected


@pytest.mark.parametrize("password, valid", [("password8", True), ("        ", False)])
def test_password_cannot_be_blank(password, valid):
    if valid:
        assert nonblank_password(password) == password
    else:
        with pytest.raises(ValueError):
            nonblank_password(password)


@pytest.mark.parametrize("code, valid", [("001234", True), ("12345", False), ("12a456", False)])
def test_email_code_is_six_digits(code, valid):
    if valid:
        assert six_digit_code(code) == code
    else:
        with pytest.raises(ValueError):
            six_digit_code(code)
