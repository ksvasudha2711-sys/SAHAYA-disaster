import os
import sys
import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app import create_app
from config import Config
from models import db
from seed import seed_demo_data


class TestConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    SQLALCHEMY_ENGINE_OPTIONS = {}
    SECRET_KEY = "test-secret-key"


@pytest.fixture()
def client():
    app = create_app(TestConfig)
    with app.app_context():
        db.create_all()
        seed_demo_data()
    with app.test_client() as test_client:
        yield test_client


def login_as(client, email, password="Password@123"):
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.get_json()["token"]


def test_health_and_public_overview(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.get_json()["status"] == "ok"

    ov = client.get("/api/public/overview")
    assert ov.status_code == 200
    data = ov.get_json()
    assert data["total_incidents"] >= 5
    assert data["open_camps"] >= 4


def test_register_login_and_rbac(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Test Volunteer",
            "email": "newvol@test.org",
            "password": "Password@123",
            "role": "volunteer",
            "skills": ["First Aid", "Swimming"],
        },
    )
    assert reg.status_code == 201
    token = reg.get_json()["token"]

    # Volunteer cannot access admin users endpoint
    res = client.get("/api/admin/users", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 403

    # Cannot self-register as admin
    bad_reg = client.post(
        "/api/auth/register",
        json={"name": "Fake Admin", "email": "fake@test.org", "password": "Password@123", "role": "admin"},
    )
    assert bad_reg.status_code == 400


def test_incident_ai_verification_and_offline_dedupe(client):
    offline_uuid = "offline-test-uuid-001"
    payload = {
        "client_offline_id": offline_uuid,
        "title": "River bank overflow trapping families",
        "description": "Heavy flood water rising fast in residential lane. Elderly people are trapped on roof needing rescue boat and drinking water.",
        "category": "flood",
        "location_name": "Kengeri Outer Ring, Bengaluru",
        "latitude": 12.9121,
        "longitude": 77.4820,
        "people_affected": 18,
        "needs": ["rescue", "water"],
        "reporter_name": "Ramesh B",
        "reporter_phone": "9845099887",
    }

    r1 = client.post("/api/incidents", json=payload)
    assert r1.status_code == 201
    inc = r1.get_json()["incident"]
    assert inc["ai_predicted_category"] == "flood"
    assert inc["ai_predicted_priority"] in ("critical", "high")
    assert inc["human_verified"] is False
    assert inc["human_verification_required"] is True

    # Duplicate offline sync check
    r2 = client.post("/api/incidents", json=payload)
    assert r2.status_code == 200
    assert r2.get_json()["already_synced"] is True
    assert r2.get_json()["incident"]["tracking_id"] == inc["tracking_id"]

    # Public tracking masks phone number
    track = client.get(f"/api/incidents/track/{inc['tracking_id']}")
    assert track.status_code == 200
    assert track.get_json()["incident"]["reporter_phone"] == "******9887"

    # Coordinator verifies incident and assigns volunteer
    coord_token = login_as(client, "coordinator@sahaya.org")
    ver = client.put(
        f"/api/incidents/{inc['id']}/verify",
        headers={"Authorization": f"Bearer {coord_token}"},
        json={"action": "verify", "priority": "critical"},
    )
    assert ver.status_code == 200
    assert ver.get_json()["incident"]["human_verified"] is True

    vols = client.get("/api/volunteers", headers={"Authorization": f"Bearer {coord_token}"}).get_json()["volunteers"]
    assign = client.put(
        f"/api/incidents/{inc['id']}/assign",
        headers={"Authorization": f"Bearer {coord_token}"},
        json={"volunteer_id": vols[0]["id"]},
    )
    assert assign.status_code == 200
    assert assign.get_json()["incident"]["status"] == "assigned"


def test_resource_distribution_and_batch_sync(client):
    coord_token = login_as(client, "coordinator@sahaya.org")
    resources = client.get("/api/resources").get_json()["resources"]
    first_res = resources[0]
    before_avail = first_res["available_quantity"]

    dist = client.post(
        "/api/resources/distribute",
        headers={"Authorization": f"Bearer {coord_token}"},
        json={
            "resource_id": first_res["id"],
            "quantity_distributed": 10,
            "recipient_location": "Bellandur Relief Hub",
            "notes": "Dispatched by road unit",
        },
    )
    assert dist.status_code == 201
    assert dist.get_json()["resource"]["available_quantity"] == before_avail - 10

    sync = client.post(
        "/api/sync",
        json={
            "items": [
                {
                    "type": "relief_request",
                    "client_offline_id": "offline-req-001",
                    "payload": {
                        "request_type": "medicines",
                        "quantity_needed": 12,
                        "location_name": "Yelahanka Ward 4",
                        "notes": "Insulin and first aid needed urgently",
                    },
                }
            ]
        },
    )
    assert sync.status_code == 200
    assert len(sync.get_json()["synced"]) == 1
