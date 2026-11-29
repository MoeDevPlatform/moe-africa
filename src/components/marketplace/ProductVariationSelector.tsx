import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import BodyTypeSelector from "@/components/marketplace/BodyTypeSelector";
import {
  type ProductVariationTypeDef,
  type VariationOptionDef,
  type VariationSelection,
  enabledTypes,
  isOptionSoldOut,
  kindForTypeName,
  labelForTypeName,
  requiredTypeNames,
  resolveDisplayPrice,
} from "@/lib/productVariations";

export type { VariationSelection };

interface ProductVariationSelectorProps {
  category: string;
  /** When provided, drives the selector. Empty enabled list = no variations (cart ready). */
  variationTypes?: ProductVariationTypeDef[] | null;
  basePrice: number;
  onSelectionChange: (
    selection: VariationSelection,
    allRequiredSelected: boolean,
    displayPrice: number,
  ) => void;
  structuredSizing?: boolean;
}

function optionTestId(typeName: string, opt: VariationOptionDef, soldOut: boolean): string {
  if (soldOut) return "variation-option-sold-out";
  const slug = (opt.value || opt.label).toLowerCase().replace(/\s+/g, "-");
  if (typeName === "size" || typeName === "shoe_size") {
    if (/^(l|large)$/i.test(opt.value) || /large/i.test(opt.label)) {
      return "variation-option-large";
    }
    return `size-chip-${opt.label}`;
  }
  if (kindForTypeName(typeName) === "swatch") {
    return `colour-swatch-${opt.label}`;
  }
  return `variation-option-${typeName}-${slug}`;
}

const ProductVariationSelector = ({
  category: _category,
  variationTypes,
  basePrice,
  onSelectionChange,
  structuredSizing = false,
}: ProductVariationSelectorProps) => {
  const types = useMemo(
    () => enabledTypes(variationTypes ?? []).filter((type) =>
      !structuredSizing || !["size", "shoe_size", "body_type"].includes(type.typeName),
    ),
    [structuredSizing, variationTypes],
  );
  const [selection, setSelection] = useState<VariationSelection>({});

  const required = useMemo(() => requiredTypeNames(types), [types]);

  useEffect(() => {
    // Reset selection when product variation config changes.
    setSelection({});
  }, [variationTypes]);

  useEffect(() => {
    if (types.length === 0) {
      onSelectionChange({}, true, basePrice);
      return;
    }
    const ok = required.every((k) => Boolean(selection[k]?.trim()));
    const { displayPrice } = resolveDisplayPrice(basePrice, types, selection);
    onSelectionChange(selection, ok, displayPrice);
  }, [selection, required, types, basePrice, onSelectionChange]);

  const setValue = (key: string, value: string) => {
    setSelection((prev) => ({ ...prev, [key]: value }));
  };

  if (types.length === 0) {
    return null;
  }

  return (
    <div className="space-y-5" data-testid="variation-selector">
      {types.map((type) => {
        const kind = kindForTypeName(type.typeName);
        const label = labelForTypeName(type.typeName);

        if (kind === "body_type") {
          return (
            <div key={type.typeName} data-testid={`variation-selector-${type.typeName}`}>
              <BodyTypeSelector
                value={selection[type.typeName]}
                onChange={(v) => setValue(type.typeName, v)}
                required={type.isRequired}
              />
            </div>
          );
        }

        return (
          <div
            key={type.typeName}
            className="space-y-2"
            data-testid={`variation-selector-${type.typeName}`}
          >
            <Label className="text-sm font-medium">
              {label}
              {type.isRequired ? <span className="text-destructive"> *</span> : null}
            </Label>

            {(kind === "swatch" || kind === "chip") && (
              <div className="flex flex-wrap gap-2">
                {type.options.map((opt) => {
                  const soldOut = isOptionSoldOut(opt);
                  const selected =
                    selection[type.typeName] === opt.value ||
                    selection[type.typeName] === opt.label;
                  const testId = optionTestId(type.typeName, opt, soldOut);

                  if (kind === "swatch") {
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={testId}
                        aria-pressed={selected}
                        disabled={soldOut}
                        onClick={() => {
                          if (!soldOut) setValue(type.typeName, opt.value);
                        }}
                        className={cn(
                          "relative inline-flex items-center gap-2 overflow-hidden rounded-full border py-1 pl-1 pr-3 text-sm transition-colors",
                          selected ? "border-primary ring-2 ring-primary/30 selected" : "border-border hover:border-primary/50",
                          soldOut && "variation-option--sold-out",
                        )}
                        title={soldOut ? `${opt.label} — Sold out` : opt.label}
                      >
                        <span aria-hidden="true" className="h-7 w-7 shrink-0 rounded-full border border-border" style={{ backgroundColor: opt.colorHex || "hsl(var(--muted))" }} />
                        <span className={cn(selected && "font-medium")}>{opt.label}</span>
                        {soldOut ? <span className="text-[10px] text-muted-foreground">Sold out</span> : null}
                      </button>
                    );
                  }

                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-testid={testId}
                      aria-pressed={selected}
                      disabled={soldOut}
                      onClick={() => {
                        if (!soldOut) setValue(type.typeName, opt.value);
                      }}
                      className={cn(
                        "px-3 py-1.5 rounded-md text-sm border transition-colors relative overflow-hidden",
                        selected
                          ? "bg-primary text-primary-foreground border-primary selected"
                          : "bg-background text-foreground border-border hover:border-primary/50",
                        soldOut && "variation-option--sold-out",
                      )}
                    >
                      {opt.label}
                      {soldOut ? (
                        <span className="block text-[10px] opacity-80">Sold out</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}

            {kind === "text" && (
              <Input
                value={selection[type.typeName] ?? ""}
                onChange={(e) => setValue(type.typeName, e.target.value)}
                placeholder={
                  type.typeName === "engraving"
                    ? "Up to 20 characters"
                    : "Chest, waist, length…"
                }
              />
            )}

            {kind === "number" && (
              <div className="flex items-center gap-2 max-w-[180px]">
                <Input
                  type="number"
                  min={0}
                  value={selection[type.typeName] ?? ""}
                  onChange={(e) => setValue(type.typeName, e.target.value)}
                />
                <span className="text-sm text-muted-foreground">cm</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default ProductVariationSelector;
