import sqlite3
from werkzeug.security import generate_password_hash
from database.db import get_db, write_tx
from utils.helpers import ApiError, now
from utils.validators import text, password

def public(u):
    return {k: u[k] for k in ("id", "name", "email", "role", "active")}

def get_profile(uid):
    u = get_db().execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    if not u:
        raise ApiError(404, "not_found", "Account not found")
    return public(u)

def update_profile(uid, data):
    name = text(data.get("name"), "name", 1, 100)
    with write_tx() as db:
        db.execute("UPDATE users SET name=? WHERE id=?", (name, uid))
        u = db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
        if not u:
            raise ApiError(404, "not_found", "Account not found")
    return public(u)

def list_users():
    rows = get_db().execute("SELECT * FROM users WHERE role IN ('student','staff') ORDER BY name").fetchall()
    return [public(r) for r in rows]

def create_user(d):
    name = text(d.get("name"), "name", 1, 100)
    email = text(d.get("email"), "email", 3, 200).lower()
    if "@" not in email:
        raise ApiError(400, "invalid_field", "Invalid email", {"email": "Invalid email"})
    if d.get("role") not in ("student", "staff"):
        raise ApiError(400, "invalid_field", "Role must be student or staff", {"role": "Invalid role"})
    pw = password(d.get("temporary_password"), "temporary_password")
    try:
        with write_tx() as db:
            cur = db.execute("INSERT INTO users(name,email,password_hash,role,created_at) VALUES (?,?,?,?,?)",
                             (name, email, generate_password_hash(pw), d["role"], now()))
            u = db.execute("SELECT * FROM users WHERE id=?", (cur.lastrowid,)).fetchone()
    except sqlite3.IntegrityError:
        raise ApiError(409, "duplicate_email", "Email already exists")
    return public(u)

def set_active(uid, active):
    if active not in (True, False, 0, 1):
        raise ApiError(400, "invalid_field", "active must be true or false", {"active": "Invalid"})
    with write_tx() as db:
        u = db.execute("SELECT 1 FROM tickets WHERE assigned_staff_id=? AND deleted_at IS NULL AND status IN ('open','in_progress')").fetchone()
        if not u:
            raise ApiError(404, "not_found", "Account not found")
        if not active and u["role"] == "staff" and db.execute(
                "SELECT 1 FROM tickets WHERE assigned_staff_id=? AND status IN ('open','in_progress')", (uid,)).fetchone():
            raise ApiError(409, "has_open_work", "Reassign this staff member's open tickets first")
        db.execute("UPDATE users SET active=?, session_version=session_version+(?) WHERE id=?",
                   (int(bool(active)), 0 if active else 1, uid))
        u = db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    return public(u)
