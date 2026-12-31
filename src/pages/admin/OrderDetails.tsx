import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { adminOrdersService, ordersService, ORDER_STATUS_TRANSITIONS, type AdminOrderStatus, type AdminPaymentStatus } from "@/lib/apiServices";
import { ReadableData } from "@/components/admin/ReadableData";
import { FinanceCaseDetails } from "@/components/admin/FinanceCaseDetails";
import { toast } from "sonner";
import { Copy, Loader2 } from "lucide-react";

const readable = (value: unknown) => value == null || value === "" ? "Not available" : String(value).replace(/_/g, " ");

const PAYMENT_STATUSES: AdminPaymentStatus[] = ["unpaid", "paid", "refunded", "failed"];
const INTERNAL_KEYS = /(^|display|customer|artisan|product|order)?(id|ids|version|schema|template|definition|config|metadata|relation)(s)?$/i;
const FIELD_LABELS: Record<string, string> = {
  material: "Material",
  materials: "Materials",
  colour: "Fabric colour",
  color: "Fabric colour",
  size: "Selected size",
  productType: "Product type",
  intendedFor: "Intended for",
  gender: "Intended for",
  unit: "Measurement unit",
  instructions: "Customer instructions",
  notes: "Customer notes",
};
const labelFor = (key: string) => FIELD_LABELS[key] ?? key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ").replace(/^./, (c) => c.toUpperCase());

const CustomerSpecifications = ({ value }: { value: unknown }) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return <p className="text-sm text-muted-foreground">No additional customer requirements</p>;
  }
  const source = value as Record<string, unknown>;
  const entries = Object.entries(source).filter(([key, item]) => !INTERNAL_KEYS.test(key) && item != null && item !== "" && key !== "measurements" && key !== "bodyMeasurements");
  const measurements = (source.measurements ?? source.bodyMeasurements) as Record<string, unknown> | undefined;
  const instructions = source.instructions ?? source.notes;
  if (entries.length === 0 && (!measurements || typeof measurements !== "object")) {
    return <p className="text-sm text-muted-foreground">No additional customer requirements</p>;
  }
  return <div className="space-y-4 text-sm" data-testid="customer-specifications">
    {entries.length > 0 ? <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">{entries.map(([key, item]) => <div key={key} className="min-w-0"><dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{labelFor(key)}</dt><dd className="mt-1 break-words font-medium">{typeof item === "object" ? "Additional details available" : String(item)}</dd></div>)}</dl> : null}
    {measurements && typeof measurements === "object" && !Array.isArray(measurements) ? <div><h4 className="mb-2 font-medium">Body measurements</h4><div className="overflow-x-auto rounded-md border"><table className="w-full text-left text-sm"><thead className="bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-3 py-2">Measurement</th><th className="px-3 py-2">Value</th></tr></thead><tbody className="divide-y">{Object.entries(measurements).filter(([key]) => !INTERNAL_KEYS.test(key)).map(([key, item]) => <tr key={key}><td className="px-3 py-2">{labelFor(key)}</td><td className="px-3 py-2 font-medium">{typeof item === "object" ? "Not available" : String(item)}{source.unit ? ` ${String(source.unit)}` : ""}</td></tr>)}</tbody></table></div></div> : null}
    {instructions ? <div className="rounded-md bg-muted/50 p-3"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Customer instructions</p><p className="mt-1 whitespace-pre-wrap break-words">{String(instructions)}</p></div> : null}
  </div>;
};

const StatusDialog = ({ open, onOpenChange, orderReference, currentStatus, mode, busy, onConfirm }: { open: boolean; onOpenChange: (open: boolean) => void; orderReference: string; currentStatus: string; mode: "fulfilment" | "payment"; busy: boolean; onConfirm: (status: string) => Promise<void> }) => {
  const [selected, setSelected] = useState(currentStatus);
  useEffect(() => { if (open) setSelected(currentStatus); }, [open, currentStatus]);
  const options = mode === "fulfilment" ? Array.from(new Set([currentStatus, ...(ORDER_STATUS_TRANSITIONS[currentStatus] ?? [])])) : PAYMENT_STATUSES;
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-md" data-testid={`order-${mode}-status-dialog`}><DialogHeader><DialogTitle>Update {mode === "fulfilment" ? "fulfilment" : "payment"} status</DialogTitle><DialogDescription>Choose the permitted status for {orderReference}. The change is only submitted after confirmation.</DialogDescription></DialogHeader><div className="space-y-4"><div className="rounded-md bg-muted/50 p-3 text-sm"><p><span className="text-muted-foreground">Order:</span> <strong>{orderReference}</strong></p><p className="mt-1"><span className="text-muted-foreground">Current status:</span> <strong className="capitalize">{readable(currentStatus)}</strong></p></div><label className="grid gap-2 text-sm font-medium" htmlFor="order-status-choice">New {mode} status<select id="order-status-choice" className="h-10 rounded-md border bg-background px-3 font-normal" value={selected} onChange={(event) => setSelected(event.target.value)}>{options.map((option) => <option key={option} value={option}>{readable(option)}</option>)}</select></label><p className="text-xs text-muted-foreground">Only transitions accepted by the existing backend policy will succeed.</p></div><DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button><Button type="button" onClick={() => onConfirm(selected)} disabled={busy || selected === currentStatus}>{busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Saving…</> : "Confirm update"}</Button></DialogFooter></DialogContent></Dialog>;
};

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
  const [statusDialog, setStatusDialog] = useState<"fulfilment" | "payment" | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);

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

  const fulfilmentStatus = String(order.status ?? "pending");
  const paymentStatus = String(order.paymentStatus ?? "unpaid");
  const terminal = ["delivered", "completed", "cancelled", "rejected"].includes(fulfilmentStatus);
  const workflowStatus = String(readiness?.readiness?.workflowStatus ?? "");
  const nextAction = terminal
    ? "Review the completed order"
    : payout?.startWork?.eligible
      ? "Start work"
      : ({ submitted: "Awaiting readiness review", approved: "Awaiting funding confirmation", changes_requested: "Review requested readiness changes", rejected: "Review readiness rejection", pending: "Review current order stage" } as Record<string, string>)[workflowStatus] ?? "Review current order stage";
  const submitStatus = async (status: string) => {
    setStatusBusy(true);
    try {
      const body = statusDialog === "payment" ? { paymentStatus: status as AdminPaymentStatus } : { status: status as AdminOrderStatus };
      await adminOrdersService.update(orderId, body);
      setOrder((current: any) => ({ ...current, ...body }));
      toast.success(`${statusDialog === "payment" ? "Payment" : "Fulfilment"} status updated`);
      setStatusDialog(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Unable to update order status");
    } finally {
      setStatusBusy(false);
    }
  };

  const reference = order.orderNumber || `Order ${orderId}`;
  const backHref = searchParams.get("from") === "test-orders"
    ? "/admin/test-orders"
    : searchParams.get("financeCase") || searchParams.get("finance")
      ? "/admin/orders?finance=overview"
      : "/admin/orders";
  const backLabel = backHref === "/admin/test-orders" ? "Back to test orders" : backHref.includes("finance") ? "Back to Finance" : "Back to orders";
  return <AdminLayout>
    <div className={redesignEnabled ? "admin-page-redesign admin-order-details-redesign space-y-6" : "space-y-6"} data-testid="admin-order-details">
      <nav className="text-sm text-muted-foreground" aria-label="Breadcrumb"><Link className="hover:text-primary" to="/admin/dashboard">Admin</Link><span className="mx-2">/</span><Link className="hover:text-primary" to="/admin/orders">Orders</Link><span className="mx-2">/</span><span className="text-foreground">{reference}</span></nav>
      <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm text-muted-foreground">Order details</p><h1 className="text-3xl font-display font-bold">{reference}</h1><p className="mt-1 text-muted-foreground">{order.productName} · {new Date(order.createdAt).toLocaleString()}</p><div className="mt-3 flex flex-wrap gap-2"><Badge className="capitalize">{readable(order.status)}</Badge><Badge variant="outline" className="capitalize">{readable(order.paymentStatus)}</Badge>{order.isTestOrder ? <Badge className="bg-amber-500 text-black">SIMULATED ORDER</Badge> : null}</div><div className="mt-2 space-y-0.5 text-xs text-muted-foreground"><p>System reference: #{order.id}</p>{order.testReference && order.testReference !== reference ? <p>Simulation reference: {order.testReference}</p> : null}</div></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => { void navigator.clipboard?.writeText(String(order.orderNumber || order.id)); toast.success("Order reference copied"); }}><Copy className="mr-2 h-4 w-4" />Copy reference</Button><Button variant="outline" asChild><Link to={backHref}>← {backLabel}</Link></Button></div></header>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">Fulfilment</p><Badge className="mt-2 capitalize">{readable(order.status)}</Badge></CardContent></Card><Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">Customer payment</p><Badge className="mt-2 capitalize" variant="outline">{readable(order.paymentStatus)}</Badge></CardContent></Card><Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">Order amount</p><p className="mt-2 text-xl font-semibold">{order.currency || "NGN"} {Number(order.price ?? 0).toLocaleString()}</p></CardContent></Card><Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">Next action</p><p className="mt-2 font-medium">{nextAction}</p></CardContent></Card></div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(18rem,.9fr)]"><main className="space-y-6">
        <Card><CardHeader><CardTitle>Products and customer specifications</CardTitle></CardHeader><CardContent className="space-y-5"><div className="flex items-start gap-4 rounded-lg border p-3"><div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-xs font-semibold text-muted-foreground">MOE{order.productImage ? <img src={order.productImage} alt="" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : null}</div><div className="min-w-0"><p className="font-semibold">{order.productName}</p><p className="text-sm text-muted-foreground">Quantity: {order.quantity ?? "Not available"}</p></div></div><div><h3 className="mb-2 text-sm font-semibold">Customer specifications</h3><div className="rounded-lg bg-muted/40 p-4"><CustomerSpecifications value={readiness?.customerRequirements?.customisationData} /></div></div></CardContent></Card>
        <Card><CardHeader><CardTitle>Readiness and review history</CardTitle></CardHeader><CardContent className="space-y-3">{assessments.length === 0 ? <p className="text-sm text-muted-foreground">No readiness assessments recorded.</p> : assessments.map((assessment: any) => <details key={assessment.id} className="rounded-lg border p-3 text-sm" open={assessment === assessments[0]}><summary className="cursor-pointer list-none"><div className="flex flex-wrap items-center justify-between gap-2"><strong>Assessment version {assessment.version}</strong><Badge variant="outline" className="capitalize">{readable(assessment.status)}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{readable(assessment.type)} · submitted {assessment.createdAt ? new Date(assessment.createdAt).toLocaleString() : "date unavailable"}</p></summary><div className="mt-3"><ReadableData value={assessment.payload} /></div>{assessment.reviews?.length ? <div className="mt-3 space-y-2">{assessment.reviews.map((review: any) => <div key={review.id ?? review.createdAt} className="rounded-md bg-muted/50 p-3"><p className="font-medium">{readable(review.decision)}</p><p className="text-xs text-muted-foreground">{review.createdAt ? new Date(review.createdAt).toLocaleString() : "Date unavailable"}{review.reviewerId ? ` · Reviewer #${review.reviewerId}` : ""}</p>{review.reason ? <p className="mt-1">{review.reason}</p> : null}</div>)}</div> : null}{assessment.cannotFulfil ? <p className="mt-2 text-destructive">Cannot fulfil: {assessment.cannotFulfilReason}</p> : null}</details>)}</CardContent></Card>
        <Card><CardHeader><CardTitle>Activity timeline</CardTitle></CardHeader><CardContent>{timeline.length === 0 ? <p className="text-sm text-muted-foreground">No timeline events available.</p> : <ol className="space-y-4">{timeline.map((event: any, index: number) => <li key={`${event.date}-${index}`} className="relative border-l-2 border-primary/30 pl-4"><p className="font-medium">{event.label}</p><p className="text-xs text-muted-foreground">{new Date(event.date).toLocaleString()} · {event.detail}</p></li>)}</ol>}</CardContent></Card>
      </main><aside className="space-y-6 xl:sticky xl:top-6">
        <Card><CardHeader><CardTitle>Order summary</CardTitle></CardHeader><CardContent className="space-y-3 text-sm"><div><p className="text-muted-foreground">Customer</p><p className="font-medium">{order.customerName || "Not available"}</p>{order.customerEmail ? <p className="break-words text-xs text-muted-foreground">{order.customerEmail}</p> : null}</div><div><p className="text-muted-foreground">Artisan / business</p><p className="font-medium">{order.providerName || "Not available"}</p></div><div><p className="text-muted-foreground">Delivery</p><p className="font-medium">{order.deliveryAddress ? <ReadableData value={order.deliveryAddress} /> : "Not available"}</p></div></CardContent></Card>
        <Card><CardHeader><CardTitle>Manage status</CardTitle></CardHeader><CardContent className="space-y-2"><Button className="w-full" onClick={() => setStatusDialog("fulfilment")}>Update fulfilment status</Button><Button className="w-full" variant="outline" onClick={() => setStatusDialog("payment")}>Update payment status</Button><p className="pt-1 text-xs text-muted-foreground">Permissions and valid transitions remain enforced by the backend.</p></CardContent></Card>
        <Card><CardHeader><CardTitle>Finance summary</CardTitle></CardHeader><CardContent className="space-y-3 text-sm"><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1"><p>Funding required: <strong>{payout?.payout?.fundingRequired ? "Yes" : "No"}</strong></p><p>Funding status: <strong className="capitalize">{readable(payout?.payout?.status)}</strong></p><p>Requested: <strong>{payout?.payout?.requestedAmount == null ? "Not available" : `${payout.payout.currency} ${Number(payout.payout.requestedAmount).toLocaleString()}`}</strong></p><p>Approved: <strong>{payout?.payout?.approvedAmount == null ? "Not approved" : `${payout.payout.currency} ${Number(payout.payout.approvedAmount).toLocaleString()}`}</strong></p></div><Button variant="outline" asChild><Link to="/admin/orders?finance=overview">Open Finance Overview</Link></Button></CardContent></Card>
      </aside></div>
      {searchParams.get("financeCase") === "1" ? <FinanceCaseDetails orderId={orderId} /> : null}
      <StatusDialog open={statusDialog !== null} onOpenChange={(open) => !open && setStatusDialog(null)} orderReference={reference} currentStatus={statusDialog === "payment" ? paymentStatus : fulfilmentStatus} mode={statusDialog ?? "fulfilment"} busy={statusBusy} onConfirm={submitStatus} />
    </div>
  </AdminLayout>;
};

export default OrderDetails;
