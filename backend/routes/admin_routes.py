from flask import Blueprint, g, jsonify, request
from sqlalchemy import func
from ai_engine import analyze_incident_payload
from models import (
    AuditLog,
    Incident,
    ReliefDistribution,
    ReliefRequest,
    ResourceInventory,
    ShelterCamp,
    User,
    db,
)
from routes.incident_routes import create_incident_record
from routes.relief_routes import create_relief_request_record
from security import (
    VALID_ROLES,
    get_optional_user,
    log_audit,
    role_required,
    sanitize_text,
)

admin_bp = Blueprint("admin", __name__, url_prefix="/api")


@admin_bp.get("/public/overview")
def public_overview():
    total_incidents = Incident.query.count()
    verified_incidents = Incident.query.filter_by(human_verified=True).count()
    resolved_incidents = Incident.query.filter_by(status="resolved").count()
    active_volunteers = User.query.filter_by(role="volunteer", is_active=True).count()
    open_camps = ShelterCamp.query.filter_by(status="open", is_verified=True).count()
    total_resources_available = (
        db.session.query(func.coalesce(func.sum(ResourceInventory.available_quantity), 0)).scalar()
    )
    return jsonify(
        {
            "total_incidents": total_incidents,
            "verified_incidents": verified_incidents,
            "resolved_incidents": resolved_incidents,
            "active_volunteers": active_volunteers,
            "open_camps": open_camps,
            "total_resources_available": int(total_resources_available or 0),
        }
    ), 200


@admin_bp.get("/analytics")
@role_required("admin", "coordinator")
def analytics():
    total_incidents = Incident.query.count()
    pending_verification = Incident.query.filter_by(human_verified=False, status="reported").count()
    critical_incidents = Incident.query.filter(
        Incident.priority == "critical", Incident.status != "resolved", Incident.status != "rejected"
    ).count()
    unresolved_incidents = Incident.query.filter(
        Incident.status.notin_(["resolved", "rejected"])
    ).count()

    pending_requests = ReliefRequest.query.filter(
        ReliefRequest.status.in_(["pending", "approved", "assigned", "in_transit"])
    ).count()
    critical_requests = ReliefRequest.query.filter(
        ReliefRequest.urgency == "critical", ReliefRequest.status != "delivered", ReliefRequest.status != "cancelled"
    ).count()

    total_users = User.query.count()
    total_volunteers = User.query.filter_by(role="volunteer", is_active=True).count()
    available_volunteers = User.query.filter_by(
        role="volunteer", is_active=True, availability="available"
    ).count()

    avail_stock = db.session.query(func.coalesce(func.sum(ResourceInventory.available_quantity), 0)).scalar()
    dist_stock = db.session.query(func.coalesce(func.sum(ResourceInventory.distributed_quantity), 0)).scalar()

    by_category = {
        row[0]: row[1]
        for row in db.session.query(Incident.category, func.count(Incident.id))
        .group_by(Incident.category)
        .all()
    }
    by_status = {
        row[0]: row[1]
        for row in db.session.query(Incident.status, func.count(Incident.id))
        .group_by(Incident.status)
        .all()
    }
    by_priority = {
        row[0]: row[1]
        for row in db.session.query(Incident.priority, func.count(Incident.id))
        .group_by(Incident.priority)
        .all()
    }
    resource_summary = [
        {
            "name": r.name,
            "category": r.category,
            "available": r.available_quantity,
            "distributed": r.distributed_quantity,
        }
        for r in ResourceInventory.query.all()
    ]

    return jsonify(
        {
            "kpis": {
                "total_incidents": total_incidents,
                "pending_verification": pending_verification,
                "critical_incidents": critical_incidents,
                "unresolved_incidents": unresolved_incidents,
                "pending_requests": pending_requests,
                "critical_requests": critical_requests,
                "total_users": total_users,
                "total_volunteers": total_volunteers,
                "available_volunteers": available_volunteers,
                "available_resources": int(avail_stock or 0),
                "distributed_resources": int(dist_stock or 0),
                "distributions_count": ReliefDistribution.query.count(),
            },
            "charts": {
                "by_category": by_category,
                "by_status": by_status,
                "by_priority": by_priority,
                "resources": resource_summary,
            },
        }
    ), 200


@admin_bp.get("/admin/users")
@role_required("admin")
def list_users():
    users = User.query.order_by(User.created_at.desc()).all()
    return jsonify({"users": [u.to_dict(include_private=True) for u in users]}), 200


@admin_bp.put("/admin/users/<int:user_id>")
@role_required("admin")
def update_user(user_id):
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({"error": "User not found"}), 404

    data = request.get_json(silent=True) or {}
    if "role" in data:
        new_role = sanitize_text(data["role"], 30).lower()
        if new_role not in VALID_ROLES:
            return jsonify({"error": "Invalid role"}), 400
        if user.id == g.current_user.id and new_role != "admin":
            return jsonify({"error": "Cannot demote your own admin account"}), 400
        user.role = new_role

    if "is_active" in data:
        new_active = bool(data["is_active"])
        if user.id == g.current_user.id and not new_active:
            return jsonify({"error": "Cannot deactivate your own admin account"}), 400
        user.is_active = new_active

    log_audit("ADMIN_USER_UPDATED", "user", user.id, f"Role={user.role}, active={user.is_active}")
    db.session.commit()
    return jsonify({"user": user.to_dict(include_private=True)}), 200


@admin_bp.get("/admin/audit-logs")
@role_required("admin", "coordinator")
def get_audit_logs():
    logs = AuditLog.query.order_by(AuditLog.created_at.desc()).limit(100).all()
    return jsonify({"audit_logs": [l.to_dict() for l in logs]}), 200


@admin_bp.post("/ai/analyze")
def ai_analyze():
    data = request.get_json(silent=True) or {}
    existing_incidents = Incident.query.order_by(Incident.created_at.desc()).limit(100).all()
    inventory_items = ResourceInventory.query.all()
    result = analyze_incident_payload(data, existing_incidents, inventory_items)
    return jsonify({"analysis": result}), 200


@admin_bp.post("/sync")
def batch_sync():
    user = get_optional_user()
    data = request.get_json(silent=True) or {}
    queue_items = data.get("items") or []
    if not isinstance(queue_items, list):
        return jsonify({"error": "items must be an array"}), 400

    synced = []
    errors = []

    for item in queue_items:
        item_type = item.get("type")
        payload = item.get("payload") or {}
        client_offline_id = item.get("client_offline_id") or payload.get("client_offline_id")
        if client_offline_id:
            payload["client_offline_id"] = client_offline_id

        if item_type == "incident":
            inc, already_synced, err = create_incident_record(payload, user)
            if err:
                errors.append({"client_offline_id": client_offline_id, "error": err[0]})
            else:
                synced.append(
                    {
                        "type": "incident",
                        "client_offline_id": client_offline_id,
                        "tracking_id": inc.tracking_id,
                        "already_synced": already_synced,
                    }
                )
        elif item_type == "relief_request":
            req_obj, already_synced, err = create_relief_request_record(payload, user)
            if err:
                errors.append({"client_offline_id": client_offline_id, "error": err[0]})
            else:
                synced.append(
                    {
                        "type": "relief_request",
                        "client_offline_id": client_offline_id,
                        "tracking_id": req_obj.tracking_id,
                        "already_synced": already_synced,
                    }
                )
        else:
            errors.append({"client_offline_id": client_offline_id, "error": "Unsupported queue item type"})

    db.session.commit()
    return jsonify({"synced": synced, "errors": errors}), 200
