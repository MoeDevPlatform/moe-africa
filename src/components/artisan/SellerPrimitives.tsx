import { Link } from "react-router-dom";
import { AlertCircle, ArrowRight, CheckCircle2, Inbox, Package, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export const SellerMetricCard = ({
  label,
  value,
  hint,
  href,
  unavailable = false,
}: {
  label: string;
  value: string | number | null | undefined;
  hint?: string;
  href?: string;
  unavailable?: boolean;
}) => {
  const body = (
    <Card className="seller-metric-card">
      <CardContent className="p-4">
        <p className="seller-eyebrow">{label}</p>
        <p className="seller-metric-value">{unavailable || value == null ? "—" : value}</p>
        {hint ? <p className="seller-muted">{hint}</p> : null}
      </CardContent>
    </Card>
  );
  return href ? <Link to={href} className="seller-card-link">{body}</Link> : body;
};

export const SellerStatusBadge = ({ status, children }: { status?: string | null; children?: React.ReactNode }) => {
  const value = children ?? (status || "Unavailable").replace(/_/g, " ");
  const normalized = (status || "").toLowerCase();
  const tone = normalized.includes("reject") || normalized.includes("cancel") || normalized.includes("overdue")
    ? "destructive"
    : normalized.includes("approved") || normalized.includes("deliver") || normalized.includes("complete")
      ? "success"
      : "neutral";
  return <Badge className={`seller-status seller-status-${tone}`} variant="outline">{value}</Badge>;
};

export const SellerLoadingState = ({ label = "Loading your workspace…" }: { label?: string }) => (
  <Card className="seller-state-card" role="status" aria-label={label}>
    <Skeleton className="h-5 w-48" />
    <Skeleton className="mt-3 h-4 w-72 max-w-full" />
  </Card>
);

export const SellerEmptyState = ({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) => (
  <Card className="seller-state-card text-center">
    <Package className="mx-auto h-8 w-8 text-primary/60" aria-hidden="true" />
    <h3 className="mt-3 font-display text-lg font-semibold">{title}</h3>
    <p className="seller-muted mx-auto mt-1 max-w-md">{description}</p>
    {action ? <div className="mt-4">{action}</div> : null}
  </Card>
);

export const SellerErrorState = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <Card className="seller-state-card seller-state-error" role="alert">
    <AlertCircle className="h-5 w-5" aria-hidden="true" />
    <div className="min-w-0 flex-1"><p className="font-medium">We couldn’t load this section</p><p className="text-sm opacity-80">{message}</p></div>
    {onRetry ? <Button variant="outline" size="sm" onClick={onRetry}><RefreshCw className="mr-2 h-4 w-4" />Retry</Button> : null}
  </Card>
);

export const SellerAttentionQueue = ({ items, loading = false, unavailable = false }: { items: Array<{ label: string; detail: string; href: string; tone?: "attention" | "waiting" }>; loading?: boolean; unavailable?: boolean }) => (
  <Card className="seller-panel seller-attention-panel">
    <div className="seller-panel-heading"><div><p className="seller-eyebrow">Next actions</p><h2 className="seller-section-title">Attention required</h2></div><Inbox className="h-5 w-5 text-primary" aria-hidden="true" /></div>
    {loading ? (
      <div className="seller-quiet-row" role="status">Checking your outstanding actions…</div>
    ) : unavailable ? (
      <>
        {items.length > 0 ? <div className="seller-attention-list">{items.map((item) => <Link key={`${item.href}-${item.label}`} to={item.href} className={`seller-attention-item seller-attention-${item.tone || "attention"}`}><span><strong>{item.label}</strong><small>{item.detail}</small></span><ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>)}</div> : null}
        <div className="seller-quiet-row seller-quiet-row-warning" role="status">Some outstanding actions are temporarily unavailable. Open Verification to check required documents.</div>
      </>
    ) : items.length === 0 ? (
      <div className="seller-quiet-row"><CheckCircle2 className="h-4 w-4 text-primary" /> <span>Nothing needs your attention right now.</span></div>
    ) : (
      <div className="seller-attention-list">{items.map((item) => <Link key={`${item.href}-${item.label}`} to={item.href} className={`seller-attention-item seller-attention-${item.tone || "attention"}`}><span><strong>{item.label}</strong><small>{item.detail}</small></span><ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>)}</div>
    )}
  </Card>
);
