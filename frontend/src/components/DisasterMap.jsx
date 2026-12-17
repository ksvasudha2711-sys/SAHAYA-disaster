import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, ShieldCheck, Filter } from "lucide-react";

const CATEGORY_META = {
  flood: { color: "#2563eb", label: "Flood", symbol: "🌊" },
  earthquake: { color: "#d97706", label: "Earthquake", symbol: "🏚️" },
  cyclone: { color: "#0d9488", label: "Cyclone", symbol: "🌀" },
  landslide: { color: "#92400e", label: "Landslide", symbol: "⛰️" },
  fire: { color: "#dc2626", label: "Fire", symbol: "🔥" },
};

function createCategoryIcon(category, verified) {
  const meta = CATEGORY_META[category] || { color: "#475569", symbol: "⚠️" };
  const borderStyle = verified ? "3px solid #ffffff" : "3px dashed #fde047";
  return L.divIcon({
    className: "sahaya-map-pin",
    html: `<div style="
      width:34px;height:34px;border-radius:50%;
      background:${meta.color};border:${borderStyle};
      display:flex;align-items:center;justify-content:center;
      font-size:16px;box-shadow:0 3px 10px rgba(0,0,0,0.35);
    ">${meta.symbol}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -16],
  });
}

function createCampIcon() {
  return L.divIcon({
    className: "sahaya-camp-pin",
    html: `<div style="
      width:34px;height:34px;border-radius:10px;
      background:#15803d;border:3px solid #ffffff;
      display:flex;align-items:center;justify-content:center;
      font-size:16px;box-shadow:0 3px 10px rgba(0,0,0,0.35);
    ">⛺</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -16],
  });
}

export default function DisasterMap({
  incidents = [],
  camps = [],
  t,
  pickerMode = false,
  selectedCoords = null,
  onSelectCoords = null,
  height = 520,
}) {
  const mapElRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const pickerMarkerRef = useRef(null);

  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [showCamps, setShowCamps] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState("all");

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const initialCenter = selectedCoords
      ? [selectedCoords.latitude, selectedCoords.longitude]
      : [12.9716, 77.5946];

    const map = L.map(mapElRef.current, {
      center: initialCenter,
      zoom: pickerMode ? 12 : 7,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    if (pickerMode && onSelectCoords) {
      map.on("click", (e) => {
        onSelectCoords({
          latitude: Number(e.latlng.lat.toFixed(5)),
          longitude: Number(e.latlng.lng.toFixed(5)),
        });
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      pickerMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickerMode || !selectedCoords) return;

    const pos = [selectedCoords.latitude, selectedCoords.longitude];
    if (pickerMarkerRef.current) {
      pickerMarkerRef.current.setLatLng(pos);
    } else {
      pickerMarkerRef.current = L.marker(pos, {
        icon: createCategoryIcon("fire", true),
      })
        .addTo(map)
        .bindPopup("Selected Incident Location");
    }
    map.setView(pos, Math.max(map.getZoom(), 12));
  }, [pickerMode, selectedCoords]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group || pickerMode) return;
    group.clearLayers();

    const filteredIncidents = incidents.filter((inc) => {
      if (inc.status === "rejected") return false;
      if (verifiedOnly && !inc.human_verified) return false;
      if (categoryFilter !== "all" && inc.category !== categoryFilter) return false;
      return typeof inc.latitude === "number" && typeof inc.longitude === "number";
    });

    filteredIncidents.forEach((inc) => {
      const marker = L.marker([inc.latitude, inc.longitude], {
        icon: createCategoryIcon(inc.category, inc.human_verified),
      });
      marker.bindPopup(`
        <div style="min-width:220px;font-family:Inter,sans-serif">
          <div style="font-weight:700;font-size:14px;margin-bottom:4px;color:#0b192c">${inc.title}</div>
          <div style="font-size:12px;margin-bottom:6px">
            <strong>ID:</strong> ${inc.tracking_id} •
            <strong>${inc.category.toUpperCase()}</strong> •
            <span style="color:${inc.human_verified ? "#15803d" : "#b45309"};font-weight:700">
              ${inc.human_verified ? "Verified" : "Reported (Pending Verification)"}
            </span>
          </div>
          <div style="font-size:12px;color:#334155;margin-bottom:4px">
            <strong>Location:</strong> ${inc.location_name}<br/>
            <strong>Priority:</strong> ${inc.priority.toUpperCase()} | <strong>Status:</strong> ${inc.status}<br/>
            <strong>People Affected:</strong> ${inc.people_affected}
          </div>
        </div>
      `);
      marker.addTo(group);
    });

    if (showCamps) {
      camps
        .filter((c) => c.is_verified && typeof c.latitude === "number" && typeof c.longitude === "number")
        .forEach((camp) => {
          const marker = L.marker([camp.latitude, camp.longitude], {
            icon: createCampIcon(),
          });
          marker.bindPopup(`
            <div style="min-width:220px;font-family:Inter,sans-serif">
              <div style="font-weight:700;font-size:14px;color:#15803d;margin-bottom:4px">${camp.name}</div>
              <div style="font-size:12px;color:#334155">
                <strong>Verified Relief Camp</strong> (${camp.status.toUpperCase()})<br/>
                <strong>Location:</strong> ${camp.location_name}<br/>
                <strong>Capacity:</strong> ${camp.occupied}/${camp.capacity} occupied<br/>
                <strong>Facilities:</strong> ${camp.facilities || "Basic shelter & water"}<br/>
                <strong>Contact:</strong> ${camp.contact_phone || "Control Room 112"}
              </div>
            </div>
          `);
          marker.addTo(group);
        });
    }
  }, [incidents, camps, verifiedOnly, showCamps, categoryFilter, pickerMode]);

  if (pickerMode) {
    return (
      <div>
        <div style={{ fontSize: "0.84rem", color: "#475569", marginBottom: 6 }}>
          <MapPin size={14} style={{ verticalAlign: "middle" }} /> Click anywhere on the map to pinpoint incident coordinates.
        </div>
        <div ref={mapElRef} style={{ height: `${height}px`, width: "100%" }} />
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            <MapPin size={22} color="#dc2626" /> {t.map.title}
          </h2>
          <p style={{ margin: "4px 0 0", color: "#475569", fontSize: "0.9rem" }}>{t.map.subtitle}</p>
        </div>

        <div className="topbar-actions">
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.88rem", fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => setVerifiedOnly(e.target.checked)}
            />
            {t.map.showVerifiedOnly}
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.88rem", fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={showCamps}
              onChange={(e) => setShowCamps(e.target.checked)}
            />
            {t.map.showCamps}
          </label>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Filter size={16} />
            <select
              className="form-control"
              style={{ minHeight: 38, padding: "4px 10px", width: "auto" }}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">{t.map.allCategories}</option>
              {Object.entries(CATEGORY_META).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.symbol} {t.categories[k] || v.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div ref={mapElRef} style={{ height: `${height}px`, width: "100%" }} />

      <div className="chip-group" style={{ marginTop: 14 }}>
        {Object.entries(CATEGORY_META).map(([k, v]) => (
          <span key={k} className="badge badge-navy" style={{ padding: "6px 12px" }}>
            {v.symbol} {t.categories[k] || v.label}
          </span>
        ))}
        <span className="badge" style={{ background: "#dcfce7", color: "#166534", padding: "6px 12px" }}>
          ⛺ Verified Relief Camp / Shelter
        </span>
        <span className="badge badge-unverified" style={{ padding: "6px 12px" }}>
          <ShieldCheck size={14} /> Dashed ring = Reported (awaiting human verification)
        </span>
      </div>
    </div>
  );
}
