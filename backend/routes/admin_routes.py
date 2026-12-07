from flask import Blueprint, g, jsonify, render_template
from middleware.permissions import roles_required
from routes.auth_routes import body
from services import complaint_service as svc, user_service as users

bp = Blueprint("admin", __name__)

@bp.get("/admin/users")
@roles_required("admin")
def users_page(): return render_template("admin/manage_users.html")

@bp.get("/api/admin/users")
@roles_required("admin")
def list_users(): return jsonify(users.list_users())

@bp.post("/api/admin/users")
@roles_required("admin")
def create_user(): return jsonify(users.create_user(body())), 201

@bp.patch("/api/admin/users/<int:uid>")
@roles_required("admin")
def toggle(uid): return jsonify(users.set_active(uid, body().get("active")))

@bp.patch("/api/tickets/<int:tid>/assignment")
@roles_required("admin")
def assign(tid): return jsonify(svc.assign(g.user, tid, body().get("staff_id")))

@bp.get("/admin/dashboard")
@roles_required("admin")
def dashboard(): return render_template("admin/dashboard.html")

@bp.get("/admin/complaints")
@roles_required("admin")
def complaints(): return render_template("admin/manage_complaints.html")

@bp.get("/admin/categories")
@roles_required("admin")
def categories(): return render_template("admin/manage_categories.html")

@bp.get("/admin/assign/<int:tid>")
@roles_required("admin")
def assign_page(tid): return render_template("admin/assign_complaint.html", tid=tid)
