import uuid
from flask import Blueprint, g, jsonify, request
from ai_engine import recommend_priority
from models import (
    Incident,
    OfficialAlert,
    ReliefDistribution,
    ReliefRequest,
    ResourceInventory,
    ShelterCamp,
    User,
    db,
)
from security import (
    VALID_PRIORITIES,
    VALID_REQUEST_TYPES,
    auth_required,
    get_optional_user,
    log_audit,
    role_required,
    sanitize_text,
    validate_coordinates,
)

relief_bp = Blueprint("relief", __name__, url_prefix="/api")


def generate_req_id():
    return f"REQ-2026-{uuid.uuid4().hex[:6].upper()}"


def can_view_request_private(user, req):
    if not user:
        return False
    if user.role in ("admin", "coordinator"):
        return True
    if req.requester_id == user.id or req.assigned_volunteer_id == user.id:
        return True
    return False


def create_relief_request_record(data, actor):
    client_offline_id = sanitize_text(data.get("client_offline_id"), 80) or None
    if client_offline_id:
        existing = ReliefRequest.query.filter_by(client_offline_id=client_offline_id).first()
        if existing:
            return existing, True, None

    request_type = sanitize_text(data.get("request_type") or "food", 40).lower()
    location_name = sanitize_text(data.get("location_name"), 200)
    notes = sanitize_text(data.get("notes"), 1000)
    requester_name = sanitize_text(
        data.get("requester_name") or (actor.name if actor else "Citizen"), 120
    )
    requester_phone = sanitize_text(
        data.get("requester_phone") or (actor.phone if actor else ""), 30
    )

    if request_type not in VALID_REQUEST_TYPES:
        return None, False, (f"Request type must be one of: {', '.join(sorted(VALID_REQUEST_TYPES))}", 400)
    if not location_name:
        return None, False, ("Location name is required", 400)

    try:
        quantity_needed = max(1, min(10000, int(data.get("quantity_needed") or 1)))
    except (TypeError, ValueError):
        quantity_needed = 1

    lat, lng = validate_coordinates(data.get("latitude"), data.get("longitude"))
    urgency_in = sanitize_text(data.get("urgency") or "", 20).lower()

    ai_prio = recommend_priority(notes or request_type, "general", quantity_needed, [request_type])
    urgency = urgency_in if urgency_in in VALID_PRIORITIES else ai_prio["recommended_priority"]

    req_obj = ReliefRequest(
        tracking_id=generate_req_id(),
        client_offline_id=client_offline_id,
        incident_id=data.get("incident_id"),
        requester_id=actor.id if actor else None,
        requester_name=requester_name,
        requester_phone=requester_phone or None,
        request_type=request_type,
        quantity_needed=quantity_needed,
        urgency=urgency,
        location_name=location_name,
        latitude=lat,
        longitude=lng,
        notes=notes or None,
        status="pending",
        human_verified=False,
        ai_recommended_priority=ai_prio["recommended_priority"],
    )
    db.session.add(req_obj)
    db.session.flush()
    log_audit(
        "RELIEF_REQUEST_CREATED",
        "relief_request",
        req_obj.tracking_id,
        f"Type={request_type}, qty={quantity_needed}, urgency={urgency}",
        user=actor,
    )
    return req_obj, False, None


# --- Relief Requests ---
@relief_bp.get("/requests")
def list_requests():
    user = get_optional_user()
    query = ReliefRequest.query
    status = request.args.get("status")
    req_type = request.args.get("request_type")
    mine = request.args.get("mine")

    if status:
        query = query.filter_by(status=status)
    if req_type in VALID_REQUEST_TYPES:
        query = query.filter_by(request_type=req_type)
    if mine == "true" and user:
        query = query.filter_by(requester_id=user.id)

    items = query.order_by(ReliefRequest.created_at.desc()).all()
    return jsonify(
        {"requests": [r.to_dict(include_private=can_view_request_private(user, r)) for r in items]}
    ), 200


@relief_bp.post("/requests")
def create_request():
    user = get_optional_user()
    data = request.get_json(silent=True) or {}
    req_obj, already_synced, error = create_relief_request_record(data, user)
    if error:
        return jsonify({"error": error[0]}), error[1]
    db.session.commit()
    return jsonify(
        {"request": req_obj.to_dict(include_private=True), "already_synced": already_synced}
    ), 200 if already_synced else 201


@relief_bp.get("/requests/track/<tracking_id>")
def track_request(tracking_id):
    user = get_optional_user()
    clean_id = sanitize_text(tracking_id, 40).upper()
    req_obj = ReliefRequest.query.filter_by(tracking_id=clean_id).first()
    if not req_obj:
        return jsonify({"error": f"No relief request found with tracking ID {clean_id}"}), 404
    return jsonify({"request": req_obj.to_dict(include_private=can_view_request_private(user, req_obj))}), 200


@relief_bp.put("/requests/<int:req_id>")
@auth_required
def update_request(req_id):
    req_obj = db.session.get(ReliefRequest, req_id)
    if not req_obj:
        return jsonify({"error": "Relief request not found"}), 404

    user = g.current_user
    is_assigned = user.role == "volunteer" and req_obj.assigned_volunteer_id == user.id
    if user.role not in ("coordinator", "admin") and not is_assigned:
        return jsonify({"error": "Forbidden"}), 403

    data = request.get_json(silent=True) or {}
    if user.role in ("coordinator", "admin"):
        if "human_verified" in data:
            req_obj.human_verified = bool(data["human_verified"])
            if req_obj.human_verified and req_obj.status == "pending":
                req_obj.status = "approved"
        if "urgency" in data and data["urgency"] in VALID_PRIORITIES:
            req_obj.urgency = data["urgency"]
        if "assigned_volunteer_id" in data:
            vol_id = data["assigned_volunteer_id"]
            if vol_id:
                vol = db.session.get(User, vol_id)
                if not vol or vol.role != "volunteer":
                    return jsonify({"error": "Invalid volunteer"}), 400
                req_obj.assigned_volunteer_id = vol.id
                if req_obj.status in ("pending", "approved"):
                    req_obj.status = "assigned"
            else:
                req_obj.assigned_volunteer_id = None

    if "status" in data:
        new_status = sanitize_text(data["status"], 30).lower()
        allowed = {"pending", "approved", "assigned", "in_transit", "delivered", "cancelled"}
        if new_status not in allowed:
            return jsonify({"error": "Invalid status"}), 400
        req_obj.status = new_status

    log_audit("RELIEF_REQUEST_UPDATED", "relief_request", req_obj.tracking_id, f"Status={req_obj.status}")
    db.session.commit()
    return jsonify({"request": req_obj.to_dict(include_private=True)}), 200


# --- Volunteers & Tasks ---
@relief_bp.get("/volunteers")
@role_required("coordinator", "admin")
def list_volunteers():
    vols = User.query.filter_by(role="volunteer", is_active=True).order_by(User.name.asc()).all()
    return jsonify({"volunteers": [v.to_dict(include_private=True) for v in vols]}), 200


@relief_bp.get("/volunteers/tasks")
@role_required("volunteer", "coordinator", "admin")
def volunteer_tasks():
    user = g.current_user
    # Verified open incidents eligible to accept or already assigned to this volunteer
    incidents = Incident.query.filter(
        Incident.human_verified.is_(True),
        Incident.status.in_(["verified", "assigned", "in_progress", "resolved"]),
    ).order_by(Incident.created_at.desc()).all()

    requests_q = ReliefRequest.query.filter(
        ReliefRequest.status.in_(["approved", "assigned", "in_transit", "delivered"])
    ).order_by(ReliefRequest.created_at.desc()).all()

    if user.role == "volunteer":
        eligible_incidents = [
            i.to_dict(include_private=True)
            for i in incidents
            if i.assigned_volunteer_id is None or i.assigned_volunteer_id == user.id
        ]
        eligible_requests = [
            r.to_dict(include_private=True)
            for r in requests_q
            if r.assigned_volunteer_id is None or r.assigned_volunteer_id == user.id
        ]
    else:
        eligible_incidents = [i.to_dict(include_private=True) for i in incidents]
        eligible_requests = [r.to_dict(include_private=True) for r in requests_q]

    return jsonify({"incident_tasks": eligible_incidents, "relief_tasks": eligible_requests}), 200


@relief_bp.post("/volunteers/tasks/incident/<int:incident_id>/accept")
@role_required("volunteer")
def accept_incident_task(incident_id):
    incident = db.session.get(Incident, incident_id)
    if not incident or not incident.human_verified:
        return jsonify({"error": "Verified incident task not found"}), 404
    if incident.assigned_volunteer_id and incident.assigned_volunteer_id != g.current_user.id:
        return jsonify({"error": "Task already accepted by another volunteer"}), 409

    incident.assigned_volunteer_id = g.current_user.id
    if incident.status == "verified":
        incident.status = "assigned"
    log_audit("VOLUNTEER_ACCEPTED_INCIDENT", "incident", incident.tracking_id, f"Volunteer {g.current_user.name}")
    db.session.commit()
    return jsonify({"incident": incident.to_dict(include_private=True)}), 200


@relief_bp.post("/volunteers/tasks/request/<int:req_id>/accept")
@role_required("volunteer")
def accept_relief_task(req_id):
    req_obj = db.session.get(ReliefRequest, req_id)
    if not req_obj or req_obj.status not in ("approved", "pending"):
        return jsonify({"error": "Eligible relief task not found"}), 404
    if req_obj.assigned_volunteer_id and req_obj.assigned_volunteer_id != g.current_user.id:
        return jsonify({"error": "Relief task already accepted by another volunteer"}), 409

    req_obj.assigned_volunteer_id = g.current_user.id
    req_obj.human_verified = True
    req_obj.status = "assigned"
    log_audit("VOLUNTEER_ACCEPTED_REQUEST", "relief_request", req_obj.tracking_id, f"Volunteer {g.current_user.name}")
    db.session.commit()
    return jsonify({"request": req_obj.to_dict(include_private=True)}), 200


# --- Resource Inventory & Distribution ---
@relief_bp.get("/resources")
def list_resources():
    items = ResourceInventory.query.order_by(ResourceInventory.category.asc(), ResourceInventory.name.asc()).all()
    distributions = ReliefDistribution.query.order_by(ReliefDistribution.delivered_at.desc()).limit(50).all()
    return jsonify(
        {
            "resources": [r.to_dict() for r in items],
            "distributions": [d.to_dict() for d in distributions],
        }
    ), 200


@relief_bp.post("/resources")
@role_required("admin", "coordinator")
def create_resource():
    data = request.get_json(silent=True) or {}
    name = sanitize_text(data.get("name"), 150)
    category = sanitize_text(data.get("category"), 50).lower()
    unit = sanitize_text(data.get("unit") or "units", 40)
    hub_location = sanitize_text(data.get("hub_location"), 200)
    if not name or not category or not hub_location:
        return jsonify({"error": "Name, category, and hub location are required"}), 400

    try:
        qty = max(0, int(data.get("available_quantity") or 0))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid available quantity"}), 400

    lat, lng = validate_coordinates(data.get("latitude"), data.get("longitude"))
    item = ResourceInventory(
        name=name,
        category=category,
        unit=unit,
        available_quantity=qty,
        distributed_quantity=0,
        hub_location=hub_location,
        latitude=lat,
        longitude=lng,
    )
    db.session.add(item)
    db.session.flush()
    log_audit("RESOURCE_ADDED", "resource", item.id, f"{name} ({qty} {unit})")
    db.session.commit()
    return jsonify({"resource": item.to_dict()}), 201


@relief_bp.put("/resources/<int:resource_id>")
@role_required("admin", "coordinator")
def update_resource(resource_id):
    item = db.session.get(ResourceInventory, resource_id)
    if not item:
        return jsonify({"error": "Resource item not found"}), 404
    data = request.get_json(silent=True) or {}
    if "name" in data:
        item.name = sanitize_text(data["name"], 150) or item.name
    if "category" in data:
        item.category = sanitize_text(data["category"], 50).lower() or item.category
    if "unit" in data:
        item.unit = sanitize_text(data["unit"], 40) or item.unit
    if "hub_location" in data:
        item.hub_location = sanitize_text(data["hub_location"], 200) or item.hub_location
    if "available_quantity" in data:
        try:
            item.available_quantity = max(0, int(data["available_quantity"]))
        except (TypeError, ValueError):
            return jsonify({"error": "Invalid available_quantity"}), 400

    log_audit("RESOURCE_UPDATED", "resource", item.id, f"{item.name} -> {item.available_quantity} {item.unit}")
    db.session.commit()
    return jsonify({"resource": item.to_dict()}), 200


@relief_bp.delete("/resources/<int:resource_id>")
@role_required("admin")
def delete_resource(resource_id):
    item = db.session.get(ResourceInventory, resource_id)
    if not item:
        return jsonify({"error": "Resource item not found"}), 404
    name = item.name
    ReliefDistribution.query.filter_by(resource_id=item.id).delete()
    db.session.delete(item)
    log_audit("RESOURCE_DELETED", "resource", resource_id, f"Deleted {name}")
    db.session.commit()
    return jsonify({"message": f"Resource {name} deleted"}), 200


@relief_bp.post("/resources/distribute")
@role_required("volunteer", "coordinator", "admin")
def distribute_resource():
    data = request.get_json(silent=True) or {}
    resource_id = data.get("resource_id")
    item = db.session.get(ResourceInventory, resource_id) if resource_id else None
    if not item:
        return jsonify({"error": "Valid resource_id is required"}), 404

    try:
        qty = int(data.get("quantity_distributed") or 0)
    except (TypeError, ValueError):
        qty = 0

    if qty <= 0:
        return jsonify({"error": "Quantity distributed must be greater than 0"}), 400
    if qty > item.available_quantity:
        return jsonify({"error": f"Insufficient stock. Available: {item.available_quantity} {item.unit}"}), 400

    recipient_location = sanitize_text(data.get("recipient_location"), 200)
    if not recipient_location:
        return jsonify({"error": "Recipient location is required"}), 400

    item.available_quantity -= qty
    item.distributed_quantity += qty

    req_id = data.get("request_id")
    if req_id:
        req_obj = db.session.get(ReliefRequest, req_id)
        if req_obj:
            req_obj.status = "delivered"

    dist = ReliefDistribution(
        resource_id=item.id,
        incident_id=data.get("incident_id"),
        request_id=req_id,
        volunteer_id=data.get("volunteer_id") or (g.current_user.id if g.current_user.role == "volunteer" else None),
        recorded_by_id=g.current_user.id,
        quantity_distributed=qty,
        recipient_location=recipient_location,
        notes=sanitize_text(data.get("notes"), 500) or None,
    )
    db.session.add(dist)
    log_audit(
        "RELIEF_DISTRIBUTED",
        "resource",
        item.id,
        f"Distributed {qty} {item.unit} of {item.name} to {recipient_location}",
    )
    db.session.commit()
    return jsonify({"distribution": dist.to_dict(), "resource": item.to_dict()}), 201


# --- Shelter Camps ---
@relief_bp.get("/camps")
def list_camps():
    camps = ShelterCamp.query.order_by(ShelterCamp.name.asc()).all()
    return jsonify({"camps": [c.to_dict() for c in camps]}), 200


@relief_bp.post("/camps")
@role_required("admin", "coordinator")
def create_camp():
    data = request.get_json(silent=True) or {}
    name = sanitize_text(data.get("name"), 150)
    location_name = sanitize_text(data.get("location_name"), 200)
    lat, lng = validate_coordinates(data.get("latitude"), data.get("longitude"))
    if not name or not location_name or lat is None or lng is None:
        return jsonify({"error": "Name, location, and valid coordinates are required"}), 400

    camp = ShelterCamp(
        name=name,
        camp_type=sanitize_text(data.get("camp_type") or "relief_camp", 40),
        location_name=location_name,
        latitude=lat,
        longitude=lng,
        capacity=max(1, int(data.get("capacity") or 100)),
        occupied=max(0, int(data.get("occupied") or 0)),
        contact_phone=sanitize_text(data.get("contact_phone"), 30) or None,
        facilities=sanitize_text(data.get("facilities"), 500) or None,
        is_verified=True,
        status=sanitize_text(data.get("status") or "open", 30),
    )
    db.session.add(camp)
    db.session.flush()
    log_audit("CAMP_CREATED", "camp", camp.id, f"{name} at {location_name}")
    db.session.commit()
    return jsonify({"camp": camp.to_dict()}), 201


@relief_bp.put("/camps/<int:camp_id>")
@role_required("admin", "coordinator")
def update_camp(camp_id):
    camp = db.session.get(ShelterCamp, camp_id)
    if not camp:
        return jsonify({"error": "Camp not found"}), 404
    data = request.get_json(silent=True) or {}
    if "occupied" in data:
        camp.occupied = max(0, int(data["occupied"]))
    if "capacity" in data:
        camp.capacity = max(1, int(data["capacity"]))
    if "status" in data:
        camp.status = sanitize_text(data["status"], 30)
    if "is_verified" in data:
        camp.is_verified = bool(data["is_verified"])
    log_audit("CAMP_UPDATED", "camp", camp.id, f"{camp.name} occupied={camp.occupied}/{camp.capacity}")
    db.session.commit()
    return jsonify({"camp": camp.to_dict()}), 200


# --- Official Alerts ---
@relief_bp.get("/alerts")
def list_alerts():
    only_active = request.args.get("active", "true") == "true"
    query = OfficialAlert.query
    if only_active:
        query = query.filter_by(is_active=True)
    alerts = query.order_by(OfficialAlert.created_at.desc()).all()
    return jsonify({"alerts": [a.to_dict() for a in alerts]}), 200


@relief_bp.post("/alerts")
@role_required("admin", "coordinator")
def create_alert():
    data = request.get_json(silent=True) or {}
    title = sanitize_text(data.get("title"), 200)
    message = sanitize_text(data.get("message"), 1500)
    region = sanitize_text(data.get("region"), 120)
    if not title or not message or not region:
        return jsonify({"error": "Title, message, and region are required"}), 400

    alert = OfficialAlert(
        title=title,
        title_kn=sanitize_text(data.get("title_kn"), 200) or None,
        message=message,
        message_kn=sanitize_text(data.get("message_kn"), 1500) or None,
        severity=sanitize_text(data.get("severity") or "warning", 30).lower(),
        disaster_type=sanitize_text(data.get("disaster_type") or "general", 40).lower(),
        region=region,
        safety_instructions=sanitize_text(data.get("safety_instructions"), 1500) or None,
        safety_instructions_kn=sanitize_text(data.get("safety_instructions_kn"), 1500) or None,
        issued_by_id=g.current_user.id,
        is_active=True,
    )
    db.session.add(alert)
    db.session.flush()
    log_audit("OFFICIAL_ALERT_ISSUED", "alert", alert.id, f"{alert.severity.upper()}: {title}")
    db.session.commit()
    return jsonify({"alert": alert.to_dict()}), 201


@relief_bp.put("/alerts/<int:alert_id>/toggle")
@role_required("admin", "coordinator")
def toggle_alert(alert_id):
    alert = db.session.get(OfficialAlert, alert_id)
    if not alert:
        return jsonify({"error": "Alert not found"}), 404
    alert.is_active = not alert.is_active
    log_audit("OFFICIAL_ALERT_TOGGLED", "alert", alert.id, f"Active={alert.is_active}")
    db.session.commit()
    return jsonify({"alert": alert.to_dict()}), 200
