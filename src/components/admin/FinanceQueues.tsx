import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useSearchParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { adminOrdersService, type FinanceQueueCase } from "@/lib/apiServices";
import { useAuth } from "@/contexts/AuthContext";
import { useAdminRedesign } from "@/lib/adminRedesign";

const FinanceQueues = () => {
  const redesignEnabled = useAdminRedesign();
  const [searchParams] = useSearchParams();
  const financeView = searchParams.get("finance") || "overview";
  const [queues, setQueues] = useState<Record<string, FinanceQueueCase[]>>({});
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState<string | null>(null);
  const { user } = useAuth();
  const canRelease = user?.adminCapabilities?.includes("finance_staff_manage") ?? false;
  const load = useCallback(async () => {
    setLoading(true);
    try { setQueues(await adminOrdersService.financeQueues()); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Unable to load Finance queues"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const claim = async (item: FinanceQueueCase) => {
    const key = `${item.stage}-${item.orderId}`;
    setClaiming(key);
    try { await adminOrdersService.claimFinanceStage(item.orderId, item.stage); toast.success("Case claimed"); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Case could not be claimed"); }
    finally { setClaiming(null); }
  };
  const release = async (item: FinanceQueueCase) => {
    const reason = window.prompt("Reason for releasing this claim (required):")?.trim();
    if (!reason) return;
    try { await adminOrdersService.releaseFinanceClaim(item.orderId, item.stage, reason); toast.success("Claim released"); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Claim could not be released"); }
  };
  const sections = ([
    ["Awaiting Funding Approval", "funding", queues.funding ?? []],
    ["Awaiting Transfer Recording", "transfer", queues.transfer ?? []],
    ["Awaiting Verification", "verification", queues.verification ?? []],
  ] as Array<[string, string, FinanceQueueCase[]]>).filter(([, stage]) => financeView === "overview" || (financeView === "pending" && stage === "funding") || (financeView === "verification" && stage === "verification"));
  const title = financeView === "pending" ? "Pending Payouts" : financeView === "verification" ? "Transfers Awaiting Verification" : financeView === "history" ? "Payment History" : "Finance Overview";
  const explanation = financeView === "pending" ? "Funding requests awaiting an authorised amount approval." : financeView === "verification" ? "Recorded transfers awaiting independent verification." : financeView === "history" ? "Completed transfer history is shown when the Finance history endpoint provides it." : "Monitor all Finance stages without changing the underlying order workflow.";
  if (loading) return <Card className="p-6 text-sm text-muted-foreground">Loading Finance queues…</Card>;
  return <div className={redesignEnabled ? "admin-finance-queues-redesign space-y-5" : "space-y-5"} data-testid="finance-queues">
    <div><h2 className="text-2xl font-display font-bold">{title}</h2><p className="mt-1 text-sm text-muted-foreground">{explanation}</p></div>
    <Card className="p-4"><h2 className="font-semibold">My Assigned Cases</h2><p className="text-sm text-muted-foreground mt-1">Only your claimed cases can be processed.</p><div className="mt-3 space-y-2">{(queues.myAssigned ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No assigned cases.</p> : queues.myAssigned.map((c) => <QueueRow key={`${c.stage}-${c.orderId}`} item={c} claiming={claiming} onClaim={claim} canRelease={canRelease} onRelease={release} />)}</div></Card>
    {sections.map(([title, stage, items]) => <Card className="p-4" key={stage}><div className="flex items-center justify-between"><h2 className="font-semibold">{title}</h2><Badge variant="outline">{items.length}</Badge></div><div className="mt-3 space-y-2">{items.length === 0 ? <p className="text-sm text-muted-foreground">No cases awaiting this stage.</p> : items.map((c) => <QueueRow key={`${c.stage}-${c.orderId}`} item={c} claiming={claiming} onClaim={claim} canRelease={canRelease} onRelease={release} />)}</div></Card>)}
    {financeView === "history" ? <Card className="p-6 text-sm text-muted-foreground">No completed Finance history is available from the current queue contract.</Card> : null}
  </div>;
};

const QueueRow = ({ item, claiming, onClaim, canRelease, onRelease }: { item: FinanceQueueCase; claiming: string | null; onClaim: (item: FinanceQueueCase) => void; canRelease: boolean; onRelease: (item: FinanceQueueCase) => void }) => {
  const key = `${item.stage}-${item.orderId}`;
  return <div className="finance-case-row flex flex-wrap items-center justify-between gap-3 rounded border p-3" data-testid={`finance-case-${item.stage}-${item.orderId}`}>
    <div><p className="font-medium">{item.orderReference}{item.isTestOrder ? <Badge className="ml-2" variant="secondary">TEST ORDER</Badge> : null}</p><p className="text-sm">{item.artisanName} · {item.amount == null ? "Amount pending" : `₦${item.amount.toLocaleString()} ${item.currency}`}</p><p className="text-xs text-muted-foreground">{item.claim.userId ? `Assigned to ${item.claim.claimedByName ?? `User ${item.claim.userId}`}` : "Unclaimed"}</p></div>
    <div className="flex gap-2">{!item.claim.userId ? <Button size="sm" disabled={claiming === key} onClick={() => onClaim(item)}>{claiming === key ? "Claiming…" : "Claim Case"}</Button> : null}{canRelease && item.claim.userId ? <Button size="sm" variant="outline" onClick={() => onRelease(item)}>Release</Button> : null}<Button size="sm" variant="outline" asChild><Link to={`/admin/orders/${item.orderId}?financeCase=1`}>View Case</Link></Button></div>
  </div>;
};

export default FinanceQueues;
