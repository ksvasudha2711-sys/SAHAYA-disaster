import React, { useState } from "react";
import { ShieldAlert, UserPlus, LogIn, X } from "lucide-react";
import { apiRequest, setStoredSession } from "../utils/api";

const DEMO_ACCOUNTS = [
  { label: "Citizen [DEMO]", email: "citizen@sahaya.org", role: "citizen" },
  { label: "Volunteer [DEMO]", email: "volunteer@sahaya.org", role: "volunteer" },
  { label: "Coordinator [DEMO]", email: "coordinator@sahaya.org", role: "coordinator" },
  { label: "Admin [DEMO]", email: "admin@sahaya.org", role: "admin" },
];

export default function AuthModal({ initialMode = "login", onClose, onSuccess, notify }) {
  const [mode, setMode] = useState(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    role: "citizen",
    location_name: "",
    skills: "",
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (mode === "login") {
        const res = await apiRequest("/auth/login", {
          method: "POST",
          body: JSON.stringify({ email: form.email, password: form.password }),
        });
        setStoredSession(res.token, res.user);
        notify(`Signed in as ${res.user.name} (${res.user.role})`);
        onSuccess(res.user);
      } else {
        const res = await apiRequest("/auth/register", {
          method: "POST",
          body: JSON.stringify({
            name: form.name,
            email: form.email,
            password: form.password,
            phone: form.phone,
            role: form.role,
            location_name: form.location_name,
            skills: form.skills
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          }),
        });
        setStoredSession(res.token, res.user);
        notify(`Welcome to SAHAYA, ${res.user.name}!`);
        onSuccess(res.user);
      }
    } catch (err) {
      setError(err.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const quickFillDemo = (email) => {
    setMode("login");
    setForm((prev) => ({ ...prev, email, password: "Password@123" }));
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card">
        <div className="card-header">
          <h2 className="card-title">
            <ShieldAlert size={22} color="#dc2626" />
            {mode === "login" ? "Sign In to SAHAYA" : "Create SAHAYA Account"}
          </h2>
          <button className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div className="tabs">
          <button
            type="button"
            className={`tab-btn ${mode === "login" ? "active" : ""}`}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            <LogIn size={16} /> Sign In
          </button>
          <button
            type="button"
            className={`tab-btn ${mode === "register" ? "active" : ""}`}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            <UserPlus size={16} /> Register
          </button>
        </div>

        {error && (
          <div className="alert-box emergency" style={{ marginBottom: 14 }}>
            <strong>Error:</strong> {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {mode === "register" && (
            <>
              <div className="form-group">
                <label>Full Name *</label>
                <input
                  className="form-control"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Enter your full name"
                />
              </div>
              <div className="form-grid">
                <div className="form-group">
                  <label>Account Role *</label>
                  <select
                    className="form-control"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                  >
                    <option value="citizen">Citizen</option>
                    <option value="volunteer">Volunteer</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Phone Number</label>
                  <input
                    className="form-control"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91-98XXXXXXXX"
                  />
                </div>
              </div>
              <div className="form-group">
                <label>City / Area</label>
                <input
                  className="form-control"
                  value={form.location_name}
                  onChange={(e) => setForm({ ...form, location_name: e.target.value })}
                  placeholder="e.g., Koramangala, Bengaluru"
                />
              </div>
              {form.role === "volunteer" && (
                <div className="form-group">
                  <label>Volunteer Skills (comma-separated)</label>
                  <input
                    className="form-control"
                    value={form.skills}
                    onChange={(e) => setForm({ ...form, skills: e.target.value })}
                    placeholder="First Aid, Water Rescue, Driving, Medical"
                  />
                </div>
              )}
            </>
          )}

          <div className="form-group">
            <label>Email Address *</label>
            <input
              type="email"
              className="form-control"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="name@example.org"
            />
          </div>

          <div className="form-group">
            <label>Password *</label>
            <input
              type="password"
              className="form-control"
              required
              minLength={6}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Minimum 6 characters"
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: "100%", marginTop: 6 }} disabled={loading}>
            {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Register Account"}
          </button>
        </form>

        <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid #e2e8f0" }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#475569", marginBottom: 8 }}>
            SAMPLE DEMO ACCOUNTS (Password: <code>Password@123</code>)
          </div>
          <div className="chip-group">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                className="chip-btn"
                onClick={() => quickFillDemo(acc.email)}
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
