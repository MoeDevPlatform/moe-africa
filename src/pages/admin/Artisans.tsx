import { useEffect, useMemo, useRef, useState } from "react";
import {
  describeCreatedRange,
  filterArtisanDirectory,
  loadArtisanDirectory,
  resolveCreatedRange,
  type CreatedPreset,
} from "@/lib/adminArtisanDirectory";
import { ARTISAN_BUSINESS_PLACEHOLDER, ARTISAN_NAME_PLACEHOLDER, ARTISAN_NAMING_HELP } from "@/lib/namingConventions";
import { Link, useSearchParams } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Search, Check, X, Loader2, Eye, Trash2, Plus } from "lucide-react";
import { Label } from "@/components/ui/label";
import { countries, getStatesByCountry } from "@/data/countryStateData";
import { metaService, type ServiceCategoryOption } from "@/lib/apiServices";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import AdminListPagination from "@/components/admin/AdminListPagination";
import {
  adminService,
  type AdminArtisanRow,
  type ApprovalStatus,
} from "@/lib/apiServices";

const statusVariant = (s: ApprovalStatus) =>
  s === "approved" ? "default" : s === "rejected" ? "destructive" : "secondary";

type BulkStatusAction = { kind: "status"; next: ApprovalStatus };
type BulkDeleteAction = { kind: "delete" };
type BulkAction = BulkStatusAction | BulkDeleteAction;

const Artisans = () => {
  const redesignEnabled = useAdminRedesign();
  const [params, setParams] = useSearchParams();
  const initialStatus = (params.get("status") as ApprovalStatus | null) ?? "all";

  const [rows, setRows] = useState<AdminArtisanRow[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const loadSequence = useRef(0);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<ApprovalStatus | "all">(initialStatus);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState("all");
  const [cityFilter, setCityFilter] = useState("");
  const [createdPreset, setCreatedPreset] = useState<CreatedPreset>("any");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [actionRow, setActionRow] = useState<
    { row: AdminArtisanRow; next: ApprovalStatus } | null
  >(null);
  const [removeRow, setRemoveRow] = useState<AdminArtisanRow | null>(null);
  const [bulkAction, setBulkAction] = useState<BulkAction | null>(null);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [serviceCategories, setServiceCategories] = useState<ServiceCategoryOption[]>([]);
  const [createForm, setCreateForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    businessName: "",
    serviceCategories: [] as string[],
    country: "",
    state: "",
    city: "",
  });

  useEffect(() => {
    metaService.getServiceCategories().then(setServiceCategories).catch(() => setServiceCategories([]));
  }, []);

  const createStates = createForm.country ? getStatesByCountry(createForm.country) : [];

  const handleCreateArtisan = async () => {
    if (
      !createForm.firstName.trim() ||
      !createForm.lastName.trim() ||
      !createForm.email.trim() ||
      !createForm.password.trim() ||
      !createForm.businessName.trim()
    ) {
      toast.error("Fill in all required fields");
      return;
    }
    const pw = createForm.password;
    if (
      pw.length < 8 ||
      !/[a-z]/.test(pw) ||
      !/[A-Z]/.test(pw) ||
      !/\d/.test(pw) ||
      !/[^A-Za-z0-9]/.test(pw)
    ) {
      toast.error(
        "Password needs 8+ characters with upper, lower, number, and special character",
      );
      return;
    }
    setCreating(true);
    try {
      await adminService.createArtisan({
        firstName: createForm.firstName.trim(),
        lastName: createForm.lastName.trim(),
        email: createForm.email.trim(),
        password: createForm.password,
        businessName: createForm.businessName.trim(),
        serviceCategories: createForm.serviceCategories,
        country: createForm.country,
        state: createForm.state,
        city: createForm.city.trim(),
      });
      toast.success(
        <span data-testid="success-toast">Artisan created successfully</span>,
      );
      setCreateOpen(false);
      setCreateForm({
        firstName: "",
        lastName: "",
        email: "",
        password: "",
        businessName: "",
        serviceCategories: [],
        country: "",
        state: "",
        city: "",
      });
      load(pagination.page, statusFilter);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to create artisan");
    } finally {
      setCreating(false);
    }
  };

  const load = (page = 1, status: ApprovalStatus | "all" = statusFilter) => {
    const sequence = ++loadSequence.current;
    setIsLoading(true);
    loadArtisanDirectory((serverPage) => adminService.listArtisans({
        page: serverPage,
        pageSize: 20,
        status: status === "all" ? undefined : status,
      }))
      .then((directory) => {
        if (sequence !== loadSequence.current) return;
        setRows(directory);
        setCurrentPage(page);
        setSelected(new Set());
      })
      .catch((e) => {
        if (sequence !== loadSequence.current) return;
        setRows([]);
        toast.error(e?.message || "Failed to load artisans");
      })
      .finally(() => {
        if (sequence === loadSequence.current) setIsLoading(false);
      });
  };

  useEffect(() => {
    if (statusFilter === "all") params.delete("status");
    else params.set("status", statusFilter);
    setParams(params, { replace: true });
    load(1, statusFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const countryStates =
    countries.find((country) => country.name === countryFilter)?.states ?? [];
  const categoryOptions = useMemo(() => {
    const values = new Set<string>();
    for (const row of rows) {
      if (row.category) values.add(row.category);
      for (const service of row.serviceCategories ?? []) values.add(service);
    }
    return [...values].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }, [rows]);
  const createdRange = useMemo(
    () => resolveCreatedRange(createdPreset, dateFrom, dateTo),
    [createdPreset, dateFrom, dateTo],
  );
  const createdSummary = describeCreatedRange(createdRange.dateFrom, createdRange.dateTo);
  const matches = useMemo(
    () =>
      filterArtisanDirectory(rows, {
        search,
        category: categoryFilter === "all" ? "" : categoryFilter,
        country: countryFilter === "all" ? "" : countryFilter,
        state: stateFilter === "all" ? "" : stateFilter,
        city: cityFilter,
        dateFrom: createdRange.dateFrom,
        dateTo: createdRange.dateTo,
      }),
    [rows, search, categoryFilter, countryFilter, stateFilter, cityFilter, createdRange],
  );
  const filtersActive =
    statusFilter !== "all" ||
    !!search ||
    categoryFilter !== "all" ||
    countryFilter !== "all" ||
    stateFilter !== "all" ||
    !!cityFilter ||
    createdPreset !== "any";
  const clearDirectoryFilters = () => {
    setStatusFilter("all");
    setSearch("");
    setCategoryFilter("all");
    setCountryFilter("all");
    setStateFilter("all");
    setCityFilter("");
    setCreatedPreset("any");
    setDateFrom("");
    setDateTo("");
    setCurrentPage(1);
    setSelected(new Set());
  };
  const pagination = {
    page: Math.min(currentPage, Math.max(1, Math.ceil(matches.length / pageSize))),
    pageSize,
    totalPages: Math.max(1, Math.ceil(matches.length / pageSize)),
    totalItems: matches.length,
  };
  const filtered = matches.slice((pagination.page - 1) * pageSize, pagination.page * pageSize);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((r) => selected.has(r.id));
  const selectedCount = selected.size;

  const toggleOne = (id: number, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleAllFiltered = (checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const r of filtered) {
        if (checked) next.add(r.id);
        else next.delete(r.id);
      }
      return next;
    });
  };

  const handleAction = async () => {
    if (!actionRow) return;
    setIsSubmitting(true);
    try {
      await adminService.setArtisanStatus(
        actionRow.row.id,
        actionRow.next,
        reason.trim() || undefined,
      );
      toast.success(`Artisan ${actionRow.next}`);
      setActionRow(null);
      setReason("");
      load(pagination.page, statusFilter);
    } catch (e: any) {
      toast.error(e?.message || "Status update failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemove = async () => {
    if (!removeRow) return;
    setIsSubmitting(true);
    try {
      await adminService.removeArtisan(removeRow.id, reason.trim() || undefined);
      toast.success(
        `"${removeRow.brandName || removeRow.name}" deleted permanently`,
      );
      setRemoveRow(null);
      setReason("");
      load(pagination.page, statusFilter);
    } catch (e: any) {
      toast.error(e?.message || "Failed to delete artisan");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBulk = async () => {
    if (!bulkAction || selectedCount === 0) return;
    setIsSubmitting(true);
    const ids = [...selected];
    let ok = 0;
    let fail = 0;
    const note = reason.trim() || undefined;

    for (const id of ids) {
      try {
        if (bulkAction.kind === "delete") {
          await adminService.removeArtisan(id, note);
        } else {
          await adminService.setArtisanStatus(id, bulkAction.next, note);
        }
        ok += 1;
      } catch {
        fail += 1;
      }
    }

    if (ok) {
      toast.success(
        bulkAction.kind === "delete"
          ? `Deleted ${ok} artisan${ok === 1 ? "" : "s"}`
          : `Marked ${ok} artisan${ok === 1 ? "" : "s"} as ${bulkAction.next}`,
      );
    }
    if (fail) toast.error(`${fail} artisan${fail === 1 ? "" : "s"} failed`);

    setBulkAction(null);
    setReason("");
    setIsSubmitting(false);
    load(pagination.page, statusFilter);
  };

  return (
    <AdminLayout>
      <div className={redesignEnabled ? "admin-page-redesign admin-artisans-redesign space-y-6" : "space-y-6"}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-3xl font-display font-bold text-foreground">Artisans</h1>
            <p className="mt-1 text-muted-foreground">
              Review, approve, reject, or permanently delete artisan accounts
            </p>
            {!redesignEnabled && <p className="text-xs text-muted-foreground/60 mt-1 font-mono">GET /admin/artisans</p>}
          </div>
          <Button data-testid="add-artisan-btn" onClick={() => setCreateOpen(true)} className="gap-2">
            <Plus className="h-4 w-4" />
            Add Artisan
          </Button>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4" data-testid="admin-artisan-filters">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search name, email or brand…"
              value={search}
              data-testid="admin-artisan-search"
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
                setSelected(new Set());
              }}
              className="pl-10 border-input bg-card"
            />
          </div>
          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as ApprovalStatus | "all")}
          >
            <SelectTrigger className="w-full bg-card" data-testid="admin-artisan-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-card">
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={categoryFilter}
            onValueChange={(value) => {
              setCategoryFilter(value);
              setCurrentPage(1);
            }}
          >
            <SelectTrigger className="w-full bg-card" data-testid="admin-artisan-category">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent className="bg-card">
              <SelectItem value="all">All categories</SelectItem>
              {categoryOptions.map((value) => (
                <SelectItem key={value} value={value}>{value}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={countryFilter}
            onValueChange={(value) => {
              setCountryFilter(value);
              setStateFilter("all");
              setCurrentPage(1);
            }}
          >
            <SelectTrigger className="w-full bg-card" data-testid="admin-artisan-country">
              <SelectValue placeholder="Country" />
            </SelectTrigger>
            <SelectContent className="bg-card">
              <SelectItem value="all">All countries</SelectItem>
              {countries.map((country) => (
                <SelectItem key={country.code} value={country.name}>{country.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={stateFilter}
            onValueChange={(value) => {
              setStateFilter(value);
              setCurrentPage(1);
            }}
            disabled={countryFilter === "all"}
          >
            <SelectTrigger className="w-full bg-card" data-testid="admin-artisan-state">
              <SelectValue placeholder="State" />
            </SelectTrigger>
            <SelectContent className="bg-card">
              <SelectItem value="all">All states</SelectItem>
              {countryStates.map((state) => (
                <SelectItem key={state} value={state}>{state}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            placeholder="City"
            value={cityFilter}
            data-testid="admin-artisan-city"
            onChange={(e) => {
              setCityFilter(e.target.value);
              setCurrentPage(1);
            }}
          />
          <div className="space-y-1">
            <Label htmlFor="admin-artisan-created">Created</Label>
            <Select
              value={createdPreset}
              onValueChange={(value) => {
                setCreatedPreset(value as CreatedPreset);
                setCurrentPage(1);
              }}
            >
              <SelectTrigger id="admin-artisan-created" className="w-full bg-card" data-testid="admin-artisan-created">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-card">
                <SelectItem value="any">Any time</SelectItem>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="7">Last 7 days</SelectItem>
                <SelectItem value="30">Last 30 days</SelectItem>
                <SelectItem value="month">This month</SelectItem>
                <SelectItem value="custom">Custom range</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {createdPreset === "custom" ? (
            <div className="grid grid-cols-2 gap-2 md:col-span-2">
              <div className="space-y-1">
                <Label htmlFor="admin-artisan-date-from">From</Label>
                <Input
                  id="admin-artisan-date-from"
                  type="date"
                  data-testid="admin-artisan-date-from"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="admin-artisan-date-to">To</Label>
                <Input
                  id="admin-artisan-date-to"
                  type="date"
                  data-testid="admin-artisan-date-to"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>
            </div>
          ) : null}
          {filtersActive ? (
            <Button type="button" variant="ghost" data-testid="admin-artisan-clear" onClick={clearDirectoryFilters}>
              Clear filters
            </Button>
          ) : null}
        </div>
        {createdSummary ? (
          <p className="text-sm text-muted-foreground" data-testid="admin-artisan-created-summary">
            Showing artisans {createdSummary.replace(/^Created/, "created")}.
          </p>
        ) : null}

        {selectedCount > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-3">
            <span className="text-sm font-medium mr-2">
              {selectedCount} selected
            </span>
            <Button
              size="sm"
              variant="outline"
              className="gap-1"
              onClick={() => setBulkAction({ kind: "status", next: "approved" })}
            >
              <Check className="h-4 w-4" /> Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-1 text-destructive"
              onClick={() => setBulkAction({ kind: "status", next: "rejected" })}
            >
              <X className="h-4 w-4" /> Reject
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-1 text-destructive"
              onClick={() => setBulkAction({ kind: "delete" })}
            >
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </Button>
          </div>
        )}

        <Card className="admin-artisans-table-card border-border bg-card overflow-hidden">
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
                      checked={allFilteredSelected}
                      onCheckedChange={(v) => toggleAllFiltered(v === true)}
                      aria-label="Select all on this page"
                    />
                  </TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Brand</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-12">
                      No artisans match these filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((row) => (
                    <TableRow key={row.id} data-state={selected.has(row.id) ? "selected" : undefined}>
                      <TableCell>
                        <Checkbox
                          checked={selected.has(row.id)}
                          onCheckedChange={(v) => toggleOne(row.id, v === true)}
                          aria-label={`Select ${row.brandName || row.name}`}
                        />
                      </TableCell>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      <TableCell>{row.brandName || row.businessName}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {row.email}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(row.status)} className="capitalize">
                          {row.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(row.createdAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button asChild size="sm" variant="ghost">
                            <Link to={`/admin/artisans/${row.id}`}>
                              <Eye className="h-4 w-4" />
                            </Link>
                          </Button>
                          {row.status !== "approved" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1"
                              onClick={() => setActionRow({ row, next: "approved" })}
                            >
                              <Check className="h-4 w-4" /> Approve
                            </Button>
                          )}
                          {row.status !== "rejected" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1 text-destructive"
                              onClick={() => setActionRow({ row, next: "rejected" })}
                            >
                              <X className="h-4 w-4" /> Reject
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="gap-1 text-destructive hover:text-destructive"
                            onClick={() => setRemoveRow(row)}
                            aria-label={`Delete ${row.brandName || row.name}`}
                          >
                            <Trash2 className="h-4 w-4" /> Delete
                          </Button>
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
          <div className="admin-artisans-mobile-list" aria-label="Artisan records">
            {filtered.length === 0 ? <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">No artisans match these filters.</div> : filtered.map((row) => (
              <article key={row.id} className="rounded-lg border bg-card p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{row.brandName || row.businessName || row.name}</p>
                    <p className="text-xs text-muted-foreground">Artisan ID: #{row.id} · {row.name}</p>
                    <p className="truncate text-sm text-muted-foreground">{row.email}</p>
                  </div>
                  <Button asChild size="sm" variant="outline"><Link to={`/admin/artisans/${row.id}`}><Eye className="mr-1 h-4 w-4" />View</Link></Button>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Badge variant={statusVariant(row.status)} className="capitalize">{row.status}</Badge>
                  <span className="text-xs text-muted-foreground">Created {new Date(row.createdAt).toLocaleDateString()}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {row.status !== "approved" && <Button size="sm" variant="outline" onClick={() => setActionRow({ row, next: "approved" })}><Check className="mr-1 h-4 w-4" />Approve</Button>}
                  {row.status !== "rejected" && <Button size="sm" variant="outline" className="text-destructive" onClick={() => setActionRow({ row, next: "rejected" })}><X className="mr-1 h-4 w-4" />Reject</Button>}
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRemoveRow(row)}><Trash2 className="mr-1 h-4 w-4" />Delete</Button>
                </div>
              </article>
            ))}
          </div>
        )}

        {pagination.totalItems > 0 && <AdminListPagination page={pagination.page} pageSize={pagination.pageSize} totalItems={pagination.totalItems} onPageChange={(next) => { setCurrentPage(next); setSelected(new Set()); }} onPageSizeChange={(size) => { setPageSize(size); setCurrentPage(1); setSelected(new Set()); }} label="artisans" />}
      </div>

      <Dialog
        open={!!actionRow}
        onOpenChange={(o) => {
          if (!o) {
            setActionRow(null);
            setReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {actionRow?.next === "approved" ? "Approve" : "Reject"}{" "}
              {actionRow?.row.brandName || actionRow?.row.name}
            </DialogTitle>
            <DialogDescription>
              {actionRow?.next === "approved"
                ? "The artisan will be able to publish products immediately."
                : "Provide a reason — it will be stored on the artisan profile."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              actionRow?.next === "rejected"
                ? "Reason for rejection (required)"
                : "Optional note"
            }
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setActionRow(null)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              onClick={handleAction}
              disabled={
                isSubmitting ||
                (actionRow?.next === "rejected" && !reason.trim())
              }
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!bulkAction}
        onOpenChange={(o) => {
          if (!o) {
            setBulkAction(null);
            setReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {bulkAction?.kind === "delete"
                ? `Delete ${selectedCount} artisan${selectedCount === 1 ? "" : "s"}`
                : bulkAction?.kind === "status" && bulkAction.next === "approved"
                ? `Approve ${selectedCount} artisan${selectedCount === 1 ? "" : "s"}`
                : `Reject ${selectedCount} artisan${selectedCount === 1 ? "" : "s"}`}
            </DialogTitle>
            <DialogDescription>
              {bulkAction?.kind === "delete"
                ? "This permanently removes the selected artisan accounts and their marketplace presence. This cannot be undone."
                : bulkAction?.kind === "status" && bulkAction.next === "approved"
                ? "Selected artisans will become visible to customers."
                : "Provide a shared reason applied to every selected artisan."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              bulkAction?.kind === "status" && bulkAction.next === "rejected"
                ? "Reason for rejection (required)"
                : "Optional note"
            }
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setBulkAction(null)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              variant={bulkAction?.kind === "delete" ? "destructive" : "default"}
              onClick={handleBulk}
              disabled={
                isSubmitting ||
                (bulkAction?.kind === "status" &&
                  bulkAction.next === "rejected" &&
                  !reason.trim())
              }
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add artisan</DialogTitle>
            <DialogDescription>Create a new artisan account (POST /admin/artisans).</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="firstName">First name</Label>
                <Input
                  id="firstName"
                  name="firstName"
                  placeholder={ARTISAN_NAME_PLACEHOLDER}
                  value={createForm.firstName}
                  onChange={(e) => setCreateForm({ ...createForm, firstName: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last name</Label>
                <Input
                  id="lastName"
                  name="lastName"
                  value={createForm.lastName}
                  onChange={(e) => setCreateForm({ ...createForm, lastName: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                value={createForm.password}
                onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Same rules as registration: 8+ chars, upper, lower, number, special character.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="businessName">Business name</Label>
              <Input
                id="businessName"
                name="businessName"
                placeholder={ARTISAN_BUSINESS_PLACEHOLDER}
                value={createForm.businessName}
                onChange={(e) => setCreateForm({ ...createForm, businessName: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">{ARTISAN_NAMING_HELP}</p>
            </div>
            <div className="space-y-2">
              <Label>Service categories</Label>
              <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto border rounded-md p-2">
                {serviceCategories.map((cat) => {
                  const checked = createForm.serviceCategories.includes(cat.name);
                  return (
                    <label key={cat.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(v) => {
                          setCreateForm((prev) => ({
                            ...prev,
                            serviceCategories: v
                              ? [...prev.serviceCategories, cat.name]
                              : prev.serviceCategories.filter((c) => c !== cat.name),
                          }));
                        }}
                      />
                      {cat.name}
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Country</Label>
              <Select
                value={createForm.country}
                onValueChange={(v) => setCreateForm({ ...createForm, country: v, state: "" })}
              >
                <SelectTrigger><SelectValue placeholder="Select country" /></SelectTrigger>
                <SelectContent>
                  {countries.map((c) => (
                    <SelectItem key={c.code} value={c.code}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>State</Label>
                <Select
                  value={createForm.state}
                  onValueChange={(v) => setCreateForm({ ...createForm, state: v })}
                  disabled={!createForm.country}
                >
                  <SelectTrigger><SelectValue placeholder="State" /></SelectTrigger>
                  <SelectContent>
                    {createStates.map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="city">City</Label>
                <Input
                  id="city"
                  name="city"
                  value={createForm.city}
                  onChange={(e) => setCreateForm({ ...createForm, city: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button
              data-testid="create-artisan-submit"
              onClick={handleCreateArtisan}
              disabled={creating}
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create artisan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!removeRow}
        onOpenChange={(o) => {
          if (!o) {
            setRemoveRow(null);
            setReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete "{removeRow?.brandName || removeRow?.name}"?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the artisan account from the admin portal and
              marketplace. Products owned by this artisan may also become unavailable.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Optional reason (audit)"
            className="mt-2"
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleRemove();
              }}
              disabled={isSubmitting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete permanently"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
};

export default Artisans;
