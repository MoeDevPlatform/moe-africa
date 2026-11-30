/** Selection identity includes the storage source, not just a coincident numeric ID. */
export type AdminMessageTarget = {
  kind: "conversation" | "contact_message" | "support_ticket";
  id: number;
};

export const adminMessageKey = (target: AdminMessageTarget): string => `${target.kind}:${target.id}`;

export function selectedPageKeys<T>(rows: T[], targetOf: (row: T) => AdminMessageTarget): string[] {
  return [...new Set(rows.map(row => adminMessageKey(targetOf(row))))];
}

export function retainVisibleSelection(selected: Set<string>, visible: string[]): Set<string> {
  const allowed = new Set(visible);
  return new Set([...selected].filter(key => allowed.has(key)));
}

/** Every target is explicitly dispatched; a failed operation never blocks other sources. */
export async function deleteAdminMessageTargets(
  targets: AdminMessageTarget[],
  operations: {
    conversations: (ids: number[]) => Promise<{ success?: boolean; deleted?: number; deletedIds?: number[] }>;
    contactMessage: (id: number) => Promise<{ success?: boolean } | undefined>;
    supportTicket: (id: number) => Promise<{ success?: boolean } | undefined>;
  },
): Promise<{ deletedKeys: string[]; failedKeys: string[] }> {
  const unique = [...new Map(targets.map(target => [adminMessageKey(target), target])).values()];
  const deleted = new Set<string>();
  const conversations = unique.filter(target => target.kind === "conversation");
  const jobs: Promise<void>[] = [];
  if (conversations.length) {
    jobs.push((async () => {
      try {
        const ids = conversations.map(target => target.id);
        const response = await operations.conversations(ids);
        const confirmed = Array.isArray(response.deletedIds)
          ? response.deletedIds.filter(id => ids.includes(id))
          : response.success !== false && response.deleted === ids.length ? ids : [];
        for (const id of confirmed) deleted.add(adminMessageKey({ kind: "conversation", id }));
      } catch { /* Preserve all unconfirmed targets for retry. */ }
    })());
  }
  // Bound individual requests to avoid overwhelming the support service.
  const contacts = unique.filter(target => target.kind !== "conversation");
  jobs.push((async () => {
    for (let offset = 0; offset < contacts.length; offset += 4) {
      await Promise.all(contacts.slice(offset, offset + 4).map(async target => {
        try {
          const response = target.kind === "contact_message"
            ? await operations.contactMessage(target.id)
            : await operations.supportTicket(target.id);
          if (response?.success !== false) deleted.add(adminMessageKey(target));
        } catch { /* Preserve this target; process the remaining targets. */ }
      }));
    }
  })());
  await Promise.all(jobs);
  return {
    deletedKeys: unique.map(adminMessageKey).filter(key => deleted.has(key)),
    failedKeys: unique.map(adminMessageKey).filter(key => !deleted.has(key)),
  };
}