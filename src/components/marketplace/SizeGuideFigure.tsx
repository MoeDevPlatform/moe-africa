import type { GuideFigure } from "@/lib/sizeGuide";

/** Neutral line illustrations; each shows only the measurement points this product saves. */
interface Props { figure: GuideFigure; keys: string[] }

type Mark = { key: string; d: string; label: [number, number] };

const OUTLINES: Record<GuideFigure, string> = {
  top: "M70 30 L95 22 Q110 34 125 22 L150 30 L180 70 L160 82 L148 64 L148 170 L72 170 L72 64 L60 82 L40 70 Z",
  bottom: "M72 24 L148 24 L156 180 L120 180 L110 70 L100 180 L64 180 Z",
  dress: "M88 22 Q110 34 132 22 L140 70 L128 92 L162 182 L58 182 L92 92 L80 70 Z",
  skirt: "M80 40 L140 40 L170 170 L50 170 Z",
  suit: "M70 22 L95 16 Q110 26 125 16 L150 22 L176 64 L158 74 L148 58 L148 104 L72 104 L72 58 L62 74 L44 64 Z M76 110 L144 110 L150 186 L118 186 L110 136 L102 186 L70 186 Z",
  child: "M110 18 a12 12 0 1 1 0.1 0 M92 44 L128 44 L144 76 L134 82 L128 70 L128 122 L120 184 L104 184 L100 130 L96 184 L80 184 L92 122 L92 70 L86 82 L76 76 Z",
  foot: "M95 20 Q130 18 135 60 L140 150 Q140 186 110 188 Q82 186 84 150 L80 70 Q78 24 95 20 Z",
  ring: "M110 60 a40 40 0 1 1 -0.1 0 Z M110 74 a26 26 0 1 1 -0.1 0 Z",
  belt: "M30 90 L190 90 L190 112 L30 112 Z M150 86 L172 86 L172 116 L150 116 Z",
  generic: "M70 30 L150 30 L150 170 L70 170 Z",
};

const MARKS: Record<GuideFigure, Mark[]> = {
  top: [
    { key: "chest", d: "M74 80 L146 80", label: [110, 76] },
    { key: "bust", d: "M74 80 L146 80", label: [110, 76] },
    { key: "shoulder", d: "M72 34 L148 34", label: [110, 30] },
    { key: "sleeve", d: "M152 32 L178 72", label: [178, 52] },
    { key: "shirt_length", d: "M60 26 L60 170", label: [40, 110] },
    { key: "blouse_length", d: "M60 26 L60 170", label: [40, 110] },
    { key: "jacket_length", d: "M60 26 L60 170", label: [40, 110] },
    { key: "garment_length", d: "M60 26 L60 170", label: [40, 110] },
    { key: "waist", d: "M74 130 L146 130", label: [110, 126] },
    { key: "neck", d: "M98 26 Q110 36 122 26", label: [110, 46] },
  ],
  bottom: [
    { key: "waist", d: "M72 30 L148 30", label: [110, 20] },
    { key: "hips", d: "M70 60 L150 60", label: [110, 56] },
    { key: "seat", d: "M70 60 L150 60", label: [110, 56] },
    { key: "inseam", d: "M108 76 L102 178", label: [92, 130] },
    { key: "outseam", d: "M162 24 L170 180", label: [184, 100] },
  ],
  dress: [
    { key: "bust", d: "M86 50 L134 50", label: [110, 46] },
    { key: "chest", d: "M86 50 L134 50", label: [110, 46] },
    { key: "waist", d: "M90 86 L130 86", label: [110, 82] },
    { key: "hips", d: "M80 116 L140 116", label: [110, 112] },
    { key: "dress_length", d: "M50 22 L50 182", label: [32, 100] },
    { key: "garment_length", d: "M50 22 L50 182", label: [32, 100] },
  ],
  skirt: [
    { key: "waist", d: "M80 34 L140 34", label: [110, 28] },
    { key: "hips", d: "M72 74 L148 74", label: [110, 70] },
    { key: "skirt_length", d: "M40 40 L40 170", label: [24, 104] },
  ],
  suit: [
    { key: "chest", d: "M74 50 L146 50", label: [110, 46] },
    { key: "bust", d: "M74 50 L146 50", label: [110, 46] },
    { key: "shoulder", d: "M72 26 L148 26", label: [110, 12] },
    { key: "sleeve", d: "M152 26 L176 64", label: [180, 44] },
    { key: "waist", d: "M74 96 L146 96", label: [110, 92] },
    { key: "hips", d: "M72 120 L148 120", label: [110, 132] },
    { key: "inseam", d: "M110 138 L104 186", label: [92, 166] },
    { key: "garment_length", d: "M58 18 L58 104", label: [40, 62] },
  ],
  child: [
    { key: "height", d: "M60 6 L60 184", label: [44, 96] },
    { key: "chest", d: "M92 60 L128 60", label: [110, 56] },
    { key: "waist", d: "M92 110 L128 110", label: [110, 106] },
    { key: "inseam", d: "M108 132 L104 184", label: [124, 160] },
    { key: "garment_length", d: "M152 44 L152 122", label: [170, 84] },
    { key: "dress_length", d: "M152 44 L152 122", label: [170, 84] },
    { key: "skirt_length", d: "M152 44 L152 122", label: [170, 84] },
    { key: "jacket_length", d: "M152 44 L152 122", label: [170, 84] },
  ],
  foot: [
    { key: "foot_length", d: "M160 20 L160 188", label: [180, 104] },
    { key: "foot_width", d: "M82 70 L138 70", label: [110, 62] },
  ],
  ring: [{ key: "ring_size", d: "M84 100 L136 100", label: [110, 94] }],
  belt: [{ key: "waist", d: "M30 130 L190 130", label: [110, 146] }],
  generic: [],
};

const SHORT: Record<string, string> = {
  chest: "Chest", bust: "Bust", waist: "Waist", hips: "Hips", seat: "Seat", shoulder: "Shoulder", sleeve: "Sleeve",
  neck: "Neck", inseam: "Inseam", outseam: "Outseam", height: "Height", foot_length: "Length", foot_width: "Width",
  ring_size: "Inner Ø", shirt_length: "Length", blouse_length: "Length", dress_length: "Length", skirt_length: "Length",
  jacket_length: "Length", garment_length: "Length",
};

const SizeGuideFigure = ({ figure, keys }: Props) => {
  const seen = new Set<string>();
  const marks = MARKS[figure].filter((mark) => {
    if (!keys.includes(mark.key)) return false;
    const id = mark.d;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  return (
    <svg viewBox="0 0 220 200" role="img" aria-label={`Measurement points: ${marks.map((m) => SHORT[m.key] ?? m.key).join(", ") || "none"}`} className="h-auto w-full max-w-[260px]">
      <path d={OUTLINES[figure]} fill="hsl(var(--muted))" stroke="hsl(var(--muted-foreground))" strokeWidth="1.5" fillRule="evenodd" strokeLinejoin="round" />
      {marks.map((mark) => (
        <g key={mark.key}>
          <path d={mark.d} stroke="hsl(var(--primary))" strokeWidth="2" strokeDasharray="4 3" fill="none" markerStart="url(#sg-end)" markerEnd="url(#sg-end)" />
          <text x={mark.label[0]} y={mark.label[1]} textAnchor="middle" fontSize="9" fontWeight="600" fill="hsl(var(--primary))" paintOrder="stroke" stroke="hsl(var(--background))" strokeWidth="3">
            {SHORT[mark.key] ?? mark.key}
          </text>
        </g>
      ))}
      <defs>
        <marker id="sg-end" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="5" markerHeight="5"><circle cx="3" cy="3" r="2.5" fill="hsl(var(--primary))" /></marker>
      </defs>
    </svg>
  );
};

export default SizeGuideFigure;
