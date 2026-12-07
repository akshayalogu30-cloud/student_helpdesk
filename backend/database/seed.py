from werkzeug.security import generate_password_hash
from utils.helpers import now

DEMO = [  # fictional accounts, shared temporary password; must change on first login
    ("Student A", "studenta@example.edu", "student"), ("Student B", "studentb@example.edu", "student"),
    ("Staff A", "staffa@example.edu", "staff"), ("Staff B", "staffb@example.edu", "staff"),
]
TEMP = "Temporary-Pass-123"

def seed_demo(db):
    for name, email, role in DEMO:
        db.execute("INSERT OR IGNORE INTO users(name,email,password_hash,role,created_at) VALUES (?,?,?,?,?)",
                   (name, email, generate_password_hash(TEMP), role, now()))
