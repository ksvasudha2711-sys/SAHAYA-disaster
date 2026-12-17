import React, { useState } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  LocateFixed,
  PackagePlus,
  Search,
  Volume2,
  WifiOff,
} from "lucide-react";
import DisasterMap from "./DisasterMap";
import { apiRequest } from "../utils/api";
import { enqueueOfflineItem, generateOfflineId } from "../utils/offlineQueue";
import { speakText } from "../utils/voiceGuide";

const CATEGORIES = ["flood", "earthquake", "cyclone", "landslide", "fire"];
const NEEDS = ["food", "water", "shelter", "medicines", "rescue"];

export default function CitizenDashboard({
  t,
  lang,
  user,
  alerts,
  isOnline,
  onRefreshData,
  onQueueChanged,
  notify,
}) {
  const [submittingInc, setSubmittingInc] = useState(false);
  const [submittingReq, setSubmittingReq] = useState(false);
  const [aiPreview, setAiPreview] = useState(null);
  const [lastTrackingId, setLastTrackingId] = useState("");

  const [incForm, setIncForm] = useState({
    title: "",
    category: "flood",
    description: "",
    location_name: "",
    latitude: 12.9716,
    longitude: 77.5946,
    people_affected: 5,
    needs: ["water", "food"],
    reporter_name: user?.name || "",
    reporter_phone: user?.phone || "",
  });

  const [reqForm, setReqForm] = useState({
    request_type: "food",
    quantity_needed: 10,
    urgency: "high",
    location_name: "",
    latitude: 12.9716,
    longitude: 77.5946,
    notes: "",
    requester_name: user?.name || "",
    requester_phone: user?.phone || "",
  });

  const [trackId, setTrackId] = useState("");
  const [trackResult, setTrackResult] = useState(null);
  const [trackError, setTrackError] = useState("");

  const toggleNeed = (need) => {
    setIncForm((prev) => ({
      ...prev,
      needs: prev.needs.includes(need)
        ? prev.needs.filter((n) => n !== need)
        : [...prev.needs, need],
    }));
  };

  const handleUseGPS = (target) => {
    if (!navigator.geolocation) {
      notify("Geolocation is not supported by your browser", true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        if (target === "incident") {
          setIncForm((prev) => ({ ...prev, latitude: lat, longitude: lng }));
        } else {
          setReqForm((prev) => ({ ...prev, latitude: lat, longitude: lng }));
        }
        notify(`GPS location captured (${lat}, ${lng})`);
      },
      () => notify("Unable to fetch GPS. You can click directly on the map.", true)
    );
  };

  const handleAiPreview = async () => {
    if (!isOnline) {
      notify("AI live preview requires internet. Your report will still be saved offline.", true);
      return;
    }
    try {
      const res = await apiRequest("/ai/analyze", {
        method: "POST",
        body: JSON.stringify(incForm),
      });
      setAiPreview(res.analysis);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleIncidentSubmit = async (e) => {
    e.preventDefault();
    setSubmittingInc(true);
    const client_offline_id = generateOfflineId();
    const payload = { ...incForm, client_offline_id };

    try {
      if (!isOnline) {
        await enqueueOfflineItem("incident", payload);
        await onQueueChanged();
        notify("Offline: Emergency report saved locally and queued for auto-sync.");
        setIncForm((prev) => ({ ...prev, title: "", description: "", location_name: "" }));
        return;
      }

      const res = await apiRequest("/incidents", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const tid = res.incident.tracking_id;
      setLastTrackingId(tid);
      setTrackId(tid);
      setTrackResult({ kind: "incident", data: res.incident });
      setAiPreview(null);
      notify(`Incident reported! Tracking ID: ${tid}`);
      setIncForm((prev) => ({ ...prev, title: "", description: "", location_name: "" }));
      onRefreshData();
    } catch (err) {
      if (!navigator.onLine || err.message.includes("Failed to fetch")) {
        await enqueueOfflineItem("incident", payload);
        await onQueueChanged();
        notify("Network unavailable: Report saved offline and will sync automatically.");
      } else {
        notify(err.message, true);
      }
    } finally {
      setSubmittingInc(false);
    }
  };

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    setSubmittingReq(true);
    const client_offline_id = generateOfflineId();
    const payload = { ...reqForm, client_offline_id };

    try {
      if (!isOnline) {
        await enqueueOfflineItem("relief_request", payload);
        await onQueueChanged();
        notify("Offline: Relief request saved locally for auto-sync.");
        setReqForm((prev) => ({ ...prev, location_name: "", notes: "" }));
        return;
      }

      const res = await apiRequest("/requests", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const tid = res.request.tracking_id;
      setLastTrackingId(tid);
      setTrackId(tid);
      setTrackResult({ kind: "request", data: res.request });
      notify(`Relief request submitted! Tracking ID: ${tid}`);
      setReqForm((prev) => ({ ...prev, location_name: "", notes: "" }));
      onRefreshData();
    } catch (err) {
      if (!navigator.onLine || err.message.includes("Failed to fetch")) {
        await enqueueOfflineItem("relief_request", payload);
        await onQueueChanged();
        notify("Network unavailable: Relief request saved offline.");
      } else {
        notify(err.message, true);
      }
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleTrack = async (e) => {
    e.preventDefault();
    setTrackError("");
    setTrackResult(null);
    const cleaned = trackId.trim().toUpperCase();
    if (!cleaned) return;
    try {
      if (cleaned.startsWith("REQ-")) {
        const res = await apiRequest(`/requests/track/${cleaned}`);
        setTrackResult({ kind: "request", data: res.request });
      } else {
        const res = await apiRequest(`/incidents/track/${cleaned}`);
        setTrackResult({ kind: "incident", data: res.incident });
      }
    } catch (err) {
      setTrackError(err.message);
    }
  };

  return (
    <div>
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header" style={{ marginBottom: 4 }}>
          <div>
            <h2 className="card-title">
              <AlertTriangle size={22} color="#dc2626" /> {t.citizen.title}
            </h2>
            <p style={{ margin: "4px 0 0", color: "#475569" }}>{t.citizen.subtitle}</p>
          </div>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => speakText(`${t.citizen.title}. ${t.citizen.subtitle}`, lang)}
          >
            <Volume2 size={16} /> {t.status.voiceGuide}
          </button>
        </div>
        {lastTrackingId && (
          <div className="alert-box" style={{ marginTop: 12, marginBottom: 0, borderLeftColor: "#15803d", background: "#f0fdf4" }}>
            <strong>Submission Saved!</strong> Save your unique Tracking ID:{" "}
            <code style={{ fontSize: "1rem", fontWeight: 800 }}>{lastTrackingId}</code>
          </div>
        )}
      </div>

      {/* Track by Unique ID */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <h3 className="card-title">
            <Search size={20} color="#1d4ed8" /> {t.citizen.trackTitle}
          </h3>
        </div>
        <form onSubmit={handleTrack} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            className="form-control"
            style={{ flex: "1 1 280px" }}
            value={trackId}
            onChange={(e) => setTrackId(e.target.value)}
            placeholder={t.citizen.trackPlaceholder}
          />
          <button type="submit" className="btn btn-primary">
            <Search size={18} /> {t.citizen.trackBtn}
          </button>
        </form>
        {trackError && <p style={{ color: "#dc2626", fontWeight: 600 }}>{trackError}</p>}
        {trackResult && (
          <div style={{ marginTop: 14, padding: 14, borderRadius: 12, background: "#f8fafc", border: "1px solid #cbd5e1" }}>
            {trackResult.kind === "incident" ? (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <strong>
                    {trackResult.data.tracking_id} — {trackResult.data.title}
                  </strong>
                  <div style={{ display: "flex", gap: 6 }}>
                    <span className={`badge badge-${trackResult.data.priority}`}>{trackResult.data.priority}</span>
                    <span className={`badge ${trackResult.data.human_verified ? "badge-verified" : "badge-unverified"}`}>
                      {trackResult.data.human_verified ? "Human Verified" : "Pending Verification"}
                    </span>
                    <span className="badge badge-navy">{trackResult.data.status}</span>
                  </div>
                </div>
                <p style={{ margin: "8px 0", fontSize: "0.9rem", color: "#334155" }}>
                  <strong>Location:</strong> {trackResult.data.location_name} |{" "}
                  <strong>Assigned Volunteer:</strong> {trackResult.data.assigned_volunteer_name || "Awaiting assignment"}
                </p>
                {trackResult.data.ai_summary && (
                  <p style={{ margin: "4px 0", fontSize: "0.86rem", color: "#1e3a8a" }}>
                    <strong>Summary:</strong> {trackResult.data.ai_summary}
                  </p>
                )}
              </div>
            ) : (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <strong>
                    {trackResult.data.tracking_id} — {trackResult.data.request_type.toUpperCase()} ({trackResult.data.quantity_needed} units)
                  </strong>
                  <span className="badge badge-navy">{trackResult.data.status}</span>
                </div>
                <p style={{ margin: "6px 0 0", fontSize: "0.9rem", color: "#334155" }}>
                  <strong>Location:</strong> {trackResult.data.location_name} |{" "}
                  <strong>Volunteer:</strong> {trackResult.data.assigned_volunteer_name || "Pending dispatch"}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid-2" style={{ alignItems: "start", marginBottom: 20 }}>
        {/* Disaster Incident Form */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <AlertTriangle size={20} color="#dc2626" /> {t.citizen.reportIncident}
            </h3>
            {!isOnline && (
              <span className="badge badge-high">
                <WifiOff size={13} /> Offline Queue Active
              </span>
            )}
          </div>

          <form onSubmit={handleIncidentSubmit}>
            <div className="form-group">
              <label>{t.citizen.incidentTitle} *</label>
              <input
                className="form-control"
                required
                minLength={4}
                value={incForm.title}
                onChange={(e) => setIncForm({ ...incForm, title: e.target.value })}
                placeholder="e.g., Waterlogging trapping ground-floor residents"
              />
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label>{t.citizen.category} *</label>
                <select
                  className="form-control"
                  value={incForm.category}
                  onChange={(e) => setIncForm({ ...incForm, category: e.target.value })}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {t.categories[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>{t.citizen.peopleAffected}</label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  className="form-control"
                  value={incForm.people_affected}
                  onChange={(e) => setIncForm({ ...incForm, people_affected: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="form-group">
              <label>{t.citizen.description} *</label>
              <textarea
                className="form-control"
                required
                minLength={10}
                value={incForm.description}
                onChange={(e) => setIncForm({ ...incForm, description: e.target.value })}
                placeholder="Describe water depth, structural damage, injured/trapped persons, road blockages..."
              />
            </div>

            <div className="form-group">
              <label>{t.citizen.needsLabel}</label>
              <div className="chip-group">
                {NEEDS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`chip-btn ${incForm.needs.includes(n) ? "selected" : ""}`}
                    onClick={() => toggleNeed(n)}
                  >
                    {t.needs[n]}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label>{t.citizen.locationName} *</label>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  className="form-control"
                  required
                  value={incForm.location_name}
                  onChange={(e) => setIncForm({ ...incForm, location_name: e.target.value })}
                  placeholder="Ward, Street, Landmark, District"
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleUseGPS("incident")}>
                  <LocateFixed size={16} /> {t.citizen.useGps}
                </button>
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label>Latitude</label>
                <input
                  type="number"
                  step="any"
                  className="form-control"
                  value={incForm.latitude}
                  onChange={(e) => setIncForm({ ...incForm, latitude: Number(e.target.value) })}
                />
              </div>
              <div className="form-group">
                <label>Longitude</label>
                <input
                  type="number"
                  step="any"
                  className="form-control"
                  value={incForm.longitude}
                  onChange={(e) => setIncForm({ ...incForm, longitude: Number(e.target.value) })}
                />
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <DisasterMap
                pickerMode
                selectedCoords={{ latitude: incForm.latitude, longitude: incForm.longitude }}
                onSelectCoords={(c) => setIncForm((prev) => ({ ...prev, ...c }))}
                height={220}
              />
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label>{t.citizen.reporterName}</label>
                <input
                  className="form-control"
                  value={incForm.reporter_name}
                  onChange={(e) => setIncForm({ ...incForm, reporter_name: e.target.value })}
                  placeholder="Your name"
                />
              </div>
              <div className="form-group">
                <label>{t.citizen.reporterPhone}</label>
                <input
                  className="form-control"
                  value={incForm.reporter_phone}
                  onChange={(e) => setIncForm({ ...incForm, reporter_phone: e.target.value })}
                  placeholder="Masked in public views"
                />
              </div>
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
              <button type="button" className="btn btn-secondary" onClick={handleAiPreview}>
                <BrainCircuit size={18} /> {t.citizen.aiPreviewBtn}
              </button>
              <button type="submit" className="btn btn-emergency" style={{ flex: 1 }} disabled={submittingInc}>
                {submittingInc ? "Submitting..." : t.citizen.submitReport}
              </button>
            </div>
          </form>

          {aiPreview && (
            <div className="ai-box">
              <div style={{ fontWeight: 700, color: "#1d4ed8", marginBottom: 6 }}>
                <BrainCircuit size={16} style={{ verticalAlign: "middle" }} /> {t.citizen.aiAdvisory}
              </div>
              <div style={{ fontSize: "0.88rem" }}>
                <strong>Predicted Category:</strong> {aiPreview.predicted_category.toUpperCase()} ({Math.round(aiPreview.confidence * 100)}% confidence)
                <br />
                <strong>Recommended Priority:</strong> {aiPreview.recommended_priority.toUpperCase()}
                <br />
                <strong>Summary:</strong> {aiPreview.summary}
                {aiPreview.possible_duplicate && (
                  <div style={{ color: "#b45309", fontWeight: 700, marginTop: 4 }}>
                    Possible Duplicate Detected: {aiPreview.possible_duplicate.duplicate_of_tracking_id} (
                    {Math.round(aiPreview.possible_duplicate.similarity_score * 100)}% match,{" "}
                    {aiPreview.possible_duplicate.distance_km} km away)
                  </div>
                )}
                <div style={{ marginTop: 6, fontSize: "0.8rem", color: "#475569" }}>
                  {aiPreview.advisory_notice}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Relief Request Form + Official Warnings */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <PackagePlus size={20} color="#ea580c" /> {t.citizen.requestRelief}
              </h3>
            </div>
            <form onSubmit={handleRequestSubmit}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Relief Need *</label>
                  <select
                    className="form-control"
                    value={reqForm.request_type}
                    onChange={(e) => setReqForm({ ...reqForm, request_type: e.target.value })}
                  >
                    {NEEDS.map((n) => (
                      <option key={n} value={n}>
                        {t.needs[n]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Quantity / People Count *</label>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    className="form-control"
                    value={reqForm.quantity_needed}
                    onChange={(e) => setReqForm({ ...reqForm, quantity_needed: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label>Urgency</label>
                  <select
                    className="form-control"
                    value={reqForm.urgency}
                    onChange={(e) => setReqForm({ ...reqForm, urgency: e.target.value })}
                  >
                    <option value="critical">{t.priorities.critical}</option>
                    <option value="high">{t.priorities.high}</option>
                    <option value="medium">{t.priorities.medium}</option>
                    <option value="low">{t.priorities.low}</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Location *</label>
                  <input
                    className="form-control"
                    required
                    value={reqForm.location_name}
                    onChange={(e) => setReqForm({ ...reqForm, location_name: e.target.value })}
                    placeholder="Shelter / Street / Ward"
                  />
                </div>
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label>Contact Name</label>
                  <input
                    className="form-control"
                    value={reqForm.requester_name}
                    onChange={(e) => setReqForm({ ...reqForm, requester_name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Phone (Protected)</label>
                  <input
                    className="form-control"
                    value={reqForm.requester_phone}
                    onChange={(e) => setReqForm({ ...reqForm, requester_phone: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Additional Details</label>
                <textarea
                  className="form-control"
                  value={reqForm.notes}
                  onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })}
                  placeholder="Special medical requirements, infants/elderly, access route notes..."
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: "100%" }} disabled={submittingReq}>
                {submittingReq ? "Submitting..." : t.citizen.submitRequest}
              </button>
            </form>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">{t.landing.liveAlerts}</h3>
            </div>
            {alerts.map((a) => (
              <div key={a.id} className={`alert-box ${a.severity === "emergency" ? "emergency" : ""}`}>
                <strong>{lang === "kn" && a.title_kn ? a.title_kn : a.title}</strong>
                <div style={{ fontSize: "0.86rem", marginTop: 4 }}>
                  {lang === "kn" && a.safety_instructions_kn ? a.safety_instructions_kn : a.safety_instructions || a.message}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
