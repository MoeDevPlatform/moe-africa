/**
 * API Service Layer — wraps moeApi.ts with typed endpoints
 * matching the API Documentation Addendum.
 *
 * Every function gracefully falls back to mock data when the
 * backend is unreachable, so the frontend works offline.
 */

import { apiGet, apiPost, apiPatch, apiPut, apiDelete, MoeApiError, getApiBaseUrl, getStoredAccessToken } from "./moeApi";
import { mapVerificationDocument as mapVerificationDoc } from "./verificationDocumentMetadata";
import { FALLBACK_IMAGE } from "./imageFallback";
import { normalizeProductPreviews } from "./productPreviews";
import { toEditableSizeProfiles } from "./productSizing";
import { uniqueArtisanListings } from "./artisanListings";
import { loadAdminInbox, contactDirectoryMayBeTruncated } from "./messagingInbox";
import { normalizeVariationTypes, type ProductVariationTypeDef } from "./productVariations";
import {
  Product,
  Provider,
  products as mockProducts,
  providers as mockProviders,
  getProductById as mockGetProductById,
  getProviderById as mockGetProviderById,
  getProductsByProviderId as mockGetProductsByProviderId,
  getProvidersByCategory as mockGetProvidersByCategory,
} from "@/data/mockData";

// ─── Pagination ───────────────────────────────────────────
export interface Pagination {
  page: number;
  pageSize: number;
  totalPages: number;
  totalItems: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: Pagination;
}

// ─── Auth ─────────────────────────────────────────────────

export type UserRole = "customer" | "artisan" | "admin";

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  refreshToken: string;
  user: CustomerProfile;
}

export interface VerificationRequiredResponse {
  verificationRequired: true;
  email: string;
  message: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role?: UserRole;
  /** Required for artisan signup — multi-select of service category slugs. */
  serviceCategories?: string[];
  /** Caller affirms the existing Terms of Service and Privacy Policy. */
  acceptedTerms?: boolean;
}

export const authService = {
  login: async (data: LoginRequest): Promise<LoginResult> => {
    return await apiPost<AuthResponse>("/auth/login", data);
  },

  register: async (data: RegisterRequest): Promise<RegisterResult> => {
    try {
      return await apiPost<RegisterResult>("/auth/register", data);
    } catch (err) {
      // Only fall back to mock when the network is unreachable, not on validation errors.
      if (err instanceof MoeApiError) throw err;
      console.warn("[MOE] Backend unreachable — using mock register");
      return {
        verificationRequired: true,
        email: data.email,
        message:
          "We've sent a verification link to your email. Please check your inbox or spam folder.",
      };
    }
  },
  /** One-time state for a new Google signup. Sign-in does not call this. */
  issueOAuthConsent: () =>
    apiPost<{ state: string }>("/auth/oauth-consent", { acceptedTerms: true }),
  /** Full-page redirect target for Google OAuth (item 9). */
  googleOAuthUrl: () => {
    const base = getApiBaseUrl();
    return `${base}/auth/google`;
  },
  /** Exchange a Clerk session token for MOE access/refresh tokens. */
  clerkVerify: (token: string) =>
    apiPost<AuthResponse & { isNewUser?: boolean }>("/auth/clerk-verify", { token }),
  logout: () => apiPost<void>("/auth/logout"),
  getProfile: () => apiGet<CustomerProfile>("/auth/profile"),
  updateProfile: (
    data: Partial<
      Pick<CustomerProfile, "name" | "email" | "phone" | "avatarUrl">
    >,
  ) => apiPatch<CustomerProfile>("/auth/profile", data),
  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    apiPatch<{ message?: string }>("/auth/change-password", data),
  forgotPassword: (data: { email: string }) =>
    apiPost<{ message?: string }>("/auth/forgot-password", data),
  resetPassword: (data: { token: string; newPassword: string }) =>
    apiPost<{ message?: string }>("/auth/reset-password", data),
  verifyEmail: (token: string) =>
    apiPost<{ verified: boolean; message: string }>("/auth/verify-email", { token }),
  resendVerification: (email: string) =>
    apiPost<{ message: string }>("/auth/resend-verification", { email }),
  correctSignupEmail: (data: { email: string; password: string; newEmail: string }) =>
    apiPost<{ verificationRequired: true; email: string; message: string }>(
      "/auth/correct-signup-email",
      data,
    ),
  uploadAvatar: async (file: File) => {
    validateUploadFile(file);
    const formData = new FormData();
    formData.append("file", file);
    const base = getApiBaseUrl();
    const token = getStoredAccessToken();
    const res = await fetch(`${base}/auth/profile/avatar`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    if (!res.ok) throw new MoeApiError("Upload failed", res.status);
    // Backend item 4: Cloudinary uploads return { url }. Older builds may still return { avatarUrl }.
    const body = (await res.json()) as { url?: string; avatarUrl?: string };
    return { avatarUrl: body.url ?? body.avatarUrl ?? "" };
  },
};

export type LoginResult = AuthResponse;
export type RegisterResult = VerificationRequiredResponse | AuthResponse;

export function isAuthResponse(r: LoginResult | RegisterResult): r is AuthResponse {
  return typeof (r as AuthResponse).token === "string";
}

// ─── Artisan Profile ──────────────────────────────────────

export interface ArtisanProfile {
  profileViews?: number;
  totalOrders?: number;
  /** Open orders for this artisan, including newly placed status `pending`. */
  pendingOrderCount?: number;
  id: number;
  userId: number;
  businessName: string;
  description: string;
  category: string;
  // Structured location (preferred). `location` kept for backward-compat reads only.
  country?: string;
  state?: string;
  city?: string;
  address?: string;
  location?: string;
  storeImageUrl?: string;
  coverImageUrl?: string;
  images: string[];
  rating: number;
  verified: boolean;
  featured: boolean;
  /** Admin approval workflow (item 10). New signups are `pending`. */
  status?: "pending" | "approved" | "rejected";
  /** Canonical shape is string[]; load path still tolerates legacy CSV strings. */
  serviceCategories?: string | string[];
  rushOrderEnabled?: boolean;
  rushOrderSurchargePercent?: number;
  customOrdersEnabled?: boolean;
  isCustomOrderEligible?: boolean;
  websiteUrl?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  xUrl?: string | null;
  linkedinUrl?: string | null;
  createdAt: string;
}

async function uploadFileWithAuth(
  path: string,
  file: File,
  fieldName = "file",
): Promise<Response> {
  validateUploadFile(file);
  const formData = new FormData();
  formData.append(fieldName, file);
  const base = getApiBaseUrl();
  const token = getStoredAccessToken();
  return fetch(`${base}${path}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
}

async function parseUploadUrl(res: Response): Promise<string> {
  const body = await res.json().catch(() => ({}));
  const url =
    body?.url ??
    body?.imageUrl ??
    body?.data?.url ??
    body?.data?.imageUrl ??
    body?.location ??
    body?.path;
  if (typeof url !== "string" || !url) {
    throw new MoeApiError("Image upload returned no URL", 500);
  }
  return url;
}

// Backend (local filesystem / Cloudinary) enforces: JPEG/PNG/WebP, max 5MB.
export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const UPLOAD_ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const UPLOAD_ACCEPT_ATTR = UPLOAD_ACCEPTED_TYPES.join(",");

export function validateUploadFile(file: File): void {
  if (!UPLOAD_ACCEPTED_TYPES.includes(file.type)) {
    throw new MoeApiError("Only JPEG, PNG or WebP images are allowed", 400);
  }
  if (file.size > UPLOAD_MAX_BYTES) {
    throw new MoeApiError("Image must be 5MB or smaller", 400);
  }
}

/** Verification docs: images + PDF (matches BE multer `verification` folder). */
export const VERIFICATION_ACCEPTED_TYPES = [
  ...UPLOAD_ACCEPTED_TYPES,
  "application/pdf",
];
export const VERIFICATION_ACCEPT_ATTR = VERIFICATION_ACCEPTED_TYPES.join(",");

export function validateVerificationUploadFile(file: File): void {
  if (!VERIFICATION_ACCEPTED_TYPES.includes(file.type)) {
    throw new MoeApiError(
      "Only JPEG, PNG, WebP, or PDF files are allowed for verification",
      400,
    );
  }
  if (file.size > UPLOAD_MAX_BYTES) {
    throw new MoeApiError("File must be 5MB or smaller", 400);
  }
}

export const artisanService = {
  getMyProfile: async (): Promise<ArtisanProfile> => {
    const p = await apiGet<ArtisanProfile>("/artisans/me");
    // Restore locally-stashed coverImageUrl if the backend doesn't return it yet
    if (p && !p.coverImageUrl) {
      const stashed = localStorage.getItem("moe_artisan_cover_url");
      if (stashed) p.coverImageUrl = stashed;
    }
    // Stash own userId so normalizeProvider can recognize the artisan
    // viewing their own public storefront and hydrate cover/store from cache.
    if (p?.userId != null) {
      localStorage.setItem("moe_self_user_id", String(p.userId));
    }
    return p;
  },
  updateProfile: async (
    data: Partial<ArtisanProfile> & Record<string, unknown>,
  ): Promise<ArtisanProfile> => {
    // Honor explicit clear: if caller sent coverImageUrl=null/"" wipe the
    // local stash too so it can't rehydrate on the next getMyProfile().
    if ("coverImageUrl" in data) {
      const v = data.coverImageUrl;
      if (v === null || v === "" || v === undefined) {
        localStorage.removeItem("moe_artisan_cover_url");
      }
    }
    if ("storeImageUrl" in data) {
      const v = data.storeImageUrl;
      if (v === null || v === "" || v === undefined) {
        localStorage.removeItem("moe_artisan_store_url");
      }
    }
    // Some backend DTOs reject unknown properties (whitelist). If `coverImageUrl`
    // isn't supported yet, stash it client-side and retry without it so the
    // rest of the profile still saves and the UI keeps showing the uploaded cover.
    try {
      return await apiPatch<ArtisanProfile>("/artisans/me", data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      const rejectedCover =
        "coverImageUrl" in data &&
        /coverImageUrl/i.test(msg) &&
        /should not exist|not allowed|whitelist|unexpected/i.test(msg);
      if (!rejectedCover) throw err;

      const cover = data.coverImageUrl as string | undefined;
      if (typeof cover === "string" && cover) {
        localStorage.setItem("moe_artisan_cover_url", cover);
      }
      const { coverImageUrl: _omit, ...rest } = data;
      const result = await apiPatch<ArtisanProfile>("/artisans/me", rest);
      if (result && cover) result.coverImageUrl = cover;
      return result;
    }
  },
  getMyProducts: async (page = 1, pageSize = 20): Promise<PaginatedResponse<Product>> => {
    const res = await apiGet<{ data: Record<string, any>[]; pagination: Pagination }>(
      "/artisans/me/products",
      { page, pageSize },
    );
    return {
      data: Array.isArray(res?.data) ? res.data.map(normalizeProduct) : [],
      pagination: res?.pagination ?? { page, pageSize, totalPages: 1, totalItems: 0 },
    };
  },
  createProduct: (data: Record<string, unknown>) =>
    apiPost<Product>("/artisans/me/products", data),
  updateProduct: (id: number, data: Record<string, unknown>) =>
    apiPatch<Product>(`/artisans/me/products/${id}`, data),
  /** Replace-strategy update of all variation types for a product. */
  replaceProductVariations: (id: number, variationTypes: ProductVariationTypeDef[]) =>
    apiPatch<{ variationTypes: ProductVariationTypeDef[] }>(
      `/artisans/products/${id}/variations`,
      { variationTypes },
    ),
  /** Toggle a single variation type on/off. */
  toggleProductVariationType: (id: number, typeId: string, isEnabled: boolean) =>
    apiPatch(`/artisans/products/${id}/variations/${typeId}`, { isEnabled }),
  /** Update per-option stock. */
  updateVariationOptionStock: (
    productId: number,
    typeId: string,
    optionId: string,
    stockCount: number | null,
  ) =>
    apiPatch(`/artisans/products/${productId}/variations/${typeId}/options/${optionId}`, {
      stockCount,
    }),
  deleteProduct: (id: number) => apiDelete(`/artisans/me/products/${id}`),
  uploadProductImage: async (file: File): Promise<{ url: string }> => {
    const res = await uploadFileWithAuth("/artisans/me/products/upload-image", file);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new MoeApiError(body.message || "Image upload failed", res.status);
    }
    return { url: await parseUploadUrl(res) };
  },
  uploadStoreImage: async (file: File): Promise<{ url: string }> => {
    // Prefer dedicated store endpoint; fall back to product upload when missing.
    // Field names tried in order: file (canonical), storeImage (some backends).
    let res = await uploadFileWithAuth("/artisans/me/upload-image", file, "file");
    if (res.status === 404 || res.status === 405) {
      res = await uploadFileWithAuth("/artisans/me/upload-image", file, "storeImage");
    }
    if (res.status === 404 || res.status === 405) {
      res = await uploadFileWithAuth("/artisans/me/products/upload-image", file, "file");
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new MoeApiError(body.message || "Store image upload failed", res.status);
    }
    return { url: await parseUploadUrl(res) };
  },
  uploadCoverImage: async (file: File): Promise<{ url: string }> => {
    // Try dedicated cover endpoint first; fall back to store / product upload.
    let res = await uploadFileWithAuth("/artisans/me/upload-cover", file, "file");
    if (res.status === 404 || res.status === 405) {
      res = await uploadFileWithAuth("/artisans/me/upload-cover", file, "coverImage");
    }
    if (res.status === 404 || res.status === 405) {
      res = await uploadFileWithAuth("/artisans/me/upload-image", file, "file");
    }
    if (res.status === 404 || res.status === 405) {
      res = await uploadFileWithAuth("/artisans/me/products/upload-image", file, "file");
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new MoeApiError(body.message || "Cover image upload failed", res.status);
    }
    return { url: await parseUploadUrl(res) };
  },
};

// ─── Customer Profile ─────────────────────────────────────

export interface CustomerProfile {
  id: number;
  username: string;
  name: string;
  email: string;
  phone?: string;
  avatarUrl?: string;
  role: UserRole;
  adminCapabilities?: string[];
  artisanProfile?: ArtisanProfile;
  preferences?: UserPreference;
  createdAt: string;
  /** False until an email/password account opens its verification link. */
  emailVerified?: boolean;
  /**
   * True when the UI is showing a Clerk session before (or without) a MOE
   * backend token. Authenticated MOE features still need `/auth/clerk-verify`.
   */
  isClerkUser?: boolean;
}

// ─── Preferences ──────────────────────────────────────────

export interface UserPreference {
  id: number;
  userId: number;
  categories: string[];
  styleTags: string[];
  budget: number;
  updatedAt: string;
}

export const preferencesService = {
  get: () => apiGet<UserPreference>("/customers/me/preferences"),
  update: (data: {
    categories: string[];
    styleTags: string[];
    budget: number;
  }) => apiPost<UserPreference>("/customers/me/preferences", data),
  clear: () => apiDelete("/customers/me/preferences"),
};

// ─── Products ─────────────────────────────────────────────

export interface ProductFilters {
  serviceCategoryId?: number;
  productCategoryId?: number;
  category?: string;
  subcategory?: string;
  priceMin?: number;
  priceMax?: number;
  minPrice?: number;
  maxPrice?: number;
  materials?: string;
  styleTags?: string;
  styleMatch?: "any";
  categories?: string;
  maxDeliveryDays?: number;
  country?: string;
  state?: string;
  featured?: boolean;
  collection?: string;
  isBestSeller?: boolean;
  isTrending?: boolean;
  isNewArrival?: boolean;
  sort?: string;
  page?: number;
  pageSize?: number;
  q?: string;
  audience?: "men" | "women" | "children" | "unisex";
}

export interface FilterMetadata {
  priceMin: number;
  priceMax: number;
  availableMaterials: string[];
  availableStyleTags: string[];
  availableStates: string[];
  maxDeliveryDays: number;
}

export interface ProductsResponse {
  data: Product[];
  pagination: Pagination;
  filterMeta?: FilterMetadata;
}

/** Retained for Req 20 cleanup approval — not used by `productsService.list`. */
export async function fallbackProducts(
  filters?: ProductFilters,
): Promise<ProductsResponse> {
  let filtered = [...mockProducts];

  if (filters?.category) {
    filtered = filtered.filter((p) => p.category === filters.category);
  }
  if (filters?.featured) {
    filtered = filtered.filter((p) => {
      const prov = mockGetProviderById(p.providerId);
      return prov?.featured;
    });
  }
  if (filters?.priceMin !== undefined) {
    filtered = filtered.filter(
      (p) => p.priceRange.max >= (filters.priceMin ?? 0),
    );
  }
  if (filters?.priceMax !== undefined) {
    filtered = filtered.filter(
      (p) => p.priceRange.min <= (filters.priceMax ?? Infinity),
    );
  }
  if (filters?.q) {
    const q = filters.q.toLowerCase();
    filtered = filtered.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }

  return {
    data: filtered,
    pagination: {
      page: 1,
      pageSize: filtered.length,
      totalPages: 1,
      totalItems: filtered.length,
    },
  };
}

// Normalize a backend product record into the canonical frontend `Product` shape.
// Backend may emit: price (single), priceMin/priceMax, images as string[] of urls
// or as a single imageUrl, tags as comma-separated string, providerId nested under
// artisan/provider. Frontend consumers rely on priceRange.{min,max} and images: string[].
// Keep all tolerance here so no UI has to special-case shapes.
// Logged in backend_MoeV1.md (gap #14).
const normalizeProduct = (raw: Record<string, any>): Product => {
  // Price: prefer explicit range, fall back to single price field.
  const single =
    typeof raw.price === "number"
      ? raw.price
      : typeof raw.price === "string" && raw.price !== ""
        ? Number(raw.price)
        : undefined;
  const min =
    typeof raw.priceRange?.min === "number"
      ? raw.priceRange.min
      : typeof raw.priceMin === "number"
        ? raw.priceMin
        : single ?? 0;
  const max =
    typeof raw.priceRange?.max === "number"
      ? raw.priceRange.max
      : typeof raw.priceMax === "number"
        ? raw.priceMax
        : single ?? min;

  // Images: array, single imageUrl, or empty.
  let images: string[] = [];
  const imgSources: unknown[] = [
    ...(Array.isArray(raw.images) ? raw.images : []),
    ...(Array.isArray(raw.imageUrls) ? raw.imageUrls : []),
    ...(Array.isArray(raw.photos) ? raw.photos : []),
    raw.imageUrl,
    raw.image_url,
    raw.image,
    raw.thumbnail,
    raw.thumbnailUrl,
  ];
  for (const item of imgSources) {
    if (typeof item === "string" && item.length > 0) {
      images.push(item);
    } else if (item && typeof item === "object") {
      // Backend may return [{ url }] or [{ imageUrl }] or [{ src }]
      const obj = item as Record<string, unknown>;
      const u = obj.url ?? obj.imageUrl ?? obj.src ?? obj.path;
      if (typeof u === "string" && u.length > 0) images.push(u);
    }
  }
  if (import.meta.env.DEV && images.length === 0 && (raw.id || raw.name)) {
    console.warn("[normalizeProduct] no images found for product", { id: raw.id, name: raw.name, rawKeys: Object.keys(raw) });
  }

  // Tags: array or comma-separated string.
  let tags: string[] = [];
  if (Array.isArray(raw.tags)) {
    tags = raw.tags.filter((t: unknown): t is string => typeof t === "string");
  } else if (typeof raw.tags === "string" && raw.tags) {
    tags = raw.tags.split(",").map((t: string) => t.trim()).filter(Boolean);
  }

  // Provider id may be flat or nested.
  const providerId =
    typeof raw.providerId === "number"
      ? raw.providerId
      : typeof raw.artisanId === "number"
        ? raw.artisanId
        : raw.artisan?.id ?? raw.artisan?.userId ?? raw.provider?.id ?? raw.userId ?? 0;

  return {
    id: typeof raw.id === "number" ? raw.id : Number(raw.id) || 0,
    name: raw.name ?? "",
    description: raw.description ?? "",
    priceRange: { min, max },
    currency: raw.currency ?? "NGN",
    estimatedDeliveryDays:
      typeof raw.estimatedDeliveryDays === "number" ? raw.estimatedDeliveryDays : 0,
    // Free-text delivery estimate (preferred). Falls back to formatting the
    // legacy numeric `estimatedDeliveryDays` so older products still render
    // something useful. Null when neither field is present.
    estimatedDelivery:
      typeof raw.estimatedDelivery === "string" && raw.estimatedDelivery.trim()
        ? raw.estimatedDelivery.trim()
        : typeof raw.estimatedDeliveryDays === "number" && raw.estimatedDeliveryDays > 0
          ? `${raw.estimatedDeliveryDays} days`
          : null,
    materials: raw.materials ?? "",
    tags,
    images,
    ...(typeof raw.artisanName === "string" && raw.artisanName.trim()
      ? { artisanName: raw.artisanName.trim() }
      : {}),
    category: (raw.category ?? "tailoring") as Product["category"],
    productType: typeof raw.productType === "string" ? raw.productType : null,
    fulfillmentType:
      raw.fulfillmentType === "ready_made" || raw.fulfillmentType === "made_to_order"
        ? raw.fulfillmentType
        : null,
    designedFor: Array.isArray(raw.designedFor) ? raw.designedFor : [],
    audienceClassificationStatus:
      typeof raw.audienceClassificationStatus === "string"
        ? raw.audienceClassificationStatus
        : "unclassified",
    providerId: Number(providerId) || 0,
    isCustomOrderEligible:
      raw.artisan?.isCustomOrderEligible === true ||
      raw.provider?.artisanProfile?.isCustomOrderEligible === true ||
      raw.provider?.isCustomOrderEligible === true,
    // Item 10 — preserve approval status for artisan dashboard / admin UI.
    ...(raw.status ? { status: raw.status } : {}),
    ...(typeof raw.rejectionReason === "string" ? { rejectionReason: raw.rejectionReason } : {}),
    ...(raw.customisationRequired != null ? { customisationRequired: !!raw.customisationRequired } : {}),
    stockCount:
      typeof raw.stockCount === "number"
        ? raw.stockCount
        : raw.stockCount === null
          ? null
          : undefined,
    metaTitle: typeof raw.metaTitle === "string" ? raw.metaTitle : raw.metaTitle ?? null,
    metaDescription:
      typeof raw.metaDescription === "string" ? raw.metaDescription : raw.metaDescription ?? null,
    keywords: Array.isArray(raw.keywords)
      ? raw.keywords
          .map((k: any) => ({ term: String(k?.term ?? k?.keyword?.term ?? "").trim() }))
          .filter((k: { term: string }) => k.term.length > 0)
      : [],
    ...(typeof raw.viewsToday === "number" ? { viewsToday: raw.viewsToday } : {}),
    ...(typeof raw.viewsThisWeek === "number" ? { viewsThisWeek: raw.viewsThisWeek } : {}),
    ...(typeof raw.isHighDemand === "boolean" ? { isHighDemand: raw.isHighDemand } : {}),
    ...(() => {
      const variationTypes = normalizeVariationTypes(raw.variationTypes);
      return variationTypes ? { variationTypes } : {};
    })(),
    ...(Array.isArray(raw.sizeProfiles) ? { sizeProfiles: raw.sizeProfiles } : {}),
    ...(raw.revisionStatus ? { revisionStatus: raw.revisionStatus } : {}),
    ...(raw.revisionSubmittedAt ? { revisionSubmittedAt: raw.revisionSubmittedAt } : {}),
    ...(Array.isArray(raw.changedFields) ? { changedFields: raw.changedFields } : {}),
  };
};

function uniqueProducts(rows: Product[]): Product[] {
  const seen = new Set<number>();
  const out: Product[] = [];
  for (const row of rows) {
    if (!Number.isFinite(row.id) || seen.has(row.id)) continue;
    seen.add(row.id);
    out.push(row);
  }
  return out;
}

export const productsService = {
  /**
   * Lists products from the API only. Does not silently substitute mock catalogue
   * data on failure (Req 11 / Phase 2). Callers must handle errors / empty states.
   * `fallbackProducts` remains in-module for Req 20 cleanup approval — unused here.
   */
  list: async (filters?: ProductFilters): Promise<ProductsResponse> => {
    const res = await apiGet<{ data: Record<string, any>[]; pagination: Pagination; filterMeta?: FilterMetadata }>(
      "/products",
      filters as Record<string, unknown>,
    );
    return {
      data: uniqueProducts(Array.isArray(res?.data) ? res.data.map(normalizeProduct) : []),
      pagination: res?.pagination ?? { page: 1, pageSize: 0, totalPages: 1, totalItems: 0 },
      filterMeta: res?.filterMeta,
    };
  },

  getById: async (id: number): Promise<Product | undefined> => {
    try {
      const raw = await apiGet<Record<string, any>>(`/products/${id}`);
      if (!raw) return mockGetProductById(id);
      return normalizeProduct(raw);
    } catch {
      return mockGetProductById(id);
    }
  },

  getByIds: async (ids: number[]): Promise<Product[]> => {
    if (!ids.length) return [];
    try {
      const raw = await apiGet<
        Record<string, any>[] | { data?: Record<string, any>[] }
      >("/products/by-ids", {
        ids: ids.join(","),
      });
      const rows = Array.isArray(raw) ? raw : (raw?.data ?? []);
      if (rows.length > 0) return uniqueProducts(rows.map(normalizeProduct));
    } catch {
      /* fall through to per-id fetch */
    }
    // Prefer live detail fetches over mock fallbacks so recently-viewed works.
    const fetched = await Promise.all(
      ids.map((id) => productsService.getById(id).catch(() => undefined)),
    );
    return fetched.filter((p): p is Product => Boolean(p));
  },

  getByProvider: async (providerId: number): Promise<Product[]> => {
    try {
      const res = await apiGet<{ data: Record<string, any>[] }>(
        `/service-providers/${providerId}/products`,
      );
      return uniqueProducts(Array.isArray(res?.data) ? res.data.map(normalizeProduct) : []);
    } catch {
      return mockGetProductsByProviderId(providerId);
    }
  },

  getRecommendations: async (params?: {
    categories?: string;
    styleTags?: string;
    budget?: number;
  }): Promise<ProductsResponse> => {
    try {
      const res = await apiGet<{ data: Record<string, any>[]; pagination: Pagination }>(
        "/products/recommendations",
        params as Record<string, unknown>,
      );
      return {
        data: Array.isArray(res?.data) ? res.data.map(normalizeProduct) : [],
        pagination: res?.pagination ?? { page: 1, pageSize: 0, totalPages: 1, totalItems: 0 },
      };
    } catch {
      return fallbackProducts();
    }
  },
};

// ─── Providers ────────────────────────────────────────────

export interface ProviderFilters {
  category?: string;
  country?: string;
  state?: string;
  city?: string;
  styleTags?: string;
  featured?: boolean;
  minRating?: number;
  isCustomOrderEligible?: boolean;
  sort?: string;
  page?: number;
  pageSize?: number;
  q?: string;
  search?: string;
}

export interface ProvidersResponse {
  data: Provider[];
  pagination: Pagination;
}

async function fallbackProviders(
  filters?: ProviderFilters,
): Promise<ProvidersResponse> {
  let filtered = [...mockProviders];
  if (filters?.category) {
    filtered = mockGetProvidersByCategory(filters.category);
  }
  if (filters?.featured) {
    filtered = filtered.filter((p) => p.featured);
  }
  return {
    data: filtered,
    pagination: {
      page: 1,
      pageSize: filtered.length,
      totalPages: 1,
      totalItems: filtered.length,
    },
  };
}

// Normalize backend field aliases on a single provider record.
// Backend may return businessName/description/storeImageUrl instead of
// the canonical brandName/about/heroImage. Keep all tolerance here so
// every consumer (cards, lists, detail page) renders consistently.
//
// Self-view fallback: if this record belongs to the currently signed-in
// artisan AND the backend hasn't returned cover/store image yet, hydrate
// from the locally-stashed values so the artisan can at least preview
// their own storefront. Other visitors require the backend to actually
// return these fields (see backend_MoeV1.md).
const getSelfArtisanFallback = (raw: Record<string, any>) => {
  try {
    const selfId = localStorage.getItem("moe_self_user_id");
    if (!selfId) return null;
    const rawUserId = raw.userId ?? raw.user?.id;
    if (rawUserId == null) return null;
    if (String(selfId) !== String(rawUserId)) return null;
    return {
      coverImageUrl: localStorage.getItem("moe_artisan_cover_url") || "",
      storeImageUrl: localStorage.getItem("moe_artisan_store_url") || "",
    };
  } catch {
    return null;
  }
};

const normalizeProvider = (raw: Record<string, any>): Provider => {
  const selfFallback = getSelfArtisanFallback(raw);
  const productCount =
    typeof raw.productCount === "number"
      ? raw.productCount
      : typeof raw._count?.products === "number"
        ? raw._count.products
        : Array.isArray(raw.products)
          ? raw.products.length
          : undefined;
  // Issue #5 — accept aliases until backend standardises on
  // `averageRating` + `reviewCount` (tracked in backendRequirements.md).
  // Coerce numeric strings — public-info sometimes returns ratings as strings,
  // which previously collapsed to 0 and broke Highest Rated sorting.
  const coerceRating = (v: unknown): number | null => {
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() !== "") {
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  };
  const ratingValue =
    coerceRating(raw.averageRating)
    ?? coerceRating(raw.rating)
    ?? coerceRating(raw.avgRating)
    ?? 0;
  const reviewCountValue =
    coerceRating(raw.reviewCount)
    ?? coerceRating(raw.reviewsCount)
    ?? coerceRating(raw.numReviews)
    ?? coerceRating(raw._count?.reviews)
    ?? 0;
  return {
    ...(raw as Provider),
    brandName: raw.brandName ?? raw.businessName ?? raw.name ?? "",
    about: raw.about ?? raw.description ?? raw.bio ?? "",
    heroImage:
      raw.coverImageUrl ??
      raw.heroImage ??
      raw.storeImageUrl ??
      (Array.isArray(raw.images) && raw.images.length > 0 ? raw.images[0] : "") ??
      selfFallback?.coverImageUrl ??
      selfFallback?.storeImageUrl ??
      "",
    city: raw.city ?? raw.businessCity ?? raw.businessAddress?.city ?? "",
    state: raw.state ?? raw.businessState ?? raw.businessAddress?.state ?? "",
    category: raw.category ?? "",
    styleTags: Array.isArray(raw.styleTags) ? raw.styleTags : [],
    rating: ratingValue,
    reviewCount: reviewCountValue,
    ...(typeof raw.createdAt === "string" ? { createdAt: raw.createdAt } : {}),
    ...({ averageRating: ratingValue } as Record<string, unknown>),
    ...(productCount !== undefined ? { productCount } : {}),
    productPreviews: normalizeProductPreviews(raw),
    ...(raw.userId != null ? { userId: raw.userId } : {}),
    customOrdersEnabled: Boolean(
      raw.isCustomOrderEligible ?? raw.customOrdersEnabled ?? false,
    ),
    isCustomOrderEligible: raw.isCustomOrderEligible === true,
    ...(raw.customOrderApprovedAt != null
      ? { customOrderApprovedAt: raw.customOrderApprovedAt }
      : {}),
  };
};

export const providersService = {
  /** Custom Orders discovery only; never use this ranking for homepage curation. */
  listCustomOrderRanked: async (): Promise<Provider[]> => {
    const res = await apiGet<{ data?: Record<string, any>[] } | Record<string, any>[]>("/artisans", { isCustomOrderEligible: true, sort: "customOrderRank" });
    const rows = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
    return uniqueArtisanListings(rows.map(normalizeProvider).filter((provider) => provider.isCustomOrderEligible === true));
  },
  list: async (filters?: ProviderFilters): Promise<ProvidersResponse> => {
    try {
      const res = await apiGet<{ data: Record<string, any>[]; pagination: Pagination }>(
        "/service-providers/public-info",
        filters as Record<string, unknown>,
      );
      return {
        data: Array.isArray(res?.data) ? uniqueArtisanListings(res.data.map(normalizeProvider)) : [],
        pagination: res?.pagination ?? { page: 1, pageSize: 0, totalPages: 1, totalItems: 0 },
      };
    } catch {
      return fallbackProviders(filters);
    }
  },

  /**
   * Strict search used by filtered artisan listings: walks every server page
   * (server applies category/featured/country/state) and THROWS on failure so
   * callers can show an error instead of silently swapping in mock data.
   */
  searchAll: async (filters: Record<string, unknown>): Promise<Provider[]> => {
    const out: Provider[] = [];
    let page = 1;
    for (;;) {
      const res = await apiGet<{ data: Record<string, any>[]; pagination?: Pagination }>(
        "/service-providers/public-info",
        { ...filters, page, pageSize: 100 },
      );
      const rows = Array.isArray(res?.data) ? res.data : [];
      out.push(...rows.map(normalizeProvider));
      const totalPages = res?.pagination?.totalPages ?? 1;
      if (page >= totalPages || rows.length === 0) break;
      page += 1;
    }
    return uniqueArtisanListings(out);
  },

  getById: async (id: number): Promise<Provider | undefined> => {
    try {
      const raw = await apiGet<Record<string, any>>(`/service-providers/${id}/public-info`);
      if (!raw) return mockGetProviderById(id);
      return normalizeProvider(raw);
    } catch {
      return mockGetProviderById(id);
    }
  },

  getByCategory: async (category: string): Promise<Provider[]> => {
    try {
      const res = await apiGet<{ data: Record<string, any>[] }>(
        "/service-providers/public-info",
        { category },
      );
      return Array.isArray(res?.data) ? uniqueArtisanListings(res.data.map(normalizeProvider)) : [];
    } catch {
      return mockGetProvidersByCategory(category);
    }
  },

  getRecommendations: async (params?: {
    categories?: string;
    styleTags?: string;
    budget?: number;
  }): Promise<ProvidersResponse> => {
    try {
      const res = await apiGet<{ data: Record<string, any>[]; pagination: Pagination }>(
        "/service-providers/recommendations",
        params as Record<string, unknown>,
      );
      return {
        data: Array.isArray(res?.data) ? uniqueArtisanListings(res.data.map(normalizeProvider)) : [],
        pagination: res?.pagination ?? { page: 1, pageSize: 0, totalPages: 1, totalItems: 0 },
      };
    } catch {
      return fallbackProviders();
    }
  },
};

// ─── Reviews ──────────────────────────────────────────────

export interface Review {
  id: number;
  providerId: number;
  customerId: number;
  orderId?: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export const reviewsService = {
  getByProvider: async (
    providerId: number,
  ): Promise<PaginatedResponse<Review>> => {
    try {
      return await apiGet<PaginatedResponse<Review>>(
        `/service-providers/${providerId}/reviews`,
      );
    } catch {
      return {
        data: [],
        pagination: { page: 1, pageSize: 0, totalPages: 0, totalItems: 0 },
      };
    }
  },
  create: (
    providerId: number,
    data: { rating: number; comment: string; orderId?: string },
  ) => apiPost<Review>(`/service-providers/${providerId}/reviews`, data),
};

// ─── Product Reviews ──────────────────────────────────────
// New per-product review endpoints (see backendRequirements.md).
// All methods fail soft so the UI can render an empty state rather than crash.

export interface ProductReview {
  id: number;
  rating: number;
  review: string | null;
  reviewerName: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ProductReviewsResponse {
  data: ProductReview[];
  averageRating: number;
  totalReviews: number;
  pagination: Pagination;
}

export interface MyProductReview {
  id: number;
  rating: number;
  review: string | null;
}

export const productReviewsService = {
  list: async (
    productId: number,
    page = 1,
    pageSize = 5,
  ): Promise<ProductReviewsResponse> => {
    try {
      const res = await apiGet<ProductReviewsResponse>(
        `/products/${productId}/reviews`,
        { page, pageSize },
      );
      return {
        data: Array.isArray(res?.data) ? res.data : [],
        averageRating: typeof res?.averageRating === "number" ? res.averageRating : 0,
        totalReviews: typeof res?.totalReviews === "number" ? res.totalReviews : 0,
        pagination:
          res?.pagination ?? { page, pageSize, totalPages: 0, totalItems: 0 },
      };
    } catch {
      return {
        data: [],
        averageRating: 0,
        totalReviews: 0,
        pagination: { page, pageSize, totalPages: 0, totalItems: 0 },
      };
    }
  },

  mine: async (productId: number): Promise<MyProductReview | null> => {
    try {
      const res = await apiGet<MyProductReview>(
        `/products/${productId}/reviews/mine`,
      );
      return res ?? null;
    } catch (err) {
      // 404 → user has not reviewed yet. Any other error → treat as no review.
      return null;
    }
  },

  submit: (
    productId: number,
    data: { rating: number; review?: string },
  ) => apiPost<MyProductReview>(`/products/${productId}/reviews`, data),

  update: (
    productId: number,
    data: { rating: number; review?: string },
  ) => apiPatch<MyProductReview>(`/products/${productId}/reviews/mine`, data),
};

// ─── Orders ───────────────────────────────────────────────

export interface OrderItem {
  productId: number | string;
  customizationId?: number;
  quantity: number;
  finalPrice?: number;
  rushOrder?: boolean;
  selectedVariations?: Record<string, string>;
  selectedVariants?: Record<string, string>;
  customisation?: Record<string, string | string[]>;
  selectedSizing?: import("@/lib/productSizing").ProductSizingSelection | import("@/lib/productSizing").ProductSizingSnapshot;
}

export interface ShippingAddress {
  firstName: string;
  lastName: string;
  phone: string;
  address?: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  country: string;
  postalCode?: string;
}

export interface OrderStatusHistoryEntry {
  status: string;
  note?: string | null;
  createdAt: string;
}

export type ReadinessWorkflowStatus =
  | "awaiting_response"
  | "overdue"
  | "submitted"
  | "under_review"
  | "changes_requested"
  | "approved"
  | "rejected"
  | "cannot_fulfil";

export interface OrderReadinessSummary {
  workflowStatus: ReadinessWorkflowStatus;
  assessmentType: "standard" | "detailed";
  assignedAt: string | null;
  responseDeadline: string | null;
  msRemaining: number | null;
  extendedAt?: string | null;
  extensionHours?: number | null;
  extensionReason?: string | null;
  highValueThresholdNgn?: number;
}

export interface OrderReadinessBundle {
  orderId: number;
  readiness: OrderReadinessSummary | null;
  customerRequirements: {
    productName: string | null;
    productImage: string | null;
    quantity: number;
    price: number | null;
    currency: string;
    isCustomOrder: boolean;
    customisationData: unknown;
    estimatedDelivery: string | null;
    rushOrder: boolean;
    shipping: { city: string | null; state: string | null; country: string | null };
  };
  assessments: Array<{
    id: number;
    version: number;
    type: string;
    status: string;
    payload: Record<string, unknown>;
    cannotFulfil: boolean;
    cannotFulfilReason: string | null;
    acknowledgedRequirements: boolean;
    submittedAt: string | null;
    evidence: Array<{
      id: number;
      name: string;
      mimeType: string;
      bytes: number | null;
      kind: string;
      url: string;
    }>;
    reviews: Array<{
      id: number;
      reviewerId: number;
      decision: string;
      reason: string | null;
      createdAt: string;
    }>;
  }>;
  events: Array<{
    id: number;
    action: string;
    actorId: number | null;
    detail: unknown;
    createdAt: string;
  }>;
}

export interface Order {
  id: string;
  orderNumber?: string;
  customerId: number;
  productId: number;
  productName: string;
  customerName: string | null;
  customerEmail: string | null;
  artisanName: string | null;
  artisanEmail: string | null;
  currentStatus: string;
  productImage: string;
  providerId: number;
  providerName: string;
  customizationId?: number;
  isCustomOrder: boolean;
  fulfillmentType?: "ready_made" | "made_to_order" | null;
  customisationData?: Record<string, unknown> | null;
  status:
    | "pending"
    | "confirmed"
    | "in_progress"
    | "ready"
    | "shipped"
    | "delivered"
    | "cancelled"
    | "approved"
    | "rejected"
    | "awaiting_payment"
    | "completed";
  price: number;
  currency: string;
  shippingAddress: ShippingAddress;
  paymentMethod:
    | "paystack"
    | "flutterwave"
    | "card"
    | "bank_transfer"
    | "cod"
    | "pay_on_delivery"
    | "simulated";
  paymentReference?: string;
  paymentStatus: "unpaid" | "pending" | "paid" | "failed" | "refunded";
  isTestOrder?: boolean;
  testReference?: string | null;
  simulatedPaymentStatus?: string | null;
  estimatedDelivery?: string;
  statusHistory?: OrderStatusHistoryEntry[];
  readiness?: OrderReadinessSummary | null;
  production?: OrderProductionSummary | null;
  customerRating?: number | null;
  customerReview?: string | null;
  rushOrder?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TestOrderOptionUser {
  id: number;
  name: string;
  email: string;
  artisanProfile?: { brandName?: string | null; businessName?: string | null } | null;
}

export interface TestOrderOptionProduct {
  id: number;
  name: string;
  price: number | null;
  currency: string;
  providerId: number | null;
  images: string[];
  imageUrl?: string | null;
}

export interface TestOrderSummary {
  id: number;
  testReference: string;
  label: "TEST ORDER";
  customerId: number;
  customerName: string | null;
  artisanId: number;
  artisanName: string | null;
  currentStatus: string;
  productId: number;
  productName: string;
  price: number;
  currency: string;
  simulatedPaymentStatus: string;
  readinessStatus: string | null;
  initialPayoutStatus: string | null;
  productionStatus: string | null;
  qualityStatus: string | null;
  deliveryStatus: string | null;
  finalPayoutStatus: string;
  simulationTimeScenario: string | null;
  transfers: Array<{ id: number; amount: number; currency: string; status: string; isSimulated: boolean }>;
  createdAt: string;
}

export const testOrdersService = {
  config: () => apiGet<{ enabled: true; environment: string; database: string }>("/admin/test-orders/config"),
  options: () => apiGet<{ customers: TestOrderOptionUser[]; artisans: TestOrderOptionUser[]; products: TestOrderOptionProduct[] }>("/admin/test-orders/options"),
  list: () => apiGet<TestOrderSummary[]>("/admin/test-orders"),
  create: (body: { productId: number; artisanId: number; customerId: number; quantity?: number }) =>
    apiPost<TestOrderSummary>("/admin/test-orders", body),
  recordPayout: (orderId: number, amount?: number) =>
    apiPost(`/admin/test-orders/${orderId}/payouts/record`, amount == null ? {} : { amount }),
  verifyPayout: (orderId: number, transferId: number) =>
    apiPost(`/admin/test-orders/${orderId}/payouts/${transferId}/verify`, {}),
  setTimeScenario: (orderId: number, scenario: string) =>
    apiPost<TestOrderSummary>(`/admin/test-orders/${orderId}/time-scenario`, { scenario }),
  cleanup: (orderId: number) => apiDelete<{ deleted: boolean; orderId: number }>(`/admin/test-orders/${orderId}`),
};

export type ArtisanPayoutStatus =
  | "requested"
  | "amount_approved"
  | "recorded"
  | "verified"
  | "rejected"
  | "disputed"
  | "reversed"
  | "not_required";

export interface OrderProductionSummary {
  payoutStatus: ArtisanPayoutStatus | null;
  fundingRequired: boolean;
  requestedAmount: number | null;
  approvedAmount: number | null;
  currency: string | null;
  verifiedTotal: number;
  disputeFlag: boolean;
  productionStartedAt: string | null;
  productionDeadline: string | null;
  productionOriginalDeadline?: string | null;
  productionDurationDays: number | null;
  msElapsed?: number | null;
  msRemaining?: number | null;
  overdue?: boolean;
  qualityReviewStatus?: string | null;
  fulfillmentStatus?: string | null;
  customerRating?: number | null;
  customerReview?: string | null;
  awaitingInitialPayout: boolean;
  readyToStart: boolean;
  displayLabel: string | null;
}

export interface ArtisanPayoutBundle {
  orderId: number;
  readinessWorkflowStatus: string | null;
  productionStartedAt: string | null;
  productionDeadline: string | null;
  productionDurationDays: number | null;
  customerPaymentStatus: string;
  startWork: {
    eligible: boolean;
    reason: string | null;
    code: string | null;
    alreadyStarted: boolean;
  };
  limitPolicy: {
    configured: boolean;
    currencyRule: { maxAbsolute?: number | null; maxRatio?: number | null } | null;
  };
  payout: {
    id: number;
    status: ArtisanPayoutStatus;
    currency: string;
    requestedAmount: number | null;
    approvedAmount: number | null;
    amountApprovedById: number | null;
    amountApprovedAt: string | null;
    amountApprovalReason: string | null;
    exceptionApproved: boolean;
    exceptionReason: string | null;
    limitPolicyStatus: string | null;
    fundingRequired: boolean;
    disputeFlag: boolean;
    disputeNotes: string | null;
    verifiedTotal: number;
    transfers: Array<{
      id: number;
      amount: number;
      currency: string;
      transferDate: string;
      payeeName: string;
      payeeDetails: string | null;
      externalReference: string;
      status: string;
      recordedById: number;
      recordedAt: string;
      verifiedById: number | null;
      verifiedAt: string | null;
      verificationNotes: string | null;
      rejectionReason: string | null;
      evidence: Array<{
        id: number;
        name: string;
        mimeType: string;
        bytes: number | null;
        kind: string;
        url: string;
      }>;
    }>;
    events: Array<{
      id: number;
      action: string;
      actorId: number | null;
      detail: unknown;
      createdAt: string;
    }>;
  } | null;
}

export interface CreateOrderRequest {
  customerId?: number;
  items: OrderItem[];
  shippingAddress: ShippingAddress;
  paymentMethod:
    | "paystack"
    | "flutterwave"
    | "card"
    | "bank_transfer"
    | "cod"
    | "pay_on_delivery"
    | "simulated";
  currency: string;
}

/**
 * Service-layer mapper: normalises any backend Order shape mismatch into our
 * canonical `Order` interface. Keep all defensive normalisation here so UI
 * components never have to.
 *
 * Known/expected backend shape variations (logged in backend_MoeV1.md):
 *   - `productName` may arrive as `product.name`
 *   - `providerName` may arrive as `provider.name` or `provider.businessName`
 *   - `productImage` may arrive as `product.images[0]`
 *   - `price` may arrive as `totalAmount` or `finalPrice`
 */
function normalizeOrder(raw: Record<string, unknown>): Order {
  const r = raw as Record<string, unknown> & {
    product?: { name?: string; images?: string[] };
    provider?: { name?: string; businessName?: string };
  };
  return {
    id: String(r.id ?? ""),
    customerId: Number(r.customerId ?? 0),
    customerName: (r.customerName as string | null) ?? null,
    customerEmail: (r.customerEmail as string | null) ?? null,
    artisanName: (r.artisanName as string | null) ?? null,
    artisanEmail: (r.artisanEmail as string | null) ?? null,
    currentStatus: (r.currentStatus as string) ?? (r.status as string) ?? "pending",
    productId: Number(r.productId ?? 0),
    productName: (r.productName as string) ?? r.product?.name ?? "Unknown product",
    productImage:
      (r.productImage as string) ?? r.product?.images?.[0] ?? FALLBACK_IMAGE,
    providerId: Number(r.providerId ?? 0),
    providerName:
      (r.providerName as string) ??
      r.provider?.name ??
      r.provider?.businessName ??
      "Unknown artisan",
    customizationId: r.customizationId as number | undefined,
    isCustomOrder: Boolean(r.isCustomOrder ?? false),
    fulfillmentType:
      r.fulfillmentType === "ready_made" || r.fulfillmentType === "made_to_order"
        ? r.fulfillmentType
        : null,
    status: (r.status as Order["status"]) ?? "pending",
    price: Number(r.price ?? r.totalAmount ?? r.finalPrice ?? 0),
    currency: (r.currency as string) ?? "NGN",
    shippingAddress: (r.shippingAddress as ShippingAddress) ?? {
      firstName: "", lastName: "", phone: "",
      addressLine1: "", city: "", state: "", country: "",
    },
    paymentMethod: (r.paymentMethod as Order["paymentMethod"]) ?? "bank_transfer",
    paymentReference: r.paymentReference as string | undefined,
    paymentStatus: (r.paymentStatus as Order["paymentStatus"]) ?? "unpaid",
    orderNumber: (r.orderNumber as string) ?? undefined,
    estimatedDelivery: (r.estimatedDelivery as string) ?? undefined,
    customisationData: (r.customisationData as Record<string, unknown> | null) ?? null,
    rushOrder: Boolean(r.rushOrder ?? false),
    readiness: (r.readiness as OrderReadinessSummary | null) ?? null,
    production: (r.production as OrderProductionSummary | null) ?? null,
    customerRating: (r.customerRating as number | null | undefined) ?? null,
    customerReview: (r.customerReview as string | null | undefined) ?? null,
    statusHistory: Array.isArray(r.statusHistory)
      ? (r.statusHistory as OrderStatusHistoryEntry[])
      : Array.isArray(r.history)
        ? (r.history as OrderStatusHistoryEntry[])
        : undefined,
    createdAt: (r.createdAt as string) ?? new Date().toISOString(),
    updatedAt: (r.updatedAt as string) ?? new Date().toISOString(),
  };
}

export const ORDER_STATUS_TRANSITIONS: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["in_progress", "cancelled"],
  in_progress: ["ready", "cancelled"],
  ready: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  cancelled: [],
  approved: ["shipped", "cancelled"],
  rejected: ["cancelled"],
};

export const isActiveOrderStatus = (status: string) =>
  !["delivered", "completed", "cancelled", "rejected"].includes(status);

export type ArtisanOrderView = "all" | "new" | "pending" | "completed";

export interface ArtisanOrderSummary {
  new: number;
  pending: number;
  completed: number;
  all: number;
}

export const ordersService = {
  simulationCapability: async (): Promise<{ eligible: boolean; paymentMethod?: "simulated" }> =>
    apiGet<{ eligible: boolean; paymentMethod?: "simulated" }>("/orders/simulation-capability"),
  list: async (params?: {
    status?: string;
    view?: ArtisanOrderView;
    isCustomOrder?: boolean;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResponse<Order> & { total?: number; summary?: ArtisanOrderSummary }> => {
    const res = await apiGet<
      PaginatedResponse<Record<string, unknown>> & { total?: number; summary?: ArtisanOrderSummary }
    >(
      "/orders",
      params as Record<string, unknown>,
    );
    return {
      ...res,
      data: (res.data ?? []).map(normalizeOrder),
    };
  },
  getById: async (id: string): Promise<Order> => {
    const raw = await apiGet<Record<string, unknown>>(`/orders/${id}`);
    return normalizeOrder(raw);
  },
  create: async (data: CreateOrderRequest) => {
    return apiPost<Order>("/orders", data);
  },
  update: async (
    id: string,
    data: {
      status?: string;
      paymentStatus?: string;
      paymentReference?: string;
    },
  ) => {
    return apiPatch<Order>(`/orders/${id}`, data);
  },
  /** Artisan/admin status change. Customers stay on PATCH /orders/:id. */
  updateStatus: (id: string, status: string) =>
    apiPatch<Order>(`/orders/${id}/status`, { status }),
  getReadiness: (id: string) =>
    apiGet<OrderReadinessBundle>(`/orders/${id}/readiness`),
  getArtisanPayout: (id: string) =>
    apiGet<ArtisanPayoutBundle>(`/orders/${id}/artisan-payout`),
  startWork: (id: string) =>
    apiPost<{
      orderId: number;
      alreadyStarted: boolean;
      productionStartedAt: string;
      productionDeadline: string | null;
      status: string;
    }>(`/orders/${id}/start-work`, {}),
  getProduction: (id: string) => apiGet(`/orders/${id}/production`),
  submitProductionProgress: async (
    id: string,
    body: { note: string; percentComplete?: number },
    files: File[] = [],
  ) => {
    const form = new FormData();
    form.append("note", body.note);
    if (body.percentComplete != null) {
      form.append("percentComplete", String(body.percentComplete));
    }
    for (const file of files) form.append("files", file);
    const base = getApiBaseUrl();
    const token = getStoredAccessToken();
    const res = await fetch(`${base}/orders/${id}/production/progress`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new MoeApiError(
        (json as { message?: string })?.message || "Failed to submit progress",
        res.status,
      );
    }
    return json;
  },
  getQuality: (id: string) => apiGet(`/orders/${id}/quality`),
  submitQuality: async (
    id: string,
    body: {
      description: string;
      specsConfirmed: boolean;
      outstandingIssues?: string;
    },
    files: File[] = [],
  ) => {
    const form = new FormData();
    form.append("description", body.description);
    form.append("specsConfirmed", body.specsConfirmed ? "true" : "false");
    if (body.outstandingIssues) form.append("outstandingIssues", body.outstandingIssues);
    for (const file of files) form.append("files", file);
  const base = getApiBaseUrl();
    const token = getStoredAccessToken();
    const res = await fetch(`${base}/orders/${id}/quality/submissions`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new MoeApiError(
        (json as { message?: string })?.message || "Failed to submit quality review",
        res.status,
      );
    }
    return json;
  },
  updateFulfillment: (id: string, status: string, note?: string) =>
    apiPost(`/orders/${id}/fulfillment`, { status, note }),
  acceptDelivery: (id: string, body: { rating?: number; review?: string } = {}) =>
    apiPost(`/orders/${id}/delivery/accept`, body),
  submitOrderReview: (id: string, body: { rating: number; review?: string }) =>
    apiPost(`/orders/${id}/review`, body),
  updateOrderReview: (id: string, body: { rating: number; review?: string }) =>
    apiPost(`/orders/${id}/review/update`, body),
  disputeDelivery: (id: string, body: { description: string; issueType?: string }) =>
    apiPost(`/orders/${id}/delivery/dispute`, body),
  getMilestones: (id: string) => apiGet(`/orders/${id}/artisan-payout/milestones`),
  submitReadiness: async (
    id: string,
    body: {
      cannotFulfil?: boolean;
      cannotFulfilReason?: string;
      acknowledgedRequirements?: boolean;
      reviewedRequirementsAt?: string;
      payload?: Record<string, unknown>;
    },
    files: File[] = [],
  ) => {
    const form = new FormData();
    if (body.cannotFulfil) form.append("cannotFulfil", "true");
    if (body.cannotFulfilReason) form.append("cannotFulfilReason", body.cannotFulfilReason);
    if (body.acknowledgedRequirements) form.append("acknowledgedRequirements", "true");
    if (body.reviewedRequirementsAt) {
      form.append("reviewedRequirementsAt", body.reviewedRequirementsAt);
    }
    form.append("payload", JSON.stringify(body.payload ?? {}));
    for (const file of files) form.append("files", file);
    const base = getApiBaseUrl();
    const token = getStoredAccessToken();
    const res = await fetch(`${base}/orders/${id}/readiness/assessments`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new MoeApiError(
        (json as { message?: string })?.message || "Failed to submit readiness",
        res.status,
      );
    }
    return json;
  },
  getTracking: async (id: string) => {
    try {
      return await apiGet<{
        status: string;
        estimatedDelivery?: string;
        history: OrderStatusHistoryEntry[];
      }>(`/orders/${id}/tracking`);
    } catch {
      const order = await ordersService.getById(id);
      return {
        status: order.status,
        estimatedDelivery: order.estimatedDelivery,
        history: order.statusHistory ?? [
          { status: order.status, createdAt: order.updatedAt ?? order.createdAt },
        ],
      };
    }
  },
};

// ─── Customization Orders ─────────────────────────────────

export interface CreateCustomizationRequest {
  productId: number;
  customerId?: number;
  selectedVariants: Record<string, string>;
  selectedSize: string;
  selectedBodyType?: string;
  selectedFootType?: string;
  measurements: Record<string, string>;
  notes?: string;
  rushOrder: boolean;
}

export interface CustomizationOrder {
  id: number;
  productId: number;
  customerId: number;
  selectedVariants: Record<string, string>;
  selectedSize: string;
  selectedBodyType?: string;
  selectedFootType?: string;
  measurements: Record<string, string>;
  notes?: string;
  basePrice: number;
  variantModifierTotal: number;
  customizationFee: number;
  finalPrice: number;
  rushOrder: boolean;
  rushOrderCost: number;
  estimatedDeliveryDays: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export const customizationService = {
  create: (data: CreateCustomizationRequest) =>
    apiPost<CustomizationOrder>("/customization-orders", data),
  getById: (id: number) =>
    apiGet<CustomizationOrder>(`/customization-orders/${id}`),
};

// ─── Custom Order Requests ────────────────────────────────

export interface CustomOrderRequest {
  providerId: number;
  productId?: number;
  description: string;
  material?: string;
  color?: string;
  fittingStyle?: string;
  measurements?: Record<string, string>;
  additionalNotes?: string;
  referenceImageUrl?: string;
}

/** Sprint custom-order commission payload (POST /custom-orders). */
export interface CustomOrderCommissionRequest {
  artisanId: number | string;
  description: string;
  referenceImages?: string[];
  budget?: number;
  budgetMin?: number;
  budgetMax?: number;
  deadline?: string;
  specialInstructions?: string;
  /** UI-only: used to pick field sets; not sent to POST /custom-orders. */
  category?: string;
  /** UI alias — mapped to `categoryFields` on the wire. */
  categoryDetails?: Record<string, string>;
  categoryFields?: Record<string, unknown>;
}

export interface CustomOrderRecord {
  id: string;
  artisanId: string | number;
  customerId: string | number;
  description: string;
  referenceImages: string[];
  budget?: number | null;
  budgetMin?: number | null;
  budgetMax?: number | null;
  deadline?: string | null;
  status:
    | "in_review"
    | "pending"
    | "accepted"
    | "declined"
    | "in_progress"
    | "completed"
    | "cancelled";
  artisanResponse?: string | null;
  createdAt?: string;
  updatedAt?: string;
  artisanName?: string;
  customerName?: string;
}

export const customOrderService = {
  create: (data: CustomOrderRequest) =>
    apiPost<{ id: number; status: string }>("/orders/custom-requests", data),
  /** New commission flow — requires artisan isCustomOrderEligible. */
  createCommission: async (data: CustomOrderCommissionRequest) => {
    const categoryFields =
      data.categoryFields ??
      (data.categoryDetails && Object.keys(data.categoryDetails).length
        ? data.categoryDetails
        : undefined);
    // Nest ValidationPipe forbids unknown props — never send `category` / `categoryDetails`.
    const payload: Record<string, unknown> = {
      artisanId: Number(data.artisanId),
      description: data.description,
      ...(data.referenceImages?.length
        ? { referenceImages: data.referenceImages }
        : {}),
      ...(data.budget != null ? { budget: data.budget } : {}),
      ...(data.budgetMin != null ? { budgetMin: data.budgetMin } : {}),
      ...(data.budgetMax != null ? { budgetMax: data.budgetMax } : {}),
      ...(data.deadline ? { deadline: data.deadline } : {}),
      ...(data.specialInstructions
        ? { specialInstructions: data.specialInstructions }
        : {}),
      ...(categoryFields ? { categoryFields } : {}),
    };
    try {
      return await apiPost<CustomOrderRecord>("/custom-orders", payload);
    } catch (err) {
      // Soft fallback to legacy endpoint shape while BE rolls out.
      // Structured requests must not silently lose fields on the legacy endpoint.
      if (
        categoryFields ||
        data.budgetMin != null ||
        data.budgetMax != null ||
        data.specialInstructions
      ) {
        throw err;
      }
      if (err instanceof MoeApiError && (err.status === 404 || err.status === 405)) {
        return customOrderService.create({
          providerId: Number(data.artisanId),
          description: data.description,
          additionalNotes: [
            data.budget != null ? `Budget: ₦${data.budget}` : null,
            data.budgetMin != null || data.budgetMax != null
              ? `Budget: ₦${data.budgetMin ?? "?"} – ₦${data.budgetMax ?? "?"}`
              : null,
            data.deadline ? `Deadline: ${data.deadline}` : null,
            data.specialInstructions
              ? `Instructions: ${data.specialInstructions}`
              : null,
          ]
            .filter(Boolean)
            .join("\n"),
          referenceImageUrl: data.referenceImages?.[0],
        }) as unknown as Promise<CustomOrderRecord>;
      }
      throw err;
    }
  },
  listForArtisan: () => apiGet<CustomOrderRecord[]>("/artisans/me/custom-orders"),
  listMine: async (): Promise<CustomOrderRecord[]> => {
    const res = await apiGet<
      CustomOrderRecord[] | { data?: CustomOrderRecord[]; items?: CustomOrderRecord[] }
    >("/custom-orders/me");
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.data)) return res.data;
    if (Array.isArray(res?.items)) return res.items;
    return [];
  },
  respond: (id: string, body: { status: "accepted" | "declined"; artisanResponse?: string }) =>
    apiPatch<CustomOrderRecord>(`/artisans/me/custom-orders/${id}`, body),
  /** Admin sends a reviewed request on to the artisan. */
  releaseToArtisan: (id: string) =>
    apiPost<CustomOrderRecord>(`/admin/custom-orders/${id}/release`, {}),
  listAdmin: async (params?: {
    page?: number;
    pageSize?: number;
    status?: string;
    q?: string;
  }): Promise<{ items: CustomOrderRecord[]; page?: number; pageSize?: number; total?: number; totalPages?: number }> => {
    const res = await apiGet<
      | CustomOrderRecord[]
      | {
          items?: Array<Record<string, unknown>>;
          data?: Array<Record<string, unknown>>;
        }
    >("/admin/custom-orders", params as Record<string, unknown>);
    const rows = Array.isArray(res)
      ? res
      : Array.isArray(res?.items)
        ? res.items
        : Array.isArray(res?.data)
          ? res.data
          : [];
    return { items: rows.map((raw) => {
      const r = raw as Record<string, unknown>;
      const summary =
        typeof r.categoryFieldsSummary === "string"
          ? r.categoryFieldsSummary
          : r.categoryFieldsSummary
            ? JSON.stringify(r.categoryFieldsSummary)
            : "";
      return {
        id: String(r.id),
        artisanId: (r.artisanId as string | number) ?? "",
        customerId: (r.customerId as string | number) ?? "",
        description: String(r.description || summary || ""),
        referenceImages: Array.isArray(r.referenceImages)
          ? (r.referenceImages as string[])
          : [],
        budget:
          typeof r.budget === "number"
            ? r.budget
            : typeof r.budgetMax === "number"
              ? r.budgetMax
              : null,
        deadline: typeof r.deadline === "string" ? r.deadline : null,
        status: (r.status as CustomOrderRecord["status"]) || "pending",
        createdAt: typeof r.createdAt === "string" ? r.createdAt : undefined,
        artisanName:
          typeof r.artisanName === "string" ? r.artisanName : undefined,
        customerName:
          typeof r.customerName === "string" ? r.customerName : undefined,
      };
    }), page: typeof (res as any)?.page === "number" ? (res as any).page : undefined, pageSize: typeof (res as any)?.pageSize === "number" ? (res as any).pageSize : undefined, total: typeof (res as any)?.total === "number" ? (res as any).total : undefined, totalPages: typeof (res as any)?.totalPages === "number" ? (res as any).totalPages : undefined };
  },
  listAdminRanks: (params?: { page?: number; pageSize?: number }) =>
    apiGet<{
      items: Array<{
        artisanId: number;
        brandName?: string | null;
        compositeRank: number;
        completedCount?: number;
        acceptanceRate?: number;
        avgRating?: number | null;
      }>;
      total?: number;
      page?: number;
      pageSize?: number;
    }>("/admin/custom-orders/ranks", params as Record<string, unknown>),
  recalculateAdminRanks: () =>
    apiPost<{ ok: boolean; status: string; processed?: number }>(
      "/admin/custom-orders/ranks/recalculate",
      {},
    ),
};

// ─── Payments ─────────────────────────────────────────────

export interface PaymentInitRequest {
  orderId: string;
  gateway: "paystack" | "flutterwave";
  saveCard?: boolean;
  cardOnly?: boolean;
}

export interface PaymentInitResponse {
  paymentUrl?: string | null;
  reference?: string | null;
  accessCode?: string;
  txRef?: string;
  amount?: number;
  currency?: string;
  orderId?: string;
  alreadyPaid?: boolean;
  status?: "success" | "failed" | "pending" | "cancelled";
}

export interface PaymentVerifyResponse {
  reference: string;
  status: "success" | "failed" | "pending" | "cancelled";
  amount: number;
  currency: string;
  paidAt?: string | null;
  orderId: string;
  alreadyPaid?: boolean;
}

export interface PaymentGatewayAvailability {
  paystack: boolean;
  flutterwave: boolean;
  mode: "test" | "live";
}

export const paymentsService = {
  gateways: () => apiGet<PaymentGatewayAvailability>("/payments/gateways"),
  initialize: (data: PaymentInitRequest) =>
    apiPost<PaymentInitResponse>("/payments/initialize", data),
  verify: (data: { reference: string; gateway: "paystack" | "flutterwave" }) =>
    apiPost<PaymentVerifyResponse>("/payments/verify", data),
};

// ─── Messaging ────────────────────────────────────────────

export interface Conversation {
  id: number;
  customerId: number;
  providerId: number;
  providerName: string;
  customerName?: string;
  customerEmail?: string;
  artisanName?: string;
  lastMessage: string;
  lastMessageTime: string;
  lastMessageAt?: string;
  status?: string;
  artisanNote?: string | null;
  /** Role of the viewer in this conversation (not global account role). */
  viewerContext?: "as_customer" | "as_provider";
  unreadCount: number;
}

export type ConversationListAs = "customer" | "provider";

export interface MessageAttachment {
  name: string;
  mimeType: string;
  bytes: number | null;
  kind: "image" | "document" | "voice";
  durationMs?: number | null;
  /** Auth-gated API path (not a public CDN URL). */
  url: string;
}

export interface Message {
  id: number;
  conversationId: number;
  senderId: number;
  senderType: "customer" | "provider";
  senderRole?: "customer" | "admin" | "artisan_note";
  content: string;
  sentAt: string;
  readAt?: string;
  durationMs?: number | null;
  /** Idempotency key — used to reconcile optimistic UI with polled history. */
  clientKey?: string | null;
  attachment?: MessageAttachment | null;
}

export interface AdminConversation extends Conversation {
  artisanId: number;
  customerName: string;
  artisanName: string;
  status: string;
  source?: "conversation" | "contact_us";
  contactEmail?: string;
}

/** Messaging attachments: images + common documents, max 5MB. */
export const MESSAGE_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
export const MESSAGE_VOICE_MAX_BYTES = 10 * 1024 * 1024;
export const MESSAGE_ATTACHMENT_ACCEPTED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
] as const;
export const MESSAGE_VOICE_ACCEPTED_TYPES = [
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/aac",
  "audio/x-m4a",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "video/webm",
] as const;
export const MESSAGE_ATTACHMENT_ACCEPT_ATTR = [
  "image/jpeg",
  "image/png",
  "image/webp",
  ".pdf",
  ".doc",
  ".docx",
  ".txt",
].join(",");

function normalizeUploadMime(type: string): string {
  return (type || "").split(";")[0].trim().toLowerCase();
}

export function isVoiceAttachmentFile(file: File): boolean {
  const base = normalizeUploadMime(file.type);
  return (
    base.startsWith("audio/") ||
    (MESSAGE_VOICE_ACCEPTED_TYPES as readonly string[]).includes(base as (typeof MESSAGE_VOICE_ACCEPTED_TYPES)[number])
  );
}

export function validateMessageAttachment(file: File): void {
  const base = normalizeUploadMime(file.type);
  if (isVoiceAttachmentFile(file)) {
    if (file.size < 256) {
      throw new MoeApiError("Voice recording is empty or too short", 400);
    }
    if (file.size > MESSAGE_VOICE_MAX_BYTES) {
      throw new MoeApiError("Voice recording exceeds the 10MB upload limit", 400);
    }
    return;
  }
  if (!(MESSAGE_ATTACHMENT_ACCEPTED_TYPES as readonly string[]).includes(base as (typeof MESSAGE_ATTACHMENT_ACCEPTED_TYPES)[number])) {
    throw new MoeApiError(
      "Unsupported file format. Allowed: JPEG, PNG, WebP, PDF, DOC, DOCX, TXT, or browser audio",
      400,
    );
  }
  if (file.size > MESSAGE_ATTACHMENT_MAX_BYTES) {
    throw new MoeApiError("File exceeds the 5MB upload limit", 400);
  }
}

function getMessagingApiBase() {
  return (import.meta.env?.VITE_API_BASE_URL ??
    import.meta.env?.VITE_MOE_API_BASE_URL ??
    "https://moe-backend.duckdns.org") as string;
}

export const messagingService = {
  // Backend returns a raw array for both list endpoints (no { data, pagination } wrapper).
  // We normalize here so callers can rely on a consistent { data } shape.
  listConversations: async (
    params?: { page?: number; pageSize?: number; as?: ConversationListAs },
  ): Promise<{ data: Conversation[]; pagination?: Pagination }> => {
    const res = await apiGet<Conversation[] | { data?: Conversation[]; items?: Conversation[]; pagination?: Pagination }>(
      "/conversations",
      params as Record<string, unknown>,
    );
    const data = Array.isArray(res)
      ? res
      : (res as { data?: Conversation[]; items?: Conversation[] })?.data ??
        (res as { items?: Conversation[] })?.items ?? [];
    return { data, pagination: !Array.isArray(res) ? (res as { pagination?: Pagination }).pagination : undefined };
  },
  getConversation: (conversationId: number) =>
    apiGet<Conversation>(`/conversations/${conversationId}`),
  getMessages: async (
    conversationId: number,
    params?: { page?: number; pageSize?: number },
  ): Promise<{ data: Message[] }> => {
    const res = await apiGet<Message[] | { data?: Message[]; items?: Message[] }>(
      `/conversations/${conversationId}/messages`,
      params as Record<string, unknown>,
    );
    const data = Array.isArray(res)
      ? res
      : (res as { data?: Message[]; items?: Message[] })?.data ??
        (res as { items?: Message[] })?.items ?? [];
    return { data };
  },
  sendMessage: (conversationId: number, content: string) =>
    apiPost<Message>(`/conversations/${conversationId}/messages`, { content }),
  sendMessageWithAttachment: (
    conversationId: number,
    {
      content,
      file,
      durationMs,
      clientKey,
      onProgress,
    }: {
      content?: string;
      file: File;
      durationMs?: number;
      clientKey?: string;
      onProgress?: (percent: number) => void;
    },
  ): Promise<Message> =>
    new Promise((resolve, reject) => {
      try {
        validateMessageAttachment(file);
      } catch (err) {
        reject(err);
        return;
      }
      const formData = new FormData();
      if (content?.trim()) formData.append("content", content.trim());
      if (durationMs != null && Number.isFinite(durationMs)) {
        formData.append("durationMs", String(Math.round(durationMs)));
      }
      if (clientKey?.trim()) formData.append("clientKey", clientKey.trim());
      formData.append("file", file);
      const xhr = new XMLHttpRequest();
      xhr.open(
        "POST",
        `${getMessagingApiBase()}/conversations/${conversationId}/messages`,
      );
      const token = getStoredAccessToken();
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable || !onProgress) return;
        onProgress(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        let body: unknown = {};
        try {
          body = JSON.parse(xhr.responseText || "{}");
        } catch {
          body = {};
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(body as Message);
          return;
        }
        const message =
          typeof (body as { message?: string })?.message === "string"
            ? (body as { message: string }).message
            : "Attachment upload failed";
        reject(new MoeApiError(message, xhr.status));
      };
      xhr.onerror = () =>
        reject(new MoeApiError("Upload failed — check your connection and retry", 0));
      xhr.send(formData);
    }),
  sendVoiceMessage: (
    conversationId: number,
    {
      file,
      durationMs,
      clientKey,
      onProgress,
    }: {
      file: File;
      durationMs: number;
      clientKey: string;
      onProgress?: (percent: number) => void;
    },
  ) =>
    messagingService.sendMessageWithAttachment(conversationId, {
      file,
      durationMs,
      clientKey,
      onProgress,
    }),
  /** Absolute URL for an auth-gated attachment path (browser navigates with cookies/headers via fetch blob). */
  attachmentAbsoluteUrl: (path: string) => {
    if (/^https?:\/\//i.test(path)) return path;
    const base = getMessagingApiBase().replace(/\/$/, "");
    return `${base}${path.startsWith("/") ? path : `/${path}`}`;
  },
  fetchAttachmentBlobUrl: async (path: string): Promise<string> => {
    const token = getStoredAccessToken();
    const res = await fetch(messagingService.attachmentAbsoluteUrl(path), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      redirect: "follow",
    });
    if (!res.ok) {
      throw new MoeApiError("Could not open attachment", res.status);
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },
  startConversation: (providerId: number, initialMessage: string) =>
    apiPost<Conversation>("/conversations", { providerId, initialMessage }),
  markRead: (conversationId: number) =>
    apiPatch<void>(`/conversations/${conversationId}/read`),
  deleteConversation: (conversationId: number) =>
    apiDelete<void>(`/conversations/${conversationId}`),
  deleteAllConversations: (params?: { as?: ConversationListAs }) =>
    apiDelete<{ deleted: number }>("/conversations", params as Record<string, unknown>),
  updateArtisanNote: (conversationId: number, note: string) =>
    apiPatch<{ success: boolean; artisanNote?: string }>(
      `/conversations/${conversationId}/artisan-note`,
      { note },
    ),
};

export const adminMessagingService = {
  listConversations: (params?: {
    page?: number;
    pageSize?: number;
    status?: string;
    q?: string;
  }) =>
    apiGet<{ data: AdminConversation[]; pagination?: Pagination }>(
      "/admin/conversations",
      params as Record<string, unknown>,
    ),
  getConversation: (id: number) =>
    apiGet<{ conversation: AdminConversation; messages: Message[] }>(`/admin/conversations/${id}`),
  reply: (id: number, content: string) =>
    apiPost<Message>(`/admin/conversations/${id}/reply`, { content }),
  replyWithAttachment: (
    id: number,
    {
      content,
      file,
      durationMs,
      clientKey,
      onProgress,
    }: {
      content?: string;
      file: File;
      durationMs?: number;
      clientKey?: string;
      onProgress?: (percent: number) => void;
    },
  ): Promise<Message> =>
    new Promise((resolve, reject) => {
      try {
        validateMessageAttachment(file);
      } catch (err) {
        reject(err);
        return;
      }
      const formData = new FormData();
      if (content?.trim()) formData.append("content", content.trim());
      if (durationMs != null && Number.isFinite(durationMs)) {
        formData.append("durationMs", String(Math.round(durationMs)));
      }
      if (clientKey?.trim()) formData.append("clientKey", clientKey.trim());
      formData.append("file", file);
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${getMessagingApiBase()}/admin/conversations/${id}/reply`);
  const token = getStoredAccessToken();
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable || !onProgress) return;
        onProgress(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        let body: unknown = {};
        try {
          body = JSON.parse(xhr.responseText || "{}");
        } catch {
          body = {};
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(body as Message);
          return;
        }
        const message =
          typeof (body as { message?: string })?.message === "string"
            ? (body as { message: string }).message
            : "Attachment upload failed";
        reject(new MoeApiError(message, xhr.status));
      };
      xhr.onerror = () =>
        reject(new MoeApiError("Upload failed — check your connection and retry", 0));
      xhr.send(formData);
    }),
  replyWithVoice: (
    id: number,
    {
      file,
      durationMs,
      clientKey,
      onProgress,
    }: {
      file: File;
      durationMs: number;
      clientKey: string;
      onProgress?: (percent: number) => void;
    },
  ) =>
    adminMessagingService.replyWithAttachment(id, {
      file,
      durationMs,
      clientKey,
      onProgress,
    }),
  updateStatus: (id: number, status: string) =>
    apiPatch<{ success: boolean }>(`/admin/conversations/${id}/status`, { status }),
  unreadCount: async (): Promise<number> => {
    const res = await apiGet<{ data: AdminConversation[]; pagination?: Pagination }>(
      "/admin/conversations",
      { status: "unread", pageSize: 1 },
    );
    return res.pagination?.totalItems ?? res.data?.length ?? 0;
  },
  deleteConversation: (id: number) =>
    apiDelete<{ success: boolean }>(`/admin/conversations/${id}`),
  bulkDeleteConversations: (ids: number[]) =>
    apiPost<{ success: boolean; deleted: number; deletedIds?: number[]; failedIds?: number[] }>(
      `/admin/conversations/bulk-delete`,
      { ids },
    ),
};

// ─── Wishlist (API sync for logged-in users) ──────────────

export interface WishlistItemApi {
  id: number;
  customerId: number;
  productId: number;
  /** Backend may return a dedicated wishlist row id used by /wishlist/items/:wishlistItemId */
  wishlistItemId?: number;
  productName: string;
  providerId: number;
  providerName: string;
  // Preferred single price; legacy priceMin/priceMax kept for backward-compat with older backend payloads.
  price?: number;
  priceMin?: number;
  priceMax?: number;
  priceRange?: { min: number; max: number };
  currency: string;
  category: string;
  imageUrl: string;
  styleTags: string[];
  addedAt: string;
}

export const wishlistService = {
  // Item 5 — switched to JWT-protected /wishlist routes.
  // POST/DELETE put productId in the URL, not the body. Add is idempotent server-side.
  list: () => apiGet<PaginatedResponse<WishlistItemApi>>("/wishlist"),
  add: (productId: number) =>
    apiPost<WishlistItemApi>(`/wishlist/${productId}`),
  remove: (productId: number) => apiDelete(`/wishlist/${productId}`),
  /** Explicit removal by wishlist row id — fallback when /wishlist/:productId fails. */
  removeByItemId: (wishlistItemId: number) =>
    apiDelete(`/wishlist/items/${wishlistItemId}`),
};

// ─── Cart (API sync for logged-in users) ──────────────────

export interface CartItemApi {
  id: string;
  productId: number;
  productName: string;
  providerId: number;
  providerName: string;
  basePrice: number;
  finalPrice: number;
  category: string;
  selectedSize?: string;
  selectedBodyType?: string;
  selectedSizing?: import("@/lib/productSizing").ProductSizingSelection | import("@/lib/productSizing").ProductSizingSnapshot;
  selectedVariants: Record<string, string>;
  measurements: Record<string, string>;
  notes?: string;
  quantity: number;
  rushOrder?: boolean;
  /** Issue #7 — primary product image, echoed back so cart can render it. */
  imageUrl?: string;
}

export const cartService = {
  list: () => apiGet<PaginatedResponse<CartItemApi>>("/customers/me/cart"),
  add: (item: Omit<CartItemApi, "id">) =>
    apiPost<CartItemApi>("/customers/me/cart", item),
  update: (id: string, item: Partial<CartItemApi>) =>
    apiPatch<CartItemApi>(`/customers/me/cart/${id}`, item),
  remove: (id: string) => apiDelete(`/customers/me/cart/${id}`),
  clear: () => apiDelete("/customers/me/cart"),
};

// ─── Notifications ────────────────────────────────────────

export interface Notification {
  id: number;
  userId: number;
  type: "order_update" | "message" | "promotion" | "system" | "product_removed_by_admin";
  title: string;
  body: string;
  read: boolean;
  link?: string;
  createdAt: string;
}

export const notificationsService = {
  list: (params?: { unread?: boolean; page?: number; pageSize?: number }) =>
    apiGet<PaginatedResponse<Notification>>(
      "/notifications",
      params as Record<string, unknown>,
    ),
  markRead: (id: number) => apiPatch<void>(`/notifications/${id}/read`),
  markAllRead: () => apiPatch<void>("/notifications/read-all"),
};

// ─── Support Tickets ──────────────────────────────────────

export interface SupportTicket {
  id: number;
  /** Admin inbox origin: IDs from these stores are not interchangeable. */
  adminMessageKind?: "contact_message" | "support_ticket";
  customerId?: number;
  type: "contact" | "order_issue" | "report" | "return_request";
  orderId?: string;
  subject: string;
  description: string;
  email: string;
  status: "open" | "in_review" | "resolved" | "closed";
  createdAt: string;
}

export interface OrderComplaint {
  id: number;
  orderId: number;
  category: string;
  subject: string;
  description: string;
  status: "open" | "in_review" | "awaiting_artisan" | "resolved" | "closed";
  createdAt: string;
  updatedAt: string;
  attachments: Array<MessageAttachment & { id: number }>;
  history: Array<{
    id: number;
    status: string;
    note?: string | null;
    createdAt: string;
  }>;
}

export const supportService = {
  submitContact: async (data: {
    contactName: string;
    contactEmail: string;
    contactMessage: string;
  }) => {
    try {
      return await apiPost<SupportTicket>("/support/contact", data);
    } catch {
      return apiPost<SupportTicket>("/support/tickets", {
        type: "contact",
        subject: `Contact from ${data.contactName}`,
        description: data.contactMessage,
        email: data.contactEmail,
      });
    }
  },
  create: (data: Omit<SupportTicket, "id" | "status" | "createdAt">) =>
    apiPost<SupportTicket>("/support/tickets", data),
  list: () => apiGet<PaginatedResponse<SupportTicket>>("/support/tickets"),
  listOrderComplaints: (orderId?: string | number) =>
    apiGet<OrderComplaint[]>(
      "/support/tickets/order-complaints",
      orderId != null ? { orderId } : undefined,
    ),
  createOrderComplaint: async (data: {
    orderId: string | number;
    category: string;
    description: string;
    files?: File[];
    voice?: { file: File; durationMs: number } | null;
  }) => {
    const form = new FormData();
    form.append("orderId", String(data.orderId));
    form.append("category", data.category);
    form.append("description", data.description);
    for (const file of data.files ?? []) form.append("files", file);
    if (data.voice) {
      form.append("durationMs", String(Math.round(data.voice.durationMs)));
      form.append("files", data.voice.file);
    }
    const base = getMessagingApiBase().replace(/\/$/, "");
    const token = getStoredAccessToken();
    const res = await fetch(`${base}/support/tickets/order-complaints`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new MoeApiError(json?.message || "Failed to submit complaint", res.status, json?.code);
    }
    return json as OrderComplaint;
  },
};

// ─── Product Variants ─────────────────────────────────────

export interface ProductVariant {
  id: string;
  productId: number;
  name: string;
  type: "color" | "material" | "design" | "sole" | "heel";
  value: string;
  priceModifier: number;
  imageUrl?: string;
}

export const variantsService = {
  getByProduct: async (productId: number): Promise<ProductVariant[]> => {
    try {
      return await apiGet<ProductVariant[]>(`/products/${productId}/variants`);
    } catch {
      return [];
    }
  },
};

// ─── Addresses ────────────────────────────────────────────

export interface AddressApi {
  id: string;
  label: string;
  street: string;
  city: string;
  state: string;
  country: string;
  isDefault: boolean;
}

// Backend DTO accepts only `addressLine1`, `city`, `state`, `country`, `isDefault`.
// It REJECTS `label`, `street`, and `addressLine2` ("property X should not exist").
// We translate at the service boundary and stash the user's label client-side only
// (in a localStorage map keyed by address id) so the friendlier { label, street }
// shape survives until the backend supports it.
interface BackendAddress {
  id: string;
  addressLine1: string;
  city: string;
  state: string;
  country: string;
  isDefault: boolean;
}

const ADDRESS_LABELS_KEY = "moe_address_labels";
const readLabels = (): Record<string, string> => {
  try { return JSON.parse(localStorage.getItem(ADDRESS_LABELS_KEY) || "{}"); }
  catch { return {}; }
};
const writeLabel = (id: string, label: string) => {
  const all = readLabels();
  all[id] = label;
  try { localStorage.setItem(ADDRESS_LABELS_KEY, JSON.stringify(all)); } catch { /* ignore */ }
};

const toApi = (a: BackendAddress, fallbackLabel?: string): AddressApi => ({
  id: a.id,
  label: readLabels()[a.id] ?? fallbackLabel ?? "Address",
  street: a.addressLine1,
  city: a.city,
  state: a.state,
  country: a.country,
  isDefault: a.isDefault,
});

const toBackend = (data: Partial<Omit<AddressApi, "id">>) => {
  const out: Record<string, unknown> = {};
  if (data.street !== undefined) out.addressLine1 = data.street;
  if (data.city !== undefined) out.city = data.city;
  if (data.state !== undefined) out.state = data.state;
  if (data.country !== undefined) out.country = data.country;
  if (data.isDefault !== undefined) out.isDefault = data.isDefault;
  // NOTE: deliberately NOT sending `label` or `addressLine2` — backend rejects them.
  return out;
};

export const addressesService = {
  list: async (): Promise<AddressApi[]> => {
    try {
      const res = await apiGet<{ data: BackendAddress[] } | BackendAddress[]>(
        "/customers/me/addresses",
      );
      const arr = Array.isArray(res) ? res : (res?.data ?? []);
      return arr.map((a) => toApi(a));
    } catch {
      return [];
    }
  },
  create: async (data: Omit<AddressApi, "id" | "isDefault">) => {
    const created = await apiPost<BackendAddress>("/customers/me/addresses", toBackend(data));
    if (data.label) writeLabel(created.id, data.label);
    return toApi(created, data.label);
  },
  update: async (id: string, data: Partial<Omit<AddressApi, "id">>) => {
    const updated = await apiPatch<BackendAddress>(`/customers/me/addresses/${id}`, toBackend(data));
    if (data.label) writeLabel(id, data.label);
    return toApi(updated, data.label);
  },
  remove: (id: string) => apiDelete(`/customers/me/addresses/${id}`),
  setDefault: async (id: string) => {
    const updated = await apiPatch<BackendAddress>(`/customers/me/addresses/${id}/default`);
    return toApi(updated);
  },
};

// ─── Search ───────────────────────────────────────────────

export interface SearchResponse {
  products: Product[];
  providers: Provider[];
  categories: { id: string; name: string }[];
}

export const searchService = {
  search: async (q: string, type = "all"): Promise<SearchResponse> => {
    try {
      return await apiGet<SearchResponse>("/search", { q, type });
    } catch {
      // Fallback to mock search
      const lq = q.toLowerCase();
      return {
        products: mockProducts.filter(
          (p) =>
            p.name.toLowerCase().includes(lq) ||
            p.tags.some((t) => t.toLowerCase().includes(lq)),
        ),
        providers: mockProviders.filter(
          (p) =>
            p.brandName.toLowerCase().includes(lq) ||
            p.category.toLowerCase().includes(lq),
        ),
        categories: [],
      };
    }
  },
};

// ─── Payment Methods ──────────────────────────────────────
//
// IMPORTANT: never POST raw card numbers (PAN) or CVV to the backend. Frontend
// stores only tokenised/safe metadata. In production, integrate Paystack or
// Stripe tokenisation and forward only the resulting token + safe metadata.

export interface PaymentMethodApi {
  id: string;
  brand: string; // "VISA" | "Mastercard" | etc.
  last4: string;
  expiry: string; // "MM/YY"
  cardholderName: string;
  billingAddressId?: string;
  isDefault: boolean;
  createdAt?: string;
}

export const paymentMethodsService = {
  list: async (): Promise<PaymentMethodApi[]> => {
    try {
      const res = await apiGet<{ data: PaymentMethodApi[] }>(
        "/customers/me/payment-methods",
      );
      return res.data ?? [];
    } catch {
      return [];
    }
  },
  create: (data: Omit<PaymentMethodApi, "id" | "isDefault" | "createdAt">) =>
    apiPost<PaymentMethodApi>("/customers/me/payment-methods", data),
  // Single-resource delete by ID. NEVER call this without a specific ID — there
  // is no blanket-collection delete endpoint by design.
  remove: (id: string) => {
    if (!id) {
      throw new Error("paymentMethodsService.remove requires an ID");
    }
    return apiDelete(`/customers/me/payment-methods/${id}`);
  },
  setDefault: (id: string) =>
    apiPatch<PaymentMethodApi>(`/customers/me/payment-methods/${id}/default`),
};

// ─── Filter Metadata (item 3) ─────────────────────────────
// Live filter chips sourced from the database, not hardcoded UI values.

export interface ProductFilterMeta {
  categories: string[];
  styleTags: string[];
  priceRange: { min: number; max: number };
  deliveryDays: number[];
}

export interface ArtisanFilterMeta {
  categories: string[];
  serviceCategories: string[];
  locations: string[];
}

export const filterMetaService = {
  products: async (): Promise<ProductFilterMeta> => {
    try {
      return await apiGet<ProductFilterMeta>("/products/filter-meta");
    } catch {
      return {
        categories: [],
        styleTags: [],
        priceRange: { min: 0, max: 500000 },
        deliveryDays: [3, 7, 14],
      };
    }
  },
  artisans: async (): Promise<ArtisanFilterMeta> => {
    try {
      return await apiGet<ArtisanFilterMeta>("/artisans/filter-meta");
    } catch {
      return { categories: [], serviceCategories: [], locations: [] };
    }
  },
};

// ─── Customisation Template (item 2) ──────────────────────
// Backend-driven field schema per product category. Replaces hardcoded
// customisation steps so artisans/admins can evolve the schema without
// frontend changes.

export type CustomisationFieldType = "select" | "text" | "number" | "multiselect";

export interface CustomisationField {
  key: string;
  label: string;
  type: CustomisationFieldType;
  options?: string[];
  required?: boolean;
  placeholder?: string;
}

export interface CustomisationTemplate {
  category: string;
  fields: CustomisationField[];
}

export const customisationTemplateService = {
  get: async (category: string): Promise<CustomisationTemplate | null> => {
    try {
      return await apiGet<CustomisationTemplate>("/products/customisation-template", { category });
    } catch {
      return null;
    }
  },
};

// ─── Categories CRUD (Admin) ─────────────────────────────
// Backend-managed taxonomy. Falls back to localStorage so admin QA can
// still demo Add/Edit/Delete when the API is offline.

export interface AdminCategory {
  id: string;
  slug: string;
  label: string;
  icon?: string | null;
  isSeed?: boolean;
  sortOrder?: number;
  productCount?: number;
}

const LOCAL_CATS_KEY = "moe_admin_categories";

const readLocalCats = (): AdminCategory[] => {
  try {
    const raw = localStorage.getItem(LOCAL_CATS_KEY);
    return raw ? (JSON.parse(raw) as AdminCategory[]) : [];
  } catch {
    return [];
  }
};

const writeLocalCats = (cats: AdminCategory[]) => {
  try {
    localStorage.setItem(LOCAL_CATS_KEY, JSON.stringify(cats));
  } catch {
    /* storage full or unavailable — ignore */
  }
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

export const categoriesService = {
  list: async (): Promise<AdminCategory[]> => {
    try {
      return await apiGet<AdminCategory[]>("/categories");
    } catch {
      return readLocalCats();
    }
  },
  create: async (input: { label: string; slug?: string; icon?: string; order?: number }): Promise<AdminCategory> => {
    const payload = { ...input, slug: input.slug || slugify(input.label) };
    try {
      return await apiPost<AdminCategory>("/admin/categories", payload);
    } catch {
      try {
        return await apiPost<AdminCategory>("/categories", payload);
      } catch {
      const cats = readLocalCats();
      if (cats.some((c) => c.slug === payload.slug)) {
        throw new Error("A category with that slug already exists");
      }
      const created: AdminCategory = {
        id: `local_${Date.now()}`,
        slug: payload.slug,
        label: payload.label,
        icon: payload.icon ?? null,
        isSeed: false,
        sortOrder: cats.length,
        productCount: 0,
      };
      writeLocalCats([...cats, created]);
      return created;
      }
    }
  },
  update: async (
    id: string,
    patch: { label?: string; icon?: string; sortOrder?: number },
  ): Promise<AdminCategory> => {
    try {
      return await apiPatch<AdminCategory>(`/admin/categories/${id}`, patch);
    } catch {
      try {
        return await apiPatch<AdminCategory>(`/categories/${id}`, patch);
      } catch {
      const cats = readLocalCats();
      const idx = cats.findIndex((c) => c.id === id);
      if (idx === -1) throw new Error("Category not found");
      const next = { ...cats[idx], ...patch };
      cats[idx] = next;
      writeLocalCats(cats);
      return next;
      }
    }
  },
  remove: async (id: string): Promise<void> => {
    try {
      await apiDelete<void>(`/admin/categories/${id}`);
      return;
    } catch {
      try {
        await apiDelete<void>(`/categories/${id}`);
        return;
      } catch {
        const cats = readLocalCats();
        writeLocalCats(cats.filter((c) => c.id !== id));
      }
    }
  },
  bulkRemove: async (ids: string[]): Promise<void> => {
    if (!ids.length) return;
    try {
      await apiPost<void>("/admin/categories/bulk-delete", { ids });
      return;
    } catch {
      await Promise.all(ids.map((id) => categoriesService.remove(id)));
    }
  },
};

// ─── Verification documents ───────────────────────────────

export type VerificationDocumentType = "cac" | "id" | "address_proof" | "other";
export type VerificationDocumentStatus = "pending" | "approved" | "rejected";

export interface VerificationDocument {
  id: number;
  type: VerificationDocumentType;
  status: VerificationDocumentStatus;
  fileUrl?: string;
  adminNotes?: string | null;
  uploadedAt: string;
  /** Required name for "other" documents. */
  documentName?: string | null;
  /** Stable identity used for replacement (type, or other:<slug>). */
  documentKey?: string | null;
}

export const verificationService = {
  listMine: async (): Promise<VerificationDocument[]> => {
    const res = await apiGet<Record<string, unknown>[] | { data: Record<string, unknown>[] }>("/artisans/verification/documents");
    const rows = Array.isArray(res) ? res : res.data ?? [];
    return rows.map(mapVerificationDoc);
  },
  upload: async (
    type: VerificationDocumentType,
    file: File,
    // Only sent for "other" docs: extra multipart fields would trip forbidNonWhitelisted on fixed types.
    meta?: { documentName?: string; documentKey?: string },
  ): Promise<VerificationDocument> => {
    validateVerificationUploadFile(file);
    if (type === "other" && !meta?.documentName?.trim()) throw new MoeApiError("Enter a descriptive document name first", 400);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("fileType", type);
    formData.append("type", type);
    if (type === "other" && meta?.documentName) formData.append("documentName", meta.documentName.trim());
    if (type === "other" && meta?.documentKey) formData.append("documentKey", meta.documentKey);
    const base = getApiBaseUrl();
    const token = getStoredAccessToken();
    const res = await fetch(`${base}/artisans/verification/documents`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new MoeApiError(body.message || "Upload failed", res.status);
    }
    const json = await res.json();
    return mapVerificationDoc((json.data ?? json) as Record<string, unknown>);
  },
};

// ─── Rush Order (item 6) ──────────────────────────────────

export interface RushOrderConfig {
  rushOrderEnabled: boolean;
  surchargePercent: number;
}

export const rushOrderService = {
  /** Fetch artisan's rush-order config to drive checkout pricing preview. */
  getConfig: async (artisanId: number): Promise<RushOrderConfig> => {
    try {
      return await apiGet<RushOrderConfig>(`/artisans/${artisanId}/rush-order-config`);
    } catch {
      return { rushOrderEnabled: false, surchargePercent: 25 };
    }
  },
};

// ─── Artisan Reviews (Task 7) ────────────────────────────
// Single POST endpoint upserts by (userId, artisanId). PATCH path intentionally
// omitted — server treats repeat POSTs from the same customer as an update.

export interface ArtisanReviewPayload {
  rating: number;
  comment?: string;
}

export interface ArtisanReviewApi {
  id: number;
  artisanId: number;
  customerId: number;
  rating: number;
  comment?: string;
  createdAt: string;
  updatedAt: string;
}

export const artisanReviewsService = {
  list: (artisanId: number) =>
    apiGet<ArtisanReviewApi[] | PaginatedResponse<ArtisanReviewApi>>(
      `/artisans/${artisanId}/reviews`,
    ),
  /** Upsert a review for the authenticated customer. */
  submit: (artisanId: number, payload: ArtisanReviewPayload) =>
    apiPost<ArtisanReviewApi>(`/artisans/${artisanId}/reviews`, payload),
};

// ─── Admin ────────────────────────────────────────────────
// Aligned with adminFrontend.md handoff: /admin/* endpoints.

export type ApprovalStatus = "pending" | "approved" | "rejected";
export type ProductStatus = ApprovalStatus | "draft";

export interface AdminDashboardStats {
  totalUsers: number;
  totalArtisans: number;
  artisansByStatus: { pending: number; approved: number; rejected: number };
  totalProducts: number;
  productsByStatus: { pending: number; approved: number; rejected: number };
  totalOrders: number;
  curation?: {
    sections: Array<{
      sectionKey: string;
      label: string;
      isActive: boolean;
      activeItemCount: number;
      updatedAt: string;
    }>;
  };
  scoring?: {
    scoredArtisans: number;
    lastCalculatedAt: string | null;
  };
}

export interface AdminArtisanRow {
  id: number;
  status: ApprovalStatus;
  name: string;
  email: string;
  brandName: string;
  businessName: string;
  category?: string | null;
  serviceCategories?: string[];
  country?: string | null;
  state?: string | null;
  city?: string | null;
  location?: string | null;
  createdAt: string;
}

export interface AdminArtisanDetail {
  artisanProfile: {
    userId: number;
    brandName: string;
    status: ApprovalStatus;
    rejectionReason: string | null;
    city: string | null;
    category: string | null;
    rating: number | null;
    reviewCount: number | null;
    /** Marketplace verified badge (admin-controlled). */
    verified?: boolean;
    featured?: boolean;
    createdAt: string;
    updatedAt: string;
  };
  businessProfile: {
    businessName: string;
    customOrdersEnabled: boolean;
    rushOrderEnabled: boolean;
    estimatedDeliveryDays: number | null;
  } | null;
  /** Admin custom-order eligibility (separate from product variations). */
  isCustomOrderEligible?: boolean;
  customOrderApprovedAt?: string | null;
  customOrderApprovedBy?: string | null;
  user: {
    id: number;
    name: string;
    email: string;
    phone: string | null;
    avatarUrl: string | null;
    createdAt: string;
  };
  productCount: number;
  orderCount: number;
}

export interface AdminProductRow {
  id: number;
  status: ProductStatus;
  name: string;
  category: string;
  price: number;
  artisan: string;
  artisanName?: string | null;
  providerId: number;
  createdAt: string;
  updatedAt?: string;
  designedFor: Array<"men" | "women" | "children" | "unisex">;
  audienceClassificationStatus: "classified" | "suggested" | "uncertain" | "not_applicable";
  audienceSuggestion: Array<"men" | "women" | "children" | "unisex">;
  revisionStatus?: "pending" | "approved" | "rejected" | null;
  revisionSubmittedAt?: string | null;
  changedFields?: string[];
}

export interface ProductRevision {
  id: number;
  productId: number;
  artisanId: number;
  baseVersion: number;
  proposedData: Record<string, unknown>;
  changedFields: string[];
  status: "pending" | "approved" | "rejected";
  submittedAt: string;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  product?: Record<string, any>;
}

export interface AdminUserRow {
  id: number;
  name: string;
  email: string;
  roles: UserRole[];
  artisanStatus: ApprovalStatus | null;
  status?: "active" | "suspended";
  createdAt: string;
  adminCapabilities?: string[];
}

export interface AdminUserDetail {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  googleId: string | null;
  createdAt: string;
  updatedAt: string;
  roles: UserRole[];
  adminCapabilities?: string[];
  artisanProfile: {
    userId: number;
    brandName: string;
    businessName: string;
    status: ApprovalStatus;
    category: string | null;
    city: string | null;
    state: string | null;
    about?: string | null;
  } | null;
  customerProfile: { addresses: unknown[] } | null;
}

export const adminService = {
  getDashboard: () => apiGet<AdminDashboardStats>("/admin/dashboard"),

  listArtisans: (params?: { page?: number; pageSize?: number; status?: ApprovalStatus }) =>
    apiGet<PaginatedResponse<AdminArtisanRow>>(
      "/admin/artisans",
      params as Record<string, unknown>,
    ),
  getArtisan: (id: number) => apiGet<AdminArtisanDetail>(`/admin/artisans/${id}`),
  createArtisan: (body: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    businessName: string;
    serviceCategories: string[];
    country: string;
    state: string;
    city: string;
  }) => apiPost<AdminArtisanRow>("/admin/artisans", body),
  setArtisanStatus: (id: number, status: ApprovalStatus, reason?: string) =>
    apiPatch<{ id: number; status: ApprovalStatus; rejectionReason: string | null; brandName: string; email: string }>(
      `/admin/artisans/${id}/status`,
      reason ? { status, reason } : { status },
    ),

  setCustomOrderEligibility: (id: number, isEligible: boolean) =>
    apiPatch<{
      isCustomOrderEligible: boolean;
      customOrderApprovedAt: string | null;
      customOrderApprovedBy: string | null;
    }>(`/admin/artisans/${id}/custom-order-eligibility`, { isEligible }),

  setArtisanVerified: (id: number, verified: boolean) =>
    apiPatch<{ id: number; verified: boolean; brandName: string | null }>(
      `/admin/artisans/${id}/verified`,
      { verified },
    ),

  /**
   * Permanently remove an artisan. Prefers DELETE /admin/artisans/:id.
   * Falls back to DELETE /admin/users/:id when the artisan delete route is not
   * yet deployed (live API currently 404s artisan DELETE).
   */
  removeArtisan: async (id: number, reason?: string) => {
    const qs = reason ? `?reason=${encodeURIComponent(reason)}` : "";
    try {
      return await apiDelete<void>(`/admin/artisans/${id}${qs}`);
    } catch (err) {
      if (err instanceof MoeApiError && (err.status === 404 || err.status === 405)) {
        return apiDelete<{ success: boolean }>(`/admin/users/${id}`);
      }
      throw err;
    }
  },

  listProducts: (params?: {
    page?: number;
    pageSize?: number;
    status?: ProductStatus;
    q?: string;
    category?: string;
    sort?: string;
    createdFrom?: string;
    createdTo?: string;
    audienceStatus?: "needs_review" | "classified";
    revisionStatus?: "pending" | "none";
  }) =>
    apiGet<PaginatedResponse<AdminProductRow>>(
      "/admin/products",
      params as Record<string, unknown>,
    ),
  getProduct: (id: number) => apiGet<Record<string, any>>(`/admin/products/${id}`),
  listProductRevisions: (productId?: number) => apiGet<ProductRevision[]>("/admin/product-revisions", productId ? { productId } : undefined),
  decideProductRevision: (id: number, approved: boolean, reason?: string) => apiPatch<ProductRevision>(`/admin/product-revisions/${id}`, { approved, ...(reason ? { reason } : {}) }),
  createProduct: (body: Record<string, unknown>) =>
    apiPost<AdminProductRow>("/admin/products", body),
  updateProductAudience: (id: number, designedFor: string[]) =>
    apiPatch<Product>(`/admin/products/${id}/audience`, { designedFor }),
  updateProductSizing: (
    id: number,
    designedFor: string[],
    sizeProfiles: import("@/lib/productSizing").ProductSizeProfile[],
  ) => apiPatch<Product>(`/admin/products/${id}/sizing`, { designedFor, sizeProfiles: toEditableSizeProfiles(sizeProfiles) }),
  bulkUpdateProductAudience: (items: Array<{ id: number; designedFor: string[] }>) =>
    apiPost<{ updated: number }>("/admin/products/classification/bulk-approve", { items }),
  /** Admin product image upload (Cloudinary `moe/products`). Field name: `file`. */
  uploadProductImage: async (file: File): Promise<{ url: string }> => {
    const res = await uploadFileWithAuth("/admin/products/upload-image", file);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new MoeApiError(body.message || "Image upload failed", res.status);
    }
    return { url: await parseUploadUrl(res) };
  },
  setProductStatus: (id: number, status: ProductStatus, reason?: string) =>
    apiPatch<{ id: number; status: ProductStatus; rejectionReason: string | null; name: string }>(
      `/admin/products/${id}/status`,
      reason ? { status, reason } : { status },
    ),

  removeProduct: (id: number, reason?: string) =>
    apiDelete<void>(
      `/admin/products/${id}${reason ? `?reason=${encodeURIComponent(reason)}` : ""}`,
    ),

  listUsers: (params?: { page?: number; pageSize?: number; role?: UserRole; status?: string; search?: string }) =>
    apiGet<PaginatedResponse<AdminUserRow>>(
      "/admin/users",
      params as Record<string, unknown>,
    ),
  getUser: (id: number) => apiGet<AdminUserDetail>(`/admin/users/${id}`),
  updateUser: (
    id: number,
    body: {
      name?: string;
      email?: string;
      phone?: string;
      businessName?: string;
      category?: string;
      city?: string;
      state?: string;
      about?: string;
    },
  ) => apiPatch<AdminUserDetail>(`/admin/users/${id}`, body),
  createUser: (body: {
    name: string;
    email: string;
    phone?: string;
    role: UserRole;
    temporaryPassword: string;
    businessName?: string;
    category?: string;
  }) => apiPost<AdminUserRow>("/admin/users", body),
  createFinanceStaff: (body: { name: string; email: string; temporaryPassword: string; capabilities: string[] }) =>
    apiPost<AdminUserDetail & { temporaryPassword: string }>("/admin/finance/staff", body),
  updateFinanceStaff: (id: number, body: { capabilities?: string[]; status?: "active" | "suspended" }) =>
    apiPatch<AdminUserDetail>(`/admin/finance/staff/${id}`, body),
  resetPassword: (id: number) =>
    apiPost<{ temporaryPassword: string }>(`/admin/users/${id}/reset-password`, {}),
  setUserStatus: (id: number, status: "active" | "suspended") =>
    apiPatch<{ id: number; status: string }>(`/admin/users/${id}/status`, { status }),
  deleteUser: (id: number) => apiDelete<{ success: boolean }>(`/admin/users/${id}`),

  listSections: () => apiGet<AdminSection[]>("/admin/sections"),
  getSection: (sectionKey: string) =>
    apiGet<AdminSection>(`/admin/sections/${sectionKey}`),
  replaceSectionItems: (
    sectionKey: string,
    items: Array<{ itemType: string; itemId: string; position: number }>,
  ) => apiPut<AdminSection>(`/admin/sections/${sectionKey}/items`, { items }),
  addSectionItem: (
    sectionKey: string,
    item: { itemType: string; itemId: string; position?: number },
  ) => apiPost<AdminSection>(`/admin/sections/${sectionKey}/items`, item),
  removeSectionItem: (sectionKey: string, itemId: string) =>
    apiDelete<AdminSection>(`/admin/sections/${sectionKey}/items/${itemId}`),
  reorderSectionItems: (
    sectionKey: string,
    items: Array<{ itemId: string; position: number }>,
  ) =>
    apiPatch<AdminSection>(`/admin/sections/${sectionKey}/items/reorder`, {
      items,
    }),
  setSeasonalKeywords: (keywords: string[]) =>
    apiPatch<AdminSection>("/admin/sections/seasonal_picks/keywords", {
      keywords,
    }),

  listArtisanScores: (params?: { page?: number; pageSize?: number }) =>
    apiGet<ArtisanScoresResponse>(
      "/admin/artisans/scores",
      params as Record<string, unknown>,
    ),
  recalculateArtisanScores: () =>
    apiPost<{ ok: boolean; status: string; processed?: number }>(
      "/admin/artisans/scores/recalculate",
      {},
    ),
  getArtisanScore: (id: number) =>
    apiGet<ArtisanScoreRow>(`/admin/artisans/${id}/score`),

  eventsSummary: () => apiGet<AdminEventsSummary>("/admin/events/summary"),

  listContactMessages: async (): Promise<SupportTicket[]> => {
    const mapContactRow = (row: Record<string, unknown>): SupportTicket => {
      const id = Number(row.contactMessageId ?? row.id ?? 0);
      return {
        id,
        adminMessageKind: "contact_message",
        type: "contact",
        orderId: undefined,
        subject: typeof row.subject === "string" ? row.subject : "",
        description:
          typeof row.message === "string"
            ? row.message
            : typeof row.description === "string"
              ? row.description
              : "",
        email:
          typeof row.senderEmail === "string"
            ? row.senderEmail
            : typeof row.email === "string"
              ? row.email
              : "",
        status: row.isRead ? "in_review" : "open",
        createdAt:
          typeof row.createdAt === "string"
            ? row.createdAt
            : new Date().toISOString(),
      };
    };

    let contactDirectoryCapped = false;
    try {
      // Preferred: GET /admin/messages (merged inbox; filter contact_us)
      const rows: Array<Record<string, unknown>> = [];
      for (let page = 1; ; page++) {
        const res = await apiGet<{
          data?: Array<Record<string, unknown>>;
          pagination?: Pagination;
        }>("/admin/messages", { page, pageSize: 100 });
        rows.push(...(res.data ?? []).filter(row => row.source === "contact_us" || row.kind === "contact_us"));
        if (!Number.isFinite(res.pagination?.totalPages) || page >= (res.pagination?.totalPages ?? 1) || !res.data?.length) break;
      }
      contactDirectoryCapped = contactDirectoryMayBeTruncated(rows.length);
      if (!contactDirectoryCapped && rows.length > 0) return rows.map(mapContactRow);
    } catch {
      /* fall through */
    }

    if (contactDirectoryCapped) {
      throw new Error("The server limits Contact Us results to 500. Complete all-page selection is unavailable until that limit is removed; no messages were archived.");
    }

    try {
      const rows = await loadAdminInbox(async page => {
        const res = await apiGet<PaginatedResponse<SupportTicket> | SupportTicket[]>(
          "/admin/support/tickets", { type: "contact", page, pageSize: 100 },
        );
        return Array.isArray(res) ? { data: res } : res;
      });
      return rows.filter(row => row.type === "contact").map(row => ({ ...row, adminMessageKind: "support_ticket" as const }));
    } catch {
      throw new Error("Contact Us messages could not be loaded. Refresh before deleting messages.");
    }
  },
  archiveContactMessage: (id: number) =>
    apiDelete<{ success: boolean; id: number }>(`/admin/messages/contact/${id}`),

  listArtisanVerificationDocuments: async (artisanUserId: number) => {
    const res = await apiGet<
      VerificationDocument[] | { data: Record<string, unknown>[] }
    >(`/admin/artisans/${artisanUserId}/documents`);
    const rows = Array.isArray(res) ? res : (res.data ?? []);
    return rows.map((r) => mapVerificationDoc(r as Record<string, unknown>));
  },
  getArtisanVerificationDocumentFile: async (artisanUserId: number, documentId: number): Promise<Blob> => {
    const base = getApiBaseUrl().replace(/\/$/, "");
    const token = getStoredAccessToken();
    const response = await fetch(`${base}/admin/artisans/${artisanUserId}/documents/${documentId}/file`, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!response.ok) throw new MoeApiError("Document file could not be opened", response.status);
    return response.blob();
  },

  reviewVerificationDocument: async (
    artisanUserId: number,
    docId: number,
    body: { status: "approved" | "rejected"; adminNotes?: string },
  ) => {
    const res = await apiPatch<Record<string, unknown>>(
      `/admin/artisans/${artisanUserId}/documents/${docId}`,
      {
        status: body.status,
        notes: body.adminNotes,
      },
    );
    return mapVerificationDoc(res);
  },
};

export interface CuratedSectionPublic {
  sectionKey: string;
  label: string;
  items: Array<Record<string, unknown>>;
  keywords?: string[];
}

export const sectionsService = {
  get: (sectionKey: string) =>
    apiGet<CuratedSectionPublic>(`/sections/${sectionKey}`),
  seasonalMatched: () =>
    apiGet<CuratedSectionPublic>("/sections/seasonal_picks/matched"),
};

export const eventsService = {
  track: (body: {
    sessionId: string;
    eventType: string;
    entityType?: string;
    entityId?: string;
    metadata?: Record<string, unknown>;
  }) => apiPost<void>("/events", body),
};

export interface Dispute {
  id: string;
  orderId: number;
  customerId: number;
  issueType: string;
  description: string;
  evidenceUrls: string[];
  status: string;
  resolution?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const disputesService = {
  create: (body: {
    orderId: number;
    issueType: string;
    description: string;
    evidenceUrls?: string[];
  }) => apiPost<Dispute>("/disputes", body),
};

export const adminDisputesService = {
  list: (params?: { page?: number; pageSize?: number; status?: string; q?: string }) =>
    apiGet<{ data: Dispute[]; total?: number; pagination?: { page: number; pageSize: number; totalPages: number; totalItems: number } }>("/admin/disputes", params as Record<string, unknown>),
  update: (id: string, body: { status?: string; resolution?: string }) =>
    apiPatch<Dispute>(`/admin/disputes/${id}`, body),
};

export interface AdminSectionItem {
  id: string;
  itemType: string;
  itemId: string;
  position: number;
  isActive: boolean;
  preview?: Record<string, unknown> | null;
  compositeScore?: number | null;
}

export interface AdminSection {
  sectionKey: string;
  label: string;
  isActive: boolean;
  keywords: string[];
  updatedAt: string;
  items: AdminSectionItem[];
}

export interface ArtisanScoreRow {
  artisanId: number;
  name?: string;
  email?: string;
  category?: string | null;
  status?: string;
  orderCompletionRate: number;
  avgResponseTimeHrs: number | null;
  reviewQualityScore: number;
  activityScore: number;
  compositeScore: number;
  lastCalculatedAt: string;
}

export interface ArtisanScoresResponse {
  total: number;
  page: number;
  pageSize: number;
  items: ArtisanScoreRow[];
}

export interface AdminEventsSummaryRow {
  entityType: string | null;
  entityId: string | null;
  entityName?: string | null;
  eventType: string;
  count: number;
}

export interface AdminEventsSummary {
  last24h: AdminEventsSummaryRow[];
  last7d: AdminEventsSummaryRow[];
  /** Present after BE enrich — total persisted events in each window. */
  totals?: { last24h: number; last7d: number };
  byEventType?: {
    last24h: Array<{ eventType: string; count: number }>;
    last7d: Array<{ eventType: string; count: number }>;
  };
  trackedEventTypes?: string[];
  demandThresholds?: {
    viewsTodayHigh: number;
    viewsWeekHigh: number;
    viewsTodayShowBadge: number;
  };
}

// ─── Admin Orders ─────────────────────────────────────────

export type AdminOrderStatus =
  | "pending"
  | "confirmed"
  | "in_progress"
  | "approved"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "rejected";

export type AdminPaymentStatus = "unpaid" | "paid" | "refunded" | "failed";

export interface AdminOrderRow {
  id: number;
  orderNumber: string;
  status: AdminOrderStatus;
  productName: string;
  productImage?: string;
  providerId: number;
  providerName: string;
  customerId: number;
  customerName: string;
  customerEmail: string;
  price: number;
  currency: string;
  paymentStatus: AdminPaymentStatus;
  paymentMethod?: string;
  isCustomOrder?: boolean;
  isTestOrder?: boolean;
  testReference?: string | null;
  simulatedPaymentStatus?: string | null;
  createdAt: string;
}

export interface AdminOrderPatch {
  status?: AdminOrderStatus;
  paymentStatus?: AdminPaymentStatus;
  paymentReference?: string;
  paymentMethod?: string;
}

export interface FinanceQueueCase {
  orderId: number;
  orderReference: string;
  productId: number;
  artisanId: number;
  artisanName: string;
  amount: number | null;
  currency: string;
  stage: "funding" | "transfer" | "verification";
  claim: { userId: number | null; claimedAt: string | null; claimedByName: string | null };
  assignedToMe: boolean;
  isTestOrder: boolean;
}

export const adminOrdersService = {
  financeQueues: () => apiGet<{
    funding: FinanceQueueCase[];
    transfer: FinanceQueueCase[];
    verification: FinanceQueueCase[];
    myAssigned: FinanceQueueCase[];
  }>("/admin/finance/queues"),
  claimFinanceStage: (orderId: number, stage: "funding" | "transfer" | "verification") =>
    apiPost(`/admin/orders/${orderId}/artisan-payout/claim`, { stage }),
  releaseFinanceClaim: (orderId: number, stage: "funding" | "transfer" | "verification", reason: string) =>
    apiPost(`/admin/orders/${orderId}/artisan-payout/release-claim`, { stage, reason }),
  list: (params?: {
    page?: number;
    pageSize?: number;
    status?: AdminOrderStatus;
    paymentStatus?: AdminPaymentStatus;
    q?: string;
  }) =>
    apiGet<PaginatedResponse<AdminOrderRow>>(
      "/admin/orders",
      params as Record<string, unknown>,
    ),
  get: (id: number) => apiGet<AdminOrderRow & Record<string, any>>(`/admin/orders/${id}`),
  update: (id: number, body: AdminOrderPatch) =>
    apiPatch<AdminOrderRow & Record<string, any>>(`/admin/orders/${id}`, body),
  listReadiness: (params?: { filter?: string; page?: number; pageSize?: number }) =>
    apiGet<{
      data: Array<AdminOrderRow & { readiness?: OrderReadinessSummary | null; latestAssessment?: unknown }>;
      pagination?: Pagination;
      highValueThresholdNgn?: number;
    }>("/admin/orders/readiness", params as Record<string, unknown>),
  decideReadiness: (
    orderId: number,
    assessmentId: number,
    body: { decision: "approve" | "request_changes" | "reject"; reason?: string },
  ) =>
    apiPost<{ workflowStatus: string }>(
      `/admin/orders/${orderId}/readiness/assessments/${assessmentId}/decide`,
      body,
    ),
  requestReadinessAmendment: (orderId: number, reason: string) =>
    apiPost<{ orderId: number; assessmentId: number; workflowStatus: string }>(
      `/admin/orders/${orderId}/readiness/amend`,
      { reason },
    ),
  extendReadinessDeadline: (
    orderId: number,
    body: { extraHours: number; reason: string },
  ) =>
    apiPost<{ responseDeadline?: string; penaltyApplied: boolean }>(
      `/admin/orders/${orderId}/readiness/extend`,
      body,
    ),
  processReadinessDeadlines: (now?: string) =>
    apiPost<{ scanned: number; reminders12: number; reminders20: number; overdue: number }>(
      "/admin/orders/readiness/process-deadlines",
      now ? { now } : {},
    ),
  approvePayoutAmount: (
    orderId: number,
    body: {
      approvedAmount: number;
      currency?: string;
      reason?: string;
      exceptionApproved?: boolean;
      exceptionReason?: string;
    },
  ) =>
    apiPost(`/admin/orders/${orderId}/artisan-payout/approve-amount`, body),
  markPayoutNotRequired: (orderId: number, body: { reason: string }) =>
    apiPost(`/admin/orders/${orderId}/artisan-payout/mark-not-required`, body),
  recordPayoutTransfer: async (
    orderId: number,
    body: {
      amount: number;
      currency?: string;
      transferDate: string;
      payeeName: string;
      payeeDetails?: string;
      externalReference: string;
    },
    files: File[] = [],
  ) => {
    const form = new FormData();
    form.append("amount", String(body.amount));
    if (body.currency) form.append("currency", body.currency);
    form.append("transferDate", body.transferDate);
    form.append("payeeName", body.payeeName);
    if (body.payeeDetails) form.append("payeeDetails", body.payeeDetails);
    form.append("externalReference", body.externalReference);
    for (const file of files) form.append("files", file);
    const base = getApiBaseUrl();
    const token = getStoredAccessToken();
    const res = await fetch(`${base}/admin/orders/${orderId}/artisan-payout/transfers`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new MoeApiError(
        (json as { message?: string })?.message || "Failed to record transfer",
        res.status,
      );
    }
    return json;
  },
  verifyPayoutTransfer: async (
    orderId: number,
    transferId: number,
    body: { notes: string },
    files: File[] = [],
  ) => {
    const form = new FormData();
    form.append("notes", body.notes);
    for (const file of files) form.append("files", file);
    const base = getApiBaseUrl();
    const token = getStoredAccessToken();
    const res = await fetch(
      `${base}/admin/orders/${orderId}/artisan-payout/transfers/${transferId}/verify`,
      {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      },
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new MoeApiError(
        (json as { message?: string })?.message || "Failed to verify transfer",
        res.status,
      );
    }
    return json;
  },
  disputePayout: (
    orderId: number,
    body: { notes: string; transferId?: number; reverse?: boolean },
  ) => apiPost(`/admin/orders/${orderId}/artisan-payout/dispute`, body),
  listProduction: (params?: { page?: number; pageSize?: number }) =>
    apiGet("/admin/orders/production", params as Record<string, unknown>),
  extendProductionDeadline: (
    orderId: number,
    body: { extraHours: number; reason: string },
  ) => apiPost(`/admin/orders/${orderId}/production/extend`, body),
  decideQuality: (
    orderId: number,
    submissionId: number,
    body: {
      decision: "approve" | "request_rework" | "reject" | "escalate_dispute";
      reason?: string;
    },
  ) =>
    apiPost(
      `/admin/orders/${orderId}/quality/submissions/${submissionId}/decide`,
      body,
    ),
  setTotalPayable: (
    orderId: number,
    body: {
      totalPayableAmount: number;
      reason?: string;
      exceptionApproved?: boolean;
      exceptionReason?: string;
    },
  ) => apiPost(`/admin/orders/${orderId}/artisan-payout/total-payable`, body),
  createMilestone: (
    orderId: number,
    body: Record<string, unknown>,
  ) => apiPost(`/admin/orders/${orderId}/artisan-payout/milestones`, body),
  markMilestoneEligible: (orderId: number, milestoneId: number) =>
    apiPost(
      `/admin/orders/${orderId}/artisan-payout/milestones/${milestoneId}/eligible`,
      {},
    ),
};

// ─── Public meta (signup) ─────────────────────────────────

export interface ServiceCategoryOption {
  id: string;
  name: string;
}

export const metaService = {
  getServiceCategories: async (): Promise<ServiceCategoryOption[]> => {
    try {
      const res = await apiGet<{ serviceCategories: ServiceCategoryOption[] }>(
        "/meta/service-categories",
      );
      return Array.isArray(res?.serviceCategories) ? res.serviceCategories : [];
    } catch {
      return [];
    }
  },
};
