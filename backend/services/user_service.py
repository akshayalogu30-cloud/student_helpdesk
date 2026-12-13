import os, secrets, sqlite3
from flask import current_app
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
    return {**public(u), "has_profile_picture": os.path.isfile(_picture_path(uid))}

def _picture_path(uid):
    return os.path.join(current_app.config["PROFILE_PICTURE_DIR"], f"{int(uid)}.img")

def _picture_details(data):
    if data.startswith(b"\x89PNG\r\n\x1a\n") and len(data) >= 24 and data[12:16] == b"IHDR":
        width, height = int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")
        mime = "image/png"
    elif data.startswith(b"\xff\xd8\xff"):
        width, height = _jpeg_dimensions(data)
        mime = "image/jpeg"
    else:
        return None
    if not width or not height or width > 5000 or height > 5000 or width * height > 12000000:
        return None
    return mime

def _jpeg_dimensions(data):
    offset = 2
    frame_markers = {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF}
    while offset + 4 <= len(data):
        if data[offset] != 0xFF:
            offset += 1
            continue
        while offset < len(data) and data[offset] == 0xFF:
            offset += 1
        if offset >= len(data):
            break
        marker = data[offset]
        offset += 1
        if marker in (0xD8, 0xD9, 0x01) or 0xD0 <= marker <= 0xD7:
            continue
        if offset + 2 > len(data):
            break
        segment_length = int.from_bytes(data[offset:offset + 2], "big")
        if segment_length < 2 or offset + segment_length > len(data):
            break
        if marker in frame_markers and segment_length >= 7:
            height = int.from_bytes(data[offset + 3:offset + 5], "big")
            width = int.from_bytes(data[offset + 5:offset + 7], "big")
            return width, height
        offset += segment_length
    return None, None

def save_profile_picture(uid, upload):
    if not upload or not upload.filename:
        raise ApiError(400, "invalid_field", "Choose a PNG or JPEG image", {"picture": "Choose an image"})
    data = upload.stream.read(4 * 1024 * 1024 + 1)
    if len(data) > 4 * 1024 * 1024:
        raise ApiError(413, "file_too_large", "Profile pictures must be 4 MB or smaller")
    mime = _picture_details(data)
    if not mime:
        raise ApiError(400, "invalid_field", "Upload a valid PNG or JPEG image up to 12 megapixels",
                       {"picture": "Choose a valid PNG or JPEG image"})
    folder = current_app.config["PROFILE_PICTURE_DIR"]
    os.makedirs(folder, exist_ok=True)
    path = _picture_path(uid)
    temp_path = path + "." + secrets.token_hex(8) + ".tmp"
    try:
        with open(temp_path, "xb") as f:
            f.write(data)
        os.replace(temp_path, path)
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)
    return {"has_profile_picture": True}

def get_profile_picture(uid):
    path = _picture_path(uid)
    try:
        with open(path, "rb") as f:
            data = f.read(4 * 1024 * 1024 + 1)
    except FileNotFoundError:
        raise ApiError(404, "not_found", "No profile picture is set")
    mime = _picture_details(data)
    if not mime:
        raise ApiError(404, "not_found", "No profile picture is set")
    return data, mime

def delete_profile_picture(uid):
    try:
        os.remove(_picture_path(uid))
    except FileNotFoundError:
        raise ApiError(404, "not_found", "No profile picture is set")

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
