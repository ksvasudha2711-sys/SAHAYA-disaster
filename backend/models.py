import json
from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


def utcnow():
    return datetime.now(timezone.utc)


def mask_phone(phone):
    if not phone:
        return None
    cleaned = str(phone).strip()
    if len(cleaned) <= 4:
        return "****"
    return "*" * (len(cleaned) - 4) + cleaned[-4:]


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False, index=True)
    phone = db.Column(db.String(30), nullable=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(30), nullable=False, default="citizen", index=True)
    skills = db.Column(db.Text, nullable=True)  # JSON array string
    availability = db.Column(db.String(30), nullable=False, default="available")
    location_name = db.Column(db.String(200), nullable=True)
    latitude = db.Column(db.Float, nullable=True)
    longitude = db.Column(db.Float, nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    def get_skills(self):
        if not self.skills:
            return []
        try:
            data = json.loads(self.skills)
            return data if isinstance(data, list) else []
        except (ValueError, TypeError):
            return [s.strip() for s in self.skills.split(",") if s.strip()]

    def set_skills(self, skills_list):
        if isinstance(skills_list, list):
            self.skills = json.dumps([str(s).strip() for s in skills_list if str(s).strip()])
        elif isinstance(skills_list, str):
            items = [s.strip() for s in skills_list.split(",") if s.strip()]
            self.skills = json.dumps(items)
        else:
            self.skills = json.dumps([])

    def to_dict(self, include_private=False):
        data = {
            "id": self.id,
            "name": self.name,
            "email": self.email if include_private else None,
            "phone": self.phone if include_private else mask_phone(self.phone),
            "role": self.role,
            "skills": self.get_skills(),
            "availability": self.availability,
            "location_name": self.location_name,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if not include_private:
            data.pop("email", None)
        return data


class Incident(db.Model):
    __tablename__ = "incidents"

    id = db.Column(db.Integer, primary_key=True)
    tracking_id = db.Column(db.String(40), unique=True, nullable=False, index=True)
    client_offline_id = db.Column(db.String(80), unique=True, nullable=True, index=True)
    reporter_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    reporter_name = db.Column(db.String(120), nullable=False)
    reporter_phone = db.Column(db.String(30), nullable=True)

    category = db.Column(db.String(40), nullable=False, index=True)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text, nullable=False)
    location_name = db.Column(db.String(200), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    people_affected = db.Column(db.Integer, nullable=False, default=1)
    needs = db.Column(db.Text, nullable=True)  # JSON array string

    status = db.Column(db.String(30), nullable=False, default="reported", index=True)
    priority = db.Column(db.String(20), nullable=False, default="medium", index=True)

    # AI recommendation fields (advisory until human verification)
    ai_predicted_category = db.Column(db.String(40), nullable=True)
    ai_predicted_priority = db.Column(db.String(20), nullable=True)
    ai_confidence = db.Column(db.Float, nullable=True)
    ai_summary = db.Column(db.Text, nullable=True)
    ai_recommended_resources = db.Column(db.Text, nullable=True)  # JSON string
    ai_duplicate_of = db.Column(db.String(40), nullable=True)
    ai_duplicate_score = db.Column(db.Float, nullable=True)

    human_verified = db.Column(db.Boolean, nullable=False, default=False, index=True)
    verified_by_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    assigned_volunteer_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    resolution_notes = db.Column(db.Text, nullable=True)

    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    reporter = db.relationship("User", foreign_keys=[reporter_id], lazy="joined")
    verified_by = db.relationship("User", foreign_keys=[verified_by_id], lazy="joined")
    assigned_volunteer = db.relationship("User", foreign_keys=[assigned_volunteer_id], lazy="joined")

    def get_needs(self):
        if not self.needs:
            return []
        try:
            val = json.loads(self.needs)
            return val if isinstance(val, list) else []
        except (ValueError, TypeError):
            return []

    def get_ai_resources(self):
        if not self.ai_recommended_resources:
            return []
        try:
            val = json.loads(self.ai_recommended_resources)
            return val if isinstance(val, list) else []
        except (ValueError, TypeError):
            return []

    def to_dict(self, include_private=False):
        return {
            "id": self.id,
            "tracking_id": self.tracking_id,
            "client_offline_id": self.client_offline_id,
            "reporter_id": self.reporter_id,
            "reporter_name": self.reporter_name if include_private else f"{self.reporter_name[:2]}***",
            "reporter_phone": self.reporter_phone if include_private else mask_phone(self.reporter_phone),
            "category": self.category,
            "title": self.title,
            "description": self.description,
            "location_name": self.location_name,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "people_affected": self.people_affected,
            "needs": self.get_needs(),
            "status": self.status,
            "priority": self.priority,
            "ai_predicted_category": self.ai_predicted_category,
            "ai_predicted_priority": self.ai_predicted_priority,
            "ai_confidence": self.ai_confidence,
            "ai_summary": self.ai_summary,
            "ai_recommended_resources": self.get_ai_resources(),
            "ai_duplicate_of": self.ai_duplicate_of,
            "ai_duplicate_score": self.ai_duplicate_score,
            "human_verified": self.human_verified,
            "human_verification_required": not self.human_verified,
            "verified_by": self.verified_by.name if self.verified_by else None,
            "assigned_volunteer_id": self.assigned_volunteer_id,
            "assigned_volunteer_name": self.assigned_volunteer.name if self.assigned_volunteer else None,
            "resolution_notes": self.resolution_notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ReliefRequest(db.Model):
    __tablename__ = "relief_requests"

    id = db.Column(db.Integer, primary_key=True)
    tracking_id = db.Column(db.String(40), unique=True, nullable=False, index=True)
    client_offline_id = db.Column(db.String(80), unique=True, nullable=True, index=True)
    incident_id = db.Column(db.Integer, db.ForeignKey("incidents.id"), nullable=True)
    requester_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    requester_name = db.Column(db.String(120), nullable=False)
    requester_phone = db.Column(db.String(30), nullable=True)

    request_type = db.Column(db.String(40), nullable=False, index=True)
    quantity_needed = db.Column(db.Integer, nullable=False, default=1)
    urgency = db.Column(db.String(20), nullable=False, default="high", index=True)
    location_name = db.Column(db.String(200), nullable=False)
    latitude = db.Column(db.Float, nullable=True)
    longitude = db.Column(db.Float, nullable=True)
    notes = db.Column(db.Text, nullable=True)

    status = db.Column(db.String(30), nullable=False, default="pending", index=True)
    human_verified = db.Column(db.Boolean, nullable=False, default=False)
    assigned_volunteer_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    ai_recommended_priority = db.Column(db.String(20), nullable=True)

    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    assigned_volunteer = db.relationship("User", foreign_keys=[assigned_volunteer_id], lazy="joined")

    def to_dict(self, include_private=False):
        return {
            "id": self.id,
            "tracking_id": self.tracking_id,
            "client_offline_id": self.client_offline_id,
            "incident_id": self.incident_id,
            "requester_id": self.requester_id,
            "requester_name": self.requester_name if include_private else f"{self.requester_name[:2]}***",
            "requester_phone": self.requester_phone if include_private else mask_phone(self.requester_phone),
            "request_type": self.request_type,
            "quantity_needed": self.quantity_needed,
            "urgency": self.urgency,
            "location_name": self.location_name,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "notes": self.notes,
            "status": self.status,
            "human_verified": self.human_verified,
            "assigned_volunteer_id": self.assigned_volunteer_id,
            "assigned_volunteer_name": self.assigned_volunteer.name if self.assigned_volunteer else None,
            "ai_recommended_priority": self.ai_recommended_priority,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ResourceInventory(db.Model):
    __tablename__ = "resource_inventory"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(150), nullable=False)
    category = db.Column(db.String(50), nullable=False, index=True)
    unit = db.Column(db.String(40), nullable=False, default="units")
    available_quantity = db.Column(db.Integer, nullable=False, default=0)
    distributed_quantity = db.Column(db.Integer, nullable=False, default=0)
    hub_location = db.Column(db.String(200), nullable=False)
    latitude = db.Column(db.Float, nullable=True)
    longitude = db.Column(db.Float, nullable=True)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "category": self.category,
            "unit": self.unit,
            "available_quantity": self.available_quantity,
            "distributed_quantity": self.distributed_quantity,
            "hub_location": self.hub_location,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class ReliefDistribution(db.Model):
    __tablename__ = "relief_distributions"

    id = db.Column(db.Integer, primary_key=True)
    resource_id = db.Column(db.Integer, db.ForeignKey("resource_inventory.id"), nullable=False)
    incident_id = db.Column(db.Integer, db.ForeignKey("incidents.id"), nullable=True)
    request_id = db.Column(db.Integer, db.ForeignKey("relief_requests.id"), nullable=True)
    volunteer_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    recorded_by_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    quantity_distributed = db.Column(db.Integer, nullable=False)
    recipient_location = db.Column(db.String(200), nullable=False)
    notes = db.Column(db.Text, nullable=True)
    delivered_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    resource = db.relationship("ResourceInventory", lazy="joined")
    volunteer = db.relationship("User", foreign_keys=[volunteer_id], lazy="joined")

    def to_dict(self):
        return {
            "id": self.id,
            "resource_id": self.resource_id,
            "resource_name": self.resource.name if self.resource else None,
            "resource_unit": self.resource.unit if self.resource else None,
            "incident_id": self.incident_id,
            "request_id": self.request_id,
            "volunteer_id": self.volunteer_id,
            "volunteer_name": self.volunteer.name if self.volunteer else None,
            "recorded_by_id": self.recorded_by_id,
            "quantity_distributed": self.quantity_distributed,
            "recipient_location": self.recipient_location,
            "notes": self.notes,
            "delivered_at": self.delivered_at.isoformat() if self.delivered_at else None,
        }


class ShelterCamp(db.Model):
    __tablename__ = "shelter_camps"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(150), nullable=False)
    camp_type = db.Column(db.String(40), nullable=False, default="relief_camp")
    location_name = db.Column(db.String(200), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    capacity = db.Column(db.Integer, nullable=False, default=100)
    occupied = db.Column(db.Integer, nullable=False, default=0)
    contact_phone = db.Column(db.String(30), nullable=True)
    facilities = db.Column(db.Text, nullable=True)
    is_verified = db.Column(db.Boolean, nullable=False, default=True)
    status = db.Column(db.String(30), nullable=False, default="open")
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "camp_type": self.camp_type,
            "location_name": self.location_name,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "capacity": self.capacity,
            "occupied": self.occupied,
            "contact_phone": self.contact_phone,
            "facilities": self.facilities,
            "is_verified": self.is_verified,
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class OfficialAlert(db.Model):
    __tablename__ = "official_alerts"

    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(200), nullable=False)
    title_kn = db.Column(db.String(200), nullable=True)
    message = db.Column(db.Text, nullable=False)
    message_kn = db.Column(db.Text, nullable=True)
    severity = db.Column(db.String(30), nullable=False, default="warning")
    disaster_type = db.Column(db.String(40), nullable=False, default="general")
    region = db.Column(db.String(120), nullable=False)
    safety_instructions = db.Column(db.Text, nullable=True)
    safety_instructions_kn = db.Column(db.Text, nullable=True)
    issued_by_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    issued_by = db.relationship("User", lazy="joined")

    def to_dict(self):
        return {
            "id": self.id,
            "title": self.title,
            "title_kn": self.title_kn,
            "message": self.message,
            "message_kn": self.message_kn,
            "severity": self.severity,
            "disaster_type": self.disaster_type,
            "region": self.region,
            "safety_instructions": self.safety_instructions,
            "safety_instructions_kn": self.safety_instructions_kn,
            "issued_by": self.issued_by.name if self.issued_by else "State Disaster Authority",
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class AuditLog(db.Model):
    __tablename__ = "audit_logs"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, nullable=True)
    user_email = db.Column(db.String(150), nullable=True)
    action = db.Column(db.String(80), nullable=False, index=True)
    entity_type = db.Column(db.String(50), nullable=False)
    entity_id = db.Column(db.String(60), nullable=True)
    details = db.Column(db.Text, nullable=True)
    ip_address = db.Column(db.String(64), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "user_email": self.user_email,
            "action": self.action,
            "entity_type": self.entity_type,
            "entity_id": self.entity_id,
            "details": self.details,
            "ip_address": self.ip_address,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
