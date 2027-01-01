import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Search, Check, X, Loader2, Eye, FileText, Trash2, Plus, ImagePlus } from "lucide-react";
import { Label } from "@/components/ui/label";
import { useCategories } from "@/contexts/CategoriesContext";
import { PRODUCT_CATEGORIES } from "@/lib/categories";
import {
  describeCreatedRange,
  loadArtisanDirectory,
  normalizeCreatedBounds,
  resolveCreatedRange,
  type CreatedPreset,
} from "@/lib/adminArtisanDirectory";
import { formatAdminTimestamp } from "@/lib/adminTimestamps";
import ArtisanCombobox from "@/components/admin/ArtisanCombobox";
import AdminListPagination from "@/components/admin/AdminListPagination";
import {
  PRODUCT_DESCRIPTION_PLACEHOLDER,
  PRODUCT_NAME_PLACEHOLDER,
  PRODUCT_NAMING_HELP,
} from "@/lib/namingConventions";
import type { AdminArtisanRow } from "@/lib/apiServices";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import {
  adminService,
  UPLOAD_ACCEPT_ATTR,
  UPLOAD_MAX_BYTES,
  type AdminProductRow,
  type ProductStatus,
  type Pagination,
} from "@/lib/apiServices";
import ProductVariationsEditor from "@/components/artisan/ProductVariationsEditor";
import type { ProductVariationTypeDef } from "@/lib/productVariations";
import ProductSizingEditor from "@/components/products/ProductSizingEditor";
import {
  getProductTypeOption,
  validateSizeProfiles,
  type ProductSizeProfile,
  toEditableSizeProfiles,
} from "@/lib/productSizing";
import DesignedForField from "@/components/products/DesignedForField";
import {
  audienceLabel,
  requiresProductAudience,
  suggestProductAudience,
  type ProductAudience,
} from "@/lib/productAudience";
import { DELIVERY_DAYS, deliveryDaysNumber, deliveryDaysValue } from "@/lib/deliveryDays";

const MAX_ADMIN_IMAGES = 5;
const ADMIN_UPLOAD_MAX = 2 * 1024 * 1024; // matches BE multer product limit

type UploadedImage = { url: string; name: string; previewUrl: string };

const statusVariant = (s: ProductStatus) =>
  s === "approved"
    ? "default"
    : s === "rejected"
    ? "destructive"
    : s === "draft"
    ? "outline"
    : "secondary";

type BulkStatusAction = { kind: "status"; next: ProductStatus };
type BulkDeleteAction = { kind: "delete" };
type BulkAction = BulkStatusAction | BulkDeleteAction;

const Products = () => {
  const redesignEnabled = useAdminRedesign();
  const [params, setParams] = useSearchParams();
  const initialStatus = (params.get("status") as ProductStatus | null) ?? "all";

  const [rows, setRows] = useState<AdminProductRow[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    pageSize: 20,
    totalPages: 1,
    totalItems: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState(20);
  const [statusFilter, setStatusFilter] = useState<ProductStatus | "all">(initialStatus);
  const [categoryFilter, setCategoryFilter] = useState(() => params.get("category") || "all");
  const [audienceStatusFilter, setAudienceStatusFilter] = useState<"all" | "needs_review" | "classified">("all");
  const initialRevisionFilter = params.get("revisionStatus");
  const [revisionFilter, setRevisionFilter] = useState<"all" | "pending" | "none">(
    initialRevisionFilter === "pending" || initialRevisionFilter === "none" ? initialRevisionFilter : "all",
  );
  const [sort, setSort] = useState<"newest" | "oldest" | "name">("newest");
  const [createdPreset, setCreatedPreset] = useState<CreatedPreset>("any");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [actionRow, setActionRow] = useState<
    { row: AdminProductRow; next: ProductStatus } | null
  >(null);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [removeRow, setRemoveRow] = useState<AdminProductRow | null>(null);
  const [bulkAction, setBulkAction] = useState<BulkAction | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [artisanOptions, setArtisanOptions] = useState<AdminArtisanRow[]>([]);
  useCategories();
  const [productForm, setProductForm] = useState({
    name: "",
    description: "",
    category: "",
    productType: "",
    priceMin: "",
    priceMax: "",
    estimatedDelivery: "",
    artisanId: "",
    designedFor: [] as ProductAudience[],
  });
  const [variationTypes, setVariationTypes] = useState<ProductVariationTypeDef[]>([]);
  const [sizeProfiles, setSizeProfiles] = useState<ProductSizeProfile[]>([]);
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [imageError, setImageError] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!addOpen) return;
    loadArtisanDirectory((page) =>
      adminService.listArtisans({ page, pageSize: 100, status: "approved" }),
    )
      .then((directory) =>
        setArtisanOptions(
          [...directory].sort((a, b) =>
            (a.brandName || a.businessName || a.name).localeCompare(
              b.brandName || b.businessName || b.name,
              undefined,
              { sensitivity: "base" },
            ),
          ),
        ),
      )
      .catch(() => setArtisanOptions([]));
  }, [addOpen]);

  const resetAddForm = () => {
    setProductForm({
      name: "",
      description: "",
      category: "",
      productType: "",
      priceMin: "",
      priceMax: "",
      estimatedDelivery: "",
      artisanId: "",
      designedFor: [],
    });
    setVariationTypes([]);
    setSizeProfiles([]);
    images.forEach((i) => {
      if (i.previewUrl.startsWith("blob:")) URL.revokeObjectURL(i.previewUrl);
    });
    setImages([]);
    setImageError("");
  };

  const handleImageSelect = async (files: FileList | null) => {
    if (!files?.length) return;
    setImageError("");
    const remaining = MAX_ADMIN_IMAGES - images.length;
    if (remaining <= 0) {
      setImageError(`You can upload up to ${MAX_ADMIN_IMAGES} images.`);
      return;
    }
    const batch = Array.from(files).slice(0, remaining);
    setIsUploading(true);
    try {
      for (const file of batch) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          setImageError("Only JPEG, PNG or WebP images are allowed");
          continue;
        }
        if (file.size > ADMIN_UPLOAD_MAX) {
          setImageError("Image must be 2MB or smaller");
          continue;
        }
        if (file.size > UPLOAD_MAX_BYTES) {
          setImageError("Image is too large");
          continue;
        }
        const previewUrl = URL.createObjectURL(file);
        const { url } = await adminService.uploadProductImage(file);
        setImages((prev) => [...prev, { url, name: file.name, previewUrl }]);
      }
    } catch (e: unknown) {
      setImageError(e instanceof Error ? e.message : "Image upload failed");
    } finally {
      setIsUploading(false);
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => {
      const next = [...prev];
      const [removed] = next.splice(index, 1);
      if (removed?.previewUrl.startsWith("blob:")) URL.revokeObjectURL(removed.previewUrl);
      return next;
    });
  };

  const handleAddProduct = async () => {
    if (!productForm.name.trim() || !productForm.artisanId || !productForm.estimatedDelivery.trim()) {
      toast.error("Name, artisan, and estimated delivery are required");
      return;
    }
    if (requiresProductAudience(productForm.category) && productForm.designedFor.length === 0) {
      toast.error("Select at least one Designed For audience");
      return;
    }
    const sizingError = validateSizeProfiles(
      productForm.category,
      productForm.designedFor,
      sizeProfiles,
    );
    if (sizingError) {
      toast.error(sizingError);
      return;
    }
    setAdding(true);
    try {
      const imageUrls = images.map((i) => i.url).filter(Boolean);
      const payload: Record<string, unknown> = {
        name: productForm.name.trim(),
        description: productForm.description.trim(),
        category: productForm.category || undefined,
        productType: productForm.productType || undefined,
        priceMin: Number(productForm.priceMin) || 0,
        estimatedDelivery: productForm.estimatedDelivery.trim(),
        ...(deliveryDaysNumber(productForm.estimatedDelivery) ? { estimatedDeliveryDays: deliveryDaysNumber(productForm.estimatedDelivery) } : {}),
        artisanId: Number(productForm.artisanId),
        designedFor: productForm.designedFor,
      };
      if (productForm.priceMax) {
        payload.priceMax = Number(productForm.priceMax);
      }
      if (imageUrls.length > 0) {
        payload.images = imageUrls;
      }
      if (variationTypes.length > 0) {
        payload.variationTypes = variationTypes;
      }
      {
        const active = sizeProfiles.filter((profile) =>
          productForm.designedFor.includes(profile.audience),
        );
        const typeOption = getProductTypeOption(
          productForm.category,
          active[0]?.productType ?? sizeProfiles[0]?.productType,
        );
        payload.sizeProfiles = typeOption && !typeOption.sizingApplicable ? [] : toEditableSizeProfiles(active);
      }

      await adminService.createProduct(payload);
      toast.success(<span data-testid="success-toast">Product created</span>);
      setAddOpen(false);
      resetAddForm();
      load(pagination.page, statusFilter);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to create product");
    } finally {
      setAdding(false);
    }
  };

  const createdRange = useMemo(
    () => resolveCreatedRange(createdPreset, dateFrom, dateTo),
    [createdPreset, dateFrom, dateTo],
  );
  const createdBounds = useMemo(
    () => normalizeCreatedBounds(createdRange.dateFrom, createdRange.dateTo),
    [createdRange],
  );
  const createdSummary = describeCreatedRange(createdRange.dateFrom, createdRange.dateTo);
  const createdFrom = createdBounds.from?.toISOString();
  const createdTo = createdBounds.to?.toISOString();
  const activeFilterCount = [
    categoryFilter !== "all",
    statusFilter !== "all",
    revisionFilter !== "all",
    audienceStatusFilter !== "all",
    sort !== "newest",
    createdPreset !== "any",
  ].filter(Boolean).length;

  const load = (
    page = 1,
    status: ProductStatus | "all" = statusFilter,
    query = debouncedSearch,
    category = categoryFilter,
    sortKey: "newest" | "oldest" | "name" = sort,
    from = createdFrom,
    to = createdTo,
    audienceStatus = audienceStatusFilter,
    revisionStatus = revisionFilter,
  ) => {
    setIsLoading(true);
    setLoadError(null);
    adminService
      .listProducts({
        page,
        pageSize,
        status: status === "all" ? undefined : status,
        q: query.length >= 1 ? query : undefined,
        category: category === "all" ? undefined : category,
        sort: sortKey,
        createdFrom: from,
        createdTo: to,
        audienceStatus: audienceStatus === "all" ? undefined : audienceStatus,
        revisionStatus: revisionStatus === "all" ? undefined : revisionStatus,
      })
      .then((res) => {
        setRows(
          (res.data ?? []).map((row) => {
            // Backend suggestions win; only fill gaps from the product's own name/category.
            if ((row.designedFor?.length ?? 0) > 0 || row.audienceSuggestion?.length || row.audienceClassificationStatus) return row;
            const hint = suggestProductAudience(row);
            return { ...row, designedFor: [], audienceSuggestion: hint.designedFor, audienceClassificationStatus: hint.status };
          }),
        );
        setPagination(
          res.pagination ?? { page, pageSize, totalPages: 1, totalItems: 0 },
        );
        setSelected(new Set());
      })
      .catch((e: any) => {
        setRows([]);
        setPagination({ page, pageSize, totalPages: 1, totalItems: 0 });
        setLoadError(e?.message || "Failed to load products");
      })
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    if (statusFilter === "all") params.delete("status");
    else params.set("status", statusFilter);
    if (revisionFilter === "all") params.delete("revisionStatus");
    else params.set("revisionStatus", revisionFilter);
    setParams(params, { replace: true });
    load(1, statusFilter, debouncedSearch, categoryFilter, sort, createdFrom, createdTo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, debouncedSearch, categoryFilter, sort, createdFrom, createdTo, audienceStatusFilter, revisionFilter, pageSize]);

  const filtered = rows;
  const emptyMessage = debouncedSearch
    ? "No products match your search."
    : activeFilterCount > 0
      ? "No products match these filters."
      : "No products are available in the catalogue.";

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((r) => selected.has(r.id));
  const selectedCount = selected.size;

  const toggleOne = (id: number, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleAllFiltered = (checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const r of filtered) {
        if (checked) next.add(r.id);
        else next.delete(r.id);
      }
      return next;
    });
  };

  const handleAction = async () => {
    if (!actionRow) return;
    setIsSubmitting(true);
    try {
      await adminService.setProductStatus(
        actionRow.row.id,
        actionRow.next,
        reason.trim() || undefined,
      );
      toast.success(`Product set to ${actionRow.next}`);
      setActionRow(null);
      setReason("");
      load(pagination.page, statusFilter);
    } catch (e: any) {
      toast.error(e?.message || "Status update failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const approveSelectedSuggestions = async () => {
    const items = rows
      .filter((row) => selected.has(row.id) && (row.audienceSuggestion?.length ?? 0) > 0)
      .map((row) => ({ id: row.id, designedFor: row.audienceSuggestion ?? [] }));
    if (items.length === 0) {
      toast.error("Selected uncertain products require individual review");
      return;
    }
    setIsSubmitting(true);
    try {
      await adminService.bulkUpdateProductAudience(items);
      toast.success(`Approved ${items.length} audience classification${items.length === 1 ? "" : "s"}`);
      load(pagination.page, statusFilter);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Bulk classification failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemove = async () => {
    if (!removeRow) return;
    setIsSubmitting(true);
    try {
      await adminService.removeProduct(removeRow.id, reason.trim() || undefined);
      toast.success(`"${removeRow.name}" removed from the marketplace`);
      setRemoveRow(null);
      setReason("");
      load(pagination.page, statusFilter);
    } catch (e: any) {
      toast.error(e?.message || "Failed to remove product");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBulk = async () => {
    if (!bulkAction || selectedCount === 0) return;
    setIsSubmitting(true);
    const ids = [...selected];
    let ok = 0;
    let fail = 0;
    const note = reason.trim() || undefined;

    for (const id of ids) {
      try {
        if (bulkAction.kind === "delete") {
          await adminService.removeProduct(id, note);
        } else {
          await adminService.setProductStatus(id, bulkAction.next, note);
        }
        ok += 1;
      } catch {
        fail += 1;
      }
    }

    if (ok) {
      toast.success(
        bulkAction.kind === "delete"
          ? `Deleted ${ok} product${ok === 1 ? "" : "s"}`
          : `Marked ${ok} product${ok === 1 ? "" : "s"} as ${bulkAction.next}`,
      );
    }
    if (fail) toast.error(`${fail} product${fail === 1 ? "" : "s"} failed`);

    setBulkAction(null);
    setReason("");
    setIsSubmitting(false);
    load(pagination.page, statusFilter);
  };

  return (
    <AdminLayout>
      <div className={redesignEnabled ? "admin-page-redesign admin-products-redesign space-y-6" : "space-y-6"}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">Products</h1>
            <p className="mt-1 text-muted-foreground">
              Approve, reject, draft, or permanently delete products — including in bulk
            </p>
            {categoryFilter !== "all" ? <Link to="/admin/categories" className="mt-2 inline-flex items-center text-sm font-medium text-primary hover:underline">← Back to categories · {categoryFilter.replace(/_/g, " ")}</Link> : null}
          </div>
          <Button data-testid="add-product-btn" onClick={() => setAddOpen(true)} className="gap-2">
            <Plus className="h-4 w-4" />
            Add Product
          </Button>
        </div>

        <div className="admin-products-toolbar">
          <div className="admin-products-search-row">
            <div className="relative w-full">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search product or artisan…"
              value={search}
              data-testid="admin-product-search"
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 border-input bg-card"
            />
            </div>
          </div>
          <div className="admin-products-mobile-controls">
            <Button
              type="button"
              variant="outline"
              aria-expanded={filterPanelOpen}
              aria-controls="admin-products-filter-panel"
              onClick={() => setFilterPanelOpen((open) => !open)}
            >
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </Button>
            <div className="admin-products-mobile-sort">
              <Select value={sort} onValueChange={(value) => setSort(value as "newest" | "oldest" | "name")}>
                <SelectTrigger className="w-full bg-card" data-testid="admin-product-sort-mobile">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card">
                  <SelectItem value="newest">Newest first</SelectItem>
                  <SelectItem value="oldest">Oldest first</SelectItem>
                  <SelectItem value="name">Name A–Z</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div id="admin-products-filter-panel" className="admin-products-filter-grid" data-open={filterPanelOpen ? "true" : "false"}>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-full sm:w-48 bg-card" data-testid="admin-product-category-filter">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent className="bg-card">
              <SelectItem value="all">All categories</SelectItem>
              {PRODUCT_CATEGORIES.map((item) => (
                <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as ProductStatus | "all")}
          >
            <SelectTrigger className="w-full sm:w-48 bg-card" data-testid="admin-product-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-card">
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
            </SelectContent>
          </Select>
          <Select value={revisionFilter} onValueChange={(value) => setRevisionFilter(value as "all" | "pending" | "none")}>
            <SelectTrigger className="w-full sm:w-48 bg-card"><SelectValue /></SelectTrigger>
            <SelectContent className="bg-card"><SelectItem value="all">All Update Statuses</SelectItem><SelectItem value="pending">Changes Awaiting Approval</SelectItem><SelectItem value="none">No Pending Updates</SelectItem></SelectContent>
          </Select>
          <Select
            value={audienceStatusFilter}
            onValueChange={(value) =>
              setAudienceStatusFilter(value as "all" | "needs_review" | "classified")
            }
          >
            <SelectTrigger className="w-full sm:w-52 bg-card" data-testid="admin-audience-filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-card">
              <SelectItem value="all">All audience states</SelectItem>
              <SelectItem value="needs_review">Needs classification</SelectItem>
              <SelectItem value="classified">Audience classified</SelectItem>
            </SelectContent>
          </Select>
          <div className="admin-products-desktop-sort">
            <Select value={sort} onValueChange={(value) => setSort(value as "newest" | "oldest" | "name")}>
              <SelectTrigger className="w-full bg-card" data-testid="admin-product-sort">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-card">
                <SelectItem value="newest">Newest first</SelectItem>
                <SelectItem value="oldest">Oldest first</SelectItem>
                <SelectItem value="name">Name A–Z</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Select
            value={createdPreset}
            onValueChange={(value) => setCreatedPreset(value as CreatedPreset)}
          >
            <SelectTrigger className="w-full sm:w-48 bg-card" data-testid="admin-product-created">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-card">
              <SelectItem value="any">Any date</SelectItem>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="month">This month</SelectItem>
              <SelectItem value="custom">Custom range</SelectItem>
            </SelectContent>
          </Select>
          {createdPreset === "custom" ? (
            <>
              <Input
                type="date"
                aria-label="Created from"
                data-testid="admin-product-date-from"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full sm:w-40 bg-card"
              />
              <Input
                type="date"
                aria-label="Created to"
                data-testid="admin-product-date-to"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full sm:w-40 bg-card"
              />
            </>
          ) : null}
          {search || statusFilter !== "all" || categoryFilter !== "all" || audienceStatusFilter !== "all" || revisionFilter !== "all" || sort !== "newest" || createdPreset !== "any" ? (
            <Button
              type="button"
              variant="ghost"
              data-testid="admin-product-clear"
              onClick={() => {
                setSearch("");
                setStatusFilter("all");
                setCategoryFilter("all");
                setAudienceStatusFilter("all");
                setRevisionFilter("all");
                setSort("newest");
                setCreatedPreset("any");
                setDateFrom("");
                setDateTo("");
                setFilterPanelOpen(false);
              }}
            >
              Clear filters
            </Button>
          ) : null}
          <Button type="button" variant="ghost" className="admin-products-filter-done" onClick={() => setFilterPanelOpen(false)}>
            Done
          </Button>
          </div>
        </div>
        {createdSummary ? (
          <p className="text-sm text-muted-foreground" data-testid="admin-product-created-summary">
            {createdSummary}. The date filter applies to the full catalogue.
          </p>
        ) : null}

        {selectedCount > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-3">
            <span className="text-sm font-medium mr-2">
              {selectedCount} selected
            </span>
            <Button
              size="sm"
              variant="outline"
              className="gap-1"
              onClick={() => setBulkAction({ kind: "status", next: "approved" })}
            >
              <Check className="h-4 w-4" /> Approve
            </Button>
            {audienceStatusFilter === "needs_review" ? (
              <Button
                size="sm"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => void approveSelectedSuggestions()}
              >
                Approve audience suggestions
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              className="gap-1 text-destructive"
              onClick={() => setBulkAction({ kind: "status", next: "rejected" })}
            >
              <X className="h-4 w-4" /> Reject
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-1"
              onClick={() => setBulkAction({ kind: "status", next: "draft" })}
            >
              <FileText className="h-4 w-4" /> Draft
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-1 text-destructive"
              onClick={() => setBulkAction({ kind: "delete" })}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        )}

        <Card className="admin-products-table-card border-border bg-card overflow-hidden">
          {isLoading ? (
            <div className="space-y-3 p-4">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : loadError ? (
            <div className="p-10 text-center" role="alert">
              <p className="font-medium text-destructive">Unable to load products</p>
              <p className="mt-1 text-sm text-muted-foreground">{loadError}</p>
              <Button type="button" variant="outline" className="mt-4" onClick={() => load(pagination.page)}>
                Retry
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      checked={allFilteredSelected}
                      onCheckedChange={(v) => toggleAllFiltered(v === true)}
                      aria-label="Select all on this page"
                    />
                  </TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Designed For</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Artisan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center text-muted-foreground py-12">
                      {emptyMessage}
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((row) => (
                    <TableRow key={row.id} data-state={selected.has(row.id) ? "selected" : undefined}>
                      <TableCell>
                        <Checkbox
                          checked={selected.has(row.id)}
                          onCheckedChange={(v) => toggleOne(row.id, v === true)}
                          aria-label={`Select ${row.name}`}
                        />
                      </TableCell>
                      <TableCell className="font-medium">{row.name} {row.revisionStatus === "pending" ? <Badge variant="secondary" className="ml-1">Updated</Badge> : null}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{row.category}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex max-w-48 flex-wrap gap-1">
                          {((row.designedFor?.length ?? 0) > 0
                            ? row.designedFor
                            : row.audienceSuggestion ?? []
                          ).map((audience) => (
                            <Badge
                              key={audience}
                              variant={(row.designedFor?.length ?? 0) > 0 ? "secondary" : "outline"}
                            >
                              {audienceLabel(audience)}
                              {(row.designedFor?.length ?? 0) === 0 ? "?" : ""}
                            </Badge>
                          ))}
                          {row.audienceClassificationStatus === "uncertain" ? (
                            <Badge variant="destructive">Manual review</Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        ₦{Number(row.price ?? 0).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {row.artisan ?? "—"}
                      </TableCell>
                      <TableCell>
                        {row.status === "approved" && row.revisionStatus === "pending" ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="default">Approved</Badge>
                            <Badge variant="secondary" className="border-amber-300 bg-amber-100 text-amber-900">Pending Update</Badge>
                          </div>
                        ) : (
                          <Badge variant={statusVariant(row.status)} className="capitalize">
                            {row.status}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground" data-testid="product-created-at">
                        {formatAdminTimestamp(row.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button asChild size="sm" variant="ghost">
                            <Link to={`/admin/products/${row.id}`}>
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Button>
                          {row.revisionStatus === "pending" ? (
                            <Button asChild size="sm" variant="outline">
                              <Link to={`/admin/products/${row.id}`}>Review Changes</Link>
                            </Button>
                          ) : null}
                          {row.status !== "approved" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1"
                              onClick={() => setActionRow({ row, next: "approved" })}
                            >
                              <Check className="h-4 w-4" /> Approve
                            </Button>
                          )}
                          {row.status !== "rejected" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1 text-destructive"
                              onClick={() => setActionRow({ row, next: "rejected" })}
                            >
                              <X className="h-4 w-4" /> Reject
                            </Button>
                          )}
                          {row.status !== "draft" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="gap-1"
                              onClick={() => setActionRow({ row, next: "draft" })}
                            >
                              <FileText className="h-4 w-4" /> Draft
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="gap-1 text-destructive hover:text-destructive"
                            onClick={() => setRemoveRow(row)}
                            aria-label={`Delete ${row.name}`}
                          >
                            <Trash2 className="h-4 w-4" /> Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </Card>

        {!isLoading && !loadError && (
          <div className="admin-products-mobile-list" aria-label="Product records">
            {filtered.length === 0 ? <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">{emptyMessage}</div> : filtered.map((row) => (
              <article key={row.id} className="rounded-lg border bg-card p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{row.name}</p>
                    <p className="text-xs text-muted-foreground">Product ID: #{row.id}</p>
                    <p className="truncate text-sm text-muted-foreground">Artisan: {row.artisan || "Unknown artisan"}</p>
                  </div>
                  <Button asChild size="sm" variant="outline"><Link to={`/admin/products/${row.id}`}><Eye className="mr-1 h-4 w-4" />View</Link></Button>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{row.category}</Badge>
                  <Badge variant={statusVariant(row.status)} className="capitalize">{row.status}</Badge>
                  {row.status === "approved" && row.revisionStatus === "pending" ? <Badge className="border-amber-300 bg-amber-100 text-amber-900">Pending Update</Badge> : null}
                  <span className="text-sm">₦{Number(row.price ?? 0).toLocaleString()}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {row.revisionStatus === "pending" ? <Button asChild size="sm" variant="outline"><Link to={`/admin/products/${row.id}`}>Review Changes</Link></Button> : null}
                  {row.status !== "approved" && <Button size="sm" variant="outline" onClick={() => setActionRow({ row, next: "approved" })}><Check className="mr-1 h-4 w-4" />Approve</Button>}
                  {row.status !== "rejected" && <Button size="sm" variant="outline" className="text-destructive" onClick={() => setActionRow({ row, next: "rejected" })}><X className="mr-1 h-4 w-4" />Reject</Button>}
                  {row.status !== "draft" && <Button size="sm" variant="ghost" onClick={() => setActionRow({ row, next: "draft" })}><FileText className="mr-1 h-4 w-4" />Draft</Button>}
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRemoveRow(row)}><Trash2 className="mr-1 h-4 w-4" />Delete</Button>
                </div>
              </article>
            ))}
          </div>
        )}

        {!loadError && pagination.totalItems > 0 && <AdminListPagination page={pagination.page} pageSize={pagination.pageSize} totalItems={pagination.totalItems} onPageChange={(next) => load(next)} onPageSizeChange={(size) => { setPageSize(size); }} label="products" />}
      </div>

      <Dialog
        open={!!actionRow}
        onOpenChange={(o) => {
          if (!o) {
            setActionRow(null);
            setReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionRow?.next === "approved"
                ? "Approve"
                : actionRow?.next === "rejected"
                ? "Reject"
                : "Move to draft"}{" "}
              {actionRow?.row.name}
            </DialogTitle>
            <DialogDescription>
              {actionRow?.next === "approved"
                ? "The product will be visible to customers immediately."
                : actionRow?.next === "rejected"
                ? "Provide a reason — it will be stored on the product."
                : "The product will be hidden from the public catalog."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              actionRow?.next === "rejected"
                ? "Reason for rejection (required)"
                : "Optional note"
            }
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setActionRow(null)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              onClick={handleAction}
              disabled={
                isSubmitting ||
                (actionRow?.next === "rejected" && !reason.trim())
              }
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!bulkAction}
        onOpenChange={(o) => {
          if (!o) {
            setBulkAction(null);
            setReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {bulkAction?.kind === "delete"
                ? `Delete ${selectedCount} product${selectedCount === 1 ? "" : "s"}`
                : bulkAction?.kind === "status"
                ? `${
                    bulkAction.next === "approved"
                      ? "Approve"
                      : bulkAction.next === "rejected"
                      ? "Reject"
                      : "Draft"
                  } ${selectedCount} product${selectedCount === 1 ? "" : "s"}`
                : "Bulk action"}
            </DialogTitle>
            <DialogDescription>
              {bulkAction?.kind === "delete"
                ? "This permanently removes the selected products from the marketplace, storefronts, search, and wishlists. This cannot be undone."
                : bulkAction?.kind === "status" && bulkAction.next === "approved"
                ? "Selected products will become visible to customers."
                : bulkAction?.kind === "status" && bulkAction.next === "rejected"
                ? "Provide a shared reason applied to every selected product."
                : "Selected products will be hidden from the public catalog."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              bulkAction?.kind === "status" && bulkAction.next === "rejected"
                ? "Reason for rejection (required)"
                : "Optional note"
            }
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setBulkAction(null)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              variant={bulkAction?.kind === "delete" ? "destructive" : "default"}
              onClick={handleBulk}
              disabled={
                isSubmitting ||
                (bulkAction?.kind === "status" &&
                  bulkAction.next === "rejected" &&
                  !reason.trim())
              }
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!removeRow}
        onOpenChange={(o) => {
          if (!o) {
            setRemoveRow(null);
            setReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{removeRow?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the product from the marketplace, the artisan's storefront,
              search, wishlists, and all other surfaces. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Optional reason (audit)"
            className="mt-2"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleRemove();
              }}
              disabled={isSubmitting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete permanently"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) resetAddForm();
        }}
      >
        <DialogContent className="max-w-4xl max-h-[calc(100dvh-3rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add product</DialogTitle>
            <DialogDescription>Add a product to the artisan marketplace catalogue.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Artisan</Label>
              <ArtisanCombobox
                artisans={artisanOptions}
                value={productForm.artisanId}
                onChange={(artisanId) => setProductForm({ ...productForm, artisanId })}
                disabled={adding}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="prod-name">Product name</Label>
              <Input
                id="prod-name"
                name="name"
                data-testid="admin-product-name"
                placeholder={PRODUCT_NAME_PLACEHOLDER}
                value={productForm.name}
                onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">{PRODUCT_NAMING_HELP}</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="prod-desc">Description</Label>
              <Textarea
                id="prod-desc"
                data-testid="admin-product-description"
                placeholder={PRODUCT_DESCRIPTION_PLACEHOLDER}
                value={productForm.description}
                onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Select
                value={productForm.category}
                onValueChange={(v) => {
                  setProductForm({ ...productForm, category: v, productType: "" });
                  setSizeProfiles([]);
                }}
              >
                <SelectTrigger data-testid="admin-product-category">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  {PRODUCT_CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 rounded-xl border bg-muted/20 p-4">
              <p className="text-sm font-medium">Who is this product for?</p>
              <p className="text-xs text-muted-foreground">
                Used for clothing and footwear size charts. Colour and material options stay shared.
              </p>
              <DesignedForField
                value={productForm.designedFor}
                onChange={(designedFor) =>
                  setProductForm({ ...productForm, designedFor })
                }
                required={requiresProductAudience(productForm.category)}
                disabled={adding}
              />
            </div>
            <ProductSizingEditor
              category={productForm.category}
              audiences={productForm.designedFor}
              value={sizeProfiles}
              onChange={setSizeProfiles}
              onProductTypeChange={(productType) => setProductForm((prev) => ({ ...prev, productType }))}
              disabled={adding}
            />
            <p className="text-xs text-muted-foreground">
              Colours and materials are configured separately and stay shared across audiences.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Min price (₦)</Label>
                <Input
                  type="number"
                  data-testid="admin-product-price-min"
                  value={productForm.priceMin}
                  onChange={(e) => setProductForm({ ...productForm, priceMin: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Max price (₦)</Label>
                <Input
                  type="number"
                  data-testid="admin-product-price-max"
                  value={productForm.priceMax}
                  onChange={(e) => setProductForm({ ...productForm, priceMax: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="prod-eta">Estimated delivery</Label>
              <Select value={productForm.estimatedDelivery} onValueChange={(value) => setProductForm({ ...productForm, estimatedDelivery: value })}>
                <SelectTrigger id="prod-eta" data-testid="admin-product-eta">
                  <SelectValue placeholder="Select delivery time" />
                </SelectTrigger>
                <SelectContent>
                  {productForm.estimatedDelivery && !deliveryDaysNumber(productForm.estimatedDelivery) ? (
                    <SelectItem value={productForm.estimatedDelivery}>Existing value: {productForm.estimatedDelivery}</SelectItem>
                  ) : null}
                  {DELIVERY_DAYS.map((days) => <SelectItem key={days} value={deliveryDaysValue(days)}>{deliveryDaysValue(days)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admin-product-images">Product images</Label>
              <label
                htmlFor="admin-product-images"
                className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-muted-foreground/40 bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground hover:border-primary/50 hover:bg-muted/50"
              >
                <ImagePlus className="h-6 w-6" />
                <input
                  id="admin-product-images"
                  data-testid="admin-product-images"
                  type="file"
                  accept={UPLOAD_ACCEPT_ATTR}
                  multiple
                  className="sr-only"
                  disabled={isUploading || images.length >= MAX_ADMIN_IMAGES || adding}
                  onChange={(e) => {
                    void handleImageSelect(e.target.files);
                    e.target.value = "";
                  }}
                />
                {isUploading
                  ? "Uploading…"
                  : images.length >= MAX_ADMIN_IMAGES
                    ? `Maximum of ${MAX_ADMIN_IMAGES} images reached`
                    : "Click to select images (JPEG/PNG/WebP, max 2MB)"}
              </label>
              {imageError ? (
                <p className="text-sm text-destructive" data-testid="admin-product-image-error">
                  {imageError}
                </p>
              ) : null}
              {images.length > 0 ? (
                <div className="flex flex-wrap gap-2" data-testid="admin-product-image-previews">
                  {images.map((img, idx) => (
                    <div key={`${img.url}-${idx}`} className="relative h-16 w-16 overflow-hidden rounded border">
                      <img src={img.previewUrl || img.url} alt={img.name} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        className="absolute right-0.5 top-0.5 rounded bg-background/90 px-1 text-xs"
                        aria-label={`Remove ${img.name}`}
                        onClick={() => removeImage(idx)}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
            <ProductVariationsEditor
              category={productForm.category}
              value={variationTypes}
              onChange={setVariationTypes}
              hideStructuredSizing={requiresProductAudience(productForm.category)}
            />
          </div>
          <DialogFooter className="sticky -bottom-6 -mx-6 border-t bg-card px-6 py-4">
            <Button
              variant="outline"
              onClick={() => {
                setAddOpen(false);
                resetAddForm();
              }}
              disabled={adding || isUploading}
            >
              Cancel
            </Button>
            <Button
              data-testid="admin-product-create-submit"
              onClick={() => void handleAddProduct()}
              disabled={adding || isUploading}
            >
              {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
};

export default Products;
