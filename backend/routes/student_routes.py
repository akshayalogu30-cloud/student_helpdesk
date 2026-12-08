from flask import Blueprint, g, jsonify, render_template, request
from database.db import get_db
from middleware.authentication import login_required
from middleware.permissions import roles_required
from routes.auth_routes import body
from services import complaint_service as svc

bp = Blueprint("tickets", __name__)

@bp.get("/tickets")
@login_required
def queue_page(): return render_template("index.html")

@bp.get("/tickets/new")
@roles_required("student")
def new_page(): return render_template("student/submit_complaint.html")

@bp.get("/tickets/<int:tid>")
@login_required
def detail_page(tid): return render_template("student/complaint_details.html", tid=tid)

@bp.get("/api/categories")
@login_required
def categories():
    return jsonify([dict(r) for r in get_db().execute("SELECT id, name FROM categories ORDER BY id")])

@bp.get("/api/tickets")
@login_required
def list_():
    a = request.args
    return jsonify(svc.list_tickets(g.user, a.get("status"), a.get("category_id"), a.get("page", 1)))

@bp.post("/api/tickets")
@roles_required("student")
def create():
    return jsonify(svc.create_ticket(g.user, body())), 201

@bp.get("/api/tickets/<int:tid>")
@login_required
def detail(tid): return jsonify(svc.get_ticket(g.user, tid))

@bp.post("/api/tickets/<int:tid>/comments")
@login_required
def comment(tid): return jsonify(svc.add_comment(g.user, tid, body().get("body"))), 201

@bp.patch("/api/tickets/<int:tid>/status")
@login_required
def status(tid):
    d = body()
    return jsonify(svc.change_status(g.user, tid, d.get("status"), d.get("note")))

@bp.get("/student/dashboard")
@roles_required("student")
def student_dashboard(): return render_template("student/dashboard.html")

@bp.get("/student/complaints")
@roles_required("student")
def my_complaints(): return render_template("student/my_complaints.html")
@bp.delete("/api/tickets/<int:tid>")
@roles_required("student")
def delete_ticket(tid):
    svc.delete_ticket(g.user, tid)
    return "", 204