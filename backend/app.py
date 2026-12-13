import os
import click
from flask import Flask, jsonify, request
from werkzeug.security import generate_password_hash
from config import Config
from database import db as dbm
from database.seed import seed_demo
from middleware.authentication import before_request, is_api
from utils.helpers import ApiError, now
from utils.validators import password

def create_app(config=None):
    base = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    app = Flask(__name__, template_folder=os.path.join(base, "frontend", "templates"),
                static_folder=os.path.join(base, "frontend", "static"))
    app.config.from_object(Config)
    if config: app.config.update(config)

    app.teardown_appcontext(dbm.close_db)
    app.before_request(before_request)

    from routes import auth_routes, student_routes, admin_routes, staff_routes
    for m in (auth_routes, student_routes, admin_routes, staff_routes):
        app.register_blueprint(m.bp)

    @app.errorhandler(ApiError)
    def api_error(e):
        if not is_api() and e.status in (403, 404):
            return f"<h1>{e.status}</h1><p>{e.message}</p>", e.status
        err = {"code": e.code, "message": e.message}
        if e.fields: err["fields"] = e.fields
        return jsonify(error=err), e.status

    @app.errorhandler(404)
    def nf(e):
        return (jsonify(error={"code": "not_found", "message": "Not found"}), 404) if is_api() else ("Not found", 404)

    @app.errorhandler(405)
    def na(e):
        return jsonify(error={"code": "method_not_allowed", "message": "Method not allowed"}), 405

    @app.errorhandler(413)
    def too_large(e):
        if is_api():
            return jsonify(error={"code": "file_too_large", "message": "The uploaded file is too large"}), 413
        return "The uploaded file is too large", 413

    @app.errorhandler(Exception)
    def boom(e):
        app.logger.error("unhandled %s on %s", type(e).__name__, request.path)  # no bodies/cookies logged
        return jsonify(error={"code": "server_error", "message": "Something went wrong"}), 500

    @app.cli.command("init-db")
    def init_db_cmd():
        dbm.init_db(); click.echo("Database ready.")

    @app.cli.command("create-admin")
    def create_admin_cmd():
        name = click.prompt("Name"); email = click.prompt("Email").strip().lower()
        pw = password(click.prompt("Password", hide_input=True, confirmation_prompt=True), "password")
        dbm.get_db().execute("INSERT INTO users(name,email,password_hash,role,must_change_password,created_at) VALUES (?,?,?,?,0,?)",
                             (name, email, generate_password_hash(pw), "admin", now()))
        click.echo("Admin created.")

    @app.cli.command("seed-demo")
    def seed_cmd():
        seed_demo(dbm.get_db()); click.echo("Demo accounts added (fictional).")
    return app
