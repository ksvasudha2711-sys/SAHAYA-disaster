const API_BASE = import.meta.env.VITE_API_URL || "/api";

export function getStoredToken() {
  return localStorage.getItem("sahaya_token") || "";
}

export function setStoredSession(token, user) {
  if (token) localStorage.setItem("sahaya_token", token);
  if (user) localStorage.setItem("sahaya_user", JSON.stringify(user));
}

export function clearStoredSession() {
  localStorage.removeItem("sahaya_token");
  localStorage.removeItem("sahaya_user");
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem("sahaya_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || "Unexpected server response" };
  }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}
