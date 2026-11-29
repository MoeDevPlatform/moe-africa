import type { MeasurementValue, ProductSizeProfile } from "@/lib/productSizing";

export type GuideFigure = "top" | "bottom" | "dress" | "skirt" | "suit" | "foot" | "child" | "ring" | "belt" | "generic";

const FIGURE_BY_TYPE: Record<string, GuideFigure> = {
  shirt: "top", jacket: "top", leather_jacket: "top", traditional_wear: "top",
  trousers: "bottom", dress: "dress", skirt: "skirt", suit: "suit", other_apparel: "top",
  sneakers: "foot", formal_shoes: "foot", sandals: "foot", slippers: "foot", boots: "foot", other_footwear: "foot",
  rings: "ring", belts: "belt",
};

/** Pick the illustration from the saved product type and audience, never a single generic figure. */
export function guideFigureFor(profile: Pick<ProductSizeProfile, "productType" | "audience">): GuideFigure {
  const base = FIGURE_BY_TYPE[profile.productType] ?? "generic";
  if (profile.audience === "children" && base !== "foot" && base !== "ring" && base !== "belt") return "child";
  return base;
}

/** Keys that are not lengths and must never be unit-converted. */
const NON_LENGTH = new Set(["age_range", "ring_size"]);

export function convertMeasurement(
  key: string,
  value: MeasurementValue | undefined,
  from: "cm" | "in",
  to: "cm" | "in",
): MeasurementValue | undefined {
  if (value === undefined || value === null || from === to || NON_LENGTH.has(key)) return value;
  const factor = from === "cm" ? 1 / 2.54 : 2.54;
  const round = (n: number) => Math.round(n * factor * 10) / 10;
  return typeof value === "number" ? round(value) : { min: round(value.min), max: round(value.max) };
}

export function formatMeasurement(key: string, value: MeasurementValue | undefined, unit: "cm" | "in") {
  if (value === undefined || value === null) return "—";
  const text = typeof value === "number" ? `${value}` : `${value.min}–${value.max}`;
  if (key === "age_range") return `${text} yrs`;
  if (NON_LENGTH.has(key)) return text;
  return `${text} ${unit}`;
}

/** Only measurement columns that hold at least one saved value. */
export function populatedDefinitions(profile: ProductSizeProfile) {
  return profile.measurementDefinitions.filter((definition) =>
    profile.sizes.some((size) => size.measurements?.[definition.key] !== undefined),
  );
}
