import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Globe,
  Home,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Package,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { translations } from "./i18n/translations";
import {
  apiRequest,
  clearStoredSession,
  getStoredToken,
  getStoredUser,
} from "./utils/api";
import { getOfflineQueue, removeOfflineItems } from "./utils/offlineQueue";
import AuthModal from "./components/AuthModal";
import LandingPage from "./components/LandingPage";
import CitizenDashboard from "./components/CitizenDashboard";
import VolunteerDashboard from "./components/VolunteerDashboard";
import CoordinatorDashboard from "./components/CoordinatorDashboard";
import AdminDashboard from "./components/AdminDashboard";
import DisasterMap from "./components/DisasterMap";
import ReliefManagement from "./components/ReliefManagement";

export default function App() {
  const [lang, setLang] = useState(() => localStorage.getItem("sahaya_lang") || "en");
  const t = translations[lang] || translations.en;

  const [page, setPage] = useState("home");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [user, setUser] = useState(() => getStoredUser());
  const [authModalMode, setAuthModalMode] = useState(null);

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [offlineQueue, setOfflineQueue] = useState([]);
  const [syncing, setSyncing] = useState(false);

  const [overview, setOverview] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [requests, setRequests] = useState([]);
  const [camps, setCamps] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [resources, setResources] = useState([]);
  const [distributions, setDistributions] = useState([]);

  const [toast, setToast] = useState(null);

  const notify = useCallback((message, isError = false) => {
    setToast({ message, isError });
    setTimeout(() => setToast(null), 4200);
  }, []);

  const refreshQueue = useCallback(async () => {
    const q = await getOfflineQueue();
    setOfflineQueue(q);
    return q;
  }, []);

  const fetchAllData = useCallback(async () => {
    try {
      const [ov, inc, req, cmp, alt, res] = await Promise.all([
        apiRequest("/public/overview"),
        apiRequest("/incidents"),
        apiRequest("/requests"),
        apiRequest("/camps"),
        apiRequest("/alerts"),
        apiRequest("/resources"),
      ]);
      setOverview(ov);
      setIncidents(inc.incidents || []);
      setRequests(req.requests || []);
      setCamps(cmp.camps || []);
      setAlerts(alt.alerts || []);
      setResources(res.resources || []);
      setDistributions(res.distributions || []);
    } catch {
      // Offline or backend temporarily unreachable; keep cached state
    }
  }, []);

  const syncOfflineReports = useCallback(async () => {
    const pending = await getOfflineQueue();
    if (!pending.length || !navigator.onLine) return;
    setSyncing(true);
    try {
      const res = await apiRequest("/sync", {
        method: "POST",
        body: JSON.stringify({ items: pending }),
      });
      const syncedIds = (res.synced || []).map((s) => s.client_offline_id).filter(Boolean);
      if (syncedIds.length > 0) {
        await removeOfflineItems(syncedIds);
        await refreshQueue();
        await fetchAllData();
        notify(`Synced ${syncedIds.length} offline report(s) to SAHAYA server.`);
      }
    } catch (err) {
      notify(`Sync failed: ${err.message}`, true);
    } finally {
      setSyncing(false);
    }
  }, [fetchAllData, notify, refreshQueue]);

  useEffect(() => {
    refreshQueue();
    fetchAllData();
    if (getStoredToken()) {
      apiRequest("/auth/me")
        .then((res) => setUser(res.user))
        .catch(() => {
          clearStoredSession();
          setUser(null);
        });
    }
  }, [fetchAllData, refreshQueue]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      notify("Connection restored. Checking pending offline reports...");
      syncOfflineReports();
    };
    const onOffline = () => {
      setIsOnline(false);
      notify("You are offline. Emergency reports will be saved locally.", true);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [notify, syncOfflineReports]);

  const toggleLanguage = () => {
    const next = lang === "en" ? "kn" : "en";
    setLang(next);
    localStorage.setItem("sahaya_lang", next);
  };

  const navigate = (target) => {
    setPage(target);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleLogout = () => {
    clearStoredSession();
    setUser(null);
    notify("Signed out");
    if (["admin", "coordinator", "volunteer"].includes(page)) {
      setPage("home");
    }
  };

  const navItems = [
    { id: "home", label: t.nav.home, icon: Home },
    { id: "map", label: t.nav.map, icon: MapPin },
    { id: "citizen", label: t.nav.citizen, icon: AlertTriangle },
    { id: "volunteer", label: t.nav.volunteer, icon: UserCheck },
    { id: "coordinator", label: t.nav.coordinator, icon: ShieldCheck },
    { id: "admin", label: t.nav.admin, icon: BarChart3 },
    { id: "relief", label: t.nav.relief, icon: Package },
  ];

  const renderRoleGate = (allowedRoles, children) => {
    if (!user) {
      return (
        <div className="card" style={{ textAlign: "center", padding: 36 }}>
          <ShieldAlert size={40} color="#ea580c" style={{ marginBottom: 10 }} />
          <h3>Authentication Required</h3>
          <p style={{ color: "#475569", maxWidth: 460, margin: "0 auto 18px" }}>
            Please sign in with an authorized account ({allowedRoles.join(" / ")}) to access this dashboard. Demo accounts are available in the Sign In modal.
          </p>
          <button className="btn btn-primary" onClick={() => setAuthModalMode("login")}>
            <LogIn size={18} /> {t.nav.login}
          </button>
        </div>
      );
    }
    if (!allowedRoles.includes(user.role)) {
      return (
        <div className="card" style={{ textAlign: "center", padding: 36 }}>
          <ShieldAlert size={40} color="#dc2626" style={{ marginBottom: 10 }} />
          <h3>Role Access Restricted</h3>
          <p style={{ color: "#475569", maxWidth: 480, margin: "0 auto 18px" }}>
            Your signed-in role is <strong>{user.role}</strong>. This module requires{" "}
            <strong>{allowedRoles.join(" or ")}</strong> privileges.
          </p>
          <button className="btn btn-secondary" onClick={() => setAuthModalMode("login")}>
            Switch Account
          </button>
        </div>
      );
    }
    return children;
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-logo">
            <ShieldAlert size={24} color="#ffffff" />
          </div>
          <div className="brand-text">
            <h1>{t.brand}</h1>
            <p>{t.tagline}</p>
          </div>
          <button
            className="mobile-menu-btn"
            style={{ marginLeft: "auto" }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-item ${page === item.id ? "active" : ""}`}
                onClick={() => navigate(item.id)}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div style={{ fontSize: "0.76rem", color: "#94a3b8" }}>{t.status.demoNotice}</div>
          {user ? (
            <div style={{ background: "rgba(255,255,255,0.08)", padding: 10, borderRadius: 10 }}>
              <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>{user.name}</div>
              <div style={{ fontSize: "0.76rem", color: "#cbd5e1", textTransform: "uppercase" }}>
                Role: {user.role}
              </div>
              <button
                className="btn btn-secondary btn-sm"
                style={{ width: "100%", marginTop: 8 }}
                onClick={handleLogout}
              >
                <LogOut size={15} /> {t.nav.logout}
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8 }}>
              <button
                className="btn btn-secondary btn-sm"
                style={{ flex: 1 }}
                onClick={() => setAuthModalMode("login")}
              >
                {t.nav.login}
              </button>
              <button
                className="btn btn-emergency btn-sm"
                style={{ flex: 1 }}
                onClick={() => setAuthModalMode("register")}
              >
                {t.nav.register}
              </button>
            </div>
          )}
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <span
              className="badge"
              style={{
                background: isOnline ? "#dcfce7" : "#fee2e2",
                color: isOnline ? "#166534" : "#991b1b",
                padding: "6px 12px",
              }}
            >
              {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
              {isOnline ? t.status.online : "Offline"}
            </span>
          </div>

          <div className="topbar-actions">
            <button className="btn btn-secondary btn-sm" onClick={toggleLanguage}>
              <Globe size={16} /> {lang === "en" ? "ಕನ್ನಡ" : "English"}
            </button>
            <button className="btn btn-emergency btn-sm" onClick={() => navigate("citizen")}>
              <AlertTriangle size={16} /> {t.nav.emergencyBtn}
            </button>
            {!user && (
              <button className="btn btn-primary btn-sm" onClick={() => setAuthModalMode("login")}>
                <Users size={16} /> {t.nav.login}
              </button>
            )}
          </div>
        </header>

        {!isOnline && (
          <div className="offline-banner">
            <span>
              <WifiOff size={16} style={{ verticalAlign: "middle" }} /> {t.status.offline}
            </span>
            <span>{offlineQueue.length} {t.status.pendingSync}</span>
          </div>
        )}

        {offlineQueue.length > 0 && isOnline && (
          <div className="sync-banner">
            <span>
              {offlineQueue.length} {t.status.pendingSync} ready to synchronize.
            </span>
            <button className="btn btn-primary btn-sm" onClick={syncOfflineReports} disabled={syncing}>
              <RefreshCw size={15} /> {syncing ? "Syncing..." : t.status.syncNow}
            </button>
          </div>
        )}

        <main className="content-wrap">
          {page === "home" && (
            <LandingPage
              t={t}
              lang={lang}
              overview={overview}
              alerts={alerts}
              onNavigate={navigate}
              onOpenAuth={(m) => setAuthModalMode(m)}
              user={user}
            />
          )}

          {page === "map" && <DisasterMap t={t} incidents={incidents} camps={camps} height={560} />}

          {page === "citizen" && (
            <CitizenDashboard
              t={t}
              lang={lang}
              user={user}
              alerts={alerts}
              isOnline={isOnline}
              onRefreshData={fetchAllData}
              onQueueChanged={refreshQueue}
              notify={notify}
            />
          )}

          {page === "volunteer" &&
            renderRoleGate(
              ["volunteer", "coordinator", "admin"],
              <VolunteerDashboard
                t={t}
                user={user}
                resources={resources}
                onUserUpdated={(u) => setUser(u)}
                onRefresh={fetchAllData}
                notify={notify}
              />
            )}

          {page === "coordinator" &&
            renderRoleGate(
              ["coordinator", "admin"],
              <CoordinatorDashboard
                t={t}
                incidents={incidents}
                requests={requests}
                onRefresh={fetchAllData}
                notify={notify}
              />
            )}

          {page === "admin" &&
            renderRoleGate(
              ["admin"],
              <AdminDashboard
                t={t}
                incidents={incidents}
                camps={camps}
                alerts={alerts}
                onRefresh={fetchAllData}
                notify={notify}
              />
            )}

          {page === "relief" && (
            <ReliefManagement
              user={user}
              resources={resources}
              distributions={distributions}
              onRefresh={fetchAllData}
              notify={notify}
            />
          )}
        </main>
      </div>

      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          onClose={() => setAuthModalMode(null)}
          onSuccess={(u) => {
            setUser(u);
            setAuthModalMode(null);
            fetchAllData();
          }}
          notify={notify}
        />
      )}

      {toast && (
        <div className={`toast ${toast.isError ? "error" : ""}`} role="status">
          {toast.message}
        </div>
      )}
    </div>
  );
}
