# College Helpdesk (Flask + SQLite)

```bash
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env && export $(grep -v '^#' .env | xargs)
flask --app app init-db          # safe to rerun
flask --app app create-admin     # prompts for credentials
flask --app app seed-demo        # optional fictional users, temp password: Temporary-Pass-123
flask --app app run              # http://127.0.0.1:5000
```
Production: `gunicorn -w 1 -b 0.0.0.0:8000 "app:create_app()"` behind Nginx.
