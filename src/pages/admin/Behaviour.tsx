import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  adminService,
  type AdminEventsSummary,
  type AdminEventsSummaryRow,
} from "@/lib/apiServices";
import { toast } from "sonner";
import { Activity, Eye, RefreshCw, Search, ShoppingCart, Heart } from "lucide-react";

const EVENT_LABELS: Record<string, string> = {
  product_view: "Product views",
  artisan_view: "Artisan profile views",
  search: "Searches",
  add_to_cart: "Add to cart",
  wishlist_add: "Wishlist adds",
  category_browse: "Category browse",
  filter_applied: "Filters applied",
};

function labelFor(eventType: string) {
  return EVENT_LABELS[eventType] ?? eventType.replace(/_/g, " ");
}

function entityLink(row: AdminEventsSummaryRow) {
  if (!row.entityId) return null;
  const identity = row.entityName
    ? `${row.entityName} · ID #${row.entityId}`
    : `Unknown ${row.entityType ?? "entity"} · ID #${row.entityId}`;
  if (row.eventType === "product_view" || row.entityType === "product") {
    return {
      href: `/admin/products/${row.entityId}`,
      publicHref: `/marketplace/product/${row.entityId}`,
      label: identity,
    };
  }
  if (row.eventType === "artisan_view" || row.entityType === "artisan") {
    return {
      href: `/admin/artisans/${row.entityId}`,
      publicHref: `/marketplace/provider/${row.entityId}`,
      label: identity,
    };
  }
  return null;
}

const BehaviourPage = () => {
  const redesignEnabled = useAdminRedesign();
  const [summary, setSummary] = useState<AdminEventsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<"24h" | "7d">("24h");

  const load = () => {
    setLoading(true);
    adminService
      .eventsSummary()
      .then(setSummary)
      .catch((err) => toast.error(err?.message || "Failed to load behaviour data"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const entityRows = period === "24h" ? summary?.last24h ?? [] : summary?.last7d ?? [];
  const byType =
    period === "24h"
      ? summary?.byEventType?.last24h
      : summary?.byEventType?.last7d;
  const totalEvents =
    period === "24h" ? summary?.totals?.last24h : summary?.totals?.last7d;

  const typeTotals = useMemo(() => {
    if (byType?.length) return byType;
    // Fallback when older BE only returns entity rows
    const map = new Map<string, number>();
    for (const row of entityRows) {
      map.set(row.eventType, (map.get(row.eventType) ?? 0) + row.count);
    }
    return [...map.entries()]
      .map(([eventType, count]) => ({ eventType, count }))
      .sort((a, b) => b.count - a.count);
  }, [byType, entityRows]);

  const productViews = entityRows
    .filter((r) => r.eventType === "product_view")
    .slice(0, 15);
  const artisanViews = entityRows
    .filter((r) => r.eventType === "artisan_view")
    .slice(0, 15);

  const fallbackTotal = typeTotals.reduce((s, r) => s + r.count, 0);
  const displayTotal = totalEvents ?? fallbackTotal;

  return (
    <AdminLayout>
      <div className={redesignEnabled ? "admin-page-redesign admin-behaviour-redesign space-y-6" : "space-y-6"}>
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground flex items-center gap-2">
              <Activity className="h-7 w-7 text-accent" />
              Behaviour & recommendations
            </h1>
            <p className="mt-1 text-muted-foreground max-w-2xl">
              Marketplace activity signals from customer browsing, including views, search, cart
              and wishlist interactions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-md border border-border overflow-hidden">
              <Button
                type="button"
                variant={period === "24h" ? "default" : "ghost"}
                size="sm"
                className="rounded-none"
                onClick={() => setPeriod("24h")}
              >
                Last 24h
              </Button>
              <Button
                type="button"
                variant={period === "7d" ? "default" : "ghost"}
                size="sm"
                className="rounded-none"
                onClick={() => setPeriod("7d")}
              >
                Last 7 days
              </Button>
            </div>
            <Button type="button" variant="outline" size="sm" className="gap-2" onClick={load}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
          </div>
        </div>

        <div className="admin-behaviour-metrics grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total events ({period})</CardDescription>
              <CardTitle className="text-3xl font-display">
                {loading ? "—" : displayTotal.toLocaleString()}
              </CardTitle>
            </CardHeader>
          </Card>
          {(["product_view", "artisan_view", "search", "add_to_cart"] as const).map((key) => {
            const row = typeTotals.find((t) => t.eventType === key);
            const Icon =
              key === "product_view" || key === "artisan_view"
                ? Eye
                : key === "search"
                  ? Search
                  : key === "add_to_cart"
                    ? ShoppingCart
                    : Heart;
            return (
              <Card key={key}>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center gap-1.5">
                    <Icon className="h-3.5 w-3.5" />
                    {labelFor(key)}
                  </CardDescription>
                  <CardTitle className="text-3xl font-display">
                    {loading ? "—" : (row?.count ?? 0).toLocaleString()}
                  </CardTitle>
                </CardHeader>
              </Card>
            );
          })}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Events by type</CardTitle>
            <CardDescription>
              Recorded marketplace activity grouped by interaction type for the selected window.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-24 w-full" />
            ) : typeTotals.length === 0 ? (
              <div className="rounded-lg border border-dashed bg-muted/20 p-8 text-center"><p className="font-medium">No activity in this period</p><p className="mt-1 text-sm text-muted-foreground">Try a wider date window to review marketplace activity.</p><Button variant="outline" size="sm" className="mt-4" onClick={() => setPeriod("7d")} disabled={period === "7d"}>Review last 7 days</Button></div>
            ) : (
              <div className="space-y-3">
                {typeTotals.map((t) => {
                  const max = Math.max(...typeTotals.map((item) => item.count), 1);
                  return <div key={t.eventType} className="grid grid-cols-[minmax(7rem,10rem)_1fr_auto] items-center gap-3 text-sm"><span className="font-medium">{labelFor(t.eventType)}</span><div className="h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${labelFor(t.eventType)} ${t.count}`}><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(4, (t.count / max) * 100)}%` }} /></div><span className="tabular-nums text-muted-foreground">{t.count.toLocaleString()}</span></div>;
                })}
              </div>
            )}
            {summary?.trackedEventTypes && (
              <p className="text-xs text-muted-foreground mt-4">
                Available activity: {summary.trackedEventTypes.map(labelFor).join(" · ")}
              </p>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Top products by views</CardTitle>
              <CardDescription>Counted product_view events ({period})</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-40 w-full" />
              ) : productViews.length === 0 ? (
                <p className="text-sm text-muted-foreground">No product views in this window.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead className="text-right">Views</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {productViews.map((row) => {
                      const link = entityLink(row);
                      return (
                        <TableRow key={`${row.eventType}-${row.entityId}`}>
                          <TableCell>
                            {link ? (
                              <div className="space-y-0.5">
                                <Link
                                  to={link.href}
                                  className="font-medium text-primary underline-offset-2 hover:underline"
                                >
                                  {link.label}
                                </Link>
                                <a
                                  href={link.publicHref}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block text-xs text-muted-foreground hover:underline"
                                >
                                  View on marketplace
                                </a>
                              </div>
                            ) : (
                              row.entityId
                            )}
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-medium">
                            {row.count}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Top artisans by profile views</CardTitle>
              <CardDescription>Counted artisan_view events ({period})</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <Skeleton className="h-40 w-full" />
              ) : artisanViews.length === 0 ? (
                <p className="text-sm text-muted-foreground">No artisan views in this window.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Artisan</TableHead>
                      <TableHead className="text-right">Views</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {artisanViews.map((row) => {
                      const link = entityLink(row);
                      return (
                        <TableRow key={`${row.eventType}-${row.entityId}`}>
                          <TableCell>
                            {link ? (
                              <div className="space-y-0.5">
                                <Link
                                  to={link.href}
                                  className="font-medium text-primary underline-offset-2 hover:underline"
                                >
                                  {link.label}
                                </Link>
                                <a
                                  href={link.publicHref}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block text-xs text-muted-foreground hover:underline"
                                >
                                  View on marketplace
                                </a>
                              </div>
                            ) : (
                              row.entityId
                            )}
                          </TableCell>
                          <TableCell className="text-right tabular-nums font-medium">
                            {row.count}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
};

export default BehaviourPage;
