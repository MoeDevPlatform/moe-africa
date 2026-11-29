import { apiGet, apiPut, MoeApiError } from "./moeApi";

export interface PerformanceRow { id: number | string; [key: string]: unknown }
export interface TrendPoint { date: string; [key: string]: number | string | null }
export interface PerformanceResponse {
  summary?: Record<string, number | null>;
  trend?: TrendPoint[];
  data: PerformanceRow[];
  pagination?: { page: number; pageSize: number; totalPages: number; totalItems: number };
  /** Artisan endpoint only: metric keys the admin allowed. */
  visibleMetrics?: string[];
}
export interface PerformanceQuery { from: string; to: string; q?: string; sort?: string; dir?: "asc" | "desc"; page?: number; pageSize?: number; category?: string }

/** Thrown when the server has not deployed the endpoint, so pages can say so instead of inventing data. */
export class EndpointUnavailableError extends Error {}

async function call<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof MoeApiError && (error.status === 404 || error.status === 501)) {
      throw new EndpointUnavailableError("This report isn't available on the server yet.");
    }
    throw error;
  }
}

const clean = (q: PerformanceQuery) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== "")) as Record<string, unknown>;

export const performanceApi = {
  adminProducts: (q: PerformanceQuery) => call(() => apiGet<PerformanceResponse>("/admin/performance/products", clean(q))),
  adminProduct: (id: string | number, q: PerformanceQuery) => call(() => apiGet<{ trend?: TrendPoint[]; metrics?: Record<string, unknown> }>(`/admin/performance/products/${id}`, clean(q))),
  adminArtisans: (q: PerformanceQuery) => call(() => apiGet<PerformanceResponse>("/admin/performance/artisans", clean(q))),
  adminArtisan: (id: string | number, q: PerformanceQuery) => call(() => apiGet<{ trend?: TrendPoint[]; metrics?: Record<string, unknown> }>(`/admin/performance/artisans/${id}`, clean(q))),
  myProducts: (q: PerformanceQuery) => call(() => apiGet<PerformanceResponse>("/artisans/me/performance/products", clean(q))),
  myProduct: (id: string | number, q: PerformanceQuery) => call(() => apiGet<{ trend?: TrendPoint[]; metrics?: Record<string, unknown> }>(`/artisans/me/performance/products/${id}`, clean(q))),
  getMetricVisibility: () => call(() => apiGet<{ metrics: Record<string, boolean> }>("/admin/settings/artisan-metric-visibility")),
  setMetricVisibility: (metrics: Record<string, boolean>) => call(() => apiPut<{ metrics: Record<string, boolean> }>("/admin/settings/artisan-metric-visibility", { metrics })),
};
