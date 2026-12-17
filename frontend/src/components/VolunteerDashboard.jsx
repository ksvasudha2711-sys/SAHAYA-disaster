import React, { useEffect, useState } from "react";
import { CheckCircle2, ClipboardCheck, Truck, UserCheck } from "lucide-react";
import { apiRequest } from "../utils/api";

export default function VolunteerDashboard({ t, user, resources, onUserUpdated, onRefresh, notify }) {
  const [availability, setAvailability] = useState(user?.availability || "available");
  const [skillsText, setSkillsText] = useState((user?.skills || []).join(", "));
  const [tasks, setTasks] = useState({ incident_tasks: [], relief_tasks: [] });
  const [loading, setLoading] = useState(false);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const res = await apiRequest("/volunteers/tasks");
      setTasks(res);
    } catch (err) {
      notify(err.message, true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest("/auth/profile", {
        method: "PUT",
        body: JSON.stringify({
          availability,
          skills: skillsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      onUserUpdated(res.user);
      notify("Volunteer availability & skills updated");
    } catch (err) {
      notify(err.message, true);
    }
  };

  const acceptIncident = async (id) => {
    try {
      await apiRequest(`/volunteers/tasks/incident/${id}/accept`, { method: "POST" });
      notify("Incident task accepted!");
      await loadTasks();
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const updateIncidentStatus = async (id, status) => {
    try {
      await apiRequest(`/incidents/${id}/status`, {
        method: "PUT",
        body: JSON.stringify({ status }),
      });
      notify(`Incident marked as ${status}`);
      await loadTasks();
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const acceptRelief = async (id) => {
    try {
      await apiRequest(`/volunteers/tasks/request/${id}/accept`, { method: "POST" });
      notify("Relief delivery task accepted!");
      await loadTasks();
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const updateReliefStatus = async (id, status) => {
    try {
      await apiRequest(`/requests/${id}`, {
        method: "PUT",
        body: JSON.stringify({ status }),
      });
      notify(`Relief delivery marked ${status}`);
      await loadTasks();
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
              <UserCheck size={22} color="#15803d" /> {t.volunteer.title}
            </h2>
            <p style={{ margin: "4px 0 0", color: "#475569" }}>{t.volunteer.subtitle}</p>
          </div>
          <span className="badge badge-verified">Role: {user.role}</span>
        </div>

        <form onSubmit={saveProfile} className="form-grid" style={{ alignItems: "end" }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>{t.volunteer.availability}</label>
            <select
              className="form-control"
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
            >
              <option value="available">Available for Dispatch</option>
              <option value="busy">Busy on Field Task</option>
              <option value="offline">Offline / Off-Duty</option>
            </select>
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>{t.volunteer.skills} (comma-separated)</label>
            <input
              className="form-control"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="First Aid, Water Rescue, Boat Operation"
            />
          </div>
          <div>
            <button type="submit" className="btn btn-primary">
              {t.volunteer.saveProfile}
            </button>
          </div>
        </form>
      </div>

      <div className="grid-2" style={{ alignItems: "start" }}>
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <ClipboardCheck size={20} color="#dc2626" /> {t.volunteer.verifiedTasks}
            </h3>
            <button className="btn btn-secondary btn-sm" onClick={loadTasks}>
              Refresh
            </button>
          </div>

          {loading ? (
            <p>Loading tasks...</p>
          ) : tasks.incident_tasks.length === 0 ? (
            <p style={{ color: "#475569" }}>No verified tasks available right now.</p>
          ) : (
            tasks.incident_tasks.map((inc) => (
              <div
                key={inc.id}
                style={{ padding: 14, borderRadius: 12, border: "1px solid #dbe3ee", marginBottom: 12, background: "#f8fafc" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <strong>{inc.title}</strong>
                  <span className={`badge badge-${inc.priority}`}>{inc.priority}</span>
                </div>
                <div style={{ fontSize: "0.85rem", color: "#475569", margin: "6px 0" }}>
                  <strong>{inc.tracking_id}</strong> • {inc.category.toUpperCase()} • {inc.location_name} •{" "}
                  <strong>Status:</strong> {inc.status}
                </div>
                <div style={{ fontSize: "0.86rem", color: "#1e293b", marginBottom: 10 }}>
                  {inc.ai_summary || inc.description}
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {!inc.assigned_volunteer_id && user.role === "volunteer" && (
                    <button className="btn btn-primary btn-sm" onClick={() => acceptIncident(inc.id)}>
                      {t.volunteer.acceptTask}
                    </button>
                  )}
                  {inc.assigned_volunteer_id === user.id && inc.status === "assigned" && (
                    <button className="btn btn-emergency btn-sm" onClick={() => updateIncidentStatus(inc.id, "in_progress")}>
                      {t.volunteer.markInProgress}
                    </button>
                  )}
                  {inc.assigned_volunteer_id === user.id && inc.status !== "resolved" && (
                    <button className="btn btn-success btn-sm" onClick={() => updateIncidentStatus(inc.id, "resolved")}>
                      <CheckCircle2 size={15} /> {t.volunteer.markResolved}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Truck size={20} color="#ea580c" /> {t.volunteer.reliefTasks}
            </h3>
          </div>
          {tasks.relief_tasks.length === 0 ? (
            <p style={{ color: "#475569" }}>No relief delivery tasks available right now.</p>
          ) : (
            tasks.relief_tasks.map((req) => (
              <div
                key={req.id}
                style={{ padding: 14, borderRadius: 12, border: "1px solid #dbe3ee", marginBottom: 12, background: "#f8fafc" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong>
                    {req.tracking_id} — {req.request_type.toUpperCase()} ({req.quantity_needed} units)
                  </strong>
                  <span className={`badge badge-${req.urgency}`}>{req.urgency}</span>
                </div>
                <div style={{ fontSize: "0.85rem", color: "#475569", margin: "6px 0" }}>
                  <strong>Location:</strong> {req.location_name} • <strong>Status:</strong> {req.status}
                </div>
                {req.notes && <div style={{ fontSize: "0.84rem", marginBottom: 8 }}>{req.notes}</div>}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {!req.assigned_volunteer_id && user.role === "volunteer" && (
                    <button className="btn btn-primary btn-sm" onClick={() => acceptRelief(req.id)}>
                      {t.volunteer.acceptTask}
                    </button>
                  )}
                  {req.assigned_volunteer_id === user.id && req.status === "assigned" && (
                    <button className="btn btn-secondary btn-sm" onClick={() => updateReliefStatus(req.id, "in_transit")}>
                      Mark In Transit
                    </button>
                  )}
                  {req.assigned_volunteer_id === user.id && req.status !== "delivered" && (
                    <button className="btn btn-success btn-sm" onClick={() => updateReliefStatus(req.id, "delivered")}>
                      Mark Delivered
                    </button>
                  )}
                </div>
              </div>
            ))
          )}

          {resources.length > 0 && (
            <div style={{ marginTop: 12, fontSize: "0.84rem", color: "#475569" }}>
              Use the <strong>Relief Supplies</strong> tab to record exact stock deductions upon field delivery.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
