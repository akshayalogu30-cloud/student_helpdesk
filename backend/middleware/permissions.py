from functools import wraps
from flask import g, redirect
from middleware.authentication import is_api, login_required
from utils.helpers import ApiError

def roles_required(*roles):
    def deco(fn):
        @wraps(fn)
        @login_required
        def w(*a, **k):
            if g.user["role"] not in roles:
                if is_api(): raise ApiError(403, "forbidden", "You do not have access to this action")
                return redirect("/tickets")
            return fn(*a, **k)
        return w
    return deco
