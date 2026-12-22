import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, BarChart3, Search } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import AdminListPagination from "@/components/admin/AdminListPagination";
import { DATE_RANGES, formatMetric, rangeToDates, type MetricDef } from "@/lib/performanceMetrics";
import { EndpointUnavailableError, type PerformanceDetailResponse, type PerformanceQuery, type PerformanceResponse, type PerformanceRow, type TrendPoint } from "@/lib/performanceApi";

export interface PerformanceColumn extends MetricDef { primary?: boolean }

interface Props {
  queryKey: string;
  fetchList: (q: PerformanceQuery) => Promise<PerformanceResponse>;
  fetchDetail?: (id: string | number, q: PerformanceQuery) => Promise<PerformanceDetailResponse>;
  /** First column (name) renderer key. */
  nameKey: string;
  nameLabel: string;
  columns: PerformanceColumn[];
  summary: MetricDef[];
  trendSeries: MetricDef[];
  /** Restrict columns/summary to server-visible keys (artisan view). */
  filterVisible?: (defs: MetricDef[], res: PerformanceResponse) => MetricDef[];
  searchPlaceholder: string;
  emptyText: string;
  paginationLabel?: string;
}

const TrendChart = ({ points, series }: { points: TrendPoint[]; series: MetricDef[] }) => {
  const [active, setActive] = useState(series[0]?.key);
  const def = series.find((s) => s.key === active) ?? series[0];
  if (!def) return null;
  const hasData = points.some((p) => typeof p[def.key] === "number");
  return (
    <section className="rounded-lg border bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Trend</h2>
        <div role="group" aria-label="Trend metric" className="flex flex-wrap gap-1">
          {series.map((s) => (
            <button key={s.key} type="button" aria-pressed={s.key === def.key} onClick={() => setActive(s.key)}
              className={cn("rounded-md px-2.5 py-1 text-xs", s.key === def.key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      {hasData ? (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ left: 0, right: 8, top: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" width={48} />
              <Tooltip formatter={(v: number) => formatMetric(v, def.format)} contentStyle={{ background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
              <Line type="monotone" dataKey={def.key} name={def.label} stroke="hsl(var(--primary))" strokeWidth={2} dot={false} connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-muted-foreground">No historical {def.label.toLowerCase()} data for this period.</p>
      )}
    </section>
  );
};

const PerformanceView = ({ queryKey, fetchList, fetchDetail, nameKey, nameLabel, columns, summary, trendSeries, filterVisible, searchPlaceholder, emptyText, paginationLabel = "records" }: Props) => {
  const [params, setParams] = useSearchParams();
  const range = params.get("range") ?? "30d";
  const q = params.get("q") ?? "";
  const sort = params.get("sort") ?? "";
  const category = params.get("category") ?? "";
  const status = params.get("status") ?? "";
  const dir = (params.get("dir") as "asc" | "desc") ?? "desc";
  const page = Math.max(1, Number(params.get("page") ?? 1));
  const pageSize = [10, 20, 50].includes(Number(params.get("pageSize"))) ? Number(params.get("pageSize")) : 10;
  const [draft, setDraft] = useState(q);
  const [selected, setSelected] = useState<PerformanceRow | null>(null);

  const update = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v === null || v === "") p.delete(k);
      else p.set(k, v);
    }
    setParams(p, { replace: true });
  };

  const query: PerformanceQuery = { ...rangeToDates(range), q: q || undefined, sort: sort || undefined, dir: sort ? dir : undefined, category: category || undefined, status: status || undefined, page, pageSize };
  const list = useQuery({ queryKey: [queryKey, query], queryFn: () => fetchList(query), retry: (n, e) => !(e instanceof EndpointUnavailableError) && n < 1 });
  const detail = useQuery({
    queryKey: [queryKey, "detail", selected?.id, query.from, query.to, query.q, query.category, query.status],
    queryFn: () => {
      if (!selected || !fetchDetail) throw new Error("No report selected.");
      return fetchDetail(selected.id, query);
    },
    enabled: !!selected && !!fetchDetail,
    retry: false,
  });

  const res = list.data;
  const shownColumns = useMemo(() => (res && filterVisible ? (filterVisible(columns, res) as PerformanceColumn[]) : columns), [res, columns, filterVisible]);
  const shownSummary = useMemo(() => (res && filterVisible ? filterVisible(summary, res) : summary), [res, summary, filterVisible]);
  const shownSeries = useMemo(() => (res && filterVisible ? filterVisible(trendSeries, res) : trendSeries), [res, trendSeries, filterVisible]);
  const selectedMetrics = selected && detail.data?.metrics ? detail.data.metrics : undefined;
  const selectedSummaryValue = (key: string) => {
    if (!selected) return res?.summary?.[key];
    if (selectedMetrics && selectedMetrics[key] !== undefined) return selectedMetrics[key];
    if (key === "productCount" || key === "totalProducts" || key === "totalArtisans") return 1;
    if (key === "approvedProducts") return selectedMetrics?.status === "approved" ? 1 : 0;
    if (key === "pendingApproval") return selectedMetrics?.status === "pending" ? 1 : 0;
    if (key === "dueForReview") {
      const next = selectedMetrics?.nextReviewAt;
      return next ? (new Date(String(next)).getTime() <= Date.now() ? 1 : 0) : null;
    }
    return res?.summary?.[key];
  };
  const displaySummary = shownSummary.map(metric => ({ ...metric, value: selectedSummaryValue(metric.key) }));
  const displayTrend = selected ? (detail.data?.trend ?? []) : (res?.trend ?? []);

  const toggleSort = (key: string) => update({ sort: key, dir: sort === key && dir === "desc" ? "asc" : "desc", page: null });

  const toolbar = (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <form className="relative flex-1" onSubmit={(e) => { e.preventDefault(); update({ q: draft.trim(), page: null }); }}>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={searchPlaceholder} aria-label={searchPlaceholder} className="pl-9" />
      </form>
      <Select value={range} onValueChange={(v) => update({ range: v, page: null })}>
        <SelectTrigger className="sm:w-44" aria-label="Date range"><SelectValue /></SelectTrigger>
        <SelectContent>{DATE_RANGES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
      </Select>
      <Select value={status || "all"} onValueChange={(v) => update({ status: v === "all" ? null : v, page: null })}>
        <SelectTrigger className="sm:w-44" aria-label="Product status"><SelectValue placeholder="All statuses" /></SelectTrigger>
        <SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="approved">Approved</SelectItem><SelectItem value="pending">Pending</SelectItem><SelectItem value="rejected">Rejected</SelectItem></SelectContent>
      </Select>
    </div>
  );

  if (list.error instanceof EndpointUnavailableError) {
    return (
      <div className="space-y-4">
        {toolbar}
        <div className="rounded-lg border border-dashed p-8 text-center">
          <BarChart3 className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 font-medium">Performance data isn't available yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">The server doesn't provide this report yet. Figures will appear here once it does — nothing is estimated in the meantime.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {toolbar}

      {list.isError ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
          Couldn't load performance data. <Button variant="link" className="h-auto p-0" onClick={() => list.refetch()}>Try again</Button>
        </div>
      ) : (
        <>
          {selected && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
              <p className="text-sm">Showing performance for <strong>{String(selected[nameKey] ?? `#${selected.id}`)}</strong></p>
              <Button variant="outline" size="sm" onClick={() => setSelected(null)}>Clear selection</Button>
            </div>
          )}

          {displaySummary.length > 0 && (
            <dl className="flex flex-wrap gap-px overflow-hidden rounded-lg border bg-border">
              {displaySummary.map((m) => (
                <div key={m.key} className="min-w-0 flex-1 basis-[calc(50%-1px)] bg-card p-3 sm:basis-[calc(33.333%-1px)] lg:basis-[calc(16.666%-1px)]">
                  <dt className="text-xs text-muted-foreground">{m.label}</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums">
                    {list.isLoading || (selected && detail.isLoading) ? <Skeleton className="h-6 w-16" /> : formatMetric(m.value, m.format)}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {shownSeries.length > 0 && !list.isLoading && !(selected && detail.isLoading) && <TrendChart points={displayTrend} series={shownSeries} />}

          <div className="admin-performance-table max-w-full overflow-x-auto overscroll-x-contain rounded-lg border">
            <table className="w-full min-w-[1100px] text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th scope="col" className="sticky left-0 z-10 w-56 min-w-56 bg-muted px-3 py-2 font-medium sm:w-72 sm:min-w-72">{nameLabel}</th>
                  {shownColumns.map((c) => (
                    <th key={c.key} scope="col" className="whitespace-nowrap px-3 py-2 font-medium">
                      <button type="button" onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-foreground" aria-label={`Sort by ${c.label}`}>
                        {c.label}
                        {sort === c.key && (dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.isLoading
                  ? Array.from({ length: 5 }, (_, i) => (
                      <tr key={i} className="border-t"><td colSpan={shownColumns.length + 1} className="px-3 py-3"><Skeleton className="h-4 w-full" /></td></tr>
                    ))
                  : (res?.data ?? []).length === 0
                    ? <tr><td colSpan={shownColumns.length + 1} className="px-3 py-10 text-center text-muted-foreground">{emptyText}</td></tr>
                    : (res?.data ?? []).map((row) => (
                        <tr key={row.id} aria-selected={selected?.id === row.id} className={cn("cursor-pointer border-t hover:bg-muted/40", selected?.id === row.id && "bg-primary/10")} onClick={() => setSelected(row)}>
                          <th scope="row" className={cn("sticky left-0 z-10 w-56 min-w-56 px-3 py-2 text-left align-top font-medium sm:w-72 sm:min-w-72", selected?.id === row.id ? "bg-primary/10" : "bg-background")}>
                            <Button type="button" variant="ghost" className="h-auto w-48 justify-start whitespace-normal rounded-sm p-0 text-left font-medium leading-relaxed [overflow-wrap:anywhere] hover:bg-transparent hover:underline sm:w-64" onClick={(e) => { e.stopPropagation(); setSelected(row); }}>
                              {String(row[nameKey] ?? `#${row.id}`)}
                            </Button>
                          </th>
                          {shownColumns.map((c) => <td key={c.key} className="whitespace-nowrap px-3 py-2 tabular-nums">{formatMetric(row[c.key], c.format)}</td>)}
                        </tr>
                      ))}
              </tbody>
            </table>
          </div>

          <div className="admin-performance-mobile-list" aria-label={`${nameLabel} performance records`}>
            {list.isLoading ? Array.from({ length: 4 }, (_, i) => <div key={i} className="rounded-lg border p-4"><Skeleton className="h-5 w-2/3" /><Skeleton className="mt-3 h-4 w-full" /></div>) : (res?.data ?? []).length === 0 ? (
              <div className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">{emptyText}</div>
            ) : (res?.data ?? []).map((row) => (
              <button key={row.id} type="button" aria-pressed={selected?.id === row.id} onClick={() => setSelected(row)} className={cn("w-full rounded-lg border bg-card p-4 text-left transition-colors hover:bg-muted/40", selected?.id === row.id && "border-primary bg-primary/10")}>
                <span className="block font-medium">{String(row[nameKey] ?? `#${row.id}`)}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{nameLabel} ID: #{row.id}</span>
                <span className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  {shownColumns.slice(0, 4).map((c) => <span key={c.key}><span className="block text-xs text-muted-foreground">{c.label}</span><span className="font-medium tabular-nums">{formatMetric(row[c.key], c.format)}</span></span>)}
                </span>
              </button>
            ))}
          </div>

          {res?.pagination && res.pagination.totalItems > 0 && (
            <AdminListPagination
              page={res.pagination.page}
              pageSize={res.pagination.pageSize}
              totalItems={res.pagination.totalItems}
              onPageChange={(next) => update({ page: String(next) })}
              onPageSizeChange={(size) => update({ page: "1", pageSize: String(size) })}
              label={paginationLabel}
              pageSizes={[10, 20, 50]}
            />
          )}
        </>
      )}

      {selected && detail.isError && <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">{detail.error instanceof EndpointUnavailableError ? "This detailed report is unavailable." : "Couldn't load this report."} <Button variant="link" className="h-auto p-0" onClick={() => detail.refetch()}>Retry report</Button></div>}
    </div>
  );
};

export default PerformanceView;
