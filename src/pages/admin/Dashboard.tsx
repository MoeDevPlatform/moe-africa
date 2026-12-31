import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Users,
  Package,
  ShoppingBag,
  AlertCircle,
  UserCircle,
  LayoutList,
  Gauge,
  MessageSquare,
  Activity,
  FileText,
  ArrowRight,
  CheckCircle2,
  Clock3,
  TrendingUp,
} from "lucide-react";
import {
  adminService,
  adminMessagingService,
  type AdminDashboardStats,
  type AdminEventsSummary,
  type ProductRevision,
} from "@/lib/apiServices";
import { apiGet } from "@/lib/moeApi";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

type ActivityItem = {
  id: string;
  kind: "message" | "contact_us" | "review";
  title: string;
  subtitle: string;
  createdAt: string;
  href: string;
  unread?: boolean;
};

const Dashboard = () => {
  const redesignEnabled = useAdminRedesign();
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [pendingRevisions, setPendingRevisions] = useState<ProductRevision[]>([]);
  const [artisanNames, setArtisanNames] = useState<Map<number, string>>(new Map());
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [eventsTeaser, setEventsTeaser] = useState<{
    last24h: number;
    productViews: number;
    searches: number;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activityOrder, setActivityOrder] = useState<"newest" | "oldest" | "az" | "za">("newest");
  const [activityLetter, setActivityLetter] = useState("all");
  const [activityFrom, setActivityFrom] = useState("");
  const [activityTo, setActivityTo] = useState("");

  const loadActivity = async () => {
    const items: ActivityItem[] = [];
    try {
      const [messagesRes, unread] = await Promise.all([
        apiGet<{ data?: Array<Record<string, unknown>> }>("/admin/messages", {
          pageSize: 100,
        }),
        adminMessagingService.unreadCount().catch(() => 0),
      ]);
      setUnreadMessages(unread);
      for (const row of messagesRes.data ?? []) {
        const createdAt = String(row.createdAt ?? "");
        if (row.kind === "contact_us" || row.source === "contact_us") {
          items.push({
            id: String(row.id),
            kind: "contact_us",
            title: String(row.subject || "Contact Us message"),
            subtitle: `${row.senderName || "Visitor"} · ${row.senderEmail || ""}`.trim(),
            createdAt,
            href: "/admin/messages?tab=contact",
            unread: row.isRead === false,
          });
        } else {
          items.push({
            id: String(row.id),
            kind: "message",
            title: String(row.lastMessage || "Customer conversation"),
            subtitle: `${row.customerName || "Customer"} → ${row.providerName || "Artisan"}`,
            createdAt,
            href: row.conversationId
              ? `/admin/messages/${row.conversationId}`
              : "/admin/messages",
          });
        }
      }
    } catch {
      /* messages optional on dashboard */
    }
    try {
      const reviewsRes = await apiGet<{
        data?: Array<Record<string, unknown>>;
      }>("/admin/reviews", { pageSize: 100 });
      for (const row of reviewsRes.data ?? []) {
        const rating = Number(row.rating ?? 0);
        const artisanName = String(row.artisanName || `Artisan #${row.artisanId}`);
        const comment = String(row.comment || "").trim();
        items.push({
          id: `review-${row.id}`,
          kind: "review",
          title: `${rating}★ review · ${artisanName}`,
          subtitle: `${row.customerName || "Customer"}${comment ? ` — ${comment.slice(0, 80)}` : ""}`,
          createdAt: String(row.createdAt ?? ""),
          href: String(row.href || `/admin/artisans/${row.artisanId}`),
        });
      }
    } catch {
      /* reviews optional on dashboard */
    }
    items.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    setActivity(items);
  };

  const activityFiltersActive =
    activityOrder !== "newest" || activityLetter !== "all" || !!activityFrom || !!activityTo;

  const visibleActivity = useMemo(() => {
    let items = activity;
    if (activityLetter !== "all") {
      const letter = activityLetter.toLowerCase();
      items = items.filter((item) => item.title.trim().toLowerCase().startsWith(letter));
    }
    if (activityFrom) {
      const from = new Date(`${activityFrom}T00:00:00`);
      if (!Number.isNaN(from.getTime())) {
        items = items.filter((item) => new Date(item.createdAt) >= from);
      }
    }
    if (activityTo) {
      const to = new Date(`${activityTo}T23:59:59.999`);
      if (!Number.isNaN(to.getTime())) {
        items = items.filter((item) => new Date(item.createdAt) <= to);
      }
    }
    const sorted = [...items].sort((a, b) => {
      if (activityOrder === "az" || activityOrder === "za") {
        const byTitle = a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
        if (byTitle !== 0) return activityOrder === "az" ? byTitle : -byTitle;
      }
      const byDate = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return activityOrder === "oldest" ? byDate : -byDate;
    });
    return activityFiltersActive ? sorted : sorted.slice(0, 10);
  }, [activity, activityOrder, activityLetter, activityFrom, activityTo, activityFiltersActive]);

  const loadEventsTeaser = async () => {
    try {
      const summary: AdminEventsSummary = await adminService.eventsSummary();
      const byType = summary.byEventType?.last24h ?? [];
      const fromTypes = (type: string) =>
        byType.find((r) => r.eventType === type)?.count ??
        (summary.last24h ?? [])
          .filter((r) => r.eventType === type)
          .reduce((s, r) => s + r.count, 0);
      const total =
        summary.totals?.last24h ??
        byType.reduce((s, r) => s + r.count, 0) ??
        (summary.last24h ?? []).reduce((s, r) => s + r.count, 0);
      setEventsTeaser({
        last24h: total,
        productViews: fromTypes("product_view"),
        searches: fromTypes("search"),
      });
    } catch {
      setEventsTeaser(null);
    }
  };

  const loadPendingRevisions = async () => {
    try {
      const [revisions, artisans] = await Promise.all([
        adminService.listProductRevisions(),
        adminService.listArtisans({ page: 1, pageSize: 100 }),
      ]);
      setPendingRevisions(revisions.slice(0, 5));
      setArtisanNames(
        new Map(
          (artisans.data ?? []).map((artisan) => [
            artisan.id,
            artisan.brandName || artisan.businessName || artisan.name,
          ]),
        ),
      );
    } catch {
      // Revision activity is supplemental; the rest of the dashboard remains usable.
      setPendingRevisions([]);
    }
  };

  const load = () => {
    setIsLoading(true);
    setError(null);
    Promise.all([
      adminService.getDashboard().then(setStats),
      loadActivity(),
      loadEventsTeaser(),
      loadPendingRevisions(),
    ])
      .catch((err) => {
        const msg = err?.message || "Failed to load dashboard";
        setError(msg);
        toast.error(msg);
      })
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const cards = [
    {
      title: "Total Users",
      value: stats?.totalUsers ?? 0,
      icon: UserCircle,
      href: "/admin/users",
    },
    {
      title: "Total Artisans",
      value: stats?.totalArtisans ?? 0,
      icon: Users,
      href: "/admin/artisans",
      badge: stats?.artisansByStatus.pending ?? 0,
    },
    {
      title: "Total Products",
      value: stats?.totalProducts ?? 0,
      icon: Package,
      href: "/admin/products",
      badge: stats?.productsByStatus.pending ?? 0,
    },
    {
      title: "Total Orders",
      value: stats?.totalOrders ?? 0,
      icon: ShoppingBag,
      href: "/admin/orders",
    },
  ];

  return (
    <AdminLayout>
      <div className={redesignEnabled ? "admin-page-redesign admin-dashboard-redesign space-y-6" : "space-y-6"}>
        <div className="admin-dashboard-hero grid gap-5 rounded-2xl border border-[#cbd9ce] bg-[#e8f0e9] p-5 md:grid-cols-[1fr_auto] md:items-end md:p-7">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[.16em] text-[#587266]">Marketplace command centre</p>
            <h1 className="text-3xl font-display font-bold text-foreground md:text-4xl">Good morning, Admin</h1>
            <p className="mt-2 max-w-xl text-sm text-[#587266]">A focused view of marketplace health, review queues and the next actions that keep MOE moving.</p>
            {!redesignEnabled && <p className="mt-1 text-xs text-muted-foreground/60 font-mono">GET /admin/dashboard</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" className="bg-[#063d2c] hover:bg-[#0b513b]"><Link to="/admin/products"><Package className="mr-2 h-4 w-4" />Review products</Link></Button>
            <Button asChild size="sm" variant="outline" className="border-[#9db7a5] bg-white/70"><Link to="/admin/artisans"><Users className="mr-2 h-4 w-4" />Manage artisans</Link></Button>
          </div>
        </div>

        {error && !isLoading && (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardContent className="flex items-center justify-between p-4">
              <p className="text-sm text-destructive">{error}</p>
              <button onClick={load} className="text-sm font-medium underline">
                Retry
              </button>
            </CardContent>
          </Card>
        )}

        <div className="admin-kpi-grid grid gap-6 md:grid-cols-2 lg:grid-cols-4" aria-label="Marketplace overview">
          {cards.map((stat) => (
            <Link key={stat.title} to={stat.href}>
              <Card className="border-border bg-card shadow-sm transition-shadow hover:shadow-md">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {stat.title}
                  </CardTitle>
                  <stat.icon className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    <Skeleton className="h-9 w-24" />
                  ) : (
                    <div className="flex items-baseline gap-2">
                      <div className="text-3xl font-display font-bold text-foreground">
                        {stat.value.toLocaleString()}
                      </div>
                      {stat.badge ? (
                        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                          {stat.badge} pending
                        </span>
                      ) : null}
                    </div>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>

        <section className="admin-dashboard-priority grid gap-4 lg:grid-cols-[1.25fr_.75fr]" aria-label="Operational priorities">
          <Card className="border-[#cbd9ce] bg-[#fffdf9] shadow-sm">
            <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
              <div><CardTitle className="flex items-center gap-2 text-lg font-display"><Clock3 className="h-5 w-5 text-[#b7953e]" />Attention required</CardTitle><CardDescription>Work queues using the existing marketplace records.</CardDescription></div>
              <span className="rounded-full bg-[#f7ead0] px-2.5 py-1 text-xs font-semibold text-[#765b1d]">{isLoading ? "—" : ((stats?.artisansByStatus.pending ?? 0) + (stats?.productsByStatus.pending ?? 0) + pendingRevisions.length + unreadMessages)} open</span>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2">
              <Link to="/admin/artisans?status=pending" className="group rounded-xl border border-[#d8ded8] bg-[#f7faf7] p-3 transition hover:border-[#9db7a5] hover:bg-[#eef5ef]"><div className="flex items-center justify-between"><span className="text-sm font-medium">Artisan approvals</span><ArrowRight className="h-4 w-4 text-[#587266] transition group-hover:translate-x-1" /></div><p className="mt-1 text-2xl font-display font-semibold">{isLoading ? "—" : stats?.artisansByStatus.pending ?? 0}</p><p className="text-xs text-[#587266]">Pending account reviews</p></Link>
              <Link to="/admin/products?status=pending" className="group rounded-xl border border-[#d8ded8] bg-[#f7faf7] p-3 transition hover:border-[#9db7a5] hover:bg-[#eef5ef]"><div className="flex items-center justify-between"><span className="text-sm font-medium">Product approvals</span><ArrowRight className="h-4 w-4 text-[#587266] transition group-hover:translate-x-1" /></div><p className="mt-1 text-2xl font-display font-semibold">{isLoading ? "—" : stats?.productsByStatus.pending ?? 0}</p><p className="text-xs text-[#587266]">Pending catalogue reviews</p></Link>
              <Link to="/admin/products?revisionStatus=pending" className="group rounded-xl border border-[#d8ded8] bg-[#f7faf7] p-3 transition hover:border-[#9db7a5] hover:bg-[#eef5ef]"><div className="flex items-center justify-between"><span className="text-sm font-medium">Product updates</span><ArrowRight className="h-4 w-4 text-[#587266] transition group-hover:translate-x-1" /></div><p className="mt-1 text-2xl font-display font-semibold">{isLoading ? "—" : pendingRevisions.length}</p><p className="text-xs text-[#587266]">Awaiting revision review</p></Link>
              <Link to="/admin/messages" className="group rounded-xl border border-[#d8ded8] bg-[#f7faf7] p-3 transition hover:border-[#9db7a5] hover:bg-[#eef5ef]"><div className="flex items-center justify-between"><span className="text-sm font-medium">Unread messages</span><ArrowRight className="h-4 w-4 text-[#587266] transition group-hover:translate-x-1" /></div><p className="mt-1 text-2xl font-display font-semibold">{isLoading ? "—" : unreadMessages}</p><p className="text-xs text-[#587266]">Customer conversations</p></Link>
            </CardContent>
          </Card>
          <Card className="border-[#cbd9ce] bg-[#063d2c] text-white shadow-sm">
            <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-lg font-display text-white"><TrendingUp className="h-5 w-5 text-[#d9bd6a]" />Marketplace pulse</CardTitle><CardDescription className="text-[#c7d8cc]">Verified event activity from the last 24 hours.</CardDescription></CardHeader>
            <CardContent>{eventsTeaser ? <div className="space-y-4"><div className="flex items-center justify-between border-b border-white/15 pb-3 text-xs text-[#c7d8cc]"><span>Total events</span><strong className="text-lg text-white">{eventsTeaser.last24h.toLocaleString()}</strong></div><div className="grid grid-cols-2 gap-3"><div className="rounded-lg bg-white/10 p-3"><p className="text-xs text-[#c7d8cc]">Product views</p><p className="mt-1 text-2xl font-display font-semibold">{eventsTeaser.productViews.toLocaleString()}</p></div><div className="rounded-lg bg-white/10 p-3"><p className="text-xs text-[#c7d8cc]">Searches</p><p className="mt-1 text-2xl font-display font-semibold">{eventsTeaser.searches.toLocaleString()}</p></div></div><Link to="/admin/behaviour" className="inline-flex items-center text-sm font-medium text-[#d9bd6a] hover:underline">Open behaviour analytics <ArrowRight className="ml-1 h-4 w-4" /></Link></div> : <p className="text-sm text-[#c7d8cc]">Marketplace event data is unavailable.</p>}</CardContent>
          </Card>
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-xl font-display flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-accent" /> Artisans by status
              </CardTitle>
              <CardDescription>Current artisan account status breakdown</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {(["pending", "approved", "rejected"] as const).map((k) => (
                <Link
                  key={k}
                  to={`/admin/artisans?status=${k}`}
                  className="flex items-center justify-between rounded-md border border-border p-3 hover:bg-muted transition-colors"
                >
                  <span className="text-sm capitalize">{k}</span>
                  <span className="font-display text-lg font-semibold">
                    {isLoading ? "—" : stats?.artisansByStatus[k] ?? 0}
                  </span>
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-xl font-display flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-accent" /> Products by status
              </CardTitle>
              <CardDescription>Draft products are excluded</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {(["pending", "approved", "rejected"] as const).map((k) => (
                <Link
                  key={k}
                  to={`/admin/products?status=${k}`}
                  className="flex items-center justify-between rounded-md border border-border p-3 hover:bg-muted transition-colors"
                >
                  <span className="text-sm capitalize">{k}</span>
                  <span className="font-display text-lg font-semibold">
                    {isLoading ? "—" : stats?.productsByStatus[k] ?? 0}
                  </span>
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle className="text-xl font-display flex items-center gap-2">
                <FileText className="h-5 w-5 text-accent" /> Product Updates Awaiting Review
              </CardTitle>
              <CardDescription>Recent artisan changes awaiting administrative approval</CardDescription>
            </div>
            <Link to="/admin/products?revisionStatus=pending" className="text-sm font-medium underline shrink-0">
              View All
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {isLoading ? (
              <Skeleton className="h-16 w-full" />
            ) : pendingRevisions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No product updates are awaiting review.</p>
            ) : (
              pendingRevisions.map((revision) => (
                <div key={revision.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{String(revision.product?.name || `Product #${revision.productId}`)}</p>
                    <p className="text-xs text-muted-foreground">
                      {artisanNames.get(revision.artisanId) || `Artisan #${revision.artisanId}`} · {new Date(revision.submittedAt).toLocaleString()}
                    </p>
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link to={`/admin/products/${revision.productId}`}>Review Changes</Link>
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <section className="admin-secondary-insights space-y-6" aria-label="Secondary operational insights">
        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle className="text-xl font-display flex items-center gap-2">
                <Activity className="h-5 w-5 text-accent" /> Behaviour signals
              </CardTitle>
              <CardDescription>
                Marketplace events used for demand badges and recommendations
              </CardDescription>
            </div>
            <Link to="/admin/behaviour" className="text-sm font-medium underline shrink-0">
              Open Behaviour
            </Link>
          </CardHeader>
          <CardContent>
            {isLoading && !eventsTeaser ? (
              <Skeleton className="h-16 w-full" />
            ) : eventsTeaser ? (
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-md border border-border p-3">
                  <p className="text-xs text-muted-foreground">Events (24h)</p>
                  <p className="text-2xl font-display font-semibold tabular-nums">
                    {eventsTeaser.last24h.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-md border border-border p-3">
                  <p className="text-xs text-muted-foreground">Product views</p>
                  <p className="text-2xl font-display font-semibold tabular-nums">
                    {eventsTeaser.productViews.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-md border border-border p-3">
                  <p className="text-xs text-muted-foreground">Searches</p>
                  <p className="text-2xl font-display font-semibold tabular-nums">
                    {eventsTeaser.searches.toLocaleString()}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Behaviour summary unavailable. Open{" "}
                <Link to="/admin/behaviour" className="underline text-primary">
                  Behaviour
                </Link>{" "}
                after deploy, or browse the marketplace to generate events.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="admin-recent-activity border-border bg-card">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle className="text-xl font-display flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-accent" /> Recent activity
              </CardTitle>
              <CardDescription>
                Customer messages, Contact Us, and recent artisan reviews
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {unreadMessages > 0 && (
                <Badge variant="destructive">{unreadMessages} unread</Badge>
              )}
              <Link to="/admin/messages" className="text-sm font-medium underline">
                All messages
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="admin-activity-filters">
              <Select value={activityOrder} onValueChange={(value) => setActivityOrder(value as typeof activityOrder)}>
                <SelectTrigger className="bg-card" data-testid="admin-activity-order" aria-label="Sort activity">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card">
                  <SelectItem value="newest">Date, newest</SelectItem>
                  <SelectItem value="oldest">Date, oldest</SelectItem>
                  <SelectItem value="az">Alphabetical, A–Z</SelectItem>
                  <SelectItem value="za">Alphabetical, Z–A</SelectItem>
                </SelectContent>
              </Select>
              <Select value={activityLetter} onValueChange={setActivityLetter}>
                <SelectTrigger className="bg-card" data-testid="admin-activity-letter" aria-label="Letter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card max-h-60">
                  <SelectItem value="all">All letters</SelectItem>
                  {LETTERS.map((letter) => (
                    <SelectItem key={letter} value={letter}>{letter}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="date"
                aria-label="Activity from"
                data-testid="admin-activity-date-from"
                value={activityFrom}
                onChange={(event) => setActivityFrom(event.target.value)}
              />
              <Input
                type="date"
                aria-label="Activity to"
                data-testid="admin-activity-date-to"
                value={activityTo}
                onChange={(event) => setActivityTo(event.target.value)}
              />
              {activityFiltersActive ? (
                <Button
                  type="button"
                  variant="ghost"
                  data-testid="admin-activity-clear"
                  onClick={() => {
                    setActivityOrder("newest");
                    setActivityLetter("all");
                    setActivityFrom("");
                    setActivityTo("");
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
            {isLoading ? (
              <Skeleton className="h-28 w-full" />
            ) : activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No recent messages or reviews yet. Contact Us and inbox items appear here when
                submitted.
              </p>
            ) : visibleActivity.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity matches these filters.</p>
            ) : (
              visibleActivity.map((item) => (
                <Link
                  key={item.id}
                  to={item.href}
                  className="flex items-start justify-between gap-3 rounded-md border border-border p-3 hover:bg-muted transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="text-xs uppercase tracking-wide text-muted-foreground">
                        {item.kind === "contact_us"
                          ? "Contact Us"
                          : item.kind === "review"
                            ? "Review"
                            : "Message"}
                      </span>
                      {item.unread && <Badge variant="secondary">New</Badge>}
                    </div>
                    <p className="text-sm font-medium truncate mt-1">{item.title}</p>
                    <p className="text-xs text-muted-foreground truncate">{item.subtitle}</p>
                  </div>
                  {item.createdAt && (
                    <span className="text-[11px] text-muted-foreground whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  )}
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="border-border bg-card">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-xl font-display flex items-center gap-2">
                  <LayoutList className="h-5 w-5 text-accent" /> Homepage curation
                </CardTitle>
                <CardDescription>Active curated item counts</CardDescription>
              </div>
              <Link to="/admin/sections" className="text-sm font-medium underline">
                Manage
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {isLoading ? (
                <Skeleton className="h-20 w-full" />
              ) : (stats?.curation?.sections?.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">No curated sections yet.</p>
              ) : (
                stats!.curation!.sections.map((s) => (
                  <Link
                    key={s.sectionKey}
                    to={`/admin/sections/${s.sectionKey}`}
                    className="flex items-center justify-between rounded-md border border-border p-3 hover:bg-muted transition-colors"
                  >
                    <div>
                      <span className="text-sm font-medium">{s.label}</span>
                      <p className="text-xs text-muted-foreground font-mono">{s.sectionKey}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={s.isActive ? "default" : "secondary"}>
                        {s.activeItemCount}
                      </Badge>
                    </div>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-xl font-display flex items-center gap-2">
                  <Gauge className="h-5 w-5 text-accent" /> Artisan scoring
                </CardTitle>
                <CardDescription>Internal ranking status</CardDescription>
              </div>
              <Link to="/admin/artisans/scores" className="text-sm font-medium underline">
                View scores
              </Link>
            </CardHeader>
            <CardContent className="space-y-3">
              {isLoading ? (
                <Skeleton className="h-16 w-full" />
              ) : (
                <>
                  <div className="flex items-center justify-between rounded-md border border-border p-3">
                    <span className="text-sm">Scored artisans</span>
                    <span className="font-display text-lg font-semibold">
                      {stats?.scoring?.scoredArtisans ?? 0}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Last calculated:{" "}
                    {stats?.scoring?.lastCalculatedAt
                      ? new Date(stats.scoring.lastCalculatedAt).toLocaleString()
                      : "Never"}
                  </p>
                </>
              )}
            </CardContent>
          </Card>
        </div>
        </section>
      </div>
    </AdminLayout>
  );
};

export default Dashboard;
