import type { Conversation, Message } from "@/lib/apiServices";

/** Load both identities for artisans; never manufacture a second conversation. */
export async function loadMessagingInbox(
  role: string | undefined,
  list: (params: { as: "customer" | "provider"; page: number; pageSize: number }) => Promise<{ data: Conversation[]; pagination?: { totalPages: number } }>,
): Promise<{ data: Conversation[] }> {
  const load = async (as: "customer" | "provider") => {
    const rows: Conversation[] = [];
    for (let page = 1; ; page++) {
      const result = await list({ as, page, pageSize: 100 });
      rows.push(...result.data.map(c => ({ ...c, viewerContext: as === "provider" ? "as_provider" as const : "as_customer" as const })));
      if (!Number.isFinite(result.pagination?.totalPages) || page >= (result.pagination?.totalPages ?? 1) || result.data.length === 0) break;
    }
    return rows;
  };
  const groups = await Promise.all(role === "artisan" ? [load("customer"), load("provider")] : [load("customer")]);
  return { data: [...new Map(groups.flat().map(c => [c.id, c])).values()].sort((a,b) => Date.parse(b.lastMessageTime) - Date.parse(a.lastMessageTime)) };
}

export const conversationName = (c: Pick<Conversation, "viewerContext" | "customerName" | "providerName">) =>
  c.viewerContext === "as_provider" ? c.customerName || "Customer" : c.providerName || "Artisan";

export function publicMessageHistory(messages: Message[]): Message[] {
  return [...new Map(messages.filter(m => m.senderRole !== "artisan_note").map(m => [m.id, m])).values()]
    .sort((a,b) => Date.parse(a.sentAt) - Date.parse(b.sentAt) || a.id - b.id);
}

export function shouldSendOnEnter(event: { key: string; shiftKey: boolean; isComposing?: boolean; keyCode?: number }): boolean {
  return event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229;
}

export function confirmedDeletedIds(requested: number[], response: { success?: boolean; deleted?: number; deletedIds?: number[] }): number[] {
  if (response.success === false) return [];
  if (Array.isArray(response.deletedIds)) return [...new Set(response.deletedIds)].filter(id => requested.includes(id));
  // Legacy count-only responses are safe only when every requested ID succeeded.
  return response.deleted === requested.length ? [...requested] : [];
}

export async function loadAdminInbox<T extends { id: number }>(list: (page: number) => Promise<{ data: T[]; pagination?: { totalPages: number } }>): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const result = await list(page);
    rows.push(...result.data);
    if (!Number.isFinite(result.pagination?.totalPages) || page >= (result.pagination?.totalPages ?? 1) || result.data.length === 0) break;
  }
  return [...new Map(rows.map(c => [c.id, c])).values()];
}

/** Uploaded admin service caps this source at 500 before pagination. */
export const contactDirectoryMayBeTruncated = (count: number): boolean => count >= 500;