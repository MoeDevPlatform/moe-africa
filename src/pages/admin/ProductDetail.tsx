import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Check, X, Loader2, FileText, Trash2 } from "lucide-react";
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
import { toast } from "sonner";
import { adminService, type ProductStatus, type ProductRevision } from "@/lib/apiServices";
import { FALLBACK_IMAGE } from "@/lib/imageFallback";
import { formatAdminTimestamp } from "@/lib/adminTimestamps";
import DesignedForField from "@/components/products/DesignedForField";
import { requiresProductAudience, type ProductAudience } from "@/lib/productAudience";
import ProductSizingEditor from "@/components/products/ProductSizingEditor";
import {
  getProductTypeOption,
  validateSizeProfiles,
  type ProductSizeProfile,
} from "@/lib/productSizing";

type ComparisonSide = "live" | "proposed";

const FIELD_LABELS: Record<string, string> = {
  name: "Product Name",
  description: "Description",
  price: "Price",
  priceMin: "Minimum Price",
  priceMax: "Maximum Price",
  category: "Category",
  productType: "Product Type",
  designedFor: "Intended Audience",
  images: "Product Images",
  materials: "Materials",
  tags: "Tags",
  variationTypes: "Variations",
  sizeProfiles: "Size Profiles",
  estimatedDelivery: "Delivery Estimate",
  estimatedDeliveryDays: "Delivery Days",
  stockCount: "Stock Available",
  metaTitle: "SEO Title",
  metaDescription: "SEO Description",
};

const labelFor = (key: string) => FIELD_LABELS[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

const asText = (value: unknown, empty = "Not provided") => {
  if (value === null || value === undefined || value === "") return empty;
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
};

const imageUrls = (value: unknown): string[] => (Array.isArray(value) ? value : [])
  .map((item) => typeof item === "string" ? item : (item as { url?: string } | null)?.url)
  .filter((url): url is string => Boolean(url));

/** Compare the asset identity, not signed/query or Cloudinary transform URLs. */
const imageIdentity = (source: string) => {
  try {
    const url = new URL(source);
    let path = url.pathname.replace(/\/+$/, "").toLowerCase();
    const upload = path.indexOf("/upload/");
    if (upload >= 0) {
      const parts = path.slice(upload + "/upload/".length).split("/");
      if (parts[0] && /^v\d+$/.test(parts[0])) parts.shift();
      if (parts[0] && !parts[0].includes(".") && (parts[0].includes("_") || /^(c[filrt]|w_|h_|q_|f_)/.test(parts[0]))) parts.shift();
      path = parts.join("/");
    }
    return path;
  } catch {
    return source.trim().toLowerCase().split(/[?#]/, 1)[0].replace(/\/+$/, "");
  }
};

const imageSet = (value: unknown) => new Set(imageUrls(value).map(imageIdentity));
const normalizedValue = (value: unknown): unknown => {
  if (value === undefined || value === null || value === "") return null;
  if (Array.isArray(value)) return value.map(normalizedValue);
  if (typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, normalizedValue(item)]));
  }
  return value;
};
const sameValue = (left: unknown, right: unknown) => JSON.stringify(normalizedValue(left)) === JSON.stringify(normalizedValue(right));

const productPrice = (data: Record<string, any>) => {
  const range = data.priceRange;
  const min = range?.min ?? data.priceMin ?? data.price;
  const max = range?.max ?? data.priceMax ?? data.price;
  if (min === undefined && max === undefined) return "Not provided";
  const currency = data.currency === "NGN" || !data.currency ? "₦" : `${data.currency} `;
  return min === max || max === undefined ? `${currency}${Number(min).toLocaleString()}` : `${currency}${Number(min).toLocaleString()} – ${currency}${Number(max).toLocaleString()}`;
};

const changed = (fields: string[], ...keys: string[]) => keys.some((key) => fields.includes(key));

const statusClass = (side: ComparisonSide, state: "changed" | "added" | "removed" | "neutral") => {
  if (state === "changed") return "border-amber-300 bg-amber-50";
  if (state === "added" && side === "proposed") return "border-emerald-300 bg-emerald-50";
  if (state === "removed" && side === "live") return "border-red-200 bg-red-50/60";
  return "border-border bg-card";
};

const ChangeMarker = ({ state }: { state: "changed" | "added" | "removed" | "neutral" }) => (
  state === "changed" ? <Badge variant="secondary" className="bg-amber-100 text-amber-900">Changed</Badge>
    : state === "added" ? <Badge variant="secondary" className="bg-emerald-100 text-emerald-900">Added</Badge>
      : state === "removed" ? <Badge variant="destructive">Removed</Badge> : null
);

function RevisionComparison({ live, proposed, changedFields }: { live: Record<string, any>; proposed: Record<string, any>; changedFields: string[] }) {
  const liveImages = imageUrls(live.images);
  const proposedImages = imageUrls(proposed.images);
  const liveVariations = Array.isArray(live.variationTypes) ? live.variationTypes : [];
  const proposedVariations = Array.isArray(proposed.variationTypes) ? proposed.variationTypes : [];
  const liveProfiles = Array.isArray(live.sizeProfiles) ? live.sizeProfiles : [];
  const proposedProfiles = Array.isArray(proposed.sizeProfiles) ? proposed.sizeProfiles : [];
  const liveImageSet = imageSet(live.images);
  const proposedImageSet = imageSet(proposed.images);
  const imagesChanged = liveImageSet.size !== proposedImageSet.size || [...liveImageSet].some((image) => !proposedImageSet.has(image));
  const fieldChanged = (key: string) => {
    if (key === "images") return imagesChanged;
    if (key === "price") return !sameValue([live.price, live.priceMin, live.priceMax], [proposed.price, proposed.priceMin, proposed.priceMax]);
    return !sameValue(live[key], proposed[key]);
  };
  const variationsChanged = !sameValue(liveVariations, proposedVariations);
  const sizesChanged = !sameValue(liveProfiles, proposedProfiles);
  const audience = (value: any) => Array.isArray(value) ? value.map((item) => String(item).replace(/_/g, " ")).join(", ") : asText(value);
  const scalarFields: Array<[string, string, (data: Record<string, any>) => string]> = [
    ["name", "Product Name", (data) => asText(data.name)],
    ["description", "Description", (data) => asText(data.description)],
    ["price", "Price Range", productPrice],
    ["category", "Category", (data) => asText(data.category)],
    ["productType", "Product Type", (data) => asText(data.productType)],
    ["designedFor", "Intended Audience", (data) => audience(data.designedFor)],
    ["materials", "Materials", (data) => asText(data.materials)],
    ["tags", "Tags", (data) => asText(data.tags)],
    ["estimatedDelivery", "Delivery Estimate", (data) => asText(data.estimatedDelivery ?? (data.estimatedDeliveryDays ? `${data.estimatedDeliveryDays} days` : undefined))],
    ["stockCount", "Stock Available", (data) => asText(data.stockCount)],
  ];

  const Side = ({ side, data }: { side: ComparisonSide; data: Record<string, any> }) => (
    <div className="min-w-0 rounded-lg border border-border bg-background p-4">
      <h3 className="mb-4 text-base font-semibold">{side === "live" ? "Currently Live" : "Proposed Update"}</h3>
      <div className="space-y-2">
        {scalarFields.filter(([key]) => fieldChanged(key)).map(([key, label, render]) => {
          const hasLive = asText(live[key], "") !== "";
          const hasProposed = asText(proposed[key], "") !== "";
          const state = side === "proposed" && !hasProposed && hasLive ? "removed" : side === "live" && !hasLive && hasProposed ? "added" : "changed";
          return (
            <div key={key} className={`rounded-md border p-2 ${statusClass(side, state)}`}>
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground"><span>{label}</span><ChangeMarker state={state} /></div>
              <p className="mt-1 whitespace-pre-wrap text-sm">{render(data)}</p>
            </div>
          );
        })}
      </div>

      {imagesChanged && <div className={`mt-4 rounded-md border p-3 ${statusClass(side, "changed")}`}>
        <div className="mb-2 flex items-center justify-between"><h4 className="text-sm font-semibold">Product Images</h4><ChangeMarker state="changed" /></div>
        {((side === "live" ? liveImages : proposedImages).length === 0) ? <p className="text-xs text-muted-foreground">No images.</p> : <div className="grid grid-cols-3 gap-2">{(side === "live" ? liveImages : proposedImages).map((src, index) => {
          const existsOther = (side === "live" ? proposedImageSet : liveImageSet).has(imageIdentity(src));
          const state = existsOther ? "neutral" : side === "proposed" ? "added" : "removed";
          return <div key={`${src}-${index}`} className={`relative rounded border p-1 ${statusClass(side, state)}`}><img src={src} alt={`${side} product ${index + 1}`} className="aspect-square w-full rounded object-cover" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = FALLBACK_IMAGE; }} /><span className="absolute bottom-1 left-1"><ChangeMarker state={state} /></span></div>;
        })}</div>}
      </div>}

      {variationsChanged && <div className={`mt-4 rounded-md border p-3 ${statusClass(side, "changed")}`}>
        <div className="mb-2 flex items-center justify-between"><h4 className="text-sm font-semibold">Variations & Options</h4><ChangeMarker state="changed" /></div>
        {(side === "live" ? liveVariations : proposedVariations).length === 0 ? <p className="text-xs text-muted-foreground">No variations configured.</p> : <div className="space-y-2">{(side === "live" ? liveVariations : proposedVariations).map((variation: any, index: number) => <div key={`${variation.typeName}-${index}`}><p className="text-xs font-medium capitalize">{labelFor(String(variation.typeName))}</p><div className="mt-1 flex flex-wrap gap-1">{(variation.options ?? []).map((option: any) => <Badge key={`${option.value}-${option.label}`} variant="outline">{option.label || option.value}{option.isAvailable === false ? " (unavailable)" : ""}</Badge>)}</div></div>)}</div>}
      </div>}

      {sizesChanged && <div className={`mt-4 rounded-md border p-3 ${statusClass(side, "changed")}`}>
        <div className="mb-2 flex items-center justify-between"><h4 className="text-sm font-semibold">Size Profiles & Measurements</h4><ChangeMarker state="changed" /></div>
        {(side === "live" ? liveProfiles : proposedProfiles).length === 0 ? <p className="text-xs text-muted-foreground">No size profiles configured.</p> : <div className="space-y-3">{(side === "live" ? liveProfiles : proposedProfiles).map((profile: any, index: number) => <div key={`${profile.audience}-${index}`} className="rounded border border-border p-2"><p className="text-sm font-medium capitalize">{asText(profile.audience)} · {asText(profile.productType)} · {asText(profile.sizingSystem)} ({asText(profile.unit)})</p><p className="mt-1 text-xs text-muted-foreground">{profile.isMadeToMeasure ? "Made to measure" : "Standard sizing"}</p>{Array.isArray(profile.sizes) && profile.sizes.length > 0 ? <div className="mt-2 overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-left text-muted-foreground"><th className="pr-3">Size</th>{(profile.measurementDefinitions ?? []).map((definition: any) => <th key={definition.key} className="pr-3">{definition.label}</th>)}</tr></thead><tbody>{profile.sizes.map((size: any) => <tr key={size.label} className="border-t border-border"><td className="py-1 pr-3 font-medium">{size.label}</td>{(profile.measurementDefinitions ?? []).map((definition: any) => <td key={definition.key} className="py-1 pr-3">{asText(size.measurements?.[definition.key], "—")}</td>)}</tr>)}</tbody></table></div> : null}{Array.isArray(profile.fitChoices) && profile.fitChoices.length > 0 ? <p className="mt-2 text-xs"><span className="font-medium">Fit choices:</span> {profile.fitChoices.map((fit: any) => fit.label).join(", ")}</p> : null}</div>)}</div>}
      </div>}
    </div>
  );

  const hasChanges = scalarFields.some(([key]) => fieldChanged(key)) || imagesChanged || variationsChanged || sizesChanged || changedFields.some((key) => !scalarFields.some(([field]) => field === key));
  return hasChanges ? <div className="grid gap-4 md:grid-cols-2"><Side side="live" data={live} /><Side side="proposed" data={proposed} /></div> : <p className="rounded-md border border-border bg-muted/20 p-4 text-sm text-muted-foreground">No product changes detected.</p>;
}

const ProductDetailPage = () => {
  const redesignEnabled = useAdminRedesign();
  const { id } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState<Record<string, any> | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [action, setAction] = useState<ProductStatus | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [designedFor, setDesignedFor] = useState<ProductAudience[]>([]);
  const [savingAudience, setSavingAudience] = useState(false);
  const [sizeProfiles, setSizeProfiles] = useState<ProductSizeProfile[]>([]);
  const [savingSizing, setSavingSizing] = useState(false);
  const [revision, setRevision] = useState<ProductRevision | null>(null);
  const [revisionReason, setRevisionReason] = useState("");
  const [reviewingRevision, setReviewingRevision] = useState(false);

  const load = () => {
    if (!id) return;
    setIsLoading(true);
    Promise.all([adminService.getProduct(Number(id)), adminService.listProductRevisions(Number(id))])
      .then(([p, revisions]) => {
        setProduct(p);
        setRevision(revisions.find((item) => item.status === "pending") ?? null);
        setDesignedFor(
          Array.isArray(p.designedFor) && p.designedFor.length > 0
            ? p.designedFor
            : Array.isArray(p.audienceSuggestion)
              ? p.audienceSuggestion
              : [],
        );
        setSizeProfiles(Array.isArray(p.sizeProfiles) ? p.sizeProfiles : []);
      })
      .catch((e: any) => {
        if (e?.status === 404) setNotFound(true);
        else toast.error(e?.message || "Failed to load product");
      })
      .finally(() => setIsLoading(false));
  };

  const decideRevision = async (approved: boolean) => {
    if (!revision) return;
    if (!approved && !revisionReason.trim()) { toast.error("A rejection reason is required"); return; }
    setReviewingRevision(true);
    try {
      await adminService.decideProductRevision(revision.id, approved, revisionReason.trim());
      toast.success(approved ? "Product revision approved and published" : "Product revision rejected");
      setRevision(null);
      setRevisionReason("");
      load();
    } catch (e: any) { toast.error(e?.message || "Failed to review revision"); }
    finally { setReviewingRevision(false); }
  };

  const handleRemove = async () => {
    if (!product) return;
    setRemoving(true);
    try {
      await adminService.removeProduct(Number(product.id));
      toast.success(`"${product.name}" removed from the marketplace`);
      navigate("/admin/products");
    } catch (e: any) {
      toast.error(e?.message || "Failed to remove product");
      setRemoving(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleAction = async () => {
    if (!product || !action) return;
    setSubmitting(true);
    try {
      await adminService.setProductStatus(
        Number(product.id),
        action,
        reason.trim() || undefined,
      );
      toast.success(`Product set to ${action}`);
      setAction(null);
      setReason("");
      load();
    } catch (e: any) {
      toast.error(e?.message || "Status update failed");
    } finally {
      setSubmitting(false);
    }
  };

  const saveAudience = async () => {
    if (!product) return;
    if (requiresProductAudience(product.category) && designedFor.length === 0) {
      toast.error("Select at least one audience");
      return;
    }
    setSavingAudience(true);
    try {
      await adminService.updateProductAudience(Number(product.id), designedFor);
      toast.success("Audience classification saved");
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save classification");
    } finally {
      setSavingAudience(false);
    }
  };

  const saveSizing = async () => {
    if (!product) return;
    const activeProfiles = sizeProfiles.filter((profile) => designedFor.includes(profile.audience));
    const typeOption = getProductTypeOption(
      product.category,
      activeProfiles[0]?.productType ?? sizeProfiles[0]?.productType,
    );
    const profilesToSave = typeOption && !typeOption.sizingApplicable ? [] : activeProfiles;
    const validation = validateSizeProfiles(product.category, designedFor, activeProfiles);
    if (validation) {
      toast.error(validation);
      return;
    }
    setSavingSizing(true);
    try {
      await adminService.updateProductSizing(Number(product.id), designedFor, profilesToSave);
      toast.success("Audience-specific sizing saved");
      load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save sizing");
    } finally {
      setSavingSizing(false);
    }
  };

  const images: string[] = Array.isArray(product?.images)
    ? product!.images.map((x: any) => (typeof x === "string" ? x : x?.url)).filter(Boolean)
    : [];
  const status: ProductStatus = (product?.status as ProductStatus) ?? "pending";

  return (
      <AdminLayout>
      <div className={redesignEnabled ? "admin-page-redesign admin-product-detail-redesign space-y-6" : "space-y-6"}>
        <Button asChild variant="ghost" size="sm" className="gap-2">
          <Link to="/admin/products"><ArrowLeft className="h-4 w-4" /> Back to products</Link>
        </Button>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-10 w-1/3" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : notFound ? (
          <Card><CardContent className="p-12 text-center text-muted-foreground">Product not found.</CardContent></Card>
        ) : product ? (
          <>
            {revision && (
              <Card className="mb-6 border-amber-300 bg-amber-50">
                <CardHeader><CardTitle className="flex items-center gap-2">Changes Awaiting Approval <Badge variant="secondary">{new Date(revision.submittedAt).toLocaleString()}</Badge></CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm">The live approved product remains unchanged. Changed fields: {revision.changedFields.join(", ") || "product details"}.</p>
                  <RevisionComparison live={product} proposed={revision.proposedData} changedFields={revision.changedFields} />
                  <Textarea value={revisionReason} onChange={(e) => setRevisionReason(e.target.value)} placeholder="Required only when rejecting" />
                  <div className="flex gap-2"><Button disabled={reviewingRevision} onClick={() => void decideRevision(true)}><Check className="mr-1 h-4 w-4" />Approve Changes</Button><Button disabled={reviewingRevision} variant="destructive" onClick={() => void decideRevision(false)}><X className="mr-1 h-4 w-4" />Reject Changes</Button></div>
                </CardContent>
              </Card>
            )}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-3xl font-display font-bold">{product.name}</h1>
                <p className="text-muted-foreground">{product.category}</p>
                <p className="text-sm text-muted-foreground" data-testid="product-detail-created">
                  Created {formatAdminTimestamp(product.createdAt)}
                </p>
                <p className="text-sm text-muted-foreground" data-testid="product-detail-updated">
                  Updated {formatAdminTimestamp(product.updatedAt)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    status === "approved" ? "default"
                    : status === "rejected" ? "destructive"
                    : status === "draft" ? "outline" : "secondary"
                  }
                  className="capitalize"
                >{status}</Badge>
                {status !== "approved" && (
                  <Button onClick={() => setAction("approved")} className="gap-2"><Check className="h-4 w-4"/> Approve</Button>
                )}
                {status !== "rejected" && (
                  <Button variant="outline" onClick={() => setAction("rejected")} className="gap-2 text-destructive"><X className="h-4 w-4"/> Reject</Button>
                )}
                {status !== "draft" && (
                  <Button variant="ghost" onClick={() => setAction("draft")} className="gap-2"><FileText className="h-4 w-4"/> Draft</Button>
                )}
                <Button
                  variant="ghost"
                  onClick={() => setConfirmRemove(true)}
                  className="gap-2 text-destructive hover:text-destructive"
                  aria-label="Remove product"
                >
                  <Trash2 className="h-4 w-4"/> Remove
                </Button>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>Images</CardTitle></CardHeader>
                <CardContent>
                  {images.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No images.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {images.map((src, i) => (
                        <img loading="lazy" decoding="async"
                          key={i}
                          src={src}
                          alt={`${product.name} ${i + 1}`}
                          onError={(e) => (e.currentTarget.src = FALLBACK_IMAGE)}
                          className="aspect-square w-full rounded-md object-cover"
                        />
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>Details</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div><span className="text-muted-foreground">Provider ID:</span> {product.providerId}</div>
                  <div><span className="text-muted-foreground">Price range:</span> {product.priceRange ? `${product.currency ?? "₦"}${product.priceRange.min}–${product.priceRange.max}` : `${product.currency ?? "₦"}${product.price ?? "—"}`}</div>
                  <div><span className="text-muted-foreground">Rejection reason:</span> {product.rejectionReason ?? "—"}</div>
                  {product.description && (
                    <p className="whitespace-pre-wrap">{product.description}</p>
                  )}
                  <div className="border-t pt-3">
                    <DesignedForField
                      value={designedFor}
                      onChange={setDesignedFor}
                      required={requiresProductAudience(product.category)}
                      disabled={savingAudience}
                    />
                    {product.designedFor?.length === 0 && product.audienceSuggestion?.length > 0 ? (
                      <p className="mt-2 text-xs text-amber-700">
                        Suggested from product text. Review before saving.
                      </p>
                    ) : null}
                    <Button
                      className="mt-3"
                      size="sm"
                      disabled={savingAudience}
                      onClick={() => void saveAudience()}
                    >
                      {savingAudience ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Designed For"}
                    </Button>
                  </div>
                  {Array.isArray(product.tags) && product.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {product.tags.map((t: string) => (
                        <Badge key={t} variant="outline">{t}</Badge>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {(requiresProductAudience(product.category) ||
              product.category === "leatherwork" ||
              product.category === "jewellery") && (
              <Card>
                <CardHeader>
                  <CardTitle>Size & Fit</CardTitle>
                  <p className="text-sm font-normal text-muted-foreground">
                    Guided setup by product type. Advanced options stay collapsed.
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ProductSizingEditor
                    category={product.category}
                    audiences={designedFor}
                    value={sizeProfiles}
                    onChange={setSizeProfiles}
                    disabled={savingSizing}
                  />
                  <Button onClick={() => void saveSizing()} disabled={savingSizing}>
                    {savingSizing ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Size & Fit"}
                  </Button>
                </CardContent>
              </Card>
            )}
          </>
        ) : null}
      </div>

      <Dialog open={!!action} onOpenChange={(o) => { if (!o) { setAction(null); setReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {action === "approved" ? "Approve" : action === "rejected" ? "Reject" : "Move to draft"} product
            </DialogTitle>
            <DialogDescription>
              {action === "rejected"
                ? "Provide a rejection reason."
                : "Confirm this status change."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={action === "rejected" ? "Reason for rejection (required)" : "Optional note"}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setAction(null)} disabled={submitting}>Cancel</Button>
            <Button onClick={handleAction} disabled={submitting || (action === "rejected" && !reason.trim())}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmRemove} onOpenChange={(o) => { if (!o && !removing) setConfirmRemove(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove "{product?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the product from the marketplace, the artisan's storefront,
              search, wishlists, and all other surfaces. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleRemove(); }}
              disabled={removing}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {removing ? <Loader2 className="h-4 w-4 animate-spin" /> : "Remove permanently"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
};

export default ProductDetailPage;
