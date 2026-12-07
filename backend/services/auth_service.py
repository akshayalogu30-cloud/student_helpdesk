import secrets, time
from flask import session
from werkzeug.security import check_password_hash, generate_password_hash
from database.db import get_db, write_tx
from utils.helpers import ApiError
from utils.validators import password

ATTEMPTS = {}  # (email, ip) -> failure timestamps; fine for the single-worker demo

def _start_session(u):
    session.clear()
    session.permanent = True
    session.update(uid=u["id"], ver=u["session_version"], at=int(time.time()), csrf=secrets.token_hex(16))

def login(email, pw, ip):
    email = (email or "").strip().lower()
    key, t = (email, ip), time.time()
    recent = [x for x in ATTEMPTS.get(key, []) if t - x < 900]
    if len(recent) >= 5:
        raise ApiError(429, "too_many_attempts", "Too many attempts. Try again later.")
    u = get_db().execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
    if not u or not u["active"] or not isinstance(pw, str) or not check_password_hash(u["password_hash"], pw):
        ATTEMPTS[key] = recent + [t]
        raise ApiError(401, "invalid_credentials", "Invalid email or password")
    ATTEMPTS.pop(key, None)
    _start_session(u)
    return {"role": u["role"], "must_change_password": bool(u["must_change_password"])}

def change_password(user, current, new):
    if not isinstance(current, str) or not check_password_hash(user["password_hash"], current):
        raise ApiError(400, "invalid_field", "Current password is incorrect",
                       {"current_password": "Current password is incorrect"})
    password(new)
    if new == current:
        raise ApiError(400, "invalid_field", "Choose a different password", {"new_password": "Choose a different password"})
    with write_tx() as db:
        db.execute("UPDATE users SET password_hash=?, must_change_password=0, session_version=session_version+1 WHERE id=?",
                   (generate_password_hash(new), user["id"]))
    _start_session(get_db().execute("SELECT * FROM users WHERE id=?", (user["id"],)).fetchone())
