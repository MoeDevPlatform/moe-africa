import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { testOrdersService, type TestOrderOptionProduct, type TestOrderOptionUser, type TestOrderSummary } from "@/lib/apiServices";
import { ExternalLink, FlaskConical, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import AdminListPagination from "@/components/admin/AdminListPagination";

const status = (value: string | null | undefined) => value?.replace(/_/g, " ") || "not started";

const TestOrders = () => {
  const redesignEnabled = useAdminRedesign();
  const [orders, setOrders] = useState<TestOrderSummary[]>([]);
  const [customers, setCustomers] = useState<TestOrderOptionUser[]>([]);
  const [artisans, setArtisans] = useState<TestOrderOptionUser[]>([]);
  const [products, setProducts] = useState<TestOrderOptionProduct[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [artisanId, setArtisanId] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [busy, setBusy] = useState(false);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const load = useCallback(async () => {
    try {
      await testOrdersService.config();
      setAllowed(true);
      const [opts, rows] = await Promise.all([testOrdersService.options(), testOrdersService.list()]);
      setCustomers(opts.customers);
      setArtisans(opts.artisans);
      setProducts(opts.products);
      setOrders(rows);
    } catch (error) {
      setAllowed(false);
      toast.error(error instanceof Error ? error.message : "Test order simulator unavailable");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const eligibleProducts = useMemo(
    () => products.filter((product) => !artisanId || product.providerId === Number(artisanId)),
    [products, artisanId],
  );
  const productImages = useMemo(() => new Map(products.map((product) => [product.id, product.images?.[0] || product.imageUrl || ""])), [products]);
  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return orders;
    return orders.filter((order) => [order.testReference, order.productName, order.customerName, order.artisanName, order.currentStatus].some((value) => String(value ?? "").toLowerCase().includes(query)));
  }, [orders, search]);
  const visibleOrders = useMemo(() => filteredOrders.slice((page - 1) * pageSize, page * pageSize), [filteredOrders, page, pageSize]);
  useEffect(() => { setPage(1); }, [search]);

  const mutate = async (task: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try { await task(); toast.success(message); await load(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Action failed"); }
    finally { setBusy(false); }
  };

  const creationFields = <div className="grid gap-4 md:grid-cols-2">
    <div><Label>Test customer</Label><Select value={customerId} onValueChange={setCustomerId}><SelectTrigger data-testid="test-customer"><SelectValue placeholder="Select customer" /></SelectTrigger><SelectContent>{customers.map((user) => <SelectItem key={user.id} value={String(user.id)}>{user.name} · {user.email}</SelectItem>)}</SelectContent></Select></div>
    <div><Label>Test artisan</Label><Select value={artisanId} onValueChange={(value) => { setArtisanId(value); setProductId(""); }}><SelectTrigger data-testid="test-artisan"><SelectValue placeholder="Select artisan" /></SelectTrigger><SelectContent>{artisans.map((user) => <SelectItem key={user.id} value={String(user.id)}>{user.artisanProfile?.brandName || user.artisanProfile?.businessName || user.name}</SelectItem>)}</SelectContent></Select></div>
    <div><Label>Eligible product</Label><Select value={productId} onValueChange={setProductId}><SelectTrigger data-testid="test-product"><SelectValue placeholder="Select product" /></SelectTrigger><SelectContent>{eligibleProducts.map((product) => <SelectItem key={product.id} value={String(product.id)}>{product.name} · {product.currency} {product.price?.toLocaleString()}</SelectItem>)}</SelectContent></Select></div>
    <div><Label>Quantity</Label><Input value={quantity} onChange={(event) => setQuantity(event.target.value)} type="number" min={1} max={20} /></div>
  </div>;
  const createAction = async () => {
    setBusy(true);
    try {
      await testOrdersService.create({ customerId: Number(customerId), artisanId: Number(artisanId), productId: Number(productId), quantity: Number(quantity) });
      toast.success("Test order and simulated customer settlement created");
      await load();
      setCreateOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to create test order");
    } finally {
      setBusy(false);
    }
  };

  const simulatorControls = (order: TestOrderSummary) => {
    const recorded = order.transfers.find((transfer) => transfer.status === "recorded");
    return <div className="mt-3 rounded-lg border bg-muted/20 p-3" aria-label={`Simulator controls for ${order.testReference}`}><div className="mb-2 flex items-center justify-between gap-2"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Manage simulation · {order.testReference}</p><Badge variant="outline">Simulator only</Badge></div><div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" asChild><Link to={`/marketplace/orders/${order.id}`}>Customer order <ExternalLink className="ml-1 h-3 w-3" /></Link></Button>
      <Button variant="outline" size="sm" asChild><Link to="/artisan/dashboard?tab=orders&orderView=all">Artisan orders <ExternalLink className="ml-1 h-3 w-3" /></Link></Button>
      <Button variant="outline" size="sm" asChild><Link to="/admin/orders">Admin orders <ExternalLink className="ml-1 h-3 w-3" /></Link></Button>
      <Button size="sm" disabled={busy || order.initialPayoutStatus !== "amount_approved"} onClick={() => mutate(() => testOrdersService.recordPayout(order.id), "Simulated payout recorded")}>Record simulated payout</Button>
      <Button size="sm" disabled={busy || !recorded} onClick={() => recorded && mutate(() => testOrdersService.verifyPayout(order.id, recorded.id), "Simulated payout independently verified")}>Verify recorded payout</Button>
      <Select onValueChange={(scenario) => mutate(() => testOrdersService.setTimeScenario(order.id, scenario), "Test-time scenario applied")}><SelectTrigger className="w-[240px]"><SelectValue placeholder="Apply test-time scenario" /></SelectTrigger><SelectContent><SelectItem value="readiness_24h_due">24h readiness deadline due</SelectItem><SelectItem value="production_overdue">Production overdue</SelectItem><SelectItem value="delivery_review_72h_due">72h delivery review due</SelectItem></SelectContent></Select>
      <Button variant="ghost" size="icon" disabled={busy} aria-label="Clean up test order" onClick={() => mutate(() => testOrdersService.cleanup(order.id), "Test order cleaned up")}><Trash2 className="h-4 w-4 text-destructive" /></Button></div></div>;
  };

  if (allowed === false) {
    return <AdminLayout><Card><CardHeader><CardTitle>Test Orders unavailable</CardTitle></CardHeader><CardContent>This environment or admin account is not authorised.</CardContent></Card></AdminLayout>;
  }

  return (
    <AdminLayout>
      <div className={redesignEnabled ? "admin-page-redesign admin-test-orders-redesign space-y-6" : "space-y-6"} data-testid="test-orders-panel">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><div className="flex items-center gap-2"><FlaskConical className="h-6 w-6 text-amber-600" /><h1 className="text-3xl font-display font-bold">Test Orders</h1></div><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Manage clearly labelled simulator records separately from genuine marketplace transactions.</p></div>{redesignEnabled ? <Button onClick={() => setCreateOpen(true)} disabled={busy || customers.length === 0 || artisans.length === 0 || products.length === 0} data-testid="open-create-test-order">Create test order</Button> : null}</div>

        {redesignEnabled ? <div className="grid gap-3 sm:grid-cols-3"><Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">Simulation environment</p><p className="mt-1 font-semibold">Isolated and labelled</p></CardContent></Card><Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">Test orders</p><p className="mt-1 text-2xl font-semibold">{orders.length}</p></CardContent></Card><Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">Payments</p><p className="mt-1 font-semibold">Simulated only</p></CardContent></Card></div> : null}

        {!redesignEnabled ? <Card className="border-amber-400/60 bg-amber-50/60 dark:bg-amber-950/20">
          <CardHeader><CardTitle className="text-lg">Create TEST ORDER</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-4">
            <div><Label>Test customer</Label><Select value={customerId} onValueChange={setCustomerId}><SelectTrigger data-testid="test-customer"><SelectValue placeholder="Select customer" /></SelectTrigger><SelectContent>{customers.map((user) => <SelectItem key={user.id} value={String(user.id)}>{user.name} · {user.email}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Test artisan</Label><Select value={artisanId} onValueChange={(value) => { setArtisanId(value); setProductId(""); }}><SelectTrigger data-testid="test-artisan"><SelectValue placeholder="Select artisan" /></SelectTrigger><SelectContent>{artisans.map((user) => <SelectItem key={user.id} value={String(user.id)}>{user.artisanProfile?.brandName || user.artisanProfile?.businessName || user.name}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Eligible product</Label><Select value={productId} onValueChange={setProductId}><SelectTrigger data-testid="test-product"><SelectValue placeholder="Select product" /></SelectTrigger><SelectContent>{eligibleProducts.map((product) => <SelectItem key={product.id} value={String(product.id)}>{product.name} · {product.currency} {product.price?.toLocaleString()}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>Quantity</Label><Input value={quantity} onChange={(event) => setQuantity(event.target.value)} type="number" min={1} max={20} /></div>
            <div className="md:col-span-4"><Button disabled={busy || !customerId || !artisanId || !productId} data-testid="create-test-order" onClick={() => mutate(() => testOrdersService.create({ customerId: Number(customerId), artisanId: Number(artisanId), productId: Number(productId), quantity: Number(quantity) }), "Test order and simulated customer settlement created")}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Simulate Successful Customer Payment</Button></div>
            {(customers.length === 0 || artisans.length === 0 || products.length === 0) && <p className="md:col-span-4 text-sm text-amber-800 dark:text-amber-200">No complete fixtures are available. Mark dedicated local/staging users with <code>isTestUser=true</code>, approve the test artisan, and add an approved product owned by that artisan.</p>}
          </CardContent>
        </Card> : null}

        {redesignEnabled ? <div className="flex flex-col gap-3 sm:flex-row sm:items-center"><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search test reference, product, customer or artisan" aria-label="Search test orders" data-testid="test-order-search" /><Badge variant="outline">{filteredOrders.length} matching records</Badge></div> : null}

        {redesignEnabled ? <div className="admin-test-orders-table hidden overflow-x-auto rounded-xl border bg-card lg:block"><table className="w-full text-left text-sm"><thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Product</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Artisan</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Action</th></tr></thead><tbody className="divide-y">{visibleOrders.map((order) => <tr key={order.id} data-testid={`test-order-row-${order.id}`}><td className="px-4 py-4"><span className="font-semibold">{order.testReference}</span><Badge className="ml-2 bg-amber-500 text-black">TEST</Badge><p className="mt-1 text-xs text-muted-foreground">{new Date(order.createdAt).toLocaleDateString()}</p></td><td className="px-4 py-4"><div className="flex items-center gap-3"><div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-[10px] font-semibold text-muted-foreground">MOE{productImages.get(order.productId) ? <img src={productImages.get(order.productId)} alt="" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : null}</div><span className="font-medium">{order.productName}</span></div></td><td className="px-4 py-4">{order.customerName || `Customer #${order.customerId}`}</td><td className="px-4 py-4">{order.artisanName || `Artisan #${order.artisanId}`}</td><td className="px-4 py-4 whitespace-nowrap font-semibold">{order.currency} {order.price.toLocaleString()}</td><td className="px-4 py-4"><div className="flex flex-wrap gap-1.5"><Badge variant="outline">Payment: {status(order.simulatedPaymentStatus)}</Badge><Badge>Fulfilment: {status(order.currentStatus)}</Badge></div></td><td className="px-4 py-4 text-right"><Button variant="outline" size="sm" asChild><Link to={`/admin/orders/${order.id}`}>View order</Link></Button></td></tr>)}{visibleOrders.length === 0 ? <tr><td colSpan={7} className="p-8 text-center text-sm text-muted-foreground">No simulated orders match this search.</td></tr> : null}</tbody></table>{visibleOrders.map((order) => <div key={`controls-${order.id}`} className="border-t px-4 py-3">{simulatorControls(order)}</div>)}</div> : null}
        {redesignEnabled ? <div className="admin-test-orders-mobile-list grid gap-3 lg:hidden">{visibleOrders.map((order) => <Card key={order.id} data-testid={`test-order-mobile-${order.id}`}><CardContent className="space-y-3 p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{order.testReference}</p><p className="text-xs text-muted-foreground">{new Date(order.createdAt).toLocaleDateString()}</p></div><Button variant="outline" size="sm" asChild><Link to={`/admin/orders/${order.id}`}>View</Link></Button></div><div className="flex items-center gap-3"><div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-[10px] font-semibold text-muted-foreground">MOE{productImages.get(order.productId) ? <img src={productImages.get(order.productId)} alt="" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : null}</div><div><p className="font-medium">{order.productName}</p><p className="text-sm text-muted-foreground">{order.artisanName || `Artisan #${order.artisanId}`}</p></div></div><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{order.currency} {order.price.toLocaleString()}</span><span className="text-xs text-muted-foreground">{status(order.currentStatus)} · {status(order.simulatedPaymentStatus)}</span></div>{simulatorControls(order)}</CardContent></Card>)}{visibleOrders.length === 0 ? <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">No simulated orders match this search.</div> : null}</div> : null}
        {!redesignEnabled ? <div className="space-y-4">
          {orders.map((order) => {
            const recorded = order.transfers.find((transfer) => transfer.status === "recorded");
            return <Card key={order.id} className="border-amber-400/50" data-testid={`test-order-${order.id}`}>
              <CardHeader className="flex flex-row items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><CardTitle className="text-lg">{order.testReference}</CardTitle><Badge className="bg-amber-500 text-black">TEST ORDER</Badge><Badge variant="outline">SIMULATED PAYMENT</Badge></div><p className="text-sm text-muted-foreground">{order.productName} · {order.currency} {order.price?.toLocaleString()}</p></div><Button variant="ghost" size="icon" disabled={busy} aria-label="Clean up test order" onClick={() => mutate(() => testOrdersService.cleanup(order.id), "Test order cleaned up")}><Trash2 className="h-4 w-4 text-destructive" /></Button></CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4"><p>Customer: <b>{order.customerName || `#${order.customerId}`}</b></p><p>Artisan: <b>{order.artisanName || `#${order.artisanId}`}</b></p><p>Current status: <b>{status(order.currentStatus)}</b></p><p>Customer payment: <b>{status(order.simulatedPaymentStatus)}</b></p><p>Readiness: <b>{status(order.readinessStatus)}</b></p><p>Initial payout: <b>{status(order.initialPayoutStatus)}</b></p><p>Production: <b>{status(order.productionStatus)}</b></p><p>Quality: <b>{status(order.qualityStatus)}</b></p><p>Delivery: <b>{status(order.deliveryStatus)}</b></p><p>Final payout: <b>{status(order.finalPayoutStatus)}</b></p><p>Time scenario: <b>{status(order.simulationTimeScenario)}</b></p></div>
                <div className="flex flex-wrap gap-2"><Button variant="outline" asChild><Link to={`/marketplace/orders/${order.id}`}>Customer order <ExternalLink className="ml-1 h-3 w-3" /></Link></Button><Button variant="outline" asChild><Link to="/artisan/dashboard?tab=orders&orderView=all">Artisan orders <ExternalLink className="ml-1 h-3 w-3" /></Link></Button><Button variant="outline" asChild><Link to="/admin/orders">Admin orders <ExternalLink className="ml-1 h-3 w-3" /></Link></Button></div>
                <div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy || order.initialPayoutStatus !== "amount_approved"} onClick={() => mutate(() => testOrdersService.recordPayout(order.id), "Simulated payout recorded")}>Record simulated payout</Button><Button size="sm" disabled={busy || !recorded} onClick={() => recorded && mutate(() => testOrdersService.verifyPayout(order.id, recorded.id), "Simulated payout independently verified")}>Verify recorded payout</Button><Select onValueChange={(scenario) => mutate(() => testOrdersService.setTimeScenario(order.id, scenario), "Test-time scenario applied")}><SelectTrigger className="w-[240px]"><SelectValue placeholder="Apply test-time scenario" /></SelectTrigger><SelectContent><SelectItem value="readiness_24h_due">24h readiness deadline due</SelectItem><SelectItem value="production_overdue">Production overdue</SelectItem><SelectItem value="delivery_review_72h_due">72h delivery review due</SelectItem></SelectContent></Select></div>
              </CardContent>
            </Card>;
          })}
          {allowed && orders.length === 0 && <Card><CardContent className="p-8 text-center text-muted-foreground">No simulated orders yet.</CardContent></Card>}
        </div> : null}
        {redesignEnabled && filteredOrders.length > 0 ? <AdminListPagination page={page} pageSize={pageSize} totalItems={filteredOrders.length} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} label="test orders" /> : null}
      </div>
      {redesignEnabled ? <Dialog open={createOpen} onOpenChange={setCreateOpen}><DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl" data-testid="create-test-order-dialog"><DialogHeader><DialogTitle>Create test order</DialogTitle><DialogDescription>Creates an isolated simulator record; no real payment or transfer is initiated.</DialogDescription></DialogHeader>{creationFields}{(customers.length === 0 || artisans.length === 0 || products.length === 0) && <p className="text-sm text-amber-800">No complete simulator fixtures are available.</p>}<DialogFooter><Button variant="outline" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button><Button disabled={busy || !customerId || !artisanId || !productId} onClick={() => void createAction()} data-testid="create-test-order">{busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Creating…</> : "Create test order"}</Button></DialogFooter></DialogContent></Dialog> : null}
    </AdminLayout>
  );
};

export default TestOrders;
