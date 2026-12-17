import React from "react";
import {
  AlertTriangle,
  MapPin,
  Search,
  ShieldCheck,
  Users,
  HeartHandshake,
  WifiOff,
  BrainCircuit,
  Volume2,
} from "lucide-react";
import { speakText, stopSpeaking } from "../utils/voiceGuide";

export default function LandingPage({
  t,
  lang,
  overview,
  alerts,
  onNavigate,
  onOpenAuth,
  user,
}) {
  const speakAlerts = () => {
    const summary = alerts
      .map((a) =>
        lang === "kn"
          ? `${a.title_kn || a.title}. ${a.message_kn || a.message}. ${a.safety_instructions_kn || a.safety_instructions || ""}`
          : `${a.title}. ${a.message}. ${a.safety_instructions || ""}`
      )
      .join(" ");
    speakText(summary || t.landing.aboutBody, lang);
  };

  return (
    <div>
      <section className="hero">
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(220,38,38,0.22)", padding: "6px 14px", borderRadius: 999, marginBottom: 14, fontSize: "0.84rem", fontWeight: 700, border: "1px solid rgba(248,113,113,0.4)" }}>
          <AlertTriangle size={16} color="#fca5a5" />
          24x7 Community Emergency Coordination • Offline-Ready PWA
        </div>
        <h2>{t.landing.heroTitle}</h2>
        <p>{t.landing.heroSubtitle}</p>
        <div className="hero-actions">
          <button className="btn btn-emergency" onClick={() => onNavigate("citizen")}>
            <AlertTriangle size={19} /> {t.landing.ctaReport}
          </button>
          <button className="btn btn-secondary" onClick={() => onNavigate("map")}>
            <MapPin size={19} /> {t.landing.ctaMap}
          </button>
          <button className="btn btn-secondary" onClick={() => onNavigate("citizen")}>
            <Search size={19} /> {t.landing.ctaTrack}
          </button>
          {!user && (
            <>
              <button className="btn btn-primary" style={{ border: "1px solid rgba(255,255,255,0.25)" }} onClick={() => onOpenAuth("login")}>
                {t.nav.login}
              </button>
              <button className="btn btn-primary" style={{ border: "1px solid rgba(255,255,255,0.25)" }} onClick={() => onOpenAuth("register")}>
                {t.nav.register}
              </button>
            </>
          )}
        </div>
      </section>

      {overview && (
        <div className="grid-4" style={{ marginBottom: 24 }}>
          <div className="kpi-card">
            <div>
              <div className="kpi-label">Reported Incidents</div>
              <div className="kpi-value">{overview.total_incidents}</div>
            </div>
            <div className="kpi-icon" style={{ background: "#fee2e2", color: "#dc2626" }}>
              <AlertTriangle size={22} />
            </div>
          </div>
          <div className="kpi-card">
            <div>
              <div className="kpi-label">Verified Operations</div>
              <div className="kpi-value">{overview.verified_incidents}</div>
            </div>
            <div className="kpi-icon" style={{ background: "#dbeafe", color: "#1d4ed8" }}>
              <ShieldCheck size={22} />
            </div>
          </div>
          <div className="kpi-card">
            <div>
              <div className="kpi-label">Active Volunteers</div>
              <div className="kpi-value">{overview.active_volunteers}</div>
            </div>
            <div className="kpi-icon" style={{ background: "#ffedd5", color: "#ea580c" }}>
              <Users size={22} />
            </div>
          </div>
          <div className="kpi-card">
            <div>
              <div className="kpi-label">Open Verified Shelters</div>
              <div className="kpi-value">{overview.open_camps}</div>
            </div>
            <div className="kpi-icon" style={{ background: "#dcfce7", color: "#15803d" }}>
              <HeartHandshake size={22} />
            </div>
          </div>
        </div>
      )}

      <div className="grid-2" style={{ marginBottom: 24 }}>
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <ShieldCheck size={20} color="#1d4ed8" /> {t.landing.aboutTitle}
            </h3>
          </div>
          <p style={{ color: "#334155", marginTop: 0 }}>{t.landing.aboutBody}</p>
          <div className="grid-2" style={{ gap: 12 }}>
            <div style={{ padding: 12, background: "#f8fafc", borderRadius: 10 }}>
              <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                <BrainCircuit size={17} color="#1d4ed8" /> Human-Verified AI
              </div>
              <div style={{ fontSize: "0.86rem", color: "#475569" }}>
                Classifies disasters, recommends priority, detects duplicates, and suggests relief supplies with mandatory human verification.
              </div>
            </div>
            <div style={{ padding: 12, background: "#f8fafc", borderRadius: 10 }}>
              <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                <WifiOff size={17} color="#ea580c" /> Offline PWA Sync
              </div>
              <div style={{ fontSize: "0.86rem", color: "#475569" }}>
                Saves citizen reports locally during blackouts and automatically syncs with deduplication once connectivity returns.
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <AlertTriangle size={20} color="#dc2626" /> {t.landing.liveAlerts}
            </h3>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-secondary btn-sm" onClick={speakAlerts}>
                <Volume2 size={16} /> {t.status.voiceGuide}
              </button>
              <button className="btn btn-secondary btn-sm" onClick={stopSpeaking}>
                {t.status.stopVoice}
              </button>
            </div>
          </div>
          {alerts.length === 0 ? (
            <p style={{ color: "#475569" }}>No active warnings at this moment.</p>
          ) : (
            alerts.map((a) => (
              <div key={a.id} className={`alert-box ${a.severity === "emergency" ? "emergency" : ""}`}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
                  <strong>{lang === "kn" && a.title_kn ? a.title_kn : a.title}</strong>
                  <span className={`badge ${a.severity === "emergency" ? "badge-critical" : "badge-high"}`}>
                    {a.severity}
                  </span>
                </div>
                <div style={{ fontSize: "0.88rem", color: "#334155", marginBottom: 4 }}>
                  {lang === "kn" && a.message_kn ? a.message_kn : a.message}
                </div>
                {(a.safety_instructions || a.safety_instructions_kn) && (
                  <div style={{ fontSize: "0.83rem", color: "#0f172a", fontWeight: 600 }}>
                    Safety: {lang === "kn" && a.safety_instructions_kn ? a.safety_instructions_kn : a.safety_instructions}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">{t.landing.awarenessTitle}</h3>
        </div>
        <div className="grid-3">
          <div style={{ padding: 14, borderRadius: 12, background: "#eff6ff", border: "1px solid #bfdbfe" }}>
            <h4 style={{ margin: "0 0 6px", color: "#1e3a8a" }}>🌊 {t.categories.flood}</h4>
            <p style={{ margin: 0, fontSize: "0.88rem", color: "#334155" }}>
              Move to higher ground immediately. Never walk or drive through moving floodwater. Disconnect electrical mains if water enters indoors.
            </p>
          </div>
          <div style={{ padding: 14, borderRadius: 12, background: "#fefce8", border: "1px solid #fde047" }}>
            <h4 style={{ margin: "0 0 6px", color: "#854d0e" }}>🏚️ {t.categories.earthquake}</h4>
            <p style={{ margin: 0, fontSize: "0.88rem", color: "#334155" }}>
              Drop, Cover, and Hold On under sturdy furniture. Stay away from glass and exterior walls. Evacuate to open ground after shaking stops.
            </p>
          </div>
          <div style={{ padding: 14, borderRadius: 12, background: "#fef2f2", border: "1px solid #fecaca" }}>
            <h4 style={{ margin: "0 0 6px", color: "#991b1b" }}>🔥 {t.categories.fire} & 🌀 {t.categories.cyclone}</h4>
            <p style={{ margin: 0, fontSize: "0.88rem", color: "#334155" }}>
              Stay low under smoke, use stairs instead of elevators, keep emergency battery packs charged, and follow verified shelter routes on SAHAYA Map.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
