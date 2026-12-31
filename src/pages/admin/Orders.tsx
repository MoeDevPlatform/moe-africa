import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Link } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Search, MoreVertical, Calendar, User, Loader2 } from "lucide-react";
import AdminReadinessPanel from "@/components/admin/AdminReadinessPanel";
import AdminProductionPanel from "@/components/admin/AdminProductionPanel";
import FinanceQueues from "@/components/admin/FinanceQueues";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import {
  adminOrdersService,
  AdminOrderRow,
  AdminOrderStatus,
  AdminPaymentStatus,
} from "@/lib/apiServices";
import { MoeApiError } from "@/lib/moeApi";
import AdminListPagination from "@/components/admin/AdminListPagination";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

const ORDER_STATUSES: AdminOrderStatus[] = [
  "pending",
  "confirmed",
  "in_progress",
  "approved",
  "shipped",
  "delivered",
  "cancelled",
  "rejected",
];

const PAYMENT_STATUSES: AdminPaymentStatus[] = ["unpaid", "paid", "refunded", "failed"];

const statusBadgeClass = (status: AdminOrderStatus) => {
  switch (status) {
    case "pending":
    case "confirmed":
      return "bg-accent text-accent-foreground";
    case "in_progress":
    case "approved":
    case "shipped":
      return "bg-primary text-primary-foreground";
    case "delivered":
      return "bg-primary-light text-primary-foreground";
    case "cancelled":
    case "rejected":
      return "bg-destructive text-destructive-foreground";
    default:
      return "bg-muted text-muted-foreground";
  }
};

const paymentBadgeClass = (status: AdminPaymentStatus) => {
  switch (status) {
    case "paid":
      return "bg-primary text-primary-foreground";
    case "unpaid":
      return "bg-accent text-accent-foreground";
    case "refunded":
      return "bg-muted text-muted-foreground";
    case "failed":
      return "bg-destructive text-destructive-foreground";
    default:
      return "bg-muted text-muted-foreground";
  }
};

const formatPrice = (price: number, currency: string) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: currency || "NGN",
    maximumFractionDigits: 0,
  }).format(price);

const Orders = () => {
  const redesignEnabled = useAdminRedesign();
  const [searchParams] = useSearchParams();
  const readinessOrderId = Number(searchParams.get("orderId") || 0) || null;
  const financeMode = Boolean(searchParams.get("finance"));
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<AdminOrderStatus | "all">("all");
  const [paymentFilter, setPaymentFilter] = useState<AdminPaymentStatus | "all">("all");
  const [section, setSection] = useState<"orders" | "readiness" | "production">(
    searchParams.get("production") === "1" || searchParams.get("quality") === "1"
      ? "production"
      : searchParams.get("readiness") === "1"
        ? "readiness"
        : "orders",
  );

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(searchQuery.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminOrdersService.list({
        page,
        pageSize,
        q: debouncedQ || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
        paymentStatus: paymentFilter === "all" ? undefined : paymentFilter,
      });
      setOrders(res.data ?? []);
      setTotalPages(res.pagination?.totalPages ?? 1);
      setTotalItems(res.pagination?.totalItems ?? res.data?.length ?? 0);
    } catch (err) {
      const msg =
        err instanceof MoeApiError ? err.message : "Failed to load orders";
      setError(msg);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, debouncedQ, statusFilter, paymentFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpdate = async (
    id: number,
    body: { status?: AdminOrderStatus; paymentStatus?: AdminPaymentStatus },
  ) => {
    setUpdatingId(id);
    try {
      const updated = await adminOrdersService.update(id, body);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === id
            ? {
                ...o,
                status: (updated.status as AdminOrderStatus) ?? o.status,
                paymentStatus:
                  (updated.paymentStatus as AdminPaymentStatus) ?? o.paymentStatus,
              }
            : o,
        ),
      );
      toast.success("Order updated");
    } catch (err) {
      const msg =
        err instanceof MoeApiError ? err.message : "Failed to update order";
      toast.error(msg);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <AdminLayout>
      <div className={redesignEnabled ? "admin-page-redesign admin-orders-redesign space-y-6" : "space-y-6"}>
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">
              {financeMode ? "Finance Overview" : "Orders"}
            </h1>
            <p className="mt-1 text-muted-foreground">
              {financeMode ? "Read-only oversight of funding, transfer and verification queues" : "Review and manage customer orders"}
            </p>
          </div>
          {financeMode ? <div className="rounded-lg border border-primary/20 bg-card px-3 py-2 text-sm font-medium text-primary">Finance queues</div> : <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={section === "orders" ? "default" : "outline"}
              onClick={() => setSection("orders")}
              data-testid="admin-orders-section-orders"
            >
              All orders
            </Button>
            <Button
              type="button"
              size="sm"
              variant={section === "readiness" ? "default" : "outline"}
              onClick={() => setSection("readiness")}
              data-testid="admin-orders-section-readiness"
            >
              Readiness review
            </Button>
            <Button
              type="button"
              size="sm"
              variant={section === "production" ? "default" : "outline"}
              onClick={() => setSection("production")}
              data-testid="admin-orders-section-production"
            >
              Production & quality
            </Button>
          </div>}
        </div>

        {financeMode ? (
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground" data-testid="admin-finance-context">
            Finance queues are shown within the Orders workspace. Financial actions remain restricted to the relevant Finance capabilities.
          </div>
        ) : null}
        {financeMode ? <FinanceQueues /> : null}

        {!financeMode && section === "readiness" ? (
          <AdminReadinessPanel initialOrderId={readinessOrderId} />
        ) : null}
        {!financeMode && section === "production" ? (
          <AdminProductionPanel initialOrderId={readinessOrderId} />
        ) : null}

        {/* Search */}
        <div
          className={`flex flex-col gap-3 lg:flex-row ${!financeMode && section === "orders" ? "" : "hidden"}`}
          data-testid="admin-order-filters"
        >
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by order #, product, provider, or customer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 border-input bg-card"
              aria-label="Search orders"
              data-testid="admin-order-search"
            />
          </div>
          <Select
            value={statusFilter}
            onValueChange={(value) => {
              setStatusFilter(value as AdminOrderStatus | "all");
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full lg:w-48 bg-card" data-testid="admin-order-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {ORDER_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>{status.replace("_", " ")}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={paymentFilter}
            onValueChange={(value) => {
              setPaymentFilter(value as AdminPaymentStatus | "all");
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full lg:w-48 bg-card" data-testid="admin-order-payment">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All payments</SelectItem>
              {PAYMENT_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>{status}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {(searchQuery || statusFilter !== "all" || paymentFilter !== "all") && (
            <Button
              type="button"
              variant="ghost"
              data-testid="admin-order-clear"
              onClick={() => {
                setSearchQuery("");
                setDebouncedQ("");
                setStatusFilter("all");
                setPaymentFilter("all");
                setPage(1);
              }}
            >
              Clear
            </Button>
          )}
        </div>

        {/* States */}
        {!financeMode && section === "orders" && loading ? (
          <div className="flex items-center justify-center py-20 text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading orders...
          </div>
        ) : !financeMode && section === "orders" && error ? (
          <Card>
            <CardContent className="p-10 text-center">
              <p className="text-destructive">{error}</p>
              <Button variant="outline" className="mt-4" onClick={load}>
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : !financeMode && section === "orders" && orders.length === 0 ? (
          <Card>
            <CardContent className="p-10 text-center text-muted-foreground">
              No orders found.
            </CardContent>
          </Card>
        ) : !financeMode && section === "orders" ? (
          <>
          <div className={`admin-orders-table ${redesignEnabled ? "" : "admin-orders-table-disabled"} hidden lg:block overflow-x-auto rounded-xl border border-border bg-card shadow-sm`}>
            <table className="w-full text-left text-sm" data-testid="admin-orders-table">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Artisan</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Fulfilment</th>
                  <th className="px-4 py-3 font-semibold">Payment</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {orders.map((order) => (
                  <tr key={order.id} className="align-top transition-colors hover:bg-muted/20" data-testid={`admin-order-row-${order.id}`}>
                    <td className="px-4 py-4"><Link className="font-semibold text-primary hover:underline" to={`/admin/orders/${order.id}`}>{order.orderNumber}</Link><p className="mt-1 text-xs text-muted-foreground">{new Date(order.createdAt).toLocaleDateString()}</p></td>
                    <td className="px-4 py-4"><div className="flex items-center gap-3"><div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-[10px] font-semibold text-muted-foreground">MOE{order.productImage ? <img src={order.productImage} alt="" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : null}</div><div className="min-w-0"><p className="font-medium">{order.productName}</p><p className="mt-1 text-xs text-muted-foreground">{order.isTestOrder ? "Simulated test order" : "Marketplace order"}</p></div></div></td>
                    <td className="px-4 py-4"><p>{order.customerName}</p><p className="mt-1 max-w-[14rem] truncate text-xs text-muted-foreground">{order.customerEmail}</p></td>
                    <td className="px-4 py-4">{order.providerName}</td>
                    <td className="px-4 py-4 whitespace-nowrap font-semibold">{formatPrice(order.price, order.currency)}</td>
                    <td className="px-4 py-4"><Badge className={statusBadgeClass(order.status)}>{order.status.replace("_", " ")}</Badge></td>
                    <td className="px-4 py-4"><Badge variant="outline" className={paymentBadgeClass(order.paymentStatus)}>{order.paymentStatus}</Badge></td>
                    <td className="px-4 py-4"><div className="flex justify-end"><Button variant="outline" size="sm" asChild><Link to={`/admin/orders/${order.id}`}>View order</Link></Button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={`admin-orders-mobile-list ${redesignEnabled ? "" : "admin-orders-mobile-list-disabled"} grid gap-3 lg:hidden`}>
            {orders.map((order) => (
              <Card key={order.id} className="border-border bg-card shadow-sm" data-testid={`admin-order-mobile-${order.id}`}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3"><div><Link className="font-semibold text-primary hover:underline" to={`/admin/orders/${order.id}`}>{order.orderNumber}</Link><p className="mt-1 text-xs text-muted-foreground">{new Date(order.createdAt).toLocaleDateString()}</p></div><Button variant="outline" size="sm" asChild><Link to={`/admin/orders/${order.id}`}>View</Link></Button></div>
                  <div className="flex items-center gap-3"><div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-[10px] font-semibold text-muted-foreground">MOE{order.productImage ? <img src={order.productImage} alt="" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : null}</div><div className="min-w-0"><p className="font-medium">{order.productName}</p><p className="text-sm text-muted-foreground">{order.customerName} · {order.providerName}</p></div></div>
                  <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{formatPrice(order.price, order.currency)}</span><span className="flex flex-wrap gap-1.5"><Badge className={statusBadgeClass(order.status)}>{order.status.replace("_", " ")}</Badge><Badge variant="outline" className={paymentBadgeClass(order.paymentStatus)}>{order.paymentStatus}</Badge></span></div>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="admin-orders-legacy-list space-y-4">
            {orders.map((order) => (
              <Card
                key={order.id}
                className="overflow-hidden border-border bg-card shadow-sm transition-all duration-300 hover:shadow-md"
              >
                <CardContent className="p-6">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    {/* Order Info */}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-semibold text-foreground">
                              {order.orderNumber}
                            </h3>
                            <Badge className={statusBadgeClass(order.status)}>
                              {order.status.replace("_", " ")}
                            </Badge>
                            <Badge
                              variant="outline"
                              className={paymentBadgeClass(order.paymentStatus)}
                            >
                              {order.paymentStatus}
                            </Badge>
                            {order.isTestOrder && (
                              <Badge className="bg-amber-500 text-black">TEST ORDER · SIMULATED PAYMENT</Badge>
                            )}
                          </div>
                          <p className="mt-1 text-base font-medium text-foreground">
                            {order.productName}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            by {order.providerName}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-4 text-sm">
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <User className="h-4 w-4" />
                          <span>
                            {order.customerName}{" "}
                            <span className="text-xs">({order.customerEmail})</span>
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <Calendar className="h-4 w-4" />
                          <span>{new Date(order.createdAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>

                    {/* Order Actions */}
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-2xl font-display font-bold text-foreground">
                          {formatPrice(order.price, order.currency)}
                        </p>
                      </div>
                      <Button variant="outline" size="sm" asChild>
                        <Link to={`/admin/orders/${order.id}`}>View details</Link>
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Order actions"
                            disabled={updatingId === order.id}
                          >
                            {updatingId === order.id ? (
                              <Loader2 className="h-5 w-5 animate-spin" />
                            ) : (
                              <MoreVertical className="h-5 w-5" />
                            )}
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          <DropdownMenuLabel>Set status</DropdownMenuLabel>
                          {ORDER_STATUSES.map((s) => (
                            <DropdownMenuItem
                              key={s}
                              disabled={s === order.status}
                              onClick={() => handleUpdate(order.id, { status: s })}
                              className="capitalize"
                            >
                              {s.replace("_", " ")}
                            </DropdownMenuItem>
                          ))}
                          <DropdownMenuSeparator />
                          <DropdownMenuLabel>Payment status</DropdownMenuLabel>
                          {PAYMENT_STATUSES.map((p) => (
                            <DropdownMenuItem
                              key={p}
                              disabled={p === order.paymentStatus}
                              onClick={() =>
                                handleUpdate(order.id, { paymentStatus: p })
                              }
                              className="capitalize"
                            >
                              {p}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          </>
        ) : null}

        {/* Pagination */}
        {redesignEnabled && !financeMode && section === "orders" && !loading && !error && orders.length > 0 && (
          <AdminListPagination
            page={page}
            pageSize={pageSize}
            totalItems={totalItems}
            onPageChange={(next) => setPage(Math.min(totalPages, Math.max(1, next)))}
            onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
            label="orders"
          />
        )}
        {!redesignEnabled && section === "orders" && !loading && !error && totalPages > 1 && (
          <Pagination>
            <PaginationContent>
              <PaginationItem><PaginationPrevious href="#" onClick={(e) => { e.preventDefault(); setPage((p) => Math.max(1, p - 1)); }} /></PaginationItem>
              <PaginationItem><PaginationLink href="#" isActive>{page} / {totalPages}</PaginationLink></PaginationItem>
              <PaginationItem><PaginationNext href="#" onClick={(e) => { e.preventDefault(); setPage((p) => Math.min(totalPages, p + 1)); }} /></PaginationItem>
            </PaginationContent>
          </Pagination>
        )}
      </div>
    </AdminLayout>
  );
};

export default Orders;
