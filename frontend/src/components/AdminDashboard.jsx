import React, { useEffect, useState } from "react";
import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  CategoryScale,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Package,
  Shield,
  Tent,
  Trash2,
  Users,
} from "lucide-react";
import { apiRequest } from "../utils/api";

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

export default function AdminDashboard({ t, incidents, camps, alerts, onRefresh, notify }) {
  const [tab, setTab] = useState("overview");
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [newCamp, setNewCamp] = useState({
    name: "",
    camp_type: "relief_camp",
    location_name: "",
    latitude: 12.9716,
    longitude: 77.5946,
    capacity: 200,
    contact_phone: "",
    facilities: "",
  });

  const [newAlert, setNewAlert] = useState({
    title: "",
    title_kn: "",
    message: "",
    message_kn: "",
    severity: "warning",
    disaster_type: "flood",
    region: "",
    safety_instructions: "",
    safety_instructions_kn: "",
  });

  const loadAdminData = async () => {
    try {
      const [an, us, au] = await Promise.all([
        apiRequest("/analytics"),
        apiRequest("/admin/users"),
        apiRequest("/admin/audit-logs"),
      ]);
      setAnalytics(an);
      setUsers(us.users || []);
      setAuditLogs(au.audit_logs || []);
    } catch (err) {
      notify(err.message, true);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const handleUserUpdate = async (u, patch) => {
    try {
      await apiRequest(`/admin/users/${u.id}`, {
        method: "PUT",
        body: JSON.stringify(patch),
      });
      notify(`Updated user ${u.email}`);
      loadAdminData();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDeleteIncident = async (inc) => {
    try {
      await apiRequest(`/incidents/${inc.id}`, { method: "DELETE" });
      notify(`Deleted incident ${inc.tracking_id}`);
      onRefresh();
      loadAdminData();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleCreateCamp = async (e) => {
    e.preventDefault();
    try {
      await apiRequest("/camps", {
        method: "POST",
        body: JSON.stringify(newCamp),
      });
      notify("Verified relief camp created");
      setNewCamp({
        name: "",
        camp_type: "relief_camp",
        location_name: "",
        latitude: 12.9716,
        longitude: 77.5946,
        capacity: 200,
        contact_phone: "",
        facilities: "",
      });
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleCreateAlert = async (e) => {
    e.preventDefault();
    try {
      await apiRequest("/alerts", {
        method: "POST",
        body: JSON.stringify(newAlert),
      });
      notify("Official alert published");
      setNewAlert({
        title: "",
        title_kn: "",
        message: "",
        message_kn: "",
        severity: "warning",
        disaster_type: "flood",
        region: "",
        safety_instructions: "",
        safety_instructions_kn: "",
      });
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleToggleAlert = async (alertId) => {
    try {
      await apiRequest(`/alerts/${alertId}/toggle`, { method: "PUT" });
      notify("Alert status toggled");
      onRefresh();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const kpis = analytics?.kpis;
  const charts = analytics?.charts;

  const categoryChartData = charts
    ? {
        labels: Object.keys(charts.by_category),
        datasets: [
          {
            label: "Incidents",
            data: Object.values(charts.by_category),
            backgroundColor: ["#2563eb", "#d97706", "#0d9488", "#92400e", "#dc2626"],
          },
        ],
      }
    : null;

  const resourceChartData = charts
    ? {
        labels: charts.resources.map((r) => r.name.slice(0, 18)),
        datasets: [
          {
            label: "Available",
            data: charts.resources.map((r) => r.available),
            backgroundColor: "#0b192c",
          },
          {
            label: "Distributed",
            data: charts.resources.map((r) => r.distributed),
            backgroundColor: "#ea580c",
          },
        ],
      }
    : null;

  return (
    <div>
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header" style={{ marginBottom: 8 }}>
          <div>
            <h2 className="card-title">
              <BarChart3 size={22} color="#1d4ed8" /> {t.admin.title}
            </h2>
            <p style={{ margin: "4px 0 0", color: "#475569" }}>{t.admin.subtitle}</p>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={loadAdminData}>
            Refresh Analytics
          </button>
        </div>

        <div className="tabs" style={{ marginBottom: 0 }}>
          <button className={`tab-btn ${tab === "overview" ? "active" : ""}`} onClick={() => setTab("overview")}>
            Overview & Charts
          </button>
          <button className={`tab-btn ${tab === "users" ? "active" : ""}`} onClick={() => setTab("users")}>
            {t.admin.usersTab}
          </button>
          <button className={`tab-btn ${tab === "incidents" ? "active" : ""}`} onClick={() => setTab("incidents")}>
            {t.admin.incidentsTab}
          </button>
          <button className={`tab-btn ${tab === "camps" ? "active" : ""}`} onClick={() => setTab("camps")}>
            {t.admin.campsTab}
          </button>
          <button className={`tab-btn ${tab === "alerts" ? "active" : ""}`} onClick={() => setTab("alerts")}>
            {t.admin.alertsTab}
          </button>
          <button className={`tab-btn ${tab === "audit" ? "active" : ""}`} onClick={() => setTab("audit")}>
            {t.admin.auditTab}
          </button>
        </div>
      </div>

      {tab === "overview" && kpis && (
        <>
          <div className="grid-4" style={{ marginBottom: 20 }}>
            <div className="kpi-card">
              <div>
                <div className="kpi-label">Total Disaster Incidents</div>
                <div className="kpi-value">{kpis.total_incidents}</div>
              </div>
              <div className="kpi-icon" style={{ background: "#fee2e2", color: "#dc2626" }}>
                <AlertTriangle size={22} />
              </div>
            </div>
            <div className="kpi-card">
              <div>
                <div className="kpi-label">Critical / Pending Requests</div>
                <div className="kpi-value">
                  {kpis.critical_incidents} / {kpis.pending_requests}
                </div>
              </div>
              <div className="kpi-icon" style={{ background: "#ffedd5", color: "#ea580c" }}>
                <Activity size={22} />
              </div>
            </div>
            <div className="kpi-card">
              <div>
                <div className="kpi-label">Users & Volunteers</div>
                <div className="kpi-value">
                  {kpis.total_users} / {kpis.total_volunteers}
                </div>
              </div>
              <div className="kpi-icon" style={{ background: "#dbeafe", color: "#1d4ed8" }}>
                <Users size={22} />
              </div>
            </div>
            <div className="kpi-card">
              <div>
                <div className="kpi-label">Available Relief Units</div>
                <div className="kpi-value">{kpis.available_resources}</div>
              </div>
              <div className="kpi-icon" style={{ background: "#dcfce7", color: "#15803d" }}>
                <Package size={22} />
              </div>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Incidents by Disaster Category</h3>
              </div>
              {categoryChartData && (
                <div style={{ maxHeight: 300, display: "flex", justifyContent: "center" }}>
                  <Doughnut data={categoryChartData} options={{ maintainAspectRatio: false }} />
                </div>
              )}
            </div>
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Relief Stock: Available vs Distributed</h3>
              </div>
              {resourceChartData && (
                <div style={{ height: 300 }}>
                  <Bar
                    data={resourceChartData}
                    options={{ responsive: true, maintainAspectRatio: false }}
                  />
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {tab === "users" && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Registered Users & Role Management</h3>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Skills / Availability</th>
                  <th>Status</th>
                  <th>Controls</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong></td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        className="form-control"
                        style={{ minHeight: 36, padding: "4px 8px", width: 140 }}
                        value={u.role}
                        onChange={(e) => handleUserUpdate(u, { role: e.target.value })}
                      >
                        <option value="citizen">citizen</option>
                        <option value="volunteer">volunteer</option>
                        <option value="coordinator">coordinator</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td>
                      {u.skills?.join(", ") || "-"} ({u.availability})
                    </td>
                    <td>
                      <span className={`badge ${u.is_active ? "badge-low" : "badge-critical"}`}>
                        {u.is_active ? "Active" : "Disabled"}
                      </span>
                    </td>
                    <td>
                      <button
                        className={`btn btn-sm ${u.is_active ? "btn-danger" : "btn-success"}`}
                        onClick={() => handleUserUpdate(u, { is_active: !u.is_active })}
                      >
                        {u.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "incidents" && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Incident Management</h3>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tracking ID</th>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Delete</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((inc) => (
                  <tr key={inc.id}>
                    <td><strong>{inc.tracking_id}</strong></td>
                    <td>{inc.title}</td>
                    <td>{inc.category}</td>
                    <td><span className={`badge badge-${inc.priority}`}>{inc.priority}</span></td>
                    <td>{inc.status}</td>
                    <td>
                      <button className="btn btn-danger btn-sm" onClick={() => handleDeleteIncident(inc)}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "camps" && (
        <div className="grid-2" style={{ alignItems: "start" }}>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <Tent size={20} color="#15803d" /> Verified Relief Camps
              </h3>
            </div>
            {camps.map((c) => (
              <div key={c.id} style={{ padding: 12, borderRadius: 10, border: "1px solid #dbe3ee", marginBottom: 10 }}>
                <strong>{c.name}</strong>
                <div style={{ fontSize: "0.85rem", color: "#475569" }}>
                  {c.location_name} • Occupancy: {c.occupied}/{c.capacity} • Status: {c.status}
                </div>
              </div>
            ))}
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Add Verified Shelter Camp</h3>
            </div>
            <form onSubmit={handleCreateCamp}>
              <div className="form-group">
                <label>Camp Name *</label>
                <input
                  className="form-control"
                  required
                  value={newCamp.name}
                  onChange={(e) => setNewCamp({ ...newCamp, name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Location *</label>
                <input
                  className="form-control"
                  required
                  value={newCamp.location_name}
                  onChange={(e) => setNewCamp({ ...newCamp, location_name: e.target.value })}
                />
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Latitude</label>
                  <input
                    type="number"
                    step="any"
                    className="form-control"
                    value={newCamp.latitude}
                    onChange={(e) => setNewCamp({ ...newCamp, latitude: Number(e.target.value) })}
                  />
                </div>
                <div className="form-group">
                  <label>Longitude</label>
                  <input
                    type="number"
                    step="any"
                    className="form-control"
                    value={newCamp.longitude}
                    onChange={(e) => setNewCamp({ ...newCamp, longitude: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Capacity</label>
                  <input
                    type="number"
                    className="form-control"
                    value={newCamp.capacity}
                    onChange={(e) => setNewCamp({ ...newCamp, capacity: Number(e.target.value) })}
                  />
                </div>
                <div className="form-group">
                  <label>Contact Phone</label>
                  <input
                    className="form-control"
                    value={newCamp.contact_phone}
                    onChange={(e) => setNewCamp({ ...newCamp, contact_phone: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Facilities</label>
                <input
                  className="form-control"
                  value={newCamp.facilities}
                  onChange={(e) => setNewCamp({ ...newCamp, facilities: e.target.value })}
                  placeholder="Water, meals, medical desk"
                />
              </div>
              <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
                Add Camp
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === "alerts" && (
        <div className="grid-2" style={{ alignItems: "start" }}>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Published Official Warnings</h3>
            </div>
            {alerts.map((a) => (
              <div key={a.id} className="alert-box">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <strong>{a.title}</strong>
                  <button className="btn btn-secondary btn-sm" onClick={() => handleToggleAlert(a.id)}>
                    {a.is_active ? "Deactivate" : "Activate"}
                  </button>
                </div>
                <div style={{ fontSize: "0.85rem", marginTop: 4 }}>{a.message}</div>
              </div>
            ))}
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Broadcast Bilingual Warning</h3>
            </div>
            <form onSubmit={handleCreateAlert}>
              <div className="form-group">
                <label>Title (English) *</label>
                <input
                  className="form-control"
                  required
                  value={newAlert.title}
                  onChange={(e) => setNewAlert({ ...newAlert, title: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Title (Kannada)</label>
                <input
                  className="form-control"
                  value={newAlert.title_kn}
                  onChange={(e) => setNewAlert({ ...newAlert, title_kn: e.target.value })}
                />
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Severity</label>
                  <select
                    className="form-control"
                    value={newAlert.severity}
                    onChange={(e) => setNewAlert({ ...newAlert, severity: e.target.value })}
                  >
                    <option value="emergency">Emergency</option>
                    <option value="warning">Warning</option>
                    <option value="advisory">Advisory</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Target Region *</label>
                  <input
                    className="form-control"
                    required
                    value={newAlert.region}
                    onChange={(e) => setNewAlert({ ...newAlert, region: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Message (English) *</label>
                <textarea
                  className="form-control"
                  required
                  value={newAlert.message}
                  onChange={(e) => setNewAlert({ ...newAlert, message: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Safety Instructions (English)</label>
                <input
                  className="form-control"
                  value={newAlert.safety_instructions}
                  onChange={(e) => setNewAlert({ ...newAlert, safety_instructions: e.target.value })}
                />
              </div>
              <button type="submit" className="btn btn-emergency" style={{ width: "100%" }}>
                Publish Official Warning
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === "audit" && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Shield size={20} color="#0b192c" /> Security & Operations Audit Logs
            </h3>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{new Date(log.created_at).toLocaleString()}</td>
                    <td>{log.user_email}</td>
                    <td><span className="badge badge-navy">{log.action}</span></td>
                    <td>{log.entity_type} #{log.entity_id}</td>
                    <td>{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
