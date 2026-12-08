from flask import Blueprint, g, jsonify, redirect, render_template, request, session
from database.db import get_db
from middleware.authentication import login_required
from services import auth_service, user_service
from utils.helpers import ApiError

bp = Blueprint("auth", __name__)

def body():
    d = request.get_json(silent=True)
    if not isinstance(d, dict): raise ApiError(400, "invalid_body", "Send a JSON object")
    return d

@bp.get("/")
def home():
    return redirect("/tickets" if g.user else "/login")

@bp.get("/login")
def login_page():
    return redirect("/tickets") if g.user else render_template("login.html")

@bp.get("/account/password")
@login_required
def password_page():
    return render_template("register.html")  # password-change form (no self-registration in this version)

@bp.get("/account/profile")
@login_required
def profile_page():
    return render_template("account/profile.html")

@bp.get("/api/account/profile")
@login_required
def api_profile():
    return jsonify(user_service.get_profile(g.user["id"]))

@bp.patch("/api/account/profile")
@login_required
def api_update_profile():
    return jsonify(user_service.update_profile(g.user["id"], body()))

@bp.post("/api/login")
def api_login():
    if g.user: raise ApiError(403, "forbidden", "Already signed in")
    d = body()
    return jsonify(auth_service.login(d.get("email"), d.get("password"), request.remote_addr))

@bp.post("/api/logout")
@login_required
def api_logout():
    session.clear()
    return "", 204

@bp.post("/api/account/password")
@login_required
def api_password():
    d = body()
    auth_service.change_password(g.user, d.get("current_password"), d.get("new_password"))
    return "", 204

@bp.get("/healthz")
def healthz():
    try:
        get_db().execute("SELECT 1 FROM users LIMIT 1")
        return jsonify(status="ok")
    except Exception:
        return jsonify(status="unavailable"), 503
