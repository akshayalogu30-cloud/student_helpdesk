from database.db import get_db, write_tx
from models.complaint import STATUSES
from utils.helpers import ApiError, now
from utils.validators import text

# (from, to) -> (who may act, note required)
TRANSITIONS = {("open", "in_progress"): ("staff", False), ("in_progress", "resolved"): ("staff", True),
               ("resolved", "closed"): ("owner_admin", False), ("resolved", "in_progress"): ("owner_admin", True),
               ("closed", "in_progress"): ("owner_admin", True)}
PAGE_SIZE = 20

def _scope(u):
    if u["role"] == "student": return "t.student_id=? AND t.deleted_at IS NULL", [u["id"]]
    if u["role"] == "staff": return "t.assigned_staff_id=? AND t.deleted_at IS NULL", [u["id"]]
    return "t.deleted_at IS NULL", []

BASE = ("SELECT t.*, c.name AS category, s.name AS assignee FROM tickets t "
        "JOIN categories c ON c.id=t.category_id LEFT JOIN users s ON s.id=t.assigned_staff_id ")

def _fetch(db, u, tid):
    w, p = _scope(u)
    r = db.execute(BASE + f"WHERE t.id=? AND {w}", [tid] + p).fetchone()
    if not r: raise ApiError(404, "not_found", "Ticket not found")
    return r

def _summary(r):
    return {k: r[k] for k in ("id", "category_id", "category", "subject", "status", "assigned_staff_id",
                              "assignee", "created_at", "updated_at")}

def _event(db, tid, actor, etype, **kw):
    db.execute("INSERT INTO ticket_events(ticket_id,actor_id,event_type,from_status,to_status,from_staff_id,to_staff_id,note,created_at)"
               " VALUES (?,?,?,?,?,?,?,?,?)", (tid, actor, etype, kw.get("fs"), kw.get("ts"), kw.get("ff"), kw.get("tf"), kw.get("note"), now()))

def _touch(db, tid):
    db.execute("UPDATE tickets SET updated_at=? WHERE id=?", (now(), tid))

def create_ticket(u, d):
    subject = text(d.get("subject"), "subject", 5, 100)
    desc = text(d.get("description"), "description", 10, 2000)
    with write_tx() as db:
        if not isinstance(d.get("category_id"), int) or not db.execute("SELECT 1 FROM categories WHERE id=?", (d["category_id"],)).fetchone():
            raise ApiError(400, "invalid_field", "Choose a valid category", {"category_id": "Choose a valid category"})
        ts = now()
        cur = db.execute("INSERT INTO tickets(student_id,category_id,subject,description,created_at,updated_at) VALUES (?,?,?,?,?,?)",
                         (u["id"], d["category_id"], subject, desc, ts, ts))
        _event(db, cur.lastrowid, u["id"], "created", ts="open")
        return _summary(_fetch(db, u, cur.lastrowid))

def list_tickets(u, status, category_id, page):
    db = get_db(); w, p = _scope(u)
    counts = {s: 0 for s in STATUSES}
    for r in db.execute(f"SELECT status, COUNT(*) n FROM tickets t WHERE {w} GROUP BY status", p):
        counts[r["status"]] = r["n"]
    where, params = [w], list(p)
    if status:
        if status not in STATUSES: raise ApiError(400, "invalid_field", "Invalid status", {"status": "Invalid status"})
        where.append("t.status=?"); params.append(status)
    if category_id:
        if not str(category_id).isdigit(): raise ApiError(400, "invalid_field", "Invalid category", {"category_id": "Invalid"})
        where.append("t.category_id=?"); params.append(int(category_id))
    page = int(page) if str(page).isdigit() and int(page) > 0 else 1
    cond = " AND ".join(where)
    total = db.execute(f"SELECT COUNT(*) FROM tickets t WHERE {cond}", params).fetchone()[0]
    rows = db.execute(BASE + f"WHERE {cond} ORDER BY t.updated_at DESC, t.id DESC LIMIT ? OFFSET ?",
                      params + [PAGE_SIZE, (page - 1) * PAGE_SIZE]).fetchall()
    return {"items": [_summary(r) for r in rows], "page": page, "page_size": PAGE_SIZE, "total": total, "counts": counts}

def get_ticket(u, tid):
    db = get_db(); t = _fetch(db, u, tid)
    out = _summary(t)
    out["description"] = t["description"]
    out["student"] = db.execute("SELECT name FROM users WHERE id=?", (t["student_id"],)).fetchone()["name"]
    tl = []
    for c in db.execute("SELECT c.*, u.name actor FROM comments c JOIN users u ON u.id=c.author_id WHERE ticket_id=?", (tid,)):
        tl.append({"kind": "comment", "id": c["id"], "actor": c["actor"], "body": c["body"], "at": c["created_at"], "o": 1})
    for e in db.execute("SELECT e.*, a.name actor, f.name from_staff, n.name to_staff FROM ticket_events e JOIN users a ON a.id=e.actor_id "
                        "LEFT JOIN users f ON f.id=e.from_staff_id LEFT JOIN users n ON n.id=e.to_staff_id WHERE ticket_id=?", (tid,)):
        tl.append({"kind": "event", "id": e["id"], "actor": e["actor"], "event_type": e["event_type"], "from_status": e["from_status"],
                   "to_status": e["to_status"], "from_staff": e["from_staff"], "to_staff": e["to_staff"], "note": e["note"],
                   "at": e["created_at"], "o": 0})
    tl.sort(key=lambda x: (x["at"], x["o"], x["id"]))
    for x in tl: x.pop("o")
    out["timeline"] = tl
    return out

def add_comment(u, tid, body):
    body = text(body, "body", 1, 1000)
    with write_tx() as db:
        t = _fetch(db, u, tid)
        if t["status"] == "closed": raise ApiError(409, "ticket_closed", "Closed tickets are read-only")
        ts = now()
        cur = db.execute("INSERT INTO comments(ticket_id,author_id,body,created_at) VALUES (?,?,?,?)", (tid, u["id"], body, ts))
        _touch(db, tid)
        return {"id": cur.lastrowid, "ticket_id": tid, "author": u["name"], "body": body, "created_at": ts}

def assign(u, tid, staff_id):
    with write_tx() as db:
        t = _fetch(db, u, tid)
        if t["status"] not in ("open", "in_progress"): raise ApiError(409, "invalid_state", "Only Open or In progress tickets can be assigned")
        s = db.execute("SELECT * FROM users WHERE id=? AND role='staff'", (staff_id,)).fetchone() if isinstance(staff_id, int) else None
        if not s: raise ApiError(400, "invalid_field", "Choose a staff member", {"staff_id": "Choose a staff member"})
        if not s["active"]: raise ApiError(409, "inactive_staff", "Staff account is inactive")
        if t["assigned_staff_id"] == s["id"]: raise ApiError(409, "no_change", "Already assigned to this person")
        db.execute("UPDATE tickets SET assigned_staff_id=? WHERE id=?", (s["id"], tid))
        _event(db, tid, u["id"], "assigned", ff=t["assigned_staff_id"], tf=s["id"])
        _touch(db, tid)
        return _summary(_fetch(db, u, tid))

def change_status(u, tid, new, note):
    if new not in STATUSES: raise ApiError(400, "invalid_field", "Invalid status", {"status": "Invalid status"})
    with write_tx() as db:
        t = _fetch(db, u, tid)
        rule = TRANSITIONS.get((t["status"], new))
        if not rule: raise ApiError(409, "invalid_transition", f"Cannot change {t['status']} to {new}")
        who, need = rule
        ok = (u["role"] == "staff" and t["assigned_staff_id"] == u["id"]) if who == "staff" else \
             (u["role"] == "admin" or (u["role"] == "student" and t["student_id"] == u["id"]))
        if not ok: raise ApiError(403, "forbidden", "You cannot perform this action")
        note = text(note, "note", 1, 1000) if need else None
        db.execute("UPDATE tickets SET status=? WHERE id=?", (new, tid))
        _event(db, tid, u["id"], "status_changed", fs=t["status"], ts=new, note=note)
        _touch(db, tid)
        return _summary(_fetch(db, u, tid))
def delete_ticket(u, tid):
    """Soft delete: only the owning student, only while Open. Rows stay for history."""
    with write_tx() as db:
        t = _fetch(db, u, tid)
        if u["role"] != "student" or t["student_id"] != u["id"]:
            raise ApiError(403, "forbidden", "You cannot delete this ticket")
        if t["status"] != "open":
            raise ApiError(409, "invalid_state", "Only Open tickets can be deleted")
        db.execute("UPDATE tickets SET deleted_at=? WHERE id=?", (now(), tid))
