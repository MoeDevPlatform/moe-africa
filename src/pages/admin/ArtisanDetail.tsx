import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Check, X, Loader2, Trash2 } from "lucide-react";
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
import {
  adminService,
  artisanReviewsService,
  type AdminArtisanDetail,
  type ApprovalStatus,
  type VerificationDocument,
  type ArtisanReviewApi,
} from "@/lib/apiServices";
import { Star } from "lucide-react";
import { verificationDocumentTitle, VERIFICATION_DOCUMENT_LABELS } from "@/lib/verificationDocumentMetadata";

const Row = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="grid grid-cols-3 gap-4 py-2 border-b border-border/60 last:border-0">
    <span className="text-sm text-muted-foreground">{label}</span>
    <span className="col-span-2 text-sm">{value ?? "—"}</span>
  </div>
);

const ArtisanDetailPage = () => {
  const redesignEnabled = useAdminRedesign();
  const { id } = useParams();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<AdminArtisanDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [action, setAction] = useState<ApprovalStatus | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [documents, setDocuments] = useState<VerificationDocument[]>([]);
  const [reviews, setReviews] = useState<ArtisanReviewApi[]>([]);
  const [docNotes, setDocNotes] = useState<Record<number, string>>({});
  const [pendingEligibility, setPendingEligibility] = useState<boolean | null>(null);
  const [eligibilityBusy, setEligibilityBusy] = useState(false);
  const [verifiedBusy, setVerifiedBusy] = useState(false);

  const avgReview = useMemo(() => {
    if (!reviews.length) return null;
    return reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
  }, [reviews]);

  const load = () => {
    if (!id) return;
    setIsLoading(true);
    adminService
      .getArtisan(Number(id))
      .then(setDetail)
      .catch((e: any) => {
        if (e?.status === 404) setNotFound(true);
        else toast.error(e?.message || "Failed to load artisan");
      })
      .finally(() => setIsLoading(false));
  };

  const confirmEligibilityToggle = async () => {
    if (pendingEligibility == null || !id) return;
    setEligibilityBusy(true);
    try {
      const res = await adminService.setCustomOrderEligibility(
        Number(id),
        pendingEligibility,
      );
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              isCustomOrderEligible: res.isCustomOrderEligible,
              customOrderApprovedAt: res.customOrderApprovedAt,
              customOrderApprovedBy: res.customOrderApprovedBy,
              businessProfile: prev.businessProfile
                ? {
                    ...prev.businessProfile,
                    customOrdersEnabled: res.isCustomOrderEligible,
                  }
                : prev.businessProfile,
            }
          : prev,
      );
      toast.success(
        pendingEligibility
          ? "Artisan marked eligible for custom orders"
          : "Custom order eligibility revoked",
      );
    } catch (e: any) {
      toast.error(e?.message || "Failed to update eligibility");
    } finally {
      setEligibilityBusy(false);
      setPendingEligibility(null);
    }
  };

  const handleVerifiedToggle = async (verified: boolean) => {
    if (!id) return;
    setVerifiedBusy(true);
    try {
      const res = await adminService.setArtisanVerified(Number(id), verified);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              artisanProfile: {
                ...prev.artisanProfile,
                verified: res.verified,
              },
            }
          : prev,
      );
      toast.success(
        verified
          ? "Verified badge enabled on marketplace"
          : "Verified badge removed",
      );
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to update verified status");
    } finally {
      setVerifiedBusy(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!detail?.user.id) return;
    adminService
      .listArtisanVerificationDocuments(detail.user.id)
      .then(setDocuments)
      .catch(() => setDocuments([]));
    artisanReviewsService
      .list(detail.user.id)
      .then((res) => {
        const rows = Array.isArray(res) ? res : res?.data ?? [];
        setReviews(rows);
      })
      .catch(() => setReviews([]));
  }, [detail?.user.id]);

  const reviewDocument = async (docId: number, status: "approved" | "rejected") => {
    if (!detail) return;
    try {
      await adminService.reviewVerificationDocument(detail.user.id, docId, {
        status,
        adminNotes: docNotes[docId]?.trim() || undefined,
      });
      toast.success(`Document ${status}`);
      const next = await adminService.listArtisanVerificationDocuments(detail.user.id);
      setDocuments(next);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Review failed");
    }
  };

  const handleAction = async () => {
    if (!detail || !action) return;
    setSubmitting(true);
    try {
      await adminService.setArtisanStatus(
        detail.user.id,
        action,
        reason.trim() || undefined,
      );
      toast.success(`Artisan ${action}`);
      setAction(null);
      setReason("");
      load();
    } catch (e: any) {
      toast.error(e?.message || "Status update failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!detail) return;
    setSubmitting(true);
    try {
      await adminService.removeArtisan(
        detail.user.id,
        reason.trim() || undefined,
      );
      toast.success(
        `"${detail.artisanProfile.brandName}" deleted permanently`,
      );
      navigate("/admin/artisans");
    } catch (e: any) {
      toast.error(e?.message || "Failed to delete artisan");
    } finally {
      setSubmitting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <AdminLayout>
      <div className={redesignEnabled ? "admin-page-redesign admin-artisan-detail-redesign space-y-6" : "space-y-6"}>
        <Button asChild variant="ghost" size="sm" className="gap-2">
          <Link to="/admin/artisans">
            <ArrowLeft className="h-4 w-4" /> Back to artisans
          </Link>
        </Button>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-10 w-1/3" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : notFound ? (
          <Card><CardContent className="p-12 text-center text-muted-foreground">Artisan not found.</CardContent></Card>
        ) : detail ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-3xl font-display font-bold">
                  {detail.artisanProfile.brandName}
                </h1>
                <p className="text-muted-foreground">{detail.user.name} · {detail.user.email}</p>
              </div>
              <div className="flex items-center gap-3">
                <Badge
                  variant={
                    detail.artisanProfile.status === "approved"
                      ? "default"
                      : detail.artisanProfile.status === "rejected"
                      ? "destructive"
                      : "secondary"
                  }
                  className="capitalize text-sm"
                >
                  {detail.artisanProfile.status}
                </Badge>
                {detail.artisanProfile.status !== "approved" && (
                  <Button onClick={() => setAction("approved")} className="gap-2">
                    <Check className="h-4 w-4" /> Approve
                  </Button>
                )}
                {detail.artisanProfile.status !== "rejected" && (
                  <Button
                    variant="outline"
                    onClick={() => setAction("rejected")}
                    className="gap-2 text-destructive"
                  >
                    <X className="h-4 w-4" /> Reject
                  </Button>
                )}
                <Button
                  variant="ghost"
                  onClick={() => setConfirmDelete(true)}
                  className="gap-2 text-destructive hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </Button>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>Artisan profile</CardTitle></CardHeader>
                <CardContent>
                  <Row label="Brand" value={detail.artisanProfile.brandName} />
                  <Row label="Category" value={detail.artisanProfile.category} />
                  <Row label="City" value={detail.artisanProfile.city} />
                  <Row label="Rating" value={detail.artisanProfile.rating} />
                  <Row label="Reviews" value={detail.artisanProfile.reviewCount} />
                  <Row label="Rejection reason" value={detail.artisanProfile.rejectionReason} />
                  <Row
                    label="Created"
                    value={new Date(detail.artisanProfile.createdAt).toLocaleString()}
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle>Business & user</CardTitle></CardHeader>
                <CardContent>
                  <Row label="Business name" value={detail.businessProfile?.businessName} />
                  <Row
                    label="Rush orders"
                    value={detail.businessProfile?.rushOrderEnabled ? "Enabled" : "Disabled"}
                  />
                  <Row
                    label="Estimated delivery"
                    value={
                      detail.businessProfile?.estimatedDeliveryDays != null
                        ? `${detail.businessProfile.estimatedDeliveryDays} days`
                        : "—"
                    }
                  />
                  <Row label="Phone" value={detail.user.phone} />
                  <Row label="Products" value={detail.productCount} />
                  <Row label="Orders" value={detail.orderCount} />
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Marketplace trust badge</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Shows the Verified badge on artisan cards, profiles, and their product
                  listings. Separate from account approval and document review — turn this
                  on when you are satisfied the artisan is trustworthy.
                </p>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <Label htmlFor="verified-toggle">Verified artisan</Label>
                    <p className="text-sm mt-1" data-testid="verified-status">
                      {detail.artisanProfile?.verified ? "Verified" : "Not verified"}
                    </p>
                  </div>
                  <Switch
                    id="verified-toggle"
                    data-testid="verified-toggle"
                    checked={Boolean(detail.artisanProfile?.verified)}
                    disabled={verifiedBusy}
                    onCheckedChange={(v) => void handleVerifiedToggle(v)}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Custom Orders</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Separate from product variations. Eligible artisans can receive
                  bespoke commission requests on their public profile.
                </p>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <Label htmlFor="custom-order-toggle">Eligible for custom orders</Label>
                    <p
                      className="text-sm mt-1"
                      data-testid="custom-order-status"
                    >
                      {(detail.isCustomOrderEligible ??
                      detail.businessProfile?.customOrdersEnabled)
                        ? "Eligible"
                        : "Not Eligible"}
                    </p>
                    {detail.customOrderApprovedAt && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Approved{" "}
                        {new Date(detail.customOrderApprovedAt).toLocaleString()}
                        {detail.customOrderApprovedBy
                          ? ` · by ${detail.customOrderApprovedBy}`
                          : ""}
                      </p>
                    )}
                  </div>
                  <Switch
                    id="custom-order-toggle"
                    data-testid="custom-order-toggle"
                    checked={Boolean(
                      detail.isCustomOrderEligible ??
                        detail.businessProfile?.customOrdersEnabled,
                    )}
                    disabled={eligibilityBusy}
                    onCheckedChange={(v) => setPendingEligibility(v)}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Verification documents</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {documents.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No documents uploaded.</p>
                ) : (
                  documents.map((doc) => (
                    <div key={doc.id} className="rounded-lg border p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium break-words">{verificationDocumentTitle(doc)}</p>
                          {doc.type === "other" && doc.documentName ? <p className="text-xs text-muted-foreground">{VERIFICATION_DOCUMENT_LABELS[doc.type]}</p> : null}
                        </div>
                        <Badge variant="outline" className="capitalize">{doc.status}</Badge>
                      </div>
                      {doc.fileUrl && (
                        <div className="space-y-2">
                          {/\.(jpe?g|png|webp|gif)(\?|$)/i.test(doc.fileUrl) ||
                          /\/image\//i.test(doc.fileUrl) ? (
                            <a href={doc.fileUrl} target="_blank" rel="noreferrer" className="block">
                              <img
                                src={doc.fileUrl}
                                alt={`${verificationDocumentTitle(doc)} verification`}
                                onError={(e) => { e.currentTarget.src = "/placeholder.svg"; }}
                                className="max-h-48 rounded-md border object-contain bg-muted/30"
                              />
                            </a>
                          ) : /\.pdf(\?|$)/i.test(doc.fileUrl) ? (
                            <iframe
                              title={`${doc.type} PDF preview`}
                              src={doc.fileUrl}
                              className="h-56 w-full rounded-md border bg-muted/20"
                            />
                          ) : null}
                          <div className="flex flex-wrap gap-3 text-sm">
                            <a
                              href={doc.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-primary underline"
                            >
                              Open file
                            </a>
                            <a
                              href={doc.fileUrl}
                              download
                              className="text-primary underline"
                            >
                              Download
                            </a>
                          </div>
                        </div>
                      )}
                      <Textarea
                        placeholder="Admin notes (optional)"
                        value={docNotes[doc.id] ?? doc.adminNotes ?? ""}
                        onChange={(e) => setDocNotes((p) => ({ ...p, [doc.id]: e.target.value }))}
                        rows={2}
                      />
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => reviewDocument(doc.id, "approved")}>
                          Accept
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => reviewDocument(doc.id, "rejected")}>
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  Reviews
                  {avgReview != null && (
                    <span className="text-base font-normal flex items-center gap-1">
                      <Star className="h-4 w-4 fill-accent text-accent" />
                      {avgReview.toFixed(1)} ({reviews.length})
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {reviews.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No reviews yet.</p>
                ) : (
                  reviews.map((r) => (
                    <div key={r.id} className="border-b pb-3 last:border-0">
                      <div className="flex items-center gap-1 text-sm">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3 w-3 ${i < r.rating ? "fill-accent text-accent" : "text-muted"}`}
                          />
                        ))}
                        <span className="text-xs text-muted-foreground ml-2">
                          {new Date(r.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      {r.comment && <p className="text-sm mt-1">{r.comment}</p>}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>

      <Dialog open={!!action} onOpenChange={(o) => { if (!o) { setAction(null); setReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{action === "approved" ? "Approve" : "Reject"} artisan</DialogTitle>
            <DialogDescription>
              {action === "approved"
                ? "Confirm approval — the artisan will be visible to customers."
                : "Provide a reason for rejection."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={action === "rejected" ? "Reason for rejection (required)" : "Optional note"}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setAction(null)} disabled={submitting}>
              Cancel
            </Button>
            <Button
              onClick={handleAction}
              disabled={submitting || (action === "rejected" && !reason.trim())}
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={pendingEligibility !== null}
        onOpenChange={(o) => {
          if (!o) setPendingEligibility(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Update custom order eligibility?</AlertDialogTitle>
            <AlertDialogDescription>
              This will notify the artisan. Continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={eligibilityBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              data-testid="confirm-toggle-btn"
              onClick={(e) => {
                e.preventDefault();
                void confirmEligibilityToggle();
              }}
              disabled={eligibilityBusy}
            >
              {eligibilityBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Continue"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={confirmDelete}
        onOpenChange={(o) => {
          if (!o) {
            setConfirmDelete(false);
            setReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete "{detail?.artisanProfile.brandName}"?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the artisan account from the admin portal and
              marketplace. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Optional reason (audit)"
            className="mt-2"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={submitting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete permanently"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
};

export default ArtisanDetailPage;
