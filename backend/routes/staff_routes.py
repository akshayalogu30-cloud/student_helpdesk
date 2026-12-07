from flask import Blueprint, render_template
from middleware.permissions import roles_required

bp = Blueprint("staff", __name__)

@bp.get("/staff/dashboard")
@roles_required("staff")
def dashboard(): return render_template("staff/dashboard.html")

@bp.get("/staff/assigned")
@roles_required("staff")
def assigned(): return render_template("staff/assigned_complaints.html")

@bp.get("/staff/update/<int:tid>")
@roles_required("staff")
def update(tid): return render_template("staff/update_complaint.html", tid=tid)
