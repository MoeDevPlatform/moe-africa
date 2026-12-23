import { useEffect, useMemo, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Link } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { Eye, MoreHorizontal, Plus, Search, X } from "lucide-react";
import {
  adminService,
  type AdminUserRow,
  type Pagination,
  type UserRole,
} from "@/lib/apiServices";
import { useCategories } from "@/contexts/CategoriesContext";
import { useAuth } from "@/contexts/AuthContext";
import AdminListPagination from "@/components/admin/AdminListPagination";

type FilterTab = "all" | UserRole | "suspended";

const Users = () => {
  const redesignEnabled = useAdminRedesign();
  const { categories } = useCategories();
  const { user } = useAuth();
  const canManageFinance = user?.adminCapabilities?.includes("finance_staff_manage") ?? false;
  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    pageSize: 20,
    totalPages: 1,
    totalItems: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState("");
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "suspended">("all");
  const [artisanStatusFilter, setArtisanStatusFilter] = useState("all");
  const [joinedFrom, setJoinedFrom] = useState("");
  const [joinedTo, setJoinedTo] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkAction, setBulkAction] = useState<"suspend" | "reactivate" | "delete" | null>(null);
  const [bulkRunning, setBulkRunning] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    role: "customer" as UserRole,
    temporaryPassword: "",
    businessName: "",
    category: "",
  });

  const [resetResult, setResetResult] = useState<{ id: number; password: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: "suspend" | "delete";
    user: AdminUserRow;
  } | null>(null);
  const [financeOpen, setFinanceOpen] = useState(false);
  const [financeForm, setFinanceForm] = useState({ name: "", email: "", temporaryPassword: "", capabilities: ["payout_amount_approve"] as string[] });
  const [editingFinance, setEditingFinance] = useState<AdminUserRow | null>(null);

  const load = (page = 1, tab: FilterTab = filterTab) => {
    setIsLoading(true);
    const params: { page: number; pageSize: number; role?: UserRole; status?: string; search?: string } = {
      page,
      pageSize,
    };
    if (search.trim()) params.search = search.trim();
    if (statusFilter !== "all") params.status = statusFilter;
    if (tab === "suspended") {
      params.status = "suspended";
    } else if (tab !== "all") {
      params.role = tab;
    }
    adminService
      .listUsers(params)
      .then((res) => {
        setRows(res.data ?? []);
        setPagination(
          res.pagination ?? { page, pageSize, totalPages: 1, totalItems: 0 },
        );
      })
      .catch((e: Error) => toast.error(e?.message || "Failed to load users"))
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    load(1, filterTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    setSelectedIds([]);
  }, [filterTab, search, statusFilter, pageSize]);

  const artisanStatusOptions = useMemo(
    () => Array.from(new Set(rows.map((r) => r.artisanStatus).filter(Boolean) as string[])).sort(),
    [rows],
  );

  // Artisan status and joined date are applied to the loaded page; the list endpoint does not accept them.
  const visibleRows = useMemo(() => {
    const from = joinedFrom ? new Date(`${joinedFrom}T00:00:00`).getTime() : null;
    const to = joinedTo ? new Date(`${joinedTo}T23:59:59.999`).getTime() : null;
    return rows.filter((row) => {
      if (artisanStatusFilter === "none" && row.artisanStatus) return false;
      if (artisanStatusFilter !== "all" && artisanStatusFilter !== "none" && row.artisanStatus !== artisanStatusFilter) return false;
      const joined = new Date(row.createdAt).getTime();
      if (from !== null && !(joined >= from)) return false;
      if (to !== null && !(joined <= to)) return false;
      return true;
    });
  }, [rows, artisanStatusFilter, joinedFrom, joinedTo]);

  useEffect(() => {
    const ids = new Set(visibleRows.map((r) => r.id));
    setSelectedIds((cur) => cur.filter((id) => ids.has(id)));
  }, [visibleRows]);

  const selectedRows = visibleRows.filter((r) => selectedIds.includes(r.id));
  const allVisibleSelected = visibleRows.length > 0 && selectedRows.length === visibleRows.length;
  const hasExtraFilters = statusFilter !== "all" || artisanStatusFilter !== "all" || !!joinedFrom || !!joinedTo;
  const clearFilters = () => {
    setStatusFilter("all");
    setArtisanStatusFilter("all");
    setJoinedFrom("");
    setJoinedTo("");
  };
  const toggleRow = (id: number) =>
    setSelectedIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  const bulkTargets = (action: "suspend" | "reactivate" | "delete") =>
    selectedRows.filter((r) =>
      action === "suspend" ? r.status !== "suspended" : action === "reactivate" ? r.status === "suspended" : true,
    );

  const runBulkAction = async () => {
    if (!bulkAction) return;
    const targets = bulkTargets(bulkAction);
    setBulkRunning(true);
    const results = await Promise.allSettled(
      targets.map((u) =>
        bulkAction === "delete"
          ? adminService.deleteUser(u.id)
          : adminService.setUserStatus(u.id, bulkAction === "suspend" ? "suspended" : "active"),
      ),
    );
    const failed = targets.filter((_, i) => results[i].status === "rejected").map((u) => u.id);
    const done = targets.length - failed.length;
    const verb = bulkAction === "delete" ? "deleted" : bulkAction === "suspend" ? "suspended" : "reactivated";
    if (done) toast.success(`${done} ${done === 1 ? "user" : "users"} ${verb}`);
    if (failed.length) toast.error(`${failed.length} could not be ${verb}; they remain selected`);
    setBulkRunning(false);
    setBulkAction(null);
    load(pagination.page);
    setSelectedIds(failed);
  };

  const handleCreate = async () => {
    if (!form.name.trim() || !form.email.trim() || !form.temporaryPassword.trim()) {
      toast.error("Name, email, and temporary password are required");
      return;
    }
    if (form.role === "artisan" && !form.businessName.trim()) {
      toast.error("Business name is required for artisans");
      return;
    }
    setCreating(true);
    try {
      await adminService.createUser({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        role: form.role,
        temporaryPassword: form.temporaryPassword,
        businessName: form.role === "artisan" ? form.businessName.trim() : undefined,
        category: form.role === "artisan" ? form.category || undefined : undefined,
      });
      toast.success("User created successfully");
      setCreateOpen(false);
      setForm({
        name: "",
        email: "",
        phone: "",
        role: "customer",
        temporaryPassword: "",
        businessName: "",
        category: "",
      });
      load(pagination.page);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to create user");
    } finally {
      setCreating(false);
    }
  };

  const handleResetPassword = async (user: AdminUserRow) => {
    try {
      const res = await adminService.resetPassword(user.id);
      setResetResult({ id: user.id, password: res.temporaryPassword });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to reset password");
    }
  };

  const toggleFinanceCapability = (capability: string) => setFinanceForm((current) => ({ ...current, capabilities: current.capabilities.includes(capability) ? current.capabilities.filter((item) => item !== capability) : [...current.capabilities, capability] }));
  const handleCreateFinance = async () => {
    if (!financeForm.name.trim() || !financeForm.email.trim() || !financeForm.temporaryPassword.trim() || financeForm.capabilities.length === 0) {
      toast.error("Name, email, temporary password and at least one capability are required"); return;
    }
    try { await adminService.createFinanceStaff(financeForm); toast.success("Finance staff account created"); setFinanceOpen(false); setFinanceForm({ name: "", email: "", temporaryPassword: "", capabilities: ["payout_amount_approve"] }); load(1); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Unable to create Finance staff"); }
  };
  const handleUpdateFinance = async () => {
    if (!editingFinance) return;
    try { await adminService.updateFinanceStaff(editingFinance.id, { capabilities: financeForm.capabilities }); toast.success("Finance permissions updated"); setEditingFinance(null); load(pagination.page); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Unable to update Finance permissions"); }
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    const { type, user } = confirmAction;
    try {
      if (type === "suspend") {
        await adminService.setUserStatus(user.id, "suspended");
        toast.success(`${user.name} has been suspended`);
      } else {
        await adminService.deleteUser(user.id);
        toast.success(`${user.name} has been deleted`);
      }
      setConfirmAction(null);
      load(pagination.page);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Action failed");
    }
  };

  const filterTabs: { id: FilterTab; label: string }[] = [
    { id: "all", label: "All" },
    { id: "customer", label: "Customers" },
    { id: "artisan", label: "Artisans" },
    { id: "admin", label: "Admins" },
    { id: "suspended", label: "Suspended" },
  ];

  return (
    <AdminLayout>
      <div className={redesignEnabled ? "admin-page-redesign admin-users-redesign space-y-6" : "space-y-6"}>
        <div className="admin-users-header flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">Users</h1>
            <p className="mt-1 text-muted-foreground">Manage platform accounts</p>
          </div>
          <div className="flex gap-2">
          {canManageFinance ? <Button variant="outline" onClick={() => setFinanceOpen(true)}>Create Finance Staff</Button> : null}
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Create User
          </Button></div>
        </div>

        <div className="admin-users-tabs flex flex-wrap gap-2">
          {filterTabs.map((tab) => (
            <Button
              key={tab.id}
              variant={filterTab === tab.id ? "default" : "outline"}
              size="sm"
              onClick={() => setFilterTab(tab.id)}
            >
              {tab.label}
            </Button>
          ))}
        </div>

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search name, email or user ID…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 border-input bg-card"
          />
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="users-status-filter" className="text-xs text-muted-foreground">Status</Label>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)} disabled={filterTab === "suspended"}>
              <SelectTrigger id="users-status-filter" className="w-40 bg-card" aria-label="Filter by status"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="users-artisan-status-filter" className="text-xs text-muted-foreground">Artisan status</Label>
            <Select value={artisanStatusFilter} onValueChange={setArtisanStatusFilter}>
              <SelectTrigger id="users-artisan-status-filter" className="w-44 bg-card capitalize" aria-label="Filter by artisan status"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All artisan statuses</SelectItem>
                {artisanStatusOptions.map((s) => (
                  <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>
                ))}
                <SelectItem value="none">Not an artisan</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="users-joined-from" className="text-xs text-muted-foreground">Joined from</Label>
            <Input id="users-joined-from" type="date" value={joinedFrom} max={joinedTo || undefined} onChange={(e) => setJoinedFrom(e.target.value)} className="w-40 bg-card" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="users-joined-to" className="text-xs text-muted-foreground">Joined to</Label>
            <Input id="users-joined-to" type="date" value={joinedTo} min={joinedFrom || undefined} onChange={(e) => setJoinedTo(e.target.value)} className="w-40 bg-card" />
          </div>
          {hasExtraFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters} aria-label="Clear filters">
              <X className="mr-1 h-4 w-4" /> Clear filters
            </Button>
          )}
        </div>

        {selectedRows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3" role="region" aria-label="Bulk actions">
            <span className="mr-2 text-sm font-medium">{selectedRows.length} selected</span>
            <Button size="sm" variant="outline" disabled={!bulkTargets("suspend").length} onClick={() => setBulkAction("suspend")}>Suspend</Button>
            <Button size="sm" variant="outline" disabled={!bulkTargets("reactivate").length} onClick={() => setBulkAction("reactivate")}>Reactivate</Button>
            <Button size="sm" variant="outline" className="text-destructive" onClick={() => setBulkAction("delete")}>Delete</Button>
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>Clear selection</Button>
          </div>
        )}

        {!isLoading && (
          <p className="text-sm text-muted-foreground">
            {pagination.totalItems} {pagination.totalItems === 1 ? "user" : "users"} found
            {search.trim() ? ` for “${search.trim()}”` : ""}
            {visibleRows.length !== rows.length ? ` · ${visibleRows.length} shown on this page after filters` : ""}
          </p>
        )}

        <Card className="admin-users-table-card border-border bg-card overflow-hidden">
          {isLoading ? (
            <div className="space-y-3 p-4">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Select all users on this page"
                      checked={allVisibleSelected ? true : selectedRows.length ? "indeterminate" : false}
                      onCheckedChange={(c) => setSelectedIds(c ? visibleRows.map((r) => r.id) : [])}
                    />
                  </TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Roles</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Artisan status</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground py-12">
                      No users found.
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleRows.map((row) => (
                    <TableRow key={row.id} data-state={selectedIds.includes(row.id) ? "selected" : undefined}>
                      <TableCell>
                        <Checkbox
                          aria-label={`Select ${row.name}`}
                          checked={selectedIds.includes(row.id)}
                          onCheckedChange={() => toggleRow(row.id)}
                        />
                      </TableCell>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      <TableCell className="text-sm">{row.email}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {(row.roles ?? []).map((r) => (
                            <Badge key={r} variant="outline" className="capitalize">
                              {r}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        {row.status === "suspended" ? (
                          <Badge variant="destructive">Suspended</Badge>
                        ) : (
                          <Badge variant="secondary">Active</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {row.artisanStatus ? (
                          <Badge variant="outline" className="capitalize">
                            {row.artisanStatus}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(row.createdAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button asChild size="sm" variant="ghost">
                            <Link to={`/admin/users/${row.id}`}>
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="sm" variant="ghost">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {canManageFinance && row.roles?.includes("admin") ? <DropdownMenuItem onClick={() => { setEditingFinance(row); setFinanceForm({ name: row.name, email: row.email, temporaryPassword: "", capabilities: row.adminCapabilities ?? [] }); }}>Manage Finance permissions</DropdownMenuItem> : null}
                              <DropdownMenuItem onClick={() => handleResetPassword(row)}>
                                Reset Password
                              </DropdownMenuItem>
                              {row.status === "suspended" ? (
                                <DropdownMenuItem
                                  onClick={() =>
                                    adminService
                                      .setUserStatus(row.id, "active")
                                      .then(() => {
                                        toast.success(`${row.name} reactivated`);
                                        load(pagination.page);
                                      })
                                      .catch((e: Error) => toast.error(e.message))
                                  }
                                >
                                  Reactivate
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem
                                  onClick={() =>
                                    setConfirmAction({ type: "suspend", user: row })
                                  }
                                >
                                  Suspend
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => setConfirmAction({ type: "delete", user: row })}
                              >
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </Card>

        {!isLoading && (
          <div className="admin-users-mobile-list" aria-label="Users records">
            <div className="flex items-center justify-between rounded-lg border bg-card p-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <Checkbox
                  aria-label="Select all users on this page"
                  checked={allVisibleSelected ? true : selectedRows.length ? "indeterminate" : false}
                  onCheckedChange={(checked) => setSelectedIds(checked ? visibleRows.map((r) => r.id) : [])}
                />
                Select page
              </label>
              <span className="text-xs text-muted-foreground">{visibleRows.length} shown</span>
            </div>
            {visibleRows.length === 0 ? (
              <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">No users found.</div>
            ) : visibleRows.map((row) => (
              <article key={row.id} className="rounded-lg border bg-card p-4 shadow-sm" data-testid={`mobile-user-${row.id}`}>
                <div className="flex items-start justify-between gap-3">
                  <label className="flex min-w-0 items-start gap-3">
                    <Checkbox
                      aria-label={`Select ${row.name}`}
                      checked={selectedIds.includes(row.id)}
                      onCheckedChange={() => toggleRow(row.id)}
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-foreground">{row.name}</span>
                      <span className="block truncate text-sm text-muted-foreground">{row.email}</span>
                    </span>
                  </label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="sm" variant="outline" aria-label={`Actions for ${row.name}`}><MoreHorizontal className="h-4 w-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem asChild><Link to={`/admin/users/${row.id}`}>View details</Link></DropdownMenuItem>
                      {canManageFinance && row.roles?.includes("admin") ? <DropdownMenuItem onClick={() => { setEditingFinance(row); setFinanceForm({ name: row.name, email: row.email, temporaryPassword: "", capabilities: row.adminCapabilities ?? [] }); }}>Manage Finance permissions</DropdownMenuItem> : null}
                      <DropdownMenuItem onClick={() => handleResetPassword(row)}>Reset Password</DropdownMenuItem>
                      {row.status === "suspended" ? (
                        <DropdownMenuItem onClick={() => adminService.setUserStatus(row.id, "active").then(() => { toast.success(`${row.name} reactivated`); load(pagination.page); }).catch((e: Error) => toast.error(e.message))}>Reactivate</DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onClick={() => setConfirmAction({ type: "suspend", user: row })}>Suspend</DropdownMenuItem>
                      )}
                      <DropdownMenuItem className="text-destructive" onClick={() => setConfirmAction({ type: "delete", user: row })}>Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 pl-8">
                  {(row.roles ?? []).map((role) => <Badge key={role} variant="outline" className="capitalize">{role}</Badge>)}
                  {row.status === "suspended" ? <Badge variant="destructive">Suspended</Badge> : <Badge variant="secondary">Active</Badge>}
                  {row.artisanStatus ? <Badge variant="outline" className="capitalize">Artisan: {row.artisanStatus}</Badge> : null}
                </div>
              </article>
            ))}
          </div>
        )}

        {pagination.totalItems > 0 && <AdminListPagination page={pagination.page} pageSize={pagination.pageSize} totalItems={pagination.totalItems} onPageChange={(next) => load(next)} onPageSizeChange={(size) => { setPageSize(size); }} label="users" />}
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="flex max-w-lg flex-col overflow-hidden max-h-[calc(100dvh-4rem)]">
          <DialogHeader className="shrink-0">
            <DialogTitle>Create User</DialogTitle>
          </DialogHeader>
          <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-1 pr-3">
            <div className="space-y-2">
              <Label>Full Name</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Phone (optional)</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select
                value={form.role}
                onValueChange={(v) => setForm((f) => ({ ...f, role: v as UserRole }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="customer">Customer</SelectItem>
                  <SelectItem value="artisan">Artisan</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Temporary Password</Label>
              <Input
                type="text"
                value={form.temporaryPassword}
                onChange={(e) => setForm((f) => ({ ...f, temporaryPassword: e.target.value }))}
              />
            </div>
            {form.role === "artisan" && (
              <>
                <div className="space-y-2">
                  <Label>Business Name</Label>
                  <Input
                    value={form.businessName}
                    onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Category</Label>
                  <Select
                    value={form.category}
                    onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
          </div>
          <DialogFooter className="shrink-0">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreate} disabled={creating}>
              {creating ? "Creating..." : "Create User"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={financeOpen || !!editingFinance} onOpenChange={(open) => { if (!open) { setFinanceOpen(false); setEditingFinance(null); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingFinance ? "Manage Finance permissions" : "Create Finance staff"}</DialogTitle></DialogHeader>
          {!editingFinance ? <><div className="space-y-2"><Label>Name</Label><Input value={financeForm.name} onChange={(e) => setFinanceForm((f) => ({ ...f, name: e.target.value }))} /></div><div className="space-y-2"><Label>Email</Label><Input type="email" value={financeForm.email} onChange={(e) => setFinanceForm((f) => ({ ...f, email: e.target.value }))} /></div><div className="space-y-2"><Label>Temporary password</Label><Input value={financeForm.temporaryPassword} onChange={(e) => setFinanceForm((f) => ({ ...f, temporaryPassword: e.target.value }))} /></div></> : <p className="text-sm text-muted-foreground">{editingFinance.name} · {editingFinance.email}</p>}
          <div className="space-y-2"><Label>Capabilities</Label>{[["finance_queue_view", "Finance queue view (read-only)"], ["payout_amount_approve", "Funding approval"], ["payout_transfer_record", "Transfer recording"], ["payout_transfer_verify", "Transfer verification"]].map(([value, label]) => <label key={value} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={financeForm.capabilities.includes(value)} onChange={() => toggleFinanceCapability(value)} />{label}</label>)}</div>
          <DialogFooter><Button variant="outline" onClick={() => { setFinanceOpen(false); setEditingFinance(null); }}>Cancel</Button><Button onClick={() => void (editingFinance ? handleUpdateFinance() : handleCreateFinance())}>{editingFinance ? "Save permissions" : "Create Finance staff"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!resetResult} onOpenChange={() => setResetResult(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Temporary password</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground mb-2">
            Share this with the user securely:
          </p>
          <Input readOnly value={resetResult?.password ?? ""} className="font-mono" />
          <DialogFooter>
            <Button
              onClick={() => {
                if (resetResult?.password) {
                  navigator.clipboard.writeText(resetResult.password);
                  toast.success("Copied to clipboard");
                }
              }}
            >
              Copy password
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!bulkAction} onOpenChange={(o) => !o && !bulkRunning && setBulkAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="capitalize">
              {bulkAction} {bulkAction ? bulkTargets(bulkAction).length : 0} users?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {bulkAction === "delete"
                ? "This permanently deletes the selected users and all their data. This cannot be undone."
                : bulkAction === "suspend"
                  ? "Selected users will not be able to log in until reactivated. Already suspended users are skipped."
                  : "Selected suspended users will be able to log in again. Active users are skipped."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkRunning}>Cancel</AlertDialogCancel>
            <Button onClick={runBulkAction} disabled={bulkRunning} variant={bulkAction === "delete" ? "destructive" : "default"} className="capitalize">
              {bulkRunning ? "Working…" : bulkAction}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirmAction} onOpenChange={() => setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.type === "suspend" ? "Suspend user?" : "Delete user?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.type === "suspend"
                ? `Suspend ${confirmAction.user.name}? They will not be able to log in until reactivated.`
                : `This permanently deletes ${confirmAction?.user.name} and all their data. This cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmAction}>
              {confirmAction?.type === "suspend" ? "Suspend" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
};

export default Users;
