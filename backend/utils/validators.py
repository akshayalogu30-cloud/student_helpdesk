from utils.helpers import ApiError

def text(value, field, lo, hi):
    v = value.strip() if isinstance(value, str) else ""
    if not lo <= len(v) <= hi:
        msg = f"{field} must be {lo}-{hi} characters"
        raise ApiError(400, "invalid_field", msg, {field: msg})
    return v

def password(value, field="new_password"):
    if not isinstance(value, str) or not 12 <= len(value) <= 128:
        msg = "Password must be 12-128 characters"
        raise ApiError(400, "invalid_field", msg, {field: msg})
    return value
