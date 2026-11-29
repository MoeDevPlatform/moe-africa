import { describe, expect, test } from "bun:test";
import { convertMeasurement, guideFigureFor, populatedDefinitions } from "../src/lib/sizeGuide";

describe("size guide", () => {
  test("figure follows product type and audience", () => {
    expect(guideFigureFor({ productType: "trousers", audience: "men" })).toBe("bottom");
    expect(guideFigureFor({ productType: "sandals", audience: "women" })).toBe("foot");
    expect(guideFigureFor({ productType: "dress", audience: "children" })).toBe("child");
    expect(guideFigureFor({ productType: "sneakers", audience: "children" })).toBe("foot");
  });
  test("converts lengths between cm and inches but never ages or ring sizes", () => {
    expect(convertMeasurement("chest", 254, "cm", "in")).toBe(100);
    expect(convertMeasurement("waist", { min: 10, max: 20 }, "in", "cm")).toEqual({ min: 25.4, max: 50.8 });
    expect(convertMeasurement("age_range", { min: 4, max: 5 }, "cm", "in")).toEqual({ min: 4, max: 5 });
    expect(convertMeasurement("ring_size", 7, "cm", "in")).toBe(7);
  });
  test("only columns with saved values are shown", () => {
    const profile = { measurementDefinitions: [{ key: "chest" }, { key: "neck" }], sizes: [{ measurements: { chest: 90 } }] } as never;
    expect(populatedDefinitions(profile).map((d: { key: string }) => d.key)).toEqual(["chest"]);
  });
});
