import { useMemo, useState, useEffect } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { customOrderService, type CustomOrderRecord } from "@/lib/apiServices";
import { toast } from "sonner";
import { Loader2, RefreshCw, Search } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Link } from "react-router-dom";
import AdminListPagination from "@/components/admin/AdminListPagination";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type RankRow = {
  artisanId: number;
  name?: string;
  brandName?: string | null;
  email?: string | null;
  isCustomOrderEligible?: boolean;
  compositeRank: number;
  fulfilmentRate?: number;
  satisfactionScore?: number;
  avgResponseTimeHrs?: number | null;
};

const CustomOrdersAdminPage = () => {
  const redesignEnabled = useAdminRedesign();
  const [rows, setRows] = useState<CustomOrderRecord[]>([]);
  const [ranks, setRanks] = useState<RankRow[]>([]);
  const [rankPage, setRankPage] = useState(1);
  const [rankPageSize, setRankPageSize] = useState(10);
  const [rankTotal, setRankTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [ranksLoading, setRanksLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [selectedRequest, setSelectedRequest] = useState<CustomOrderRecord | null>(null);

  const loadOrders = () => {
    setLoading(true);
    customOrderService
      .listAdmin({ page, pageSize, ...(statusFilter !== "all" ? { status: statusFilter } : {}), ...(query.trim() ? { q: query.trim() } : {}) })
      .then((res) => { setRows(res.items); setTotal(res.total ?? 0); })
      .catch((e: Error) => toast.error(e.message || "Failed to load custom orders"))
      .finally(() => setLoading(false));
  };

  const loadRanks = () => {
    setRanksLoading(true);
    customOrderService
      .listAdminRanks({ page: rankPage, pageSize: rankPageSize })
      .then((res) => {
        const items = Array.isArray(res?.items) ? res.items : [];
        setRankTotal(typeof res?.total === "number" ? res.total : 0);
        setRanks(
          items.map((r) => ({
            artisanId: r.artisanId,
            name: (r as RankRow).name,
            brandName: r.brandName,
            email: (r as RankRow).email ?? null,
            isCustomOrderEligible: (r as RankRow).isCustomOrderEligible,
            compositeRank: r.compositeRank,
            fulfilmentRate: (r as RankRow).fulfilmentRate,
            satisfactionScore: (r as RankRow).satisfactionScore,
            avgResponseTimeHrs: (r as RankRow).avgResponseTimeHrs,
          })),
        );
      })
      .catch(() => setRanks([]))
      .finally(() => setRanksLoading(false));
  };

  useEffect(() => {
    loadOrders();
    loadRanks();
  }, [page, pageSize, statusFilter, query, rankPage, rankPageSize]);

  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      const res = await customOrderService.recalculateAdminRanks();
      toast.success(
        res.status === "already_running"
          ? "Recalculation already running"
          : `Ranks recalculated (${res.processed ?? 0} artisans)`,
      );
      loadRanks();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Recalculation failed");
    } finally {
      setRecalculating(false);
    }
  };

  const sendToArtisan = async (id: string) => {
    setSendingId(id);
    try {
      await customOrderService.releaseToArtisan(id);
      toast.success("Sent to the artisan");
      setRows((current) =>
        current.map((row) => (row.id === id ? { ...row, status: "pending" } : row)),
      );
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Could not send this request");
    } finally {
      setSendingId(null);
    }
  };

  const visibleRows = useMemo(() => rows.slice().sort((a, b) => Number(b.status === "in_review") - Number(a.status === "in_review")), [rows]);

  return (
    <AdminLayout>
      <div className={redesignEnabled ? "admin-page-redesign admin-custom-orders-redesign flex flex-col gap-6" : "flex flex-col gap-6"}>
        <div>
          <h1 className="text-2xl font-bold">Custom Orders</h1>
          <p className="text-muted-foreground text-sm max-w-2xl">
            New requests wait here for review. Send one on when it is ready for the artisan.
            Eligibility is toggled on each artisan&apos;s detail page.
          </p>
        </div>

        <details open className="order-2 rounded-lg border bg-card p-1 shadow-sm">
          <summary className="cursor-pointer list-none px-5 py-3 text-sm font-semibold text-foreground">
            Performance ranking <span className="font-normal text-muted-foreground">(expand/collapse)</span>
          </summary>
        <Card className="border-0 shadow-none">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Performance ranking</CardTitle>
              <CardDescription>
                Eligible artisans ordered by composite custom-order rank. Toggle eligibility under{" "}
                <Link to="/admin/artisans" className="underline text-primary">
                  Artisans
                </Link>
                .
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-2 shrink-0"
              disabled={recalculating}
              onClick={handleRecalculate}
            >
              {recalculating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Recalculate
            </Button>
          </CardHeader>
          <CardContent>
            {ranksLoading ? (
              <p className="text-sm text-muted-foreground">Loading ranks…</p>
            ) : ranks.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No ranks yet. Recalculate after artisans have completed custom orders.
              </p>
            ) : (
              <>
              <div className="admin-custom-ranking-table overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground border-b">
                      <th className="py-2 pr-3">#</th>
                      <th className="py-2 pr-3">Artisan</th>
                      <th className="py-2 pr-3">Eligible</th>
                      <th className="py-2 pr-3">Composite</th>
                      <th className="py-2 pr-3">Fulfilment</th>
                      <th className="py-2">Satisfaction</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranks.map((r, i) => (
                      <tr key={r.artisanId} className="border-b last:border-0">
                        <td className="py-2 pr-3 tabular-nums">{i + 1}</td>
                        <td className="py-2 pr-3">
                          <Link
                            to={`/admin/artisans/${r.artisanId}`}
                            className="font-medium text-primary underline-offset-2 hover:underline"
                          >
                            {r.name || r.brandName || `Artisan #${r.artisanId}`}
                          </Link>
                          {r.email && (
                            <p className="text-xs text-muted-foreground">{r.email}</p>
                          )}
                        </td>
                        <td className="py-2 pr-3">
                          <Badge variant={r.isCustomOrderEligible ? "default" : "secondary"}>
                            {r.isCustomOrderEligible ? "Yes" : "No"}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3 tabular-nums">
                          {Number(r.compositeRank).toFixed(2)}
                        </td>
                        <td className="py-2 pr-3 tabular-nums">
                          {r.fulfilmentRate != null
                            ? `${Math.round(Number(r.fulfilmentRate) * 100)}%`
                            : "—"}
                        </td>
                        <td className="py-2 tabular-nums">
                          {r.satisfactionScore != null
                            ? Number(r.satisfactionScore).toFixed(2)
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="admin-custom-ranking-mobile" aria-label="Artisan performance ranking">
                {ranks.map((r, i) => (
                  <article key={r.artisanId} className="rounded-lg border bg-card p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">Rank #{i + 1} · Artisan ID #{r.artisanId}</p>
                        <Link to={`/admin/artisans/${r.artisanId}`} className="block truncate font-medium text-primary underline-offset-2 hover:underline">
                          {r.name || r.brandName || `Artisan #${r.artisanId}`}
                        </Link>
                        {r.email ? <p className="truncate text-xs text-muted-foreground">{r.email}</p> : null}
                      </div>
                      <Badge variant={r.isCustomOrderEligible ? "default" : "secondary"}>
                        {r.isCustomOrderEligible ? "Eligible" : "Not eligible"}
                      </Badge>
                    </div>
                    <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                      <div><dt className="text-muted-foreground">Composite</dt><dd className="font-medium tabular-nums">{Number(r.compositeRank).toFixed(2)}</dd></div>
                      <div><dt className="text-muted-foreground">Fulfilment</dt><dd className="font-medium tabular-nums">{r.fulfilmentRate != null ? `${Math.round(Number(r.fulfilmentRate) * 100)}%` : "—"}</dd></div>
                      <div><dt className="text-muted-foreground">Satisfaction</dt><dd className="font-medium tabular-nums">{r.satisfactionScore != null ? Number(r.satisfactionScore).toFixed(2) : "—"}</dd></div>
                    </dl>
                  </article>
                ))}
              </div>
              {rankTotal > 0 ? (
                <AdminListPagination
                  page={rankPage}
                  pageSize={rankPageSize}
                  totalItems={rankTotal}
                  onPageChange={setRankPage}
                  onPageSizeChange={(size) => { setRankPageSize(size); setRankPage(1); }}
                  label="artisans"
                  pageSizes={[10, 20, 50]}
                />
              ) : null}
              </>
            )}
          </CardContent>
        </Card>
        </details>

        <Card className="order-1">
          <CardHeader>
            <CardTitle>Requests to review</CardTitle>
            <CardDescription>
              Requests marked Needs review have not been sent to the artisan yet.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row" data-testid="admin-custom-order-filters">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); setPage(1); }}
                  placeholder="Search artisan, customer, or description"
                  className="pl-10"
                  data-testid="admin-custom-order-search"
                />
              </div>
              <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
                <SelectTrigger className="sm:w-48" data-testid="admin-custom-order-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[
                    ["all", "All statuses"],
                    ["in_review", "Needs review"],
                    ["pending", "With artisan"],
                    ["accepted", "Accepted"],
                    ["declined", "Declined"],
                    ["in_progress", "In progress"],
                    ["completed", "Completed"],
                    ["cancelled", "Cancelled"],
                  ].map(([status, label]) => (
                    <SelectItem key={status} value={status}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No custom orders yet.</p>
            ) : visibleRows.length === 0 ? (
              <p className="text-sm text-muted-foreground">No custom orders match these filters.</p>
            ) : (
              <div className="space-y-3"><div className="hidden overflow-x-auto rounded-lg border lg:block">
                <table className="w-full text-left text-sm"><thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-3">Request</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Artisan</th><th className="px-4 py-3">Budget</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Submitted</th><th className="px-4 py-3 text-right">Action</th></tr></thead><tbody className="divide-y">{visibleRows.map((row) => <tr key={row.id}><td className="max-w-[280px] px-4 py-3"><p className="font-medium">Request #{row.id}</p><p className="truncate text-xs text-muted-foreground">{row.description || "No description"}</p></td><td className="px-4 py-3">{row.customerName || `Customer #${row.customerId}`}</td><td className="px-4 py-3">{row.artisanName || `Artisan #${row.artisanId}`}</td><td className="px-4 py-3">{row.budget != null ? `₦${row.budget.toLocaleString()}` : "—"}</td><td className="px-4 py-3"><Badge variant="outline" className="capitalize">{row.status === "in_review" ? "Needs review" : row.status === "pending" ? "With artisan" : row.status.replace("_", " ")}</Badge></td><td className="px-4 py-3 text-xs text-muted-foreground">{row.createdAt ? new Date(row.createdAt).toLocaleDateString() : "—"}</td><td className="px-4 py-3 text-right"><Button size="sm" variant="outline" onClick={() => setSelectedRequest(row)}>View request</Button></td></tr>)}</tbody></table>
              </div>
              <div className="grid gap-3 lg:hidden">{visibleRows.map((row) => <article key={row.id} className="rounded-lg border bg-card p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-medium">Request #{row.id}</p><p className="text-xs text-muted-foreground">{row.createdAt ? new Date(row.createdAt).toLocaleDateString() : "—"}</p></div><Badge variant="outline" className="capitalize">{row.status.replace("_", " ")}</Badge></div><p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{row.description || "No description"}</p><dl className="mt-3 grid grid-cols-2 gap-2 text-xs"><div><dt className="text-muted-foreground">Customer</dt><dd>{row.customerName || `#${row.customerId}`}</dd></div><div><dt className="text-muted-foreground">Artisan</dt><dd>{row.artisanName || `#${row.artisanId}`}</dd></div><div><dt className="text-muted-foreground">Budget</dt><dd>{row.budget != null ? `₦${row.budget.toLocaleString()}` : "—"}</dd></div></dl><Button className="mt-3 w-full" variant="outline" onClick={() => setSelectedRequest(row)}>View request</Button></article>)}</div></div>
            )}
            {total > 0 ? <AdminListPagination page={page} pageSize={pageSize} totalItems={total} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} /> : null}
          </CardContent>
        </Card>
      </div>
      <Sheet open={!!selectedRequest} onOpenChange={(open) => !open && setSelectedRequest(null)}><SheetContent className="w-full overflow-y-auto sm:max-w-[560px]"><SheetHeader><SheetTitle>Custom order request</SheetTitle><SheetDescription>{selectedRequest ? `Request #${selectedRequest.id}` : ""}</SheetDescription></SheetHeader>{selectedRequest ? <div className="mt-6 space-y-5 text-sm"><div className="rounded-lg border bg-muted/20 p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">Description</p><p className="mt-1 whitespace-pre-wrap">{selectedRequest.description || "No description"}</p></div><div className="grid gap-3 sm:grid-cols-2"><div><p className="text-xs uppercase tracking-wide text-muted-foreground">Customer</p><p>{selectedRequest.customerName || `Customer #${selectedRequest.customerId}`}</p></div><div><p className="text-xs uppercase tracking-wide text-muted-foreground">Artisan</p><p>{selectedRequest.artisanName || `Artisan #${selectedRequest.artisanId}`}</p></div><div><p className="text-xs uppercase tracking-wide text-muted-foreground">Budget</p><p>{selectedRequest.budget != null ? `₦${selectedRequest.budget.toLocaleString()}` : "Not provided"}</p></div><div><p className="text-xs uppercase tracking-wide text-muted-foreground">Deadline</p><p>{selectedRequest.deadline ? new Date(selectedRequest.deadline).toLocaleDateString() : "Not provided"}</p></div></div>{selectedRequest.referenceImages?.length ? <div><p className="text-xs uppercase tracking-wide text-muted-foreground">Reference attachments</p><p>{selectedRequest.referenceImages.length} attachment(s) available</p></div> : null}{selectedRequest.artisanResponse ? <div className="rounded-lg border p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">Artisan response</p><p className="mt-1 whitespace-pre-wrap">{selectedRequest.artisanResponse}</p></div> : null}<div className="flex flex-wrap gap-2">{selectedRequest.status === "in_review" ? <Button disabled={sendingId === selectedRequest.id} onClick={() => { void sendToArtisan(selectedRequest.id); setSelectedRequest(null); }}>{sendingId === selectedRequest.id ? "Sending…" : "Send to artisan"}</Button> : null}</div></div> : null}</SheetContent></Sheet>
    </AdminLayout>
  );
};

export default CustomOrdersAdminPage;
