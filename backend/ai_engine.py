import math
import re
from collections import Counter

DISASTER_KEYWORDS = {
    "flood": {
        "flood": 3.0,
        "flooded": 3.0,
        "flooding": 3.0,
        "waterlogged": 2.5,
        "inundated": 2.8,
        "submerged": 2.8,
        "overflow": 2.3,
        "river": 1.8,
        "dam": 2.0,
        "drain": 1.5,
        "monsoon": 1.7,
        "heavy rain": 2.4,
        "water level": 2.4,
        "boat": 1.8,
        "knee deep": 2.2,
        "waist deep": 2.5,
    },
    "earthquake": {
        "earthquake": 3.5,
        "tremor": 3.0,
        "tremors": 3.0,
        "seismic": 3.0,
        "quake": 3.2,
        "aftershock": 3.0,
        "building collapse": 2.8,
        "collapsed": 2.2,
        "cracks": 1.7,
        "rubble": 2.5,
        "shaking": 2.2,
        "magnitude": 2.8,
        "structural damage": 2.2,
    },
    "cyclone": {
        "cyclone": 3.5,
        "hurricane": 3.2,
        "typhoon": 3.2,
        "storm surge": 3.0,
        "gale": 2.6,
        "high wind": 2.4,
        "strong winds": 2.4,
        "coastal": 1.8,
        "uprooted": 2.0,
        "roof blown": 2.6,
        "power lines": 1.8,
        "sea surge": 2.8,
        "storm": 2.0,
    },
    "landslide": {
        "landslide": 3.5,
        "mudslide": 3.3,
        "mud": 1.7,
        "rockfall": 3.0,
        "hillside": 2.5,
        "slope": 2.0,
        "ghat": 2.4,
        "boulders": 2.4,
        "road blocked": 2.0,
        "soil": 1.6,
        "buried": 2.3,
        "debris": 2.0,
        "hill": 1.6,
    },
    "fire": {
        "fire": 3.2,
        "wildfire": 3.4,
        "blaze": 3.0,
        "smoke": 2.3,
        "flames": 3.0,
        "burning": 2.8,
        "burn": 2.2,
        "explosion": 2.7,
        "short circuit": 2.5,
        "cylinder": 2.4,
        "ash": 1.8,
        "toxic fumes": 2.5,
        "forest fire": 3.2,
    },
}

CRITICAL_TERMS = {
    "trapped": 3.5,
    "stranded": 2.6,
    "collapsed": 3.2,
    "unconscious": 3.5,
    "bleeding": 3.2,
    "drowning": 4.0,
    "life-threatening": 4.0,
    "critical": 3.0,
    "elderly": 1.8,
    "children": 2.0,
    "infant": 2.5,
    "pregnant": 2.5,
    "hospital": 2.2,
    "dialysis": 2.5,
    "oxygen": 2.8,
    "rising fast": 2.8,
    "explosion": 3.2,
    "buried": 3.8,
    "sos": 3.0,
    "urgent": 2.0,
    "immediately": 2.2,
}

HIGH_TERMS = {
    "injured": 2.5,
    "cut off": 2.4,
    "blocked": 1.8,
    "no power": 1.5,
    "no water": 2.0,
    "no food": 2.0,
    "evacuation": 2.2,
    "evacuate": 2.2,
    "damaged": 1.6,
    "shelter": 1.6,
    "medical": 2.0,
    "rescue": 2.2,
}

STOPWORDS = {
    "the", "a", "an", "and", "or", "in", "on", "at", "to", "for", "of", "is",
    "are", "was", "were", "be", "with", "near", "by", "from", "this", "that",
    "there", "here", "we", "our", "people", "area", "please", "help", "need",
}


def tokenize(text: str):
    if not text:
        return []
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    return [t for t in tokens if t not in STOPWORDS and len(t) > 1]


def haversine_km(lat1, lon1, lat2, lon2):
    if None in (lat1, lon1, lat2, lon2):
        return float("inf")
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def classify_incident(description: str, title: str = "", fallback_category: str = "flood"):
    combined = f"{title} {description}".lower().strip()
    scores = {}
    matched_signals = {}

    for category, kw_map in DISASTER_KEYWORDS.items():
        score = 0.0
        hits = []
        for phrase, weight in kw_map.items():
            if " " in phrase:
                if phrase in combined:
                    score += weight
                    hits.append(phrase)
            else:
                if re.search(rf"\b{re.escape(phrase)}\b", combined):
                    score += weight
                    hits.append(phrase)
        scores[category] = score
        matched_signals[category] = hits

    best_cat = max(scores, key=scores.get)
    best_score = scores[best_cat]
    total_score = sum(scores.values())

    if best_score == 0:
        return {
            "predicted_category": fallback_category if fallback_category in DISASTER_KEYWORDS else "flood",
            "confidence": 0.42,
            "matched_keywords": [],
            "scores": scores,
        }

    confidence = min(0.98, round(0.50 + (best_score / max(total_score, 1.0)) * 0.45, 2))
    return {
        "predicted_category": best_cat,
        "confidence": confidence,
        "matched_keywords": matched_signals[best_cat][:6],
        "scores": {k: round(v, 2) for k, v in scores.items()},
    }


def recommend_priority(description: str, category: str, people_affected: int = 1, needs=None):
    needs = needs or []
    text = (description or "").lower()
    score = 0.0
    reasons = []

    for term, weight in CRITICAL_TERMS.items():
        if re.search(rf"\b{re.escape(term)}\b", text) or (" " in term and term in text):
            score += weight
            reasons.append(f"Critical keyword detected: '{term}'")

    for term, weight in HIGH_TERMS.items():
        if re.search(rf"\b{re.escape(term)}\b", text) or (" " in term and term in text):
            score += weight
            if len(reasons) < 5:
                reasons.append(f"High-urgency signal: '{term}'")

    if people_affected >= 50:
        score += 4.5
        reasons.append(f"Large affected population ({people_affected}+ people)")
    elif people_affected >= 15:
        score += 2.8
        reasons.append(f"Multiple households affected ({people_affected} people)")
    elif people_affected >= 5:
        score += 1.4

    if "rescue" in needs:
        score += 3.2
        reasons.append("Immediate rescue assistance requested")
    if "medicines" in needs:
        score += 2.0
        reasons.append("Medical supplies requested")

    if category in ("earthquake", "fire") and score >= 2.0:
        score += 1.0

    if score >= 6.5:
        priority = "critical"
    elif score >= 3.5:
        priority = "high"
    elif score >= 1.5:
        priority = "medium"
    else:
        priority = "low"

    if not reasons:
        reasons.append("Standard severity baseline based on reported details")

    return {
        "recommended_priority": priority,
        "severity_score": round(score, 2),
        "reasons": reasons[:5],
    }


def detect_duplicates(title: str, description: str, category: str, lat: float, lng: float, existing_incidents):
    query_tokens = Counter(tokenize(f"{title} {description}"))
    best_match = None
    best_score = 0.0

    for inc in existing_incidents:
        if getattr(inc, "status", "") in ("resolved", "rejected"):
            continue
        dist_km = haversine_km(lat, lng, inc.latitude, inc.longitude)
        if dist_km > 8.0:
            continue

        inc_tokens = Counter(tokenize(f"{inc.title} {inc.description}"))
        if not query_tokens or not inc_tokens:
            text_sim = 0.0
        else:
            common = set(query_tokens.keys()) & set(inc_tokens.keys())
            dot = sum(query_tokens[k] * inc_tokens[k] for k in common)
            mag1 = math.sqrt(sum(v * v for v in query_tokens.values()))
            mag2 = math.sqrt(sum(v * v for v in inc_tokens.values()))
            text_sim = dot / (mag1 * mag2) if mag1 and mag2 else 0.0

        geo_score = max(0.0, 1.0 - (dist_km / 8.0))
        cat_bonus = 0.2 if inc.category == category else 0.0
        combined = round(min(1.0, (0.55 * text_sim) + (0.30 * geo_score) + cat_bonus), 2)

        if combined >= 0.55 and combined > best_score:
            best_score = combined
            best_match = {
                "duplicate_of_tracking_id": inc.tracking_id,
                "duplicate_of_title": inc.title,
                "distance_km": round(dist_km, 2),
                "similarity_score": combined,
            }

    return best_match


def generate_summary(title: str, description: str, category: str, location_name: str, people_affected: int, needs, priority: str):
    needs_str = ", ".join(needs) if needs else "general assessment"
    clean_desc = (description or "").strip()
    snippet = clean_desc[:160] + ("..." if len(clean_desc) > 160 else "")
    return (
        f"[{priority.upper()}] {category.title()} reported at {location_name} "
        f"affecting approx. {people_affected} person(s). "
        f"Requested needs: {needs_str}. Summary: {snippet}"
    )


def recommend_resources(needs, people_affected: int, category: str, inventory_items):
    needs_set = set(needs or [])
    if not needs_set:
        if category == "flood":
            needs_set = {"food", "water", "rescue"}
        elif category == "fire":
            needs_set = {"medicines", "rescue"}
        else:
            needs_set = {"food", "water", "shelter"}

    need_to_inv_categories = {
        "food": ["food"],
        "water": ["water"],
        "medicines": ["medicine"],
        "shelter": ["blankets", "shelter_kit"],
        "rescue": ["rescue_gear"],
    }

    target_inv_cats = set()
    for n in needs_set:
        target_inv_cats.update(need_to_inv_categories.get(n, []))

    recommendations = []
    people = max(1, int(people_affected or 1))
    for item in inventory_items:
        if item.category in target_inv_cats:
            if item.category in ("food", "water", "blankets"):
                suggested_qty = min(item.available_quantity, max(5, people * 2))
            elif item.category == "medicine":
                suggested_qty = min(item.available_quantity, max(2, math.ceil(people / 3)))
            else:
                suggested_qty = min(item.available_quantity, max(1, math.ceil(people / 5)))

            recommendations.append(
                {
                    "resource_id": item.id,
                    "name": item.name,
                    "category": item.category,
                    "unit": item.unit,
                    "suggested_quantity": suggested_qty,
                    "available_quantity": item.available_quantity,
                    "hub_location": item.hub_location,
                    "stock_status": "sufficient" if item.available_quantity >= suggested_qty and suggested_qty > 0 else "low_stock",
                }
            )
    return recommendations


def analyze_incident_payload(payload, existing_incidents, inventory_items):
    title = payload.get("title", "")
    description = payload.get("description", "")
    fallback_cat = payload.get("category", "flood")
    location_name = payload.get("location_name", "Unknown location")
    lat = float(payload.get("latitude", 12.9716))
    lng = float(payload.get("longitude", 77.5946))
    people_affected = int(payload.get("people_affected", 1) or 1)
    needs = payload.get("needs") or []

    cls = classify_incident(description, title, fallback_category=fallback_cat)
    prio = recommend_priority(description, cls["predicted_category"], people_affected, needs)
    dup = detect_duplicates(title, description, cls["predicted_category"], lat, lng, existing_incidents)
    summary = generate_summary(
        title=title,
        description=description,
        category=cls["predicted_category"],
        location_name=location_name,
        people_affected=people_affected,
        needs=needs,
        priority=prio["recommended_priority"],
    )
    res_recs = recommend_resources(needs, people_affected, cls["predicted_category"], inventory_items)

    return {
        "predicted_category": cls["predicted_category"],
        "confidence": cls["confidence"],
        "matched_keywords": cls["matched_keywords"],
        "recommended_priority": prio["recommended_priority"],
        "priority_reasons": prio["reasons"],
        "summary": summary,
        "possible_duplicate": dup,
        "recommended_resources": res_recs,
        "human_verification_required": True,
        "advisory_notice": "AI recommendations are decision-support only. Human coordinator verification is required before operational dispatch.",
    }
