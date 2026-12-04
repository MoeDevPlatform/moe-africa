import { useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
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

const ProductDetailPage = () => {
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
      <div className="space-y-6">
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
                <CardHeader><CardTitle className="flex items-center gap-2">Updated · Pending Revision <Badge variant="secondary">{new Date(revision.submittedAt).toLocaleString()}</Badge></CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm">The live approved product remains unchanged. Changed fields: {revision.changedFields.join(", ") || "product details"}.</p>
                  <div className="grid gap-3 md:grid-cols-2"><div><p className="font-medium">Currently Live</p><pre className="max-h-64 overflow-auto rounded bg-white p-2 text-xs">{JSON.stringify(product, null, 2)}</pre></div><div><p className="font-medium">Proposed Update</p><pre className="max-h-64 overflow-auto rounded bg-white p-2 text-xs">{JSON.stringify(revision.proposedData, null, 2)}</pre></div></div>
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
