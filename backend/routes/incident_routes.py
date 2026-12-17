import json
import uuid
from flask import Blueprint, g, jsonify, request
from ai_engine import analyze_incident_payload
from models import Incident, ResourceInventory, User, db
from security import (
    VALID_CATEGORIES,
    VALID_PRIORITIES,
    auth_required,
    get_optional_user,
    log_audit,
    role_required,
    sanitize_text,
    validate_coordinates,
)

incident_bp = Blueprint("incidents", __name__, url_prefix="/api/incidents")


def generate_tracking_id(prefix="SHY"):
    return f"{prefix}-2026-{uuid.uuid4().hex[:6].upper()}"


def can_view_private(user, incident):
    if not user:
        return False
    if user.role in ("admin", "coordinator"):
        return True
    if incident.reporter_id == user.id:
        return True
    if incident.assigned_volunteer_id == user.id:
        return True
    return False


def create_incident_record(data, actor):
    client_offline_id = sanitize_text(data.get("client_offline_id"), 80) or None
    if client_offline_id:
        existing = Incident.query.filter_by(client_offline_id=client_offline_id).first()
        if existing:
            return existing, True, None

    title = sanitize_text(data.get("title"), 200)
    description = sanitize_text(data.get("description"), 2000)
    location_name = sanitize_text(data.get("location_name"), 200)
    category = sanitize_text(data.get("category") or "flood", 40).lower()
    reporter_name = sanitize_text(
        data.get("reporter_name") or (actor.name if actor else "Citizen Reporter"), 120
    )
    reporter_phone = sanitize_text(
        data.get("reporter_phone") or (actor.phone if actor else ""), 30
    )

    if not title or len(title) < 4:
        return None, False, ("Incident title must be at least 4 characters", 400)
    if not description or len(description) < 10:
        return None, False, ("Please provide a clear description (at least 10 characters)", 400)
    if not location_name:
        return None, False, ("Location name is required", 400)
    if category not in VALID_CATEGORIES:
        return None, False, (f"Category must be one of: {', '.join(sorted(VALID_CATEGORIES))}", 400)

    lat, lng = validate_coordinates(data.get("latitude"), data.get("longitude"))
    if lat is None or lng is None:
        return None, False, ("Valid latitude and longitude coordinates are required", 400)

    try:
        people_affected = max(1, min(100000, int(data.get("people_affected") or 1)))
    except (TypeError, ValueError):
        people_affected = 1

    raw_needs = data.get("needs") or []
    if isinstance(raw_needs, str):
        raw_needs = [n.strip().lower() for n in raw_needs.split(",") if n.strip()]
    needs = [sanitize_text(n, 30).lower() for n in raw_needs if sanitize_text(n, 30)]

    existing_incidents = Incident.query.order_by(Incident.created_at.desc()).limit(100).all()
    inventory_items = ResourceInventory.query.all()
    ai_analysis = analyze_incident_payload(
        {
            "title": title,
            "description": description,
            "category": category,
            "location_name": location_name,
            "latitude": lat,
            "longitude": lng,
            "people_affected": people_affected,
            "needs": needs,
        },
        existing_incidents,
        inventory_items,
    )

    user_priority = sanitize_text(data.get("priority") or "", 20).lower()
    final_priority = user_priority if user_priority in VALID_PRIORITIES else ai_analysis["recommended_priority"]

    dup = ai_analysis.get("possible_duplicate")
    incident = Incident(
        tracking_id=generate_tracking_id("SHY"),
        client_offline_id=client_offline_id,
        reporter_id=actor.id if actor else None,
        reporter_name=reporter_name,
        reporter_phone=reporter_phone or None,
        category=category,
        title=title,
        description=description,
        location_name=location_name,
        latitude=lat,
        longitude=lng,
        people_affected=people_affected,
        needs=json.dumps(needs),
        status="reported",
        priority=final_priority,
        ai_predicted_category=ai_analysis["predicted_category"],
        ai_predicted_priority=ai_analysis["recommended_priority"],
        ai_confidence=ai_analysis["confidence"],
        ai_summary=ai_analysis["summary"],
        ai_recommended_resources=json.dumps(ai_analysis["recommended_resources"]),
        ai_duplicate_of=dup["duplicate_of_tracking_id"] if dup else None,
        ai_duplicate_score=dup["similarity_score"] if dup else None,
        human_verified=False,
    )
    db.session.add(incident)
    db.session.flush()
    log_audit(
        "INCIDENT_REPORTED",
        "incident",
        incident.tracking_id,
        f"Category={category}, AI={ai_analysis['predicted_category']}/{ai_analysis['recommended_priority']}",
        user=actor,
    )
    return incident, False, None


@incident_bp.get("")
def list_incidents():
    user = get_optional_user()
    query = Incident.query

    category = request.args.get("category")
    status = request.args.get("status")
    priority = request.args.get("priority")
    verified_only = request.args.get("verified_only")
    mine = request.args.get("mine")

    if category and category in VALID_CATEGORIES:
        query = query.filter_by(category=category)
    if status:
        query = query.filter_by(status=status)
    if priority and priority in VALID_PRIORITIES:
        query = query.filter_by(priority=priority)
    if verified_only == "true":
        query = query.filter_by(human_verified=True)
    if mine == "true" and user:
        query = query.filter_by(reporter_id=user.id)

    incidents = query.order_by(Incident.created_at.desc()).all()
    return jsonify(
        {
            "incidents": [inc.to_dict(include_private=can_view_private(user, inc)) for inc in incidents]
        }
    ), 200


@incident_bp.post("")
def report_incident():
    user = get_optional_user()
    data = request.get_json(silent=True) or {}
    incident, already_synced, error = create_incident_record(data, user)
    if error:
        return jsonify({"error": error[0]}), error[1]
    db.session.commit()
    return jsonify(
        {
            "incident": incident.to_dict(include_private=True),
            "already_synced": already_synced,
            "human_verification_required": True,
        }
    ), 200 if already_synced else 201


@incident_bp.get("/track/<tracking_id>")
def track_incident(tracking_id):
    user = get_optional_user()
    clean_id = sanitize_text(tracking_id, 40).upper()
    incident = Incident.query.filter_by(tracking_id=clean_id).first()
    if not incident:
        return jsonify({"error": f"No incident found with tracking ID {clean_id}"}), 404
    return jsonify({"incident": incident.to_dict(include_private=can_view_private(user, incident))}), 200


@incident_bp.put("/<int:incident_id>/verify")
@role_required("coordinator", "admin")
def verify_incident(incident_id):
    incident = db.session.get(Incident, incident_id)
    if not incident:
        return jsonify({"error": "Incident not found"}), 404

    data = request.get_json(silent=True) or {}
    action = sanitize_text(data.get("action") or "verify", 20).lower()

    if action == "reject":
        incident.human_verified = False
        incident.status = "rejected"
        incident.verified_by_id = g.current_user.id
        incident.resolution_notes = sanitize_text(data.get("notes"), 500) or "Marked invalid/duplicate by coordinator"
        log_audit("INCIDENT_REJECTED", "incident", incident.tracking_id, incident.resolution_notes)
    else:
        if "category" in data and data["category"] in VALID_CATEGORIES:
            incident.category = data["category"]
        if "priority" in data and data["priority"] in VALID_PRIORITIES:
            incident.priority = data["priority"]
        incident.human_verified = True
        incident.verified_by_id = g.current_user.id
        if incident.status == "reported":
            incident.status = "verified"
        if data.get("notes"):
            incident.resolution_notes = sanitize_text(data.get("notes"), 500)
        log_audit(
            "INCIDENT_HUMAN_VERIFIED",
            "incident",
            incident.tracking_id,
            f"Verified category={incident.category}, priority={incident.priority}",
        )

    db.session.commit()
    return jsonify({"incident": incident.to_dict(include_private=True)}), 200


@incident_bp.put("/<int:incident_id>/assign")
@role_required("coordinator", "admin")
def assign_volunteer(incident_id):
    incident = db.session.get(Incident, incident_id)
    if not incident:
        return jsonify({"error": "Incident not found"}), 404
    if not incident.human_verified:
        return jsonify({"error": "Human verification is required before assigning a volunteer"}), 400

    data = request.get_json(silent=True) or {}
    volunteer_id = data.get("volunteer_id")
    volunteer = db.session.get(User, volunteer_id) if volunteer_id else None
    if not volunteer or volunteer.role != "volunteer" or not volunteer.is_active:
        return jsonify({"error": "Valid active volunteer is required"}), 400

    incident.assigned_volunteer_id = volunteer.id
    if incident.status in ("reported", "verified"):
        incident.status = "assigned"
    log_audit(
        "VOLUNTEER_ASSIGNED",
        "incident",
        incident.tracking_id,
        f"Assigned volunteer {volunteer.name} (#{volunteer.id})",
    )
    db.session.commit()
    return jsonify({"incident": incident.to_dict(include_private=True)}), 200


@incident_bp.put("/<int:incident_id>/status")
@auth_required
def update_incident_status(incident_id):
    incident = db.session.get(Incident, incident_id)
    if not incident:
        return jsonify({"error": "Incident not found"}), 404

    user = g.current_user
    is_assigned_vol = user.role == "volunteer" and incident.assigned_volunteer_id == user.id
    if user.role not in ("coordinator", "admin") and not is_assigned_vol:
        return jsonify({"error": "Forbidden: only coordinators, admins, or the assigned volunteer can update status"}), 403

    data = request.get_json(silent=True) or {}
    new_status = sanitize_text(data.get("status"), 30).lower()
    allowed_statuses = {"reported", "verified", "assigned", "in_progress", "resolved", "rejected"}
    if new_status not in allowed_statuses:
        return jsonify({"error": f"Invalid status. Allowed: {', '.join(sorted(allowed_statuses))}"}), 400

    if new_status in ("assigned", "in_progress", "resolved") and not incident.human_verified:
        return jsonify({"error": "Incident must be human-verified before operational progression"}), 400

    incident.status = new_status
    if data.get("resolution_notes"):
        incident.resolution_notes = sanitize_text(data.get("resolution_notes"), 1000)

    log_audit("INCIDENT_STATUS_UPDATED", "incident", incident.tracking_id, f"Status -> {new_status}")
    db.session.commit()
    return jsonify({"incident": incident.to_dict(include_private=True)}), 200


@incident_bp.delete("/<int:incident_id>")
@role_required("admin")
def delete_incident(incident_id):
    incident = db.session.get(Incident, incident_id)
    if not incident:
        return jsonify({"error": "Incident not found"}), 404
    tid = incident.tracking_id
    db.session.delete(incident)
    log_audit("INCIDENT_DELETED", "incident", tid, "Removed by admin")
    db.session.commit()
    return jsonify({"message": f"Incident {tid} deleted"}), 200
