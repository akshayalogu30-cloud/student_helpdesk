import os, sqlite3
from contextlib import contextmanager
from flask import current_app, g

def get_db():
    if "db" not in g:
        c = sqlite3.connect(current_app.config["DATABASE_PATH"], isolation_level=None)
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA foreign_keys = ON")
        g.db = c
    return g.db

def close_db(e=None):
    c = g.pop("db", None)
    if c:
        c.close()

def init_db():
    with open(os.path.join(os.path.dirname(__file__), "schema.sql")) as f:
        get_db().executescript(f.read())
    db = get_db()
    if "deleted_at" not in [r[1] for r in db.execute("PRAGMA table_info(tickets)")]:
        db.execute("ALTER TABLE tickets ADD COLUMN deleted_at TEXT")
@contextmanager
def write_tx():
    """Single write transaction; state checks inside it see committed data only."""
    db = get_db()
    db.execute("BEGIN IMMEDIATE")
    try:
        yield db
        db.execute("COMMIT")
    except BaseException:
        db.execute("ROLLBACK")
        raise
