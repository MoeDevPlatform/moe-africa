import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Download, ExternalLink, FileText, Search, X } from "lucide-react";
import { toast } from "sonner";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { adminService, type VerificationDocumentType } from "@/lib/apiServices";
import { loadArtisanDirectory } from "@/lib/adminArtisanDirectory";
import { filterVerificationQueue, loadVerificationQueue, queueCounts, type QueueFilters, type QueueItem } from "@/lib/verificationQueue";
import { verificationDocumentTitle, VERIFICATION_DOCUMENT_LABELS } from "@/lib/verificationDocumentMetadata";
import { keyOf } from "@/lib/verificationRules";
import { cn } from "@/lib/utils";
import AdminListPagination from "@/components/admin/AdminListPagination";

const STATUS_TABS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
] as const;
const PAGE_SIZE = 10;
const PAGE_SIZES = [10, 20, 50];
const isPdf = (url?: string) => !!url && /\.pdf($|\?)/i.test(url);
const fmt = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const statusBadge = (s: string) =>
  s === "approved" ? <Badge className="bg-primary text-primary-foreground">Approved</Badge>
  : s === "rejected" ? <Badge variant="destructive">Rejected</Badge>
  : <Badge variant="secondary">Pending</Badge>;

const Verification = () => {
  const redesignEnabled = useAdminRedesign();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const filters: QueueFilters = {
    status: (params.get("status") as QueueFilters["status"]) ?? "pending",
    type: (params.get("type") as QueueFilters["type"]) ?? "all",
    q: params.get("q") ?? "",
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
  };
  const page = Math.max(1, Number(params.get("page") ?? 1));
  const requestedPageSize = Number(params.get("pageSize") ?? PAGE_SIZE);
  const pageSize = PAGE_SIZES.includes(requestedPageSize) ? requestedPageSize : PAGE_SIZE;
  const set = (next: Record<string, string | null>) => setParams((prev) => {
    const p = new URLSearchParams(prev);
    for (const [k, v] of Object.entries(next)) v === null || v === "" ? p.delete(k) : p.set(k, v);
    if (!("page" in next)) p.delete("page");
    return p;
  }, { replace: true });

  const queue = useQuery({
    queryKey: ["admin-verification-queue"],
    queryFn: async () => {
      const artisans = await loadArtisanDirectory((p) => adminService.listArtisans({ page: p, pageSize: 20 }));
      return loadVerificationQueue(artisans, (id) => adminService.listArtisanVerificationDocuments(id));
    },
    staleTime: 60_000,
  });

  const all = queue.data?.items ?? [];
  const counts = queueCounts(all);
  const filtered = useMemo(() => filterVerificationQueue(all, filters), [all, filters.status, filters.type, filters.q, filters.from, filters.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const [openId, setOpenId] = useState<number | null>(null);
  const open = all.find((i) => i.doc.id === openId) ?? null;
  const history = open ? all.filter((i) => i.artisan.id === open.artisan.id && keyOf(i.doc) === keyOf(open.doc) && i.doc.id !== open.doc.id) : [];
  const artisanDocs = open ? all.filter((i) => i.artisan.id === open.artisan.id) : [];
  const [rejecting, setRejecting] = useState<QueueItem | null>(null);
  const [reason, setReason] = useState("");
  const [search, setSearch] = useState(filters.q);
  const [openingFile, setOpeningFile] = useState(false);
  const [fileUnavailable, setFileUnavailable] = useState(false);
  useEffect(() => setFileUnavailable(false), [openId]);

  const openDocumentFile = async (download: boolean) => {
    if (!open) return;
    setOpeningFile(true);
    setFileUnavailable(false);
    try {
      const blob = await adminService.getArtisanVerificationDocumentFile(open.artisan.id, open.doc.id);
      const url = URL.createObjectURL(blob);
      if (download) {
        const link = document.createElement("a");
        link.href = url;
        link.download = `${verificationDocumentTitle(open.doc)}-${open.doc.id}`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch (error) {
      const status = typeof error === "object" && error !== null && "status" in error
        ? Number((error as { status?: number }).status)
        : 0;
      if (status === 404) {
        setFileUnavailable(true);
        toast.error("The stored document file is unavailable.");
      } else {
        toast.error(error instanceof Error ? error.message : "Document file could not be opened");
      }
    } finally {
      setOpeningFile(false);
    }
  };

  const review = useMutation({
    mutationFn: ({ item, status, notes }: { item: QueueItem; status: "approved" | "rejected"; notes?: string }) =>
      adminService.reviewVerificationDocument(item.artisan.id, item.doc.id, { status, adminNotes: notes }),
    onSuccess: (_d, v) => {
      toast.success(v.status === "approved" ? "Document approved" : "Document rejected — the artisan can upload a replacement");
      setRejecting(null); setReason("");
      qc.invalidateQueries({ queryKey: ["admin-verification-queue"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Couldn't update the document"),
  });

  return (
    <AdminLayout>
      <div className={redesignEnabled ? "admin-page-redesign admin-verification-redesign space-y-5" : "space-y-5"} data-testid="verification-panel">
        <div>
          <h1 className="text-2xl font-display font-bold">Document Verification</h1>
          <p className="mt-1 text-sm text-muted-foreground">Review artisan documents. Approve or reject with a reason the artisan will see.</p>
        </div>

        {redesignEnabled && queue.data ? <div className="grid gap-3 sm:grid-cols-4" aria-label="Verification summary">
          {[{ label: "Pending review", value: counts.pending }, { label: "Approved", value: counts.approved }, { label: "Rejected", value: counts.rejected }, { label: "All submissions", value: all.length }].map((metric) => (
            <div key={metric.label} className="rounded-xl border bg-card p-4 shadow-sm"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{metric.label}</p><p className="mt-1 text-2xl font-semibold text-foreground">{metric.value}</p></div>
          ))}
        </div> : null}

        <div role="tablist" aria-label="Document status" className="flex flex-wrap gap-1 border-b">
          {STATUS_TABS.map((t) => (
            <button key={t.value} role="tab" aria-selected={filters.status === t.value} onClick={() => set({ status: t.value })}
              className={cn("-mb-px border-b-2 px-3 py-2 text-sm", filters.status === t.value ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
              {t.label}{t.value !== "all" && queue.data ? <span className="ml-1.5 text-xs text-muted-foreground">{counts[t.value]}</span> : null}
            </button>
          ))}
        </div>

        <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_180px_150px_150px]">
          <form className="relative" onSubmit={(e) => { e.preventDefault(); set({ q: search.trim() }); }}>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} onBlur={() => set({ q: search.trim() })} placeholder="Search artisan or document name" aria-label="Search artisan or document name" className="pl-9" />
          </form>
          <Select value={filters.type} onValueChange={(v) => set({ type: v === "all" ? null : v })}>
            <SelectTrigger aria-label="Document type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All document types</SelectItem>
              {(Object.keys(VERIFICATION_DOCUMENT_LABELS) as VerificationDocumentType[]).map((t) => <SelectItem key={t} value={t}>{VERIFICATION_DOCUMENT_LABELS[t]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input type="date" aria-label="Submitted from" value={filters.from ?? ""} onChange={(e) => set({ from: e.target.value })} />
          <Input type="date" aria-label="Submitted to" value={filters.to ?? ""} onChange={(e) => set({ to: e.target.value })} />
        </div>

        {queue.data?.failed ? <p className="text-xs text-destructive">Documents for {queue.data.failed} artisan(s) couldn't be loaded.</p> : null}

        <div className="admin-verification-table max-w-full overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr><th className="px-3 py-2 font-medium">Artisan</th><th className="px-3 py-2 font-medium">Document</th><th className="px-3 py-2 font-medium">Submitted</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">File</th><th className="px-3 py-2" /></tr>
            </thead>
            <tbody>
              {queue.isLoading ? Array.from({ length: 6 }, (_, i) => <tr key={i} className="border-t"><td colSpan={6} className="px-3 py-3"><Skeleton className="h-4 w-full" /></td></tr>)
              : queue.isError ? <tr><td colSpan={6} className="px-3 py-8 text-center">Couldn't load documents. <Button variant="link" className="h-auto p-0" onClick={() => queue.refetch()}>Retry</Button></td></tr>
              : rows.length === 0 ? <tr><td colSpan={6} className="px-3 py-10 text-center text-muted-foreground">No documents match these filters.</td></tr>
              : rows.map((item) => (
                <tr key={item.doc.id} className="cursor-pointer border-t hover:bg-muted/40" onClick={() => setOpenId(item.doc.id)}>
                  <td className="px-3 py-2"><p className="font-medium">{item.artisan.brandName || item.artisan.name}</p><p className="text-xs text-muted-foreground">Artisan ID: #{item.artisan.id}</p></td>
                  <td className="px-3 py-2"><p className="break-words">{verificationDocumentTitle(item.doc)}</p>{item.doc.type === "other" && <p className="text-xs text-muted-foreground">Other document</p>}</td>
                  <td className="whitespace-nowrap px-3 py-2">{fmt(item.doc.uploadedAt)}</td>
                  <td className="px-3 py-2">{statusBadge(item.doc.status)}</td>
                  <td className="px-3 py-2">{item.doc.fileUrl ? <Badge variant="outline">Attached</Badge> : <Badge variant="secondary">Unavailable</Badge>}</td>
                  <td className="px-3 py-2 text-right"><Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setOpenId(item.doc.id); }}>Review</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!queue.isLoading && (
          <div className="admin-verification-mobile-list" aria-label="Verification records">
            {rows.length === 0 ? <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">No documents match these filters.</div> : rows.map((item) => (
              <article key={item.doc.id} className="rounded-lg border bg-card p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.artisan.brandName || item.artisan.name}</p>
                    <p className="text-xs text-muted-foreground">Artisan ID: #{item.artisan.id} · {item.artisan.name}</p>
                    <p className="mt-1 break-words text-sm">{verificationDocumentTitle(item.doc)}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setOpenId(item.doc.id)}>Review</Button>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">{statusBadge(item.doc.status)}<span className="text-xs text-muted-foreground">Submitted {fmt(item.doc.uploadedAt)}</span></div>
              </article>
            ))}
          </div>
        )}

        {filtered.length > 0 && <AdminListPagination page={page} pageSize={pageSize} totalItems={filtered.length} onPageChange={(next) => set({ page: String(next) })} onPageSizeChange={(size) => set({ pageSize: String(size), page: "1" })} label="documents" pageSizes={PAGE_SIZES} />}
      </div>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl" data-testid="verification-review-sheet">
          {open && (
            <div className="space-y-5">
              <SheetHeader>
                <SheetTitle className="break-words">{verificationDocumentTitle(open.doc)}</SheetTitle>
                <SheetDescription>{VERIFICATION_DOCUMENT_LABELS[open.doc.type]} · submitted {fmt(open.doc.uploadedAt)}</SheetDescription>
              </SheetHeader>
              <div className="flex items-center justify-between gap-3 rounded-md border p-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{open.artisan.brandName || open.artisan.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{open.artisan.name} · {open.artisan.email}</p>
                </div>
                <Button asChild size="sm" variant="ghost"><Link to={`/admin/artisans/${open.artisan.id}`}>Profile</Link></Button>
              </div>

              <div className="space-y-2">
                {open.doc.fileUrl && !fileUnavailable ? (isPdf(open.doc.fileUrl) ? (
                  <div className="flex items-center gap-3 rounded-md border bg-muted/30 p-4 text-sm"><FileText className="h-8 w-8 text-muted-foreground" /><span>PDF document — open it to inspect.</span></div>
                ) : (
                  <a href={open.doc.fileUrl} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-md border bg-muted/30">
                    <img src={open.doc.fileUrl} alt={verificationDocumentTitle(open.doc)} className="max-h-[420px] w-full object-contain" onError={() => setFileUnavailable(true)} />
                  </a>
                )) : <p className="text-sm text-muted-foreground">No file attached.</p>}
                {fileUnavailable ? (
                  <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                    The stored document file is unavailable. Keep the record pending until the artisan uploads a replacement.
                  </p>
                ) : open.doc.fileUrl && (
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => void openDocumentFile(false)} disabled={openingFile}><ExternalLink className="mr-1.5 h-4 w-4" />Full size</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => void openDocumentFile(true)} disabled={openingFile}><Download className="mr-1.5 h-4 w-4" />Download</Button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-sm">Status: {statusBadge(open.doc.status)}</div>
              {open.doc.adminNotes && <p className="rounded-md bg-muted/50 p-3 text-sm"><span className="font-medium">Review note:</span> {open.doc.adminNotes}</p>}

              {open.doc.status === "pending" && (
                <div className="flex gap-2">
                  <Button onClick={() => review.mutate({ item: open, status: "approved" })} disabled={review.isPending}><Check className="mr-1.5 h-4 w-4" />Approve</Button>
                  <Button variant="outline" className="text-destructive" onClick={() => { setRejecting(open); setReason(""); }} disabled={review.isPending}><X className="mr-1.5 h-4 w-4" />Reject</Button>
                </div>
              )}

              <section>
                <h3 className="mb-2 text-sm font-semibold">Previous submissions</h3>
                {history.length === 0 ? <p className="text-sm text-muted-foreground">No earlier submissions of this document.</p> : (
                  <ul className="divide-y rounded-md border text-sm">
                    {history.map((h) => <li key={h.doc.id} className="flex items-center justify-between gap-2 px-3 py-2"><span>{fmt(h.doc.uploadedAt)}{h.doc.adminNotes ? ` · ${h.doc.adminNotes}` : ""}</span>{statusBadge(h.doc.status)}</li>)}
                  </ul>
                )}
              </section>

              <section>
                <h3 className="mb-2 text-sm font-semibold">All documents from this artisan</h3>
                <ul className="divide-y rounded-md border text-sm">
                  {artisanDocs.map((d) => (
                    <li key={d.doc.id}><button type="button" onClick={() => setOpenId(d.doc.id)} className={cn("flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-muted/40", d.doc.id === open.doc.id && "bg-muted/50")}><span className="break-words">{verificationDocumentTitle(d.doc)}</span>{statusBadge(d.doc.status)}</button></li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject document</DialogTitle>
            <DialogDescription>The artisan sees this reason and can upload a corrected replacement.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reject-reason">Reason</Label>
            <Textarea id="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The address is cut off at the bottom of the page." rows={4} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)}>Cancel</Button>
            <Button variant="destructive" disabled={reason.trim().length < 5 || review.isPending} onClick={() => rejecting && review.mutate({ item: rejecting, status: "rejected", notes: reason.trim() })}>
              {review.isPending ? "Rejecting…" : "Reject document"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
};

export default Verification;
