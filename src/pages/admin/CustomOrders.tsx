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
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);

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
              <div className="space-y-3">
                {visibleRows.map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-start justify-between gap-3 border rounded-lg p-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="font-medium truncate">
                        {row.artisanName || `Artisan ${row.artisanId}`}
                      </p>
                      <p className="text-sm text-muted-foreground line-clamp-2">
                        {row.description || "No description"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Customer: {row.customerName || row.customerId}
                        {row.budget != null ? ` · Budget ₦${row.budget.toLocaleString()}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {row.status === "in_review" && (
                        <Button
                          size="sm"
                          data-testid="admin-send-custom-order"
                          disabled={sendingId === row.id}
                          onClick={() => void sendToArtisan(row.id)}
                        >
                          {sendingId === row.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            "Send to artisan"
                          )}
                        </Button>
                      )}
                      <Badge variant="outline" className="capitalize">
                        {row.status === "in_review"
                          ? "Needs review"
                          : row.status === "pending"
                            ? "With artisan"
                            : row.status.replace("_", " ")}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {total > 0 ? <AdminListPagination page={page} pageSize={pageSize} totalItems={total} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} /> : null}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
};

export default CustomOrdersAdminPage;
