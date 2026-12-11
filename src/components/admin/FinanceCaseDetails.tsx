import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { adminOrdersService, ordersService, type ArtisanPayoutBundle } from "@/lib/apiServices";
import { useAuth } from "@/contexts/AuthContext";

export const FinanceCaseDetails = ({ orderId }: { orderId: number }) => {
  const [bundle, setBundle] = useState<ArtisanPayoutBundle | null>(null);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [exceptionApproved, setExceptionApproved] = useState(false);
  const [payee, setPayee] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();
  const capabilities = new Set(user?.adminCapabilities ?? []);

  const load = async () => {
    const next = await ordersService.getArtisanPayout(String(orderId));
    setBundle(next);
    if (!amount && next?.payout?.requestedAmount != null) setAmount(String(next.payout.requestedAmount));
  };
  useEffect(() => { void load().catch(() => toast.error("Unable to load Finance case")); }, [orderId]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try { await action(); toast.success(success); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Finance action failed"); }
    finally { setBusy(false); }
  };

  const payout = bundle?.payout;
  return <Card data-testid="finance-case-details"><CardHeader><CardTitle>Finance case · Order #{orderId}</CardTitle></CardHeader><CardContent className="space-y-4 text-sm">
    <div className="grid gap-2 sm:grid-cols-3"><p>Funding: <b>{payout?.fundingRequired ? "Required" : "Not required"}</b></p><p>Status: <b className="capitalize">{payout?.status?.replace(/_/g, " ") ?? "—"}</b></p><p>Requested: <b>{payout?.requestedAmount == null ? "—" : `₦${Number(payout.requestedAmount).toLocaleString()}`}</b></p></div>
    {capabilities.has("payout_amount_approve") ? <div className="rounded border p-3 space-y-2"><h3 className="font-medium">Funding approval</h3><Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Approved amount" /><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason or exception note" /><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={exceptionApproved} onChange={(e) => setExceptionApproved(e.target.checked)} />Exception approval (only when policy requires it)</label><Button disabled={busy} onClick={() => run(() => adminOrdersService.approvePayoutAmount(orderId, { approvedAmount: Number(amount), currency: payout?.currency ?? "NGN", reason: reason.trim() || undefined, exceptionApproved: exceptionApproved || undefined, exceptionReason: exceptionApproved ? reason.trim() || undefined : undefined }), "Funding approval saved")}>Approve funding</Button></div> : null}
    {capabilities.has("payout_transfer_record") ? <div className="rounded border p-3 space-y-2"><h3 className="font-medium">Transfer recording</h3><Input value={payee} onChange={(e) => setPayee(e.target.value)} placeholder="Payee name" /><Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="External transfer reference" /><Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Transfer amount" /><Button disabled={busy} onClick={() => run(() => adminOrdersService.recordPayoutTransfer(orderId, { amount: Number(amount), currency: payout?.currency ?? "NGN", transferDate: new Date().toISOString(), payeeName: payee.trim(), externalReference: reference.trim() }, []), "Transfer recorded")}>Record transfer</Button></div> : null}
    {(payout?.transfers ?? []).map((transfer) => <div key={transfer.id} className="rounded border p-3 space-y-2"><p>Transfer #{transfer.id} · {transfer.amount.toLocaleString()} {transfer.currency} · {transfer.status}</p>{transfer.status === "recorded" && capabilities.has("payout_transfer_verify") ? <><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Independent verification notes" /><Button disabled={busy} onClick={() => run(() => adminOrdersService.verifyPayoutTransfer(orderId, transfer.id, { notes: notes.trim() }, []), "Transfer verified")}>Verify transfer</Button></> : null}</div>)}
    {capabilities.has("payout_dispute") || capabilities.has("payout_mark_not_required") ? <div className="rounded border p-3 space-y-2"><h3 className="font-medium">Dispute or reversal</h3><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Audit notes" /><div className="flex gap-2">{capabilities.has("payout_dispute") ? <Button variant="outline" disabled={busy} onClick={() => run(() => adminOrdersService.disputePayout(orderId, { notes: notes.trim(), reverse: false }), "Payout disputed")}>Dispute</Button> : null}{capabilities.has("payout_mark_not_required") ? <Button variant="destructive" disabled={busy} onClick={() => run(() => adminOrdersService.disputePayout(orderId, { notes: notes.trim(), reverse: true }), "Payout reversed")}>Reverse</Button> : null}</div></div> : null}
  </CardContent></Card>;
};
