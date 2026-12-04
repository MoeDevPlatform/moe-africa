const DEFAULT_BASE_URL = "https://moe-backend.duckdns.org";

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export class MoeApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "MoeApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function isDemoSession() {
  if (typeof window === "undefined") return false;
  const enabled = String(import.meta.env?.VITE_DEMO_MODE_ENABLED ?? "false") === "true";
  if (!enabled) return false;
  if (new URLSearchParams(window.location.search).get("demo") === "1") {
    window.sessionStorage.setItem("moe_demo_session", "1");
  }
  return window.sessionStorage.getItem("moe_demo_session") === "1";
}

export function getApiBaseUrl() {
  if (isDemoSession()) {
    // Fail closed rather than accidentally sending demo requests to production.
    const demoBase = (import.meta.env?.VITE_DEMO_API_BASE_URL as string | undefined)?.replace(/\/+$/, "");
    const productionBase = DEFAULT_BASE_URL.replace(/\/+$/, "");
    if (!demoBase || demoBase === productionBase) return "https://demo-api-not-configured.invalid";
    return demoBase;
  }
  // Prefer Vite env, fall back to the documented base URL.
  const envBaseUrl = (import.meta.env?.VITE_API_BASE_URL ?? import.meta.env?.VITE_MOE_API_BASE_URL) as string | undefined;
  return envBaseUrl || DEFAULT_BASE_URL;
}

const ACCESS_TOKEN_KEY = "moe_access_token";
const REFRESH_TOKEN_KEY = "moe_refresh_token";
function storageKey(key: string) { return isDemoSession() ? `demo_${key}` : key; }

export function getStoredAccessToken() {
  return localStorage.getItem(storageKey(ACCESS_TOKEN_KEY));
}

function getRefreshToken() {
  return localStorage.getItem(storageKey(REFRESH_TOKEN_KEY));
}

function setTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem(storageKey(ACCESS_TOKEN_KEY), accessToken);
  localStorage.setItem(storageKey(REFRESH_TOKEN_KEY), refreshToken);
}

function getAuthHeaderValue(accessToken: string) {
  // We don't know the original header convention from the base docs,
  // so default to the common JWT format and allow override.
  const prefix = (import.meta.env?.VITE_MOE_AUTH_PREFIX as string | undefined) || "Bearer";
  return `${prefix} ${accessToken}`;
}

function buildUrl(path: string, query?: Record<string, unknown>) {
  const baseUrl = getApiBaseUrl();
  const url = new URL(path.startsWith("/") ? path : `/${path}`, baseUrl);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) continue;
      // Support passing arrays to be encoded as repeated query params.
      if (Array.isArray(value)) {
        for (const v of value) url.searchParams.append(key, String(v));
      } else {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

async function parseErrorBody(res: Response) {
  try {
    const json = await res.json();
    return json;
  } catch {
    return undefined;
  }
}

async function refreshAccessToken() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  const url = buildUrl("/auth/refresh-token");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) return null;

  const json = await res.json();
  if (typeof json?.token !== "string" || typeof json?.refreshToken !== "string") return null;

  setTokens(json.token, json.refreshToken);
  return json.token as string;
}

async function request<T>(
  method: HttpMethod,
  path: string,
  {
    query,
    body,
    retryOn401 = true,
  }: { query?: Record<string, unknown>; body?: unknown; retryOn401?: boolean } = {}
): Promise<T> {
  const accessToken = getStoredAccessToken();

  const url = buildUrl(path, query);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (accessToken) {
    // Common convention: Authorization: Bearer <token>
    headers.Authorization = getAuthHeaderValue(accessToken);
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (res.status === 401 && retryOn401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return request<T>(method, path, { query, body, retryOn401: false });
    }
  }

  if (!res.ok) {
    const errJson = await parseErrorBody(res);
    const message =
      (typeof errJson?.message === "string" && errJson.message) ||
      (typeof errJson?.error === "string" && errJson.error) ||
      `Request failed with status ${res.status}`;
    const code = typeof errJson?.code === "string" ? errJson.code : undefined;
    throw new MoeApiError(message, res.status, code, errJson);
  }

  // Handle empty-body responses (e.g. 204 No Content from DELETE) without
  // attempting to parse JSON, which would throw and surface as a misleading
  // "failed to execute" error even when the request actually succeeded.
  if (res.status === 204 || res.headers.get("content-length") === "0") {
    return undefined as T;
  }
  const text = await res.text();
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return undefined as T;
  }
}

export async function apiGet<T>(path: string, query?: Record<string, unknown>) {
  return request<T>("GET", path, { query });
}

export async function apiPost<T>(path: string, body?: unknown, query?: Record<string, unknown>) {
  return request<T>("POST", path, { query, body });
}

export async function apiPatch<T>(path: string, body?: unknown, query?: Record<string, unknown>) {
  return request<T>("PATCH", path, { query, body });
}

export async function apiPut<T>(path: string, body?: unknown, query?: Record<string, unknown>) {
  return request<T>("PUT", path, { query, body });
}

export async function apiDelete<T = void>(path: string, query?: Record<string, unknown>) {
  return request<T>("DELETE", path, { query });
}
