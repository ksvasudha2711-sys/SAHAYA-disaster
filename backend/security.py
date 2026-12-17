import re
from datetime import datetime, timedelta, timezone
from functools import wraps
import jwt
from flask import current_app, g, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash
from models import AuditLog, User, db

VALID_ROLES = {"citizen", "volunteer", "coordinator", "admin"}
VALID_CATEGORIES = {"flood", "earthquake", "cyclone", "landslide", "fire"}
VALID_PRIORITIES = {"critical", "high", "medium", "low"}
VALID_REQUEST_TYPES = {"food", "water", "shelter", "medicines", "rescue"}


def hash_password(password: str) -> str:
    return generate_password_hash(password, method="pbkdf2:sha256", salt_length=16)


def verify_password(password_hash: str, password: str) -> bool:
    return check_password_hash(password_hash, password)


def create_access_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    exp = now + timedelta(hours=current_app.config["JWT_EXPIRATION_HOURS"])
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "name": user.name,
        "iat": now,
        "exp": exp,
    }
    return jwt.encode(payload, current_app.config["SECRET_KEY"], algorithm="HS256")


def decode_token(token: str):
    return jwt.decode(token, current_app.config["SECRET_KEY"], algorithms=["HS256"])


def get_optional_user():
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    token = auth_header.split(" ", 1)[1].strip()
    if not token:
        return None
    try:
        payload = decode_token(token)
        user = db.session.get(User, int(payload["sub"]))
        if user and user.is_active:
            return user
    except Exception:
        return None
    return None


def auth_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Authentication token required"}), 401
        token = auth_header.split(" ", 1)[1].strip()
        try:
            payload = decode_token(token)
            user = db.session.get(User, int(payload["sub"]))
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Session expired. Please sign in again."}), 401
        except Exception:
            return jsonify({"error": "Invalid authentication token"}), 401

        if not user or not user.is_active:
            return jsonify({"error": "User account not found or deactivated"}), 401

        g.current_user = user
        return fn(*args, **kwargs)

    return wrapper


def role_required(*allowed_roles):
    def decorator(fn):
        @wraps(fn)
        @auth_required
        def wrapper(*args, **kwargs):
            if g.current_user.role not in allowed_roles:
                return jsonify(
                    {
                        "error": "Forbidden: insufficient role permissions",
                        "required_roles": list(allowed_roles),
                    }
                ), 403
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def log_audit(action: str, entity_type: str, entity_id=None, details: str = "", user=None):
    actor = user or getattr(g, "current_user", None)
    entry = AuditLog(
        user_id=actor.id if actor else None,
        user_email=actor.email if actor else "anonymous",
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details=details[:1000] if details else "",
        ip_address=request.remote_addr if request else None,
    )
    db.session.add(entry)


def sanitize_text(value, max_len=500):
    if value is None:
        return ""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", str(value)).strip()
    return cleaned[:max_len]


def validate_email(email: str) -> bool:
    if not email or len(email) > 150:
        return False
    return bool(re.match(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$", email.strip()))


def validate_coordinates(lat, lng):
    try:
        lat_f = float(lat)
        lng_f = float(lng)
    except (TypeError, ValueError):
        return None, None
    if not (-90.0 <= lat_f <= 90.0 and -180.0 <= lng_f <= 180.0):
        return None, None
    return lat_f, lng_f
