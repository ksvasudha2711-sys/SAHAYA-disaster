import json
from ai_engine import analyze_incident_payload
from models import (
    AuditLog,
    Incident,
    OfficialAlert,
    ReliefDistribution,
    ReliefRequest,
    ResourceInventory,
    ShelterCamp,
    User,
    db,
)
from security import hash_password


def seed_demo_data():
    """Populate clearly labeled sample demonstration data if database is empty."""
    if User.query.first() is not None:
        return

    # 1. Sample Users (all passwords: Password@123 for demo convenience)
    admin = User(
        name="Dr. Kavitha Rao (Demo Admin)",
        email="admin@sahaya.org",
        phone="+91-98450-10001",
        password_hash=hash_password("Password@123"),
        role="admin",
        availability="available",
        location_name="Bengaluru State EOC",
        latitude=12.9716,
        longitude=77.5946,
    )
    admin.set_skills(["Incident Command", "Resource Allocation"])

    coordinator = User(
        name="Raghavendra Gowda (Demo Coordinator)",
        email="coordinator@sahaya.org",
        phone="+91-98450-10002",
        password_hash=hash_password("Password@123"),
        role="coordinator",
        availability="available",
        location_name="District Control Room, Bengaluru",
        latitude=12.9780,
        longitude=77.5900,
    )
    coordinator.set_skills(["Triage", "Dispatch", "Verification"])

    vol1 = User(
        name="Arjun Shetty (Demo Volunteer)",
        email="volunteer@sahaya.org",
        phone="+91-98450-10003",
        password_hash=hash_password("Password@123"),
        role="volunteer",
        availability="available",
        location_name="Koramangala Response Unit",
        latitude=12.9352,
        longitude=77.6245,
    )
    vol1.set_skills(["Water Rescue", "First Aid", "Boat Operation"])

    vol2 = User(
        name="Meenakshi Nair (Demo Volunteer)",
        email="meenakshi.vol@sahaya.org",
        phone="+91-98450-10004",
        password_hash=hash_password("Password@123"),
        role="volunteer",
        availability="available",
        location_name="Jayanagar Medical Team",
        latitude=12.9250,
        longitude=77.5938,
    )
    vol2.set_skills(["Paramedic", "Triage", "Relief Distribution"])

    citizen = User(
        name="Suresh Kumar (Demo Citizen)",
        email="citizen@sahaya.org",
        phone="+91-98450-10005",
        password_hash=hash_password("Password@123"),
        role="citizen",
        availability="available",
        location_name="Bellandur Ward, Bengaluru",
        latitude=12.9279,
        longitude=77.6762,
    )

    db.session.add_all([admin, coordinator, vol1, vol2, citizen])
    db.session.flush()

    # 2. Sample Relief Resource Inventory
    resources = [
        ResourceInventory(
            name="Emergency Dry Ration Kits",
            category="food",
            unit="kits",
            available_quantity=450,
            distributed_quantity=120,
            hub_location="Central Relief Depot, Bengaluru",
            latitude=12.9716,
            longitude=77.5946,
        ),
        ResourceInventory(
            name="Potable Drinking Water (20L Cans)",
            category="water",
            unit="cans",
            available_quantity=620,
            distributed_quantity=180,
            hub_location="Central Relief Depot, Bengaluru",
            latitude=12.9716,
            longitude=77.5946,
        ),
        ResourceInventory(
            name="Trauma & First-Aid Medical Packs",
            category="medicine",
            unit="packs",
            available_quantity=180,
            distributed_quantity=45,
            hub_location="Victoria Medical Hub",
            latitude=12.9634,
            longitude=77.5738,
        ),
        ResourceInventory(
            name="Thermal Relief Blankets",
            category="blankets",
            unit="pieces",
            available_quantity=500,
            distributed_quantity=95,
            hub_location="South Zone Warehouse",
            latitude=12.9250,
            longitude=77.5938,
        ),
        ResourceInventory(
            name="Family Emergency Shelter Tarps",
            category="shelter_kit",
            unit="kits",
            available_quantity=140,
            distributed_quantity=30,
            hub_location="North Zone Hub, Hebbal",
            latitude=13.0358,
            longitude=77.5970,
        ),
        ResourceInventory(
            name="Inflatable Rescue Boats & Life Jackets",
            category="rescue_gear",
            unit="sets",
            available_quantity=24,
            distributed_quantity=6,
            hub_location="SDRF Command Station",
            latitude=12.9850,
            longitude=77.6050,
        ),
    ]
    db.session.add_all(resources)
    db.session.flush()

    # 3. Verified Relief Camps & Shelters
    camps = [
        ShelterCamp(
            name="[DEMO] Koramangala Indoor Stadium Relief Camp",
            camp_type="relief_camp",
            location_name="Koramangala 3rd Block, Bengaluru",
            latitude=12.9345,
            longitude=77.6210,
            capacity=350,
            occupied=142,
            contact_phone="080-2553-1100",
            facilities="Clean water, hot meals, medical desk, solar charging",
            is_verified=True,
            status="open",
        ),
        ShelterCamp(
            name="[DEMO] Malleswaram Govt School Shelter",
            camp_type="shelter",
            location_name="Malleswaram 8th Cross, Bengaluru",
            latitude=13.0031,
            longitude=77.5643,
            capacity=200,
            occupied=78,
            contact_phone="080-2334-2200",
            facilities="Bedding, drinking water, women & child safe zone",
            is_verified=True,
            status="open",
        ),
        ShelterCamp(
            name="[DEMO] Kodagu District Relief & Medical Camp",
            camp_type="medical_camp",
            location_name="Madikeri Town Hall, Kodagu",
            latitude=12.4244,
            longitude=75.7382,
            capacity=180,
            occupied=95,
            contact_phone="08272-225-300",
            facilities="24/7 doctors, oxygen cylinders, blankets, hot food",
            is_verified=True,
            status="open",
        ),
        ShelterCamp(
            name="[DEMO] Mangaluru Coastal Cyclone Shelter",
            camp_type="shelter",
            location_name="Panambur Coastal Center, Mangaluru",
            latitude=12.9372,
            longitude=74.8110,
            capacity=400,
            occupied=110,
            contact_phone="0824-240-9911",
            facilities="Backup generator, potable water, first aid",
            is_verified=True,
            status="open",
        ),
    ]
    db.session.add_all(camps)
    db.session.flush()

    # 4. Sample Disaster Incidents (mix of verified, assigned, and awaiting human verification)
    sample_incidents_raw = [
        {
            "tracking_id": "SHY-2026-FL1001",
            "reporter": citizen,
            "category": "flood",
            "title": "[DEMO] Severe Lake Overflow & Basement Flooding in Bellandur",
            "description": "Heavy overnight rain caused Bellandur drain overflow. Water level is waist deep near residential blocks; 25 elderly residents and children are stranded on the ground floor needing boat rescue and drinking water.",
            "location_name": "Bellandur Lake Road, Bengaluru",
            "latitude": 12.9279,
            "longitude": 77.6762,
            "people_affected": 25,
            "needs": ["rescue", "water", "food"],
            "status": "assigned",
            "priority": "critical",
            "human_verified": True,
            "verified_by": coordinator,
            "assigned_volunteer": vol1,
        },
        {
            "tracking_id": "SHY-2026-LS2002",
            "reporter": citizen,
            "category": "landslide",
            "title": "[DEMO] Hillside Mudslide Blocking NH-275 Near Madikeri",
            "description": "Continuous monsoon rainfall triggered a hillside landslide with boulders and mud blocking the main road. 14 travelers stranded near the ghat bend needing shelter and medical first aid.",
            "location_name": "Madikeri Ghat Section, Kodagu",
            "latitude": 12.4310,
            "longitude": 75.7290,
            "people_affected": 14,
            "needs": ["shelter", "medicines", "food"],
            "status": "verified",
            "priority": "high",
            "human_verified": True,
            "verified_by": coordinator,
            "assigned_volunteer": None,
        },
        {
            "tracking_id": "SHY-2026-CY3003",
            "reporter": citizen,
            "category": "cyclone",
            "title": "[DEMO] Coastal High Wind & Power Line Damage in Panambur",
            "description": "Strong cyclonic winds uprooted trees and damaged coastal roofs near Panambur harbour. 40 fishermen families moved to temporary shelters needing food, water, and blankets.",
            "location_name": "Panambur Harbour Ward, Mangaluru",
            "latitude": 12.9420,
            "longitude": 74.8150,
            "people_affected": 40,
            "needs": ["food", "water", "shelter"],
            "status": "in_progress",
            "priority": "high",
            "human_verified": True,
            "verified_by": coordinator,
            "assigned_volunteer": vol2,
        },
        {
            "tracking_id": "SHY-2026-FR4004",
            "reporter": citizen,
            "category": "fire",
            "title": "[DEMO] Industrial Warehouse Short-Circuit Fire in Peenya",
            "description": "Electrical short circuit triggered fire and thick smoke in storage shed. Workers evacuated; 3 people have minor smoke inhalation needing immediate medical packs.",
            "location_name": "Peenya Industrial Area Phase 2, Bengaluru",
            "latitude": 13.0285,
            "longitude": 77.5197,
            "people_affected": 12,
            "needs": ["medicines", "rescue"],
            "status": "reported",
            "priority": "critical",
            "human_verified": False,
            "verified_by": None,
            "assigned_volunteer": None,
        },
        {
            "tracking_id": "SHY-2026-EQ5005",
            "reporter": citizen,
            "category": "earthquake",
            "title": "[DEMO] Mild Tremor & Wall Cracks Reported in Vijayapura",
            "description": "Mild seismic tremor felt for 10 seconds causing wall cracks in old stone houses. Residents gathered in open ground requesting structural inspection and shelter kits.",
            "location_name": "Station Road, Vijayapura",
            "latitude": 16.8302,
            "longitude": 75.7100,
            "people_affected": 18,
            "needs": ["shelter", "water"],
            "status": "reported",
            "priority": "medium",
            "human_verified": False,
            "verified_by": None,
            "assigned_volunteer": None,
        },
    ]

    created_incidents = []
    for raw in sample_incidents_raw:
        ai_res = analyze_incident_payload(raw, created_incidents, resources)
        inc = Incident(
            tracking_id=raw["tracking_id"],
            reporter_id=raw["reporter"].id,
            reporter_name=raw["reporter"].name,
            reporter_phone=raw["reporter"].phone,
            category=raw["category"],
            title=raw["title"],
            description=raw["description"],
            location_name=raw["location_name"],
            latitude=raw["latitude"],
            longitude=raw["longitude"],
            people_affected=raw["people_affected"],
            needs=json.dumps(raw["needs"]),
            status=raw["status"],
            priority=raw["priority"],
            ai_predicted_category=ai_res["predicted_category"],
            ai_predicted_priority=ai_res["recommended_priority"],
            ai_confidence=ai_res["confidence"],
            ai_summary=ai_res["summary"],
            ai_recommended_resources=json.dumps(ai_res["recommended_resources"]),
            human_verified=raw["human_verified"],
            verified_by_id=raw["verified_by"].id if raw["verified_by"] else None,
            assigned_volunteer_id=raw["assigned_volunteer"].id if raw["assigned_volunteer"] else None,
        )
        db.session.add(inc)
        created_incidents.append(inc)

    db.session.flush()

    # 5. Sample Relief Requests
    req1 = ReliefRequest(
        tracking_id="REQ-2026-1001",
        incident_id=created_incidents[0].id,
        requester_id=citizen.id,
        requester_name=citizen.name,
        requester_phone=citizen.phone,
        request_type="water",
        quantity_needed=30,
        urgency="critical",
        location_name="Bellandur Lake Road, Block B",
        latitude=12.9279,
        longitude=77.6762,
        notes="[DEMO] Drinking water cans needed for 25 stranded residents.",
        status="approved",
        human_verified=True,
        ai_recommended_priority="critical",
    )
    req2 = ReliefRequest(
        tracking_id="REQ-2026-1002",
        incident_id=created_incidents[2].id,
        requester_id=citizen.id,
        requester_name=citizen.name,
        requester_phone=citizen.phone,
        request_type="food",
        quantity_needed=40,
        urgency="high",
        location_name="Panambur Relief Camp, Mangaluru",
        latitude=12.9372,
        longitude=74.8110,
        notes="[DEMO] Dry ration kits for displaced coastal families.",
        status="assigned",
        human_verified=True,
        assigned_volunteer_id=vol2.id,
        ai_recommended_priority="high",
    )
    db.session.add_all([req1, req2])
    db.session.flush()

    # 6. Sample Relief Distribution Log
    dist = ReliefDistribution(
        resource_id=resources[0].id,
        incident_id=created_incidents[2].id,
        volunteer_id=vol2.id,
        recorded_by_id=coordinator.id,
        quantity_distributed=25,
        recipient_location="Panambur Relief Camp, Mangaluru",
        notes="[DEMO] Initial ration kit delivery completed by volunteer unit.",
    )
    db.session.add(dist)

    # 7. Sample Official Warnings (English + Kannada)
    alerts = [
        OfficialAlert(
            title="[DEMO] Orange Flood Advisory — Low-Lying Lake Basins",
            title_kn="[ಪ್ರದರ್ಶನ] ಕಿತ್ತಳೆ ಪ್ರವಾಹ ಎಚ್ಚರಿಕೆ — ತಗ್ಗು ಪ್ರದೇಶಗಳು",
            message="Heavy rainfall expected over the next 24 hours. Avoid flooded underpasses and move vehicles and essentials to higher floors.",
            message_kn="ಮುಂದಿನ 24 ಗಂಟೆಗಳಲ್ಲಿ ಭಾರಿ ಮಳೆ ನಿರೀಕ್ಷಿಸಲಾಗಿದೆ. ಜಲಾವೃತ ರಸ್ತೆಗಳನ್ನು ತಪ್ಪಿಸಿ ಮತ್ತು ಸುರಕ್ಷಿತ ಎತ್ತರದ ಸ್ಥಳಗಳಿಗೆ ತೆರಳಿ.",
            severity="warning",
            disaster_type="flood",
            region="Bengaluru Urban & Bellandur Basin",
            safety_instructions="1. Turn off main power if water enters ground floor. 2. Keep emergency kit & medicines ready. 3. Dial 112 or report on SAHAYA.",
            safety_instructions_kn="1. ನೆಲಮಹಡಿಗೆ ನೀರು ಬಂದರೆ ಮುಖ್ಯ ವಿದ್ಯುತ್ ಸ್ವಿಚ್ ಆಫ್ ಮಾಡಿ. 2. ತುರ್ತು ಔಷಧಿ ಮತ್ತು ಕುಡಿಯುವ ನೀರನ್ನು ಸಿದ್ಧವಾಗಿಡಿ. 3. ಸಹಾಯಕ್ಕಾಗಿ 112 ಗೆ ಕರೆ ಮಾಡಿ.",
            issued_by_id=coordinator.id,
            is_active=True,
        ),
        OfficialAlert(
            title="[DEMO] Coastal High Wind & Cyclone Preparedness",
            title_kn="[ಪ್ರದರ್ಶನ] ಕರಾವಳಿ ಬಲವಾದ ಗಾಳಿ ಮತ್ತು ಚಂಡಮಾರುತ ಎಚ್ಚರಿಕೆ",
            message="Fishermen are advised not to venture into the sea for the next 48 hours. Coastal residents should identify nearest verified shelter.",
            message_kn="ಮುಂದಿನ 48 ಗಂಟೆಗಳ ಕಾಲ ಮೀನುಗಾರರು ಸಮುದ್ರಕ್ಕೆ ಇಳಿಯದಂತೆ ಸೂಚಿಸಲಾಗಿದೆ. ಹತ್ತಿರದ ಅಧಿಕೃತ ಆಶ್ರಯ ಕೇಂದ್ರಕ್ಕೆ ತೆರಳಲು ಸಿದ್ಧರಾಗಿರಿ.",
            severity="emergency",
            disaster_type="cyclone",
            region="Dakshina Kannada & Udupi Coast",
            safety_instructions="1. Secure loose rooftop sheets. 2. Charge mobile phones and power banks. 3. Follow official evacuation routes.",
            safety_instructions_kn="1. ಮನೆಯ ಮೇಲ್ಛಾವಣಿ ವಸ್ತುಗಳನ್ನು ಭದ್ರಪಡಿಸಿ. 2. ಮೊಬೈಲ್ ಫೋನ್ ಮತ್ತು ಪವರ್ ಬ್ಯಾಂಕ್ ಚಾರ್ಜ್ ಮಾಡಿ. 3. ಅಧಿಕೃತ ಸ್ಥಳಾಂತರ ಮಾರ್ಗಗಳನ್ನು ಅನುಸರಿಸಿ.",
            issued_by_id=admin.id,
            is_active=True,
        ),
    ]
    db.session.add_all(alerts)

    db.session.add(
        AuditLog(
            user_id=admin.id,
            user_email=admin.email,
            action="DEMO_DATA_SEEDED",
            entity_type="system",
            entity_id="init",
            details="Initialized SAHAYA demonstration dataset",
            ip_address="127.0.0.1",
        )
    )
    db.session.commit()
