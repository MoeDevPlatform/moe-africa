import { describe, expect, test } from "bun:test";
import { filterVerificationQueue, loadVerificationQueue, type QueueItem } from "../src/lib/verificationQueue";

const artisan = (id: number, name: string) => ({ id, name, email: `${name}@x.com`, brandName: `${name} Co`, businessName: "", status: "approved", createdAt: "" }) as never;
const doc = (id: number, status: string, type: string, uploadedAt: string, documentName?: string) => ({ id, status, type, uploadedAt, documentName }) as never;

const items: QueueItem[] = [
  { artisan: artisan(1, "ada"), doc: doc(1, "pending", "id", "2026-11-01T10:00:00Z") },
  { artisan: artisan(2, "bayo"), doc: doc(2, "approved", "cac", "2026-10-01T10:00:00Z") },
  { artisan: artisan(2, "bayo"), doc: doc(3, "rejected", "other", "2026-11-20T10:00:00Z", "Guild certificate") },
];

describe("admin verification queue", () => {
  test("filters by status, type, artisan search and date", () => {
    const base = { status: "all", type: "all", q: "" } as const;
    expect(filterVerificationQueue(items, { ...base, status: "pending" }).map((i) => i.doc.id)).toEqual([1]);
    expect(filterVerificationQueue(items, { ...base, type: "cac" }).map((i) => i.doc.id)).toEqual([2]);
    expect(filterVerificationQueue(items, { ...base, q: "BAYO" }).map((i) => i.doc.id)).toEqual([2, 3]);
    expect(filterVerificationQueue(items, { ...base, q: "guild" }).map((i) => i.doc.id)).toEqual([3]);
    expect(filterVerificationQueue(items, { ...base, from: "2026-11-01", to: "2026-11-15" }).map((i) => i.doc.id)).toEqual([1]);
  });

  test("a failing artisan is counted, not hidden as an empty queue", async () => {
    const res = await loadVerificationQueue([artisan(1, "a"), artisan(2, "b")], async (id) => {
      if (id === 2) throw new Error("boom");
      return [doc(9, "pending", "id", "2026-11-01T00:00:00Z")];
    });
    expect(res.items.length).toBe(1);
    expect(res.failed).toBe(1);
  });
});
