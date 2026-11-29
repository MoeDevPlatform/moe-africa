import type { AdminArtisanRow, VerificationDocument, VerificationDocumentType } from "./apiServices";

export interface QueueItem { doc: VerificationDocument; artisan: AdminArtisanRow }
export interface QueueFilters {
  status: "pending" | "approved" | "rejected" | "all";
  type: VerificationDocumentType | "all";
  q: string;
  from?: string;
  to?: string;
}

/** Load every artisan's documents with bounded concurrency (no admin queue endpoint exists yet). */
export async function loadVerificationQueue(
  artisans: AdminArtisanRow[],
  listDocs: (userId: number) => Promise<VerificationDocument[]>,
  concurrency = 6,
): Promise<{ items: QueueItem[]; failed: number }> {
  const items: QueueItem[] = [];
  let failed = 0;
  for (let i = 0; i < artisans.length; i += concurrency) {
    const batch = artisans.slice(i, i + concurrency);
    const results = await Promise.allSettled(batch.map((a) => listDocs(a.id)));
    results.forEach((r, idx) => {
      if (r.status === "fulfilled") r.value.forEach((doc) => items.push({ doc, artisan: batch[idx] }));
      else failed += 1;
    });
  }
  items.sort((a, b) => new Date(b.doc.uploadedAt).getTime() - new Date(a.doc.uploadedAt).getTime());
  return { items, failed };
}

export function filterVerificationQueue(items: QueueItem[], f: QueueFilters): QueueItem[] {
  const q = f.q.trim().toLowerCase();
  const from = f.from ? new Date(`${f.from}T00:00:00`).getTime() : null;
  const to = f.to ? new Date(`${f.to}T23:59:59.999`).getTime() : null;
  return items.filter(({ doc, artisan }) => {
    if (f.status !== "all" && doc.status !== f.status) return false;
    if (f.type !== "all" && doc.type !== f.type) return false;
    const t = new Date(doc.uploadedAt).getTime();
    if (from !== null && !(t >= from)) return false;
    if (to !== null && !(t <= to)) return false;
    if (q) {
      const hay = [artisan.name, artisan.email, artisan.brandName, artisan.businessName, doc.documentName].filter(Boolean).join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function queueCounts(items: QueueItem[]) {
  return {
    pending: items.filter((i) => i.doc.status === "pending").length,
    approved: items.filter((i) => i.doc.status === "approved").length,
    rejected: items.filter((i) => i.doc.status === "rejected").length,
  };
}
