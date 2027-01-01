import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Plus, Store } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ordersService, verificationService, type ArtisanProfile, type Order, type VerificationDocument } from "@/lib/apiServices";
import { verificationDocumentTitle } from "@/lib/verificationDocumentMetadata";
import { SellerAttentionQueue, SellerEmptyState, SellerErrorState, SellerMetricCard, SellerStatusBadge } from "./SellerPrimitives";

type Props = { profile: ArtisanProfile | null; productsCount: number; onAddProduct: () => void };

const SellerDashboardOverview = ({ profile, productsCount, onAddProduct }: Props) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [documents, setDocuments] = useState<VerificationDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [documentsUnavailable, setDocumentsUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = () => { setLoading(true); setError(null); ordersService.list({ page: 1, pageSize: 5, view: "all" }).then((res) => setOrders(res.data ?? [])).catch((err: unknown) => setError(err instanceof Error ? err.message : "Orders are unavailable right now.")).finally(() => setLoading(false)); };
  useEffect(load, []);
  useEffect(() => {
    setDocumentsLoading(true);
    setDocumentsUnavailable(false);
    verificationService.listMine().then(setDocuments).catch(() => { setDocumentsUnavailable(true); setDocuments([]); }).finally(() => setDocumentsLoading(false));
  }, []);
  const activeOrders = useMemo(() => orders.filter((order) => !["delivered", "completed", "cancelled", "rejected"].includes(order.status)).length, [orders]);
  const attention = useMemo(() => orders.flatMap((order) => {
    const items: Array<{ label: string; detail: string; href: string; tone?: "attention" | "waiting" }> = [];
    if (order.readiness && ["awaiting_response", "overdue", "changes_requested"].includes(order.readiness.workflowStatus)) items.push({ label: order.readiness.workflowStatus === "changes_requested" ? "Update readiness" : "Review a new order", detail: `${order.productName} · ${order.readiness.workflowStatus.replace(/_/g, " ")}`, href: `/artisan/dashboard?tab=orders&orderView=new&readinessOrderId=${order.id}`, tone: "attention" });
    else if (order.production?.awaitingInitialPayout) items.push({ label: "Awaiting verified funding", detail: order.productName, href: `/artisan/dashboard?tab=orders&orderView=pending`, tone: "waiting" });
    return items;
  }), [orders]);
  const rejectedDocuments = documents.filter((document) => document.status === "rejected").map((document) => ({
    label: "Replace rejected document",
    detail: `${verificationDocumentTitle(document)}${document.adminNotes ? ` · ${document.adminNotes}` : ""}`,
    href: "/artisan/dashboard?tab=verification",
    tone: "attention" as const,
  }));
  const attentionItems = [...rejectedDocuments, ...attention];
  const greeting = profile?.businessName || "your storefront";
  return <div className="seller-overview" data-testid="seller-overview">
    <section className="seller-welcome"><div><p className="seller-eyebrow">Good to see you</p><h1>Welcome to {greeting}</h1><p className="seller-muted">Your shop, customers and fulfilment work in one place.</p></div><div className="seller-welcome-actions"><Button variant="outline" asChild><Link to={profile?.id ? `/marketplace/provider/${profile.id}` : "/marketplace/artisans"}><Store className="mr-2 h-4 w-4" />View storefront</Link></Button><Button onClick={onAddProduct}><Plus className="mr-2 h-4 w-4" />Add product</Button></div></section>
    <section className="seller-metrics" aria-label="Business overview"><SellerMetricCard label="Active orders" value={loading ? "…" : activeOrders} hint="Open work in your queue" href="/artisan/dashboard?tab=orders&orderView=pending" /><SellerMetricCard label="Published products" value={loading ? "…" : productsCount} hint="Your catalogue" href="/artisan/dashboard?tab=products" /><SellerMetricCard label="Completed orders" value={profile?.totalOrders != null ? Math.max(0, Number(profile.totalOrders) - activeOrders) : null} hint="From your profile totals" unavailable={profile?.totalOrders == null} href="/artisan/dashboard?tab=orders&orderView=completed" /><SellerMetricCard label="Profile views" value={profile?.profileViews} hint="Tracked marketplace views" unavailable={profile?.profileViews == null} href="/artisan/dashboard?tab=performance" /></section>
    {error ? <SellerErrorState message={error} onRetry={load} /> : <SellerAttentionQueue items={attentionItems} loading={documentsLoading} unavailable={documentsUnavailable} />}
    <section className="seller-dashboard-grid"><Card className="seller-panel seller-orders-panel"><div className="seller-panel-heading"><div><p className="seller-eyebrow">Latest work</p><h2 className="seller-section-title">Recent orders</h2></div><Link className="seller-inline-link" to="/artisan/dashboard?tab=orders&orderView=all">View all <ArrowRight className="h-4 w-4" /></Link></div>{loading ? <div className="seller-quiet-row" role="status">Loading recent orders…</div> : orders.length === 0 ? <SellerEmptyState title="No orders yet" description="Customer orders for your products will appear here." /> : <div className="seller-order-list">{orders.map((order) => <Link key={order.id} to={`/artisan/dashboard?tab=orders&orderView=all`} className="seller-order-row"><span className="seller-order-thumb"><img src={order.productImage} alt="" /></span><span className="min-w-0 flex-1"><strong className="block truncate">{order.productName}</strong><small>#{order.orderNumber || order.id} · {new Date(order.createdAt).toLocaleDateString()}</small></span><span className="seller-order-amount">{order.currency} {order.price.toLocaleString()}</span><SellerStatusBadge status={order.status} /></Link>)}</div>}</Card><Card className="seller-panel seller-readiness-panel"><div className="seller-panel-heading"><div><p className="seller-eyebrow">Business readiness</p><h2 className="seller-section-title">Keep your shop ready</h2></div></div><div className="seller-readiness-list"><Link to="/artisan/dashboard?tab=profile" className="seller-readiness-row"><span><strong>Business profile</strong><small>Keep your storefront identity current</small></span><ArrowRight className="h-4 w-4" /></Link><Link to="/artisan/dashboard?tab=verification" className="seller-readiness-row"><span><strong>Document verification</strong><small>Review your submission status</small></span><ArrowRight className="h-4 w-4" /></Link><Link to="/artisan/dashboard?tab=products" className="seller-readiness-row"><span><strong>Product publication</strong><small>{productsCount ? `${productsCount} product${productsCount === 1 ? "" : "s"} in your catalogue` : "Add your first product"}</small></span><ArrowRight className="h-4 w-4" /></Link></div></Card></section>
  </div>;
};

export default SellerDashboardOverview;
