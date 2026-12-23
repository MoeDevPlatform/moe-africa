import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { adminOrdersService, ordersService } from "@/lib/apiServices";
import { ReadableData } from "@/components/admin/ReadableData";
import { FinanceCaseDetails } from "@/components/admin/FinanceCaseDetails";

const readable = (value: unknown) => value == null || value === "" ? "Not available" : String(value).replace(/_/g, " ");

const OrderDetails = () => {
  const redesignEnabled = useAdminRedesign();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const orderId = Number(id);
  const [order, setOrder] = useState<any>(null);
  const [readiness, setReadiness] = useState<any>(null);
  const [payout, setPayout] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!Number.isInteger(orderId) || orderId <= 0) { setError("Invalid order reference"); setLoading(false); return; }
    Promise.all([
      adminOrdersService.get(orderId),
      ordersService.getReadiness(String(orderId)).catch(() => null),
      ordersService.getArtisanPayout(String(orderId)).catch(() => null),
    ]).then(([row, readinessBundle, payoutBundle]) => {
      setOrder(row);
      setReadiness(readinessBundle);
      setPayout(payoutBundle);
    }).catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load order details"))
      .finally(() => setLoading(false));
  }, [orderId]);

  if (loading) return <AdminLayout><Skeleton className="h-96 w-full" /></AdminLayout>;
  if (error || !order) return <AdminLayout><Card><CardContent className="p-8 text-center text-destructive">{error ?? "Order not found"}</CardContent></Card></AdminLayout>;

  const assessments = Array.isArray(readiness?.assessments) ? readiness.assessments : [];
  const timeline = assessments.flatMap((assessment: any) => [
    { date: assessment.createdAt, label: `Readiness v${assessment.version}`, detail: `${readable(assessment.type)} · ${readable(assessment.status)}` },
    ...(assessment.reviews ?? []).map((review: any) => ({ date: review.createdAt, label: `Readiness ${readable(review.decision)}`, detail: review.reason || `Reviewed by #${review.reviewerId}` })),
  ]).filter((event: any) => event.date).sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

  return <AdminLayout>
    <div className={redesignEnabled ? "admin-page-redesign admin-order-details-redesign space-y-6" : "space-y-6"} data-testid="admin-order-details">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="text-sm text-muted-foreground">Order details</p><h1 className="text-3xl font-display font-bold">{order.testReference || order.orderNumber}</h1><p className="mt-1 text-muted-foreground">{order.productName} · created {new Date(order.createdAt).toLocaleString()}</p></div>
        <Button variant="outline" asChild><Link to="/admin/orders">Back to orders</Link></Button>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Fulfilment</p><Badge className="mt-2 capitalize">{readable(order.status)}</Badge></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Customer payment</p><Badge className="mt-2 capitalize" variant="outline">{readable(order.paymentStatus)}</Badge></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Amount</p><p className="mt-2 text-xl font-semibold">{order.currency || "NGN"} {Number(order.price ?? 0).toLocaleString()}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Next action</p><p className="mt-2 font-medium">{payout?.startWork?.eligible ? "Start work" : readable(readiness?.readiness?.workflowStatus ?? "Review current stage")}</p></CardContent></Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card><CardHeader><CardTitle>Overview</CardTitle></CardHeader><CardContent className="grid gap-3 text-sm sm:grid-cols-2"><div><p className="text-muted-foreground">Product</p><p className="font-medium">{order.productName}</p></div><div><p className="text-muted-foreground">Quantity</p><p className="font-medium">{order.quantity ?? "Not available"}</p></div><div><p className="text-muted-foreground">Customer</p><p className="font-medium">{order.customerName}</p></div><div><p className="text-muted-foreground">Artisan</p><p className="font-medium">{order.providerName}</p></div><div className="sm:col-span-2"><p className="text-muted-foreground">Customer requirements</p><div className="mt-2 rounded bg-muted p-3"><ReadableData value={readiness?.customerRequirements?.customisationData} empty="No additional customer requirements" /></div></div></CardContent></Card>

        <Card><CardHeader><CardTitle>Finance</CardTitle></CardHeader><CardContent className="space-y-3 text-sm"><div className="grid gap-2 sm:grid-cols-2"><p>Funding required: <strong>{payout?.payout?.fundingRequired ? "Yes" : "No"}</strong></p><p>Funding status: <strong className="capitalize">{readable(payout?.payout?.status)}</strong></p><p>Requested: <strong>{payout?.payout?.requestedAmount == null ? "Not available" : `${payout.payout.currency} ${Number(payout.payout.requestedAmount).toLocaleString()}`}</strong></p><p>Approved: <strong>{payout?.payout?.approvedAmount == null ? "Not approved" : `${payout.payout.currency} ${Number(payout.payout.approvedAmount).toLocaleString()}`}</strong></p></div><p className="text-muted-foreground">Finance actions are available from the authorised Finance queue. This page is a read-only summary.</p><Button variant="outline" asChild><Link to="/admin/orders?finance=overview">Open Finance Overview</Link></Button></CardContent></Card>

        <Card><CardHeader><CardTitle>Readiness history</CardTitle></CardHeader><CardContent className="space-y-3">{assessments.length === 0 ? <p className="text-sm text-muted-foreground">No readiness assessments recorded.</p> : assessments.map((assessment: any) => <div key={assessment.id} className="rounded border p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><strong>Version {assessment.version}</strong><Badge variant="outline" className="capitalize">{readable(assessment.status)}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{readable(assessment.type)} · submitted {assessment.createdAt ? new Date(assessment.createdAt).toLocaleString() : "date unavailable"}</p><div className="mt-2"><ReadableData value={assessment.payload} /></div>{assessment.cannotFulfil ? <p className="mt-2 text-destructive">Cannot fulfil: {assessment.cannotFulfilReason}</p> : null}</div>)}</CardContent></Card>

        <Card><CardHeader><CardTitle>Activity history</CardTitle></CardHeader><CardContent>{timeline.length === 0 ? <p className="text-sm text-muted-foreground">No timeline events available.</p> : <ol className="space-y-3">{timeline.map((event: any, index: number) => <li key={`${event.date}-${index}`} className="border-l-2 border-primary/30 pl-3"><p className="font-medium">{event.label}</p><p className="text-xs text-muted-foreground">{new Date(event.date).toLocaleString()} · {event.detail}</p></li>)}</ol>}</CardContent></Card>
      </div>
      {searchParams.get("financeCase") === "1" ? <FinanceCaseDetails orderId={orderId} /> : null}
    </div>
  </AdminLayout>;
};

export default OrderDetails;
