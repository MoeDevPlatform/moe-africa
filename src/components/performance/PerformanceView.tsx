import { useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, BarChart3, Search } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { DATE_RANGES, formatMetric, rangeToDates, type MetricDef } from "@/lib/performanceMetrics";
import { EndpointUnavailableError, type PerformanceDetailResponse, type PerformanceQuery, type PerformanceResponse, type PerformanceRow, type TrendPoint } from "@/lib/performanceApi";

export interface PerformanceColumn extends MetricDef { primary?: boolean }

interface Props {
  queryKey: string;
  fetchList: (q: PerformanceQuery) => Promise<PerformanceResponse>;
  fetchDetail?: (id: string | number, q: PerformanceQuery) => Promise<PerformanceDetailResponse>;
  renderDetail?: (response: PerformanceDetailResponse) => ReactNode;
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
}

const PAGE_SIZE = 20;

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

const PerformanceView = ({ queryKey, fetchList, fetchDetail, renderDetail, nameKey, nameLabel, columns, summary, trendSeries, filterVisible, searchPlaceholder, emptyText }: Props) => {
  const [params, setParams] = useSearchParams();
  const range = params.get("range") ?? "30d";
  const q = params.get("q") ?? "";
  const sort = params.get("sort") ?? "";
  const dir = (params.get("dir") as "asc" | "desc") ?? "desc";
  const page = Math.max(1, Number(params.get("page") ?? 1));
  const [draft, setDraft] = useState(q);
  const [selected, setSelected] = useState<PerformanceRow | null>(null);

  const update = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) v === null || v === "" ? p.delete(k) : p.set(k, v);
    setParams(p, { replace: true });
  };

  const query: PerformanceQuery = { ...rangeToDates(range), q: q || undefined, sort: sort || undefined, dir: sort ? dir : undefined, page, pageSize: PAGE_SIZE };
  const list = useQuery({ queryKey: [queryKey, query], queryFn: () => fetchList(query), retry: (n, e) => !(e instanceof EndpointUnavailableError) && n < 1 });
  const detail = useQuery({
    queryKey: [queryKey, "detail", selected?.id, query.from, query.to],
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
          {shownSummary.length > 0 && (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-3 lg:grid-cols-6">
              {shownSummary.map((m) => (
                <div key={m.key} className="bg-card p-3">
                  <dt className="text-xs text-muted-foreground">{m.label}</dt>
                  <dd className="mt-1 text-lg font-semibold tabular-nums">
                    {list.isLoading ? <Skeleton className="h-6 w-16" /> : formatMetric(res?.summary?.[m.key], m.format)}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {shownSeries.length > 0 && !list.isLoading && <TrendChart points={res?.trend ?? []} series={shownSeries} />}

          <div className="max-w-full overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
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
                        <tr key={row.id} className="cursor-pointer border-t hover:bg-muted/40" onClick={() => setSelected(row)}>
                          <th scope="row" className="sticky left-0 z-10 w-56 min-w-56 bg-background px-3 py-2 text-left align-top font-medium sm:w-72 sm:min-w-72">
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

          {res?.pagination && res.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Page {res.pagination.page} of {res.pagination.totalPages} · {res.pagination.totalItems} total</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Previous</Button>
                <Button variant="outline" size="sm" disabled={page >= res.pagination.totalPages} onClick={() => update({ page: String(page + 1) })}>Next</Button>
              </div>
            </div>
          )}
        </>
      )}

      <Sheet open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle className="pr-6 [overflow-wrap:anywhere]">{String(selected[nameKey] ?? `#${selected.id}`)}</SheetTitle>
                <SheetDescription>{DATE_RANGES.find((r) => r.value === range)?.label}</SheetDescription>
              </SheetHeader>
              {fetchDetail && detail.isLoading ? <div role="status" aria-label="Loading product report" className="mt-5 space-y-4"><Skeleton className="h-24 w-full" /><Skeleton className="h-56 w-full" /></div> : fetchDetail && detail.isError ? (
                <div role="alert" className="mt-5 text-sm">
                  <p>{detail.error instanceof EndpointUnavailableError ? "This detailed report is unavailable." : "Couldn't load this report."}</p>
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => detail.refetch()}>Retry report</Button>
                </div>
              ) : renderDetail && detail.data ? renderDetail(detail.data) : <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                {shownColumns.map((c) => (
                  <div key={c.key} className="border-b pb-2">
                    <dt className="text-xs text-muted-foreground">{c.label}</dt>
                    <dd className="font-medium tabular-nums">{formatMetric(fetchDetail ? detail.data?.metrics?.[c.key] : selected[c.key], c.format)}</dd>
                  </div>
                ))}
              </dl>}
              {fetchDetail && !renderDetail && !detail.isLoading && !detail.isError && (
                <div className="mt-5">
                  {detail.isLoading ? <Skeleton className="h-56 w-full" /> : detail.isError ? (
                    <p className="text-sm text-muted-foreground">{detail.error instanceof EndpointUnavailableError ? "Detailed history isn't available on the server yet." : "Couldn't load detailed history."}</p>
                  ) : shownSeries.length > 0 ? <TrendChart points={detail.data?.trend ?? []} series={shownSeries} /> : null}
                </div>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default PerformanceView;
