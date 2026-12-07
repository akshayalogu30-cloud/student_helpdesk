import hmac, secrets, time
from functools import wraps
from flask import g, redirect, request, session
from database.db import get_db
from utils.helpers import ApiError

FIRST_LOGIN_OK = {"auth.password_page", "auth.api_password", "auth.api_logout", "static"}

def is_api():
    return request.path.startswith("/api")

def before_request():
    g.user = None
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        tok = request.headers.get("X-CSRF-Token", "")
        if not tok or not hmac.compare_digest(tok, session.get("csrf", "")):
            raise ApiError(403, "csrf_failed", "Invalid or missing CSRF token")
    uid = session.get("uid")
    if uid:
        u = get_db().execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
        if u and u["active"] and u["session_version"] == session.get("ver") and time.time() - session.get("at", 0) < 8 * 3600:
            g.user = u
        else:
            session.clear()
    if "csrf" not in session:
        session["csrf"] = secrets.token_hex(16)
    if g.user and g.user["must_change_password"] and request.endpoint not in FIRST_LOGIN_OK:
        if is_api() or request.endpoint == "healthz":
            raise ApiError(403, "password_change_required", "Change your password first")
        return redirect("/account/password")

def login_required(fn):
    @wraps(fn)
    def w(*a, **k):
        if not g.user:
            if is_api(): raise ApiError(401, "unauthenticated", "Sign in required")
            return redirect("/login")
        return fn(*a, **k)
    return w
