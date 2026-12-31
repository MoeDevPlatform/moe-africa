import { useEffect, useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { adminDisputesService, type Dispute } from "@/lib/apiServices";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import AdminListPagination from "@/components/admin/AdminListPagination";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const Disputes = () => {
  const redesignEnabled = useAdminRedesign();
  const [rows, setRows] = useState<Dispute[]>([]);
  const [loading, setLoading] = useState(true);
  const [resolutionDraft, setResolutionDraft] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [selectedCase, setSelectedCase] = useState<Dispute | null>(null);

  const load = () => {
    setLoading(true);
    adminDisputesService
      .list({ page, pageSize, ...(status !== "all" ? { status } : {}), ...(query.trim() ? { q: query.trim() } : {}) })
      .then((res) => { setRows(Array.isArray(res) ? res : res.data ?? []); setTotalItems(Array.isArray(res) ? res.length : res.pagination?.totalItems ?? res.total ?? 0); })
      .catch((e: Error) => toast.error(e.message || "Failed to load disputes"))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [page, pageSize, status, query]);

  const update = async (id: string, status: string) => {
    setSavingId(id);
    try {
      await adminDisputesService.update(id, {
        status,
        resolution: resolutionDraft[id],
      });
      toast.success("Dispute updated");
      load();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Update failed");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <AdminLayout>
      <div className={redesignEnabled ? "admin-page-redesign admin-disputes-redesign space-y-6" : "space-y-6"}>
        <div>
          <h1 className="text-3xl font-display font-bold">Disputes</h1>
          <p className="text-muted-foreground mt-1">
            Customer order problem reports
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Input data-testid="admin-disputes-search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder="Search order, customer, issue or description" />
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
            <SelectTrigger className="sm:w-48"><SelectValue placeholder="All statuses" /></SelectTrigger>
            <SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="open">Open</SelectItem><SelectItem value="under_review">Under review</SelectItem><SelectItem value="resolved">Resolved</SelectItem><SelectItem value="closed">Closed</SelectItem></SelectContent>
          </Select>
        </div>

        {loading ? (
          <Skeleton className="h-48 w-full" />
        ) : rows.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              No disputes yet.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
          <div className="hidden overflow-x-auto rounded-lg border lg:block">
            <table className="w-full text-left text-sm"><thead className="border-b bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-3">Case</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Issue</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Submitted</th><th className="px-4 py-3 text-right">Action</th></tr></thead><tbody className="divide-y">{rows.map((d) => <tr key={d.id}><td className="px-4 py-3 font-medium">Order #{d.orderId}<p className="text-xs text-muted-foreground">Case #{d.id}</p></td><td className="px-4 py-3">Customer #{d.customerId}</td><td className="px-4 py-3">{d.issueType}</td><td className="px-4 py-3"><Badge variant="secondary" className="capitalize">{d.status.replace(/_/g, " ")}</Badge></td><td className="px-4 py-3 text-xs text-muted-foreground">{new Date(d.createdAt).toLocaleDateString()}</td><td className="px-4 py-3 text-right"><Button variant="outline" size="sm" onClick={() => setSelectedCase(d)}>View case</Button></td></tr>)}</tbody></table>
          </div>
          <div className="grid gap-4 lg:hidden">
            {rows.map((d) => (
              <Card key={d.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                  <div>
                  <CardTitle className="text-base">
                      Order #{d.orderId} · {d.issueType}
                  </CardTitle>
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(d.createdAt).toLocaleString()} · customer {d.customerId}
                    </p>
                  </div><Button variant="outline" size="sm" onClick={() => setSelectedCase(d)}>View case</Button>
                  <Badge variant="secondary" className="capitalize">
                    {d.status.replace(/_/g, " ")}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm">{d.description}</p>
                  <Textarea
                    placeholder="Resolution note"
                    value={resolutionDraft[d.id] ?? d.resolution ?? ""}
                    onChange={(e) =>
                      setResolutionDraft((prev) => ({ ...prev, [d.id]: e.target.value }))
                    }
                  />
                  <div className="flex flex-wrap gap-2 items-center">
                    <Select
                      defaultValue={d.status}
                      onValueChange={(v) => update(d.id, v)}
                    >
                      <SelectTrigger className="w-44">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="under_review">Under review</SelectItem>
                        <SelectItem value="resolved">Resolved</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={savingId === d.id}
                      onClick={() => update(d.id, d.status)}
                    >
                      {savingId === d.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "Save note"
                      )}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          </div>
        )}
        {totalItems > 0 ? <AdminListPagination page={page} pageSize={pageSize} totalItems={totalItems} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} /> : null}
      </div>
      <Dialog open={!!selectedCase} onOpenChange={(open) => !open && setSelectedCase(null)}>
        <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
          {selectedCase ? <><DialogHeader><DialogTitle>Dispute case · Order #{selectedCase.orderId}</DialogTitle><DialogDescription>Submitted {new Date(selectedCase.createdAt).toLocaleString()} · Status {selectedCase.status.replace(/_/g, " ")}</DialogDescription></DialogHeader><div className="space-y-4 text-sm"><div className="grid gap-3 sm:grid-cols-2"><div><p className="text-xs uppercase tracking-wide text-muted-foreground">Customer</p><p className="font-medium">Customer #{selectedCase.customerId}</p></div><div><p className="text-xs uppercase tracking-wide text-muted-foreground">Issue</p><p className="font-medium">{selectedCase.issueType}</p></div></div><div className="rounded-lg border bg-muted/20 p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">Customer complaint</p><p className="mt-1 whitespace-pre-wrap">{selectedCase.description}</p></div>{selectedCase.resolution ? <div className="rounded-lg border p-4"><p className="text-xs uppercase tracking-wide text-muted-foreground">Previous decision</p><p className="mt-1 whitespace-pre-wrap">{selectedCase.resolution}</p></div> : null}<Textarea placeholder="Resolution note" value={resolutionDraft[selectedCase.id] ?? selectedCase.resolution ?? ""} onChange={(e) => setResolutionDraft((prev) => ({ ...prev, [selectedCase.id]: e.target.value }))} /><div className="flex flex-wrap gap-2"><Select defaultValue={selectedCase.status} onValueChange={(value) => { void update(selectedCase.id, value); setSelectedCase(null); }}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">Open</SelectItem><SelectItem value="under_review">Under review</SelectItem><SelectItem value="resolved">Resolved</SelectItem><SelectItem value="closed">Closed</SelectItem></SelectContent></Select><Button variant="outline" onClick={() => { void update(selectedCase.id, selectedCase.status); setSelectedCase(null); }}>Save note</Button></div><p className="text-xs text-muted-foreground">Existing authorised resolution controls only. No new compensation or refund policy is introduced here.</p></div></> : null}
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
};

export default Disputes;
