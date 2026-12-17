import React, { useEffect, useState } from "react";
import { BrainCircuit, CheckCircle2, ShieldCheck, UserPlus, XCircle } from "lucide-react";
import { apiRequest } from "../utils/api";

export default function CoordinatorDashboard({ t, incidents, requests, onRefresh, notify }) {
  const [volunteers, setVolunteers] = useState([]);
  const [selectedVolMap, setSelectedVolMap] = useState({});
  const [priorityOverride, setPriorityOverride] = useState({});

  useEffect(() => {
    apiRequest("/volunteers")
      .then((res) => setVolunteers(res.volunteers || []))
      .catch(() => {});
  }, []);

  const unverified = incidents.filter((i) => !i.human_verified && i.status !== "rejected");
  const operational = incidents.filter((i) => i.human_verified && i.status !== "rejected");

  const handleVerify = async (inc, action) => {
    try {
      await apiRequest(`/incidents/${inc.id}/verify`, {
        method: "PUT",
        body: JSON.stringify({
          action,
          priority: priorityOverride[inc.id] || inc.ai_predicted_priority || inc.priority,
        }),
      });
      notify(action === "verify" ? `Verified ${inc.tracking_id}` : `Rejected ${inc.tracking_id}`);
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleAssignVolunteer = async (inc) => {
    const volId = Number(selectedVolMap[inc.id] || volunteers[0]?.id);
    if (!volId) {
      notify("Please select a volunteer first", true);
      return;
    }
    try {
      await apiRequest(`/incidents/${inc.id}/assign`, {
        method: "PUT",
        body: JSON.stringify({ volunteer_id: volId }),
      });
      notify(`Assigned volunteer to ${inc.tracking_id}`);
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleStatusChange = async (inc, status) => {
    try {
      await apiRequest(`/incidents/${inc.id}/status`, {
        method: "PUT",
        body: JSON.stringify({ status }),
      });
      notify(`Updated ${inc.tracking_id} -> ${status}`);
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleApproveRequest = async (req, volId = null) => {
    try {
      await apiRequest(`/requests/${req.id}`, {
        method: "PUT",
        body: JSON.stringify({
          human_verified: true,
          ...(volId ? { assigned_volunteer_id: Number(volId) } : {}),
        }),
      });
      notify(`Updated relief request ${req.tracking_id}`);
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  return (
    <div>
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">
              <ShieldCheck size={22} color="#1d4ed8" /> {t.coordinator.title}
            </h2>
            <p style={{ margin: "4px 0 0", color: "#475569" }}>{t.coordinator.subtitle}</p>
          </div>
          <span className="badge badge-verified">{volunteers.length} Active Volunteers</span>
        </div>
        <div className="alert-box" style={{ marginBottom: 0, borderLeftColor: "#1d4ed8", background: "#eff6ff" }}>
          <BrainCircuit size={16} style={{ verticalAlign: "middle" }} /> <strong>{t.coordinator.humanGateNote}</strong>
        </div>
      </div>

      {/* Pending Verification Queue */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <h3 className="card-title">
            {t.coordinator.pendingQueue} ({unverified.length})
          </h3>
        </div>
        {unverified.length === 0 ? (
          <p style={{ color: "#15803d", fontWeight: 600 }}>All incoming reports have been reviewed by coordinators.</p>
        ) : (
          unverified.map((inc) => (
            <div key={inc.id} style={{ padding: 16, borderRadius: 12, border: "1.5px solid #fcd34d", background: "#fffbeb", marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                <div>
                  <strong style={{ fontSize: "1.02rem" }}>{inc.title}</strong>
                  <div style={{ fontSize: "0.85rem", color: "#475569" }}>
                    {inc.tracking_id} • {inc.location_name} • Affected: {inc.people_affected} • Reporter: {inc.reporter_name} ({inc.reporter_phone || "N/A"})
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <span className="badge badge-unverified">Needs Human Verification</span>
                  <span className={`badge badge-${inc.priority}`}>{inc.priority}</span>
                </div>
              </div>

              <p style={{ margin: "8px 0", fontSize: "0.9rem" }}>{inc.description}</p>

              <div className="ai-box" style={{ background: "#ffffff" }}>
                <div style={{ fontWeight: 700, color: "#1d4ed8", fontSize: "0.86rem", marginBottom: 4 }}>
                  <BrainCircuit size={15} style={{ verticalAlign: "middle" }} /> AI Analysis Support
                </div>
                <div style={{ fontSize: "0.85rem", color: "#1e293b" }}>
                  <strong>Predicted Category:</strong> {inc.ai_predicted_category} ({Math.round((inc.ai_confidence || 0.5) * 100)}%) |{" "}
                  <strong>Recommended Priority:</strong> {(inc.ai_predicted_priority || inc.priority).toUpperCase()}
                  <br />
                  <strong>AI Summary:</strong> {inc.ai_summary}
                  {inc.ai_duplicate_of && (
                    <div style={{ color: "#b45309", fontWeight: 700, marginTop: 4 }}>
                      Duplicate Warning: Similar to {inc.ai_duplicate_of} ({Math.round((inc.ai_duplicate_score || 0) * 100)}% match)
                    </div>
                  )}
                  {inc.ai_recommended_resources?.length > 0 && (
                    <div style={{ marginTop: 4 }}>
                      <strong>Suggested Supplies:</strong>{" "}
                      {inc.ai_recommended_resources
                        .map((r) => `${r.name}: ${r.suggested_quantity} ${r.unit}`)
                        .join(" | ")}
                    </div>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
                <select
                  className="form-control"
                  style={{ width: "auto", minHeight: 38 }}
                  value={priorityOverride[inc.id] || inc.ai_predicted_priority || inc.priority}
                  onChange={(e) => setPriorityOverride({ ...priorityOverride, [inc.id]: e.target.value })}
                >
                  <option value="critical">Confirm Priority: Critical</option>
                  <option value="high">Confirm Priority: High</option>
                  <option value="medium">Confirm Priority: Medium</option>
                  <option value="low">Confirm Priority: Low</option>
                </select>
                <button className="btn btn-success btn-sm" onClick={() => handleVerify(inc, "verify")}>
                  <CheckCircle2 size={16} /> {t.coordinator.verifyBtn}
                </button>
                <button className="btn btn-danger btn-sm" onClick={() => handleVerify(inc, "reject")}>
                  <XCircle size={16} /> {t.coordinator.rejectBtn}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Operational Incident Board */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <h3 className="card-title">{t.coordinator.allIncidents}</h3>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID & Incident</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Assigned Volunteer</th>
                <th>Coordinator Dispatch</th>
              </tr>
            </thead>
            <tbody>
              {operational.map((inc) => (
                <tr key={inc.id}>
                  <td>
                    <strong>{inc.tracking_id}</strong> — {inc.title}
                    <div style={{ fontSize: "0.82rem", color: "#475569" }}>
                      {inc.category.toUpperCase()} • {inc.location_name} ({inc.people_affected} affected)
                    </div>
                  </td>
                  <td><span className={`badge badge-${inc.priority}`}>{inc.priority}</span></td>
                  <td><span className="badge badge-navy">{inc.status}</span></td>
                  <td>{inc.assigned_volunteer_name || <em>Unassigned</em>}</td>
                  <td>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <select
                        className="form-control"
                        style={{ width: 170, minHeight: 36, padding: "4px 8px" }}
                        value={selectedVolMap[inc.id] || inc.assigned_volunteer_id || volunteers[0]?.id || ""}
                        onChange={(e) => setSelectedVolMap({ ...selectedVolMap, [inc.id]: e.target.value })}
                      >
                        {volunteers.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} ({v.availability})
                          </option>
                        ))}
                      </select>
                      <button className="btn btn-primary btn-sm" onClick={() => handleAssignVolunteer(inc)}>
                        <UserPlus size={14} /> Assign
                      </button>
                      {inc.status !== "resolved" && (
                        <button className="btn btn-success btn-sm" onClick={() => handleStatusChange(inc, "resolved")}>
                          Resolve
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Relief Requests Queue */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">{t.coordinator.reliefRequests}</h3>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Need & Qty</th>
                <th>Location</th>
                <th>Urgency</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.tracking_id}</strong></td>
                  <td>{r.request_type.toUpperCase()} ({r.quantity_needed})</td>
                  <td>{r.location_name}</td>
                  <td><span className={`badge badge-${r.urgency}`}>{r.urgency}</span></td>
                  <td><span className="badge badge-navy">{r.status}</span></td>
                  <td>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {!r.human_verified && (
                        <button className="btn btn-success btn-sm" onClick={() => handleApproveRequest(r)}>
                          {t.coordinator.approveRequest}
                        </button>
                      )}
                      {volunteers[0] && !r.assigned_volunteer_id && (
                        <button className="btn btn-primary btn-sm" onClick={() => handleApproveRequest(r, volunteers[0].id)}>
                          Assign {volunteers[0].name.split(" ")[0]}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
