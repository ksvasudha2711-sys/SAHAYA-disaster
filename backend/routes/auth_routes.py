from flask import Blueprint, g, jsonify, request
from models import User, db
from security import (
    auth_required,
    create_access_token,
    hash_password,
    log_audit,
    sanitize_text,
    validate_coordinates,
    validate_email,
    verify_password,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

SELF_REGISTER_ROLES = {"citizen", "volunteer"}


@auth_bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    name = sanitize_text(data.get("name"), 120)
    email = sanitize_text(data.get("email"), 150).lower()
    password = data.get("password") or ""
    phone = sanitize_text(data.get("phone"), 30)
    role = sanitize_text(data.get("role") or "citizen", 30).lower()
    location_name = sanitize_text(data.get("location_name"), 200)
    skills = data.get("skills") or []
    availability = sanitize_text(data.get("availability") or "available", 30).lower()

    if not name or len(name) < 2:
        return jsonify({"error": "Name must be at least 2 characters"}), 400
    if not validate_email(email):
        return jsonify({"error": "Valid email address is required"}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters"}), 400
    if role not in SELF_REGISTER_ROLES:
        return jsonify({"error": "Self-registration is allowed only for citizen or volunteer roles"}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists"}), 409

    lat, lng = validate_coordinates(data.get("latitude"), data.get("longitude"))

    user = User(
        name=name,
        email=email,
        phone=phone or None,
        password_hash=hash_password(password),
        role=role,
        availability=availability if availability in {"available", "busy", "offline"} else "available",
        location_name=location_name or None,
        latitude=lat,
        longitude=lng,
        is_active=True,
    )
    user.set_skills(skills)
    db.session.add(user)
    db.session.flush()
    log_audit("USER_REGISTERED", "user", user.id, f"Registered as {role}", user=user)
    db.session.commit()

    token = create_access_token(user)
    return jsonify({"token": token, "user": user.to_dict(include_private=True)}), 201


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = sanitize_text(data.get("email"), 150).lower()
    password = data.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required"}), 400

    user = User.query.filter_by(email=email).first()
    if not user or not verify_password(user.password_hash, password):
        log_audit("LOGIN_FAILED", "user", email, "Invalid credentials")
        db.session.commit()
        return jsonify({"error": "Invalid email or password"}), 401

    if not user.is_active:
        return jsonify({"error": "Account is deactivated. Contact administrator."}), 403

    log_audit("USER_LOGIN", "user", user.id, f"Role {user.role} signed in", user=user)
    db.session.commit()

    token = create_access_token(user)
    return jsonify({"token": token, "user": user.to_dict(include_private=True)}), 200


@auth_bp.get("/me")
@auth_required
def me():
    return jsonify({"user": g.current_user.to_dict(include_private=True)}), 200


@auth_bp.put("/profile")
@auth_required
def update_profile():
    data = request.get_json(silent=True) or {}
    user = g.current_user

    if "name" in data:
        name = sanitize_text(data.get("name"), 120)
        if len(name) < 2:
            return jsonify({"error": "Name must be at least 2 characters"}), 400
        user.name = name
    if "phone" in data:
        user.phone = sanitize_text(data.get("phone"), 30) or None
    if "location_name" in data:
        user.location_name = sanitize_text(data.get("location_name"), 200) or None
    if "skills" in data:
        user.set_skills(data.get("skills"))
    if "availability" in data:
        avail = sanitize_text(data.get("availability"), 30).lower()
        if avail in {"available", "busy", "offline"}:
            user.availability = avail
    if "latitude" in data and "longitude" in data:
        lat, lng = validate_coordinates(data.get("latitude"), data.get("longitude"))
        if lat is not None and lng is not None:
            user.latitude = lat
            user.longitude = lng

    log_audit("PROFILE_UPDATED", "user", user.id, f"Updated profile/availability ({user.availability})")
    db.session.commit()
    return jsonify({"user": user.to_dict(include_private=True)}), 200
