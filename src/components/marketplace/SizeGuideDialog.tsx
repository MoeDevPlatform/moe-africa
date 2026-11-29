import { useState } from "react";
import { Info } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { audienceLabel } from "@/lib/productAudience";
import { deriveSizingMode, productTypeLabel, type ProductSizeProfile } from "@/lib/productSizing";
import { convertMeasurement, formatMeasurement, guideFigureFor, populatedDefinitions } from "@/lib/sizeGuide";
import SizeGuideFigure from "@/components/marketplace/SizeGuideFigure";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: ProductSizeProfile;
  selectedSizeId?: string | null;
}

/** Customer size guide: saved chart values plus a product-type-specific measuring illustration. */
const SizeGuideDialog = ({ open, onOpenChange, profile, selectedSizeId }: Props) => {
  const [unit, setUnit] = useState<"cm" | "in">(profile.unit);
  const mode = deriveSizingMode(profile);
  const columns = populatedDefinitions(profile);
  const guideDefs = mode === "made_to_measure" ? profile.measurementDefinitions : columns;
  const figure = guideFigureFor(profile);
  const hasChart = mode === "standard" && profile.sizes.length > 0 && columns.length > 0;
  const modeLabel = mode === "made_to_measure" ? "Made to measure" : mode === "one_size" ? "One size" : "Standard sizes";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1.5rem)] max-w-4xl flex-col gap-4 overflow-hidden p-4 sm:p-6">
        <DialogHeader className="shrink-0 text-left">
          <DialogTitle>Size guide · {productTypeLabel(profile.productType)} ({audienceLabel(profile.audience)})</DialogTitle>
          <DialogDescription>
            {modeLabel} · {profile.sizingSystem}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
          <div className="grid gap-5 md:grid-cols-[240px_minmax(0,1fr)]">
            <figure className="flex flex-col items-center rounded-lg border bg-muted/30 p-3">
              <SizeGuideFigure figure={figure} keys={guideDefs.map((d) => d.key)} />
              <figcaption className="mt-2 text-center text-xs text-muted-foreground">Where to measure</figcaption>
            </figure>

            <div className="min-w-0 space-y-4">
              {hasChart && (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium">Size chart</p>
                  <div role="group" aria-label="Measurement unit" className="inline-flex rounded-md border p-0.5 text-xs">
                    {(["cm", "in"] as const).map((u) => (
                      <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)}
                        className={cn("rounded px-3 py-1", unit === u ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {hasChart ? (
                <div className="max-w-full overflow-x-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/60">
                      <tr>
                        <th scope="col" className="sticky left-0 bg-muted px-3 py-2 text-left">Size</th>
                        {columns.map((d) => (
                          <th key={d.key} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-medium">
                            {d.label}
                            <span className="block text-[10px] font-normal text-muted-foreground">{d.kind === "body" ? "Body" : "Garment"}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {profile.sizes.map((size) => (
                        <tr key={size.id ?? size.label} className={cn("border-t", size.id && size.id === selectedSizeId && "bg-primary/5")}>
                          <th scope="row" className="sticky left-0 bg-background px-3 py-2 text-left">{size.label}</th>
                          {columns.map((d) => (
                            <td key={d.key} className="whitespace-nowrap px-3 py-2">
                              {formatMeasurement(d.key, convertMeasurement(d.key, size.measurements[d.key], profile.unit, unit), unit)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                  {mode === "made_to_measure" && <p>This item is made to your measurements. You'll provide them during customisation — no standard size is needed.</p>}
                  {mode === "one_size" && <p>This item comes in one size. {profile.instructions ? "See the artisan's notes below." : "The artisan hasn't added dimensions."}</p>}
                  {mode === "standard" && <p>The artisan hasn't saved measurements for these sizes yet. Message them before ordering if you're unsure.</p>}
                </div>
              )}

              {profile.instructions && (
                <div className="rounded-lg border p-3 text-sm">
                  <p className="flex items-center gap-2 font-medium"><Info className="h-4 w-4" /> Notes from the artisan</p>
                  <p className="mt-1 whitespace-pre-line text-muted-foreground">{profile.instructions}</p>
                </div>
              )}
            </div>
          </div>

          {guideDefs.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">How to measure</h3>
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {guideDefs.map((d) => (
                  <div key={d.key} className="border-b pb-2 text-sm">
                    <dt className="font-medium">{d.label}</dt>
                    <dd className="text-muted-foreground">{d.guidance || "Follow the artisan's measurement instructions."}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">Body measurements describe you; garment measurements describe the finished item and include ease. Use a soft tape and measure over light clothing.</p>
            </section>
          )}

          {profile.fitChoices.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold">Fit notes</h3>
              <ul className="space-y-1 text-sm">
                {profile.fitChoices.map((fit) => <li key={fit.id ?? fit.label}><span className="font-medium">{fit.label}:</span> <span className="text-muted-foreground">{fit.description}</span></li>)}
              </ul>
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SizeGuideDialog;
