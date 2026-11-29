import type { VerificationDocumentType } from "@/lib/apiServices";

/**
 * Document-specific, clearly illustrative layouts. Fields are labelled
 * placeholders ("Full name", "Issue date") — never realistic values, seals,
 * numbers or anything resembling a genuine official document.
 */
interface Props { type: VerificationDocumentType; customName?: string }

const Field = ({ x, y, w, label, highlight = true }: { x: number; y: number; w: number; label: string; highlight?: boolean }) => (
  <g>
    <rect x={x} y={y} width={w} height="14" rx="3" fill={highlight ? "hsl(var(--primary) / 0.12)" : "hsl(var(--muted-foreground) / 0.15)"} stroke={highlight ? "hsl(var(--primary))" : "none"} strokeDasharray="3 2" />
    <text x={x + 5} y={y + 10} fontSize="8" fill="hsl(var(--foreground))">{label}</text>
  </g>
);

const Lines = ({ x, y, n, w }: { x: number; y: number; n: number; w: number }) => (
  <>{Array.from({ length: n }, (_, i) => <rect key={i} x={x} y={y + i * 9} width={i === n - 1 ? w * 0.6 : w} height="4" rx="2" fill="hsl(var(--muted-foreground) / 0.2)" />)}</>
);

const Watermark = () => (
  <text x="150" y="112" textAnchor="middle" transform="rotate(-16 150 112)" fontSize="26" fontWeight="700" fill="hsl(var(--destructive) / 0.28)" letterSpacing="4">ILLUSTRATIVE</text>
);

const DocumentSampleIllustration = ({ type, customName }: Props) => {
  const name = customName?.trim() || "Your document title";
  let body: JSX.Element;
  let caption: string;

  if (type === "id") {
    caption = "Identity document: photo, full name, document number and expiry must be readable.";
    body = (
      <>
        <rect x="40" y="40" width="220" height="140" rx="12" fill="hsl(var(--card))" stroke="hsl(var(--border))" />
        <rect x="40" y="40" width="220" height="22" rx="12" fill="hsl(var(--muted))" />
        <text x="150" y="55" textAnchor="middle" fontSize="8" fill="hsl(var(--muted-foreground))">ISSUING COUNTRY / AUTHORITY</text>
        <rect x="54" y="74" width="58" height="72" rx="6" fill="hsl(var(--primary) / 0.12)" stroke="hsl(var(--primary))" strokeDasharray="3 2" />
        <circle cx="83" cy="100" r="12" fill="hsl(var(--muted-foreground) / 0.3)" />
        <path d="M63 140 Q83 114 103 140" fill="hsl(var(--muted-foreground) / 0.3)" />
        <text x="83" y="158" textAnchor="middle" fontSize="7" fill="hsl(var(--foreground))">Photo</text>
        <Field x={122} y={74} w={124} label="Full name" />
        <Field x={122} y={94} w={124} label="Date of birth" highlight={false} />
        <Field x={122} y={114} w={124} label="Document number" />
        <Field x={122} y={134} w={124} label="Expiry date" />
        <text x="150" y="172" textAnchor="middle" fontSize="7" fill="hsl(var(--muted-foreground))">All four corners visible · no glare</text>
      </>
    );
  } else if (type === "address_proof") {
    caption = "Proof of address: your name, full address, issuer and a date within the last 3 months.";
    body = (
      <>
        <rect x="70" y="14" width="160" height="196" rx="4" fill="hsl(var(--card))" stroke="hsl(var(--border))" />
        <Field x={82} y={24} w={70} label="Issuer name" />
        <Field x={164} y={24} w={56} label="Issue date" />
        <Field x={82} y={50} w={100} label="Your full name" />
        <Field x={82} y={68} w={136} label="Street address" />
        <Field x={82} y={86} w={136} label="City, State" />
        <rect x="82" y="112" width="136" height="54" rx="3" fill="hsl(var(--muted) / 0.6)" />
        <Lines x={88} y={120} n={5} w={124} />
        <Lines x={82} y={176} n={3} w={136} />
      </>
    );
  } else if (type === "cac") {
    caption = "Business registration: registered name, registration number and date must be readable.";
    body = (
      <>
        <rect x="56" y="16" width="188" height="192" rx="4" fill="hsl(var(--card))" stroke="hsl(var(--border))" />
        <rect x="64" y="24" width="172" height="176" rx="2" fill="none" stroke="hsl(var(--border))" strokeDasharray="2 2" />
        <text x="150" y="44" textAnchor="middle" fontSize="9" fontWeight="600" fill="hsl(var(--muted-foreground))">REGISTRATION AUTHORITY</text>
        <Lines x={96} y={54} n={2} w={108} />
        <Field x={78} y={78} w={144} label="Registered business name" />
        <Field x={78} y={100} w={90} label="Registration no." />
        <Field x={174} y={100} w={48} label="Date" />
        <Lines x={78} y={128} n={4} w={144} />
        <Field x={78} y={170} w={70} label="Signatory" highlight={false} />
      </>
    );
  } else {
    caption = customName?.trim()
      ? `"${customName.trim()}": show the holder, issuer, what it certifies and its dates.`
      : "Name the document first, then show the holder, issuer, what it certifies and its dates.";
    body = (
      <>
        <rect x="40" y="30" width="220" height="160" rx="6" fill="hsl(var(--card))" stroke="hsl(var(--border))" />
        <rect x="48" y="38" width="204" height="144" rx="4" fill="none" stroke="hsl(var(--accent))" strokeWidth="2" />
        <text x="150" y="60" textAnchor="middle" fontSize="11" fontWeight="600" fill="hsl(var(--foreground))">{name.length > 34 ? `${name.slice(0, 33)}…` : name}</text>
        <Field x={80} y={72} w={140} label="Holder / business name" />
        <Field x={80} y={92} w={140} label="Qualification or licence" />
        <Field x={60} y={150} w={80} label="Issued by" />
        <Field x={160} y={150} w={80} label="Valid until" />
        <Lines x={80} y={116} n={3} w={140} />
      </>
    );
  }

  return (
    <figure className="space-y-1">
      <svg viewBox="0 0 300 220" role="img" aria-label={`Illustrative layout: ${caption}`} className="h-auto w-full max-w-[300px] rounded-md border bg-muted/40">
        {body}
        <Watermark />
      </svg>
      <figcaption className="text-xs text-muted-foreground">SAMPLE · illustrative only, not a real document. {caption}</figcaption>
    </figure>
  );
};

export default DocumentSampleIllustration;
