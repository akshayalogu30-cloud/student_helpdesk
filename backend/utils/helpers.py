from datetime import datetime, timezone

class ApiError(Exception):
    def __init__(self, status, code, message, fields=None):
        self.status, self.code, self.message, self.fields = status, code, message, fields

def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")
