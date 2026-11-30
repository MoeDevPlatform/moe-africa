/** Selection identity includes the storage source, not just a coincident numeric ID. */
export type AdminMessageTarget = {
  kind: "conversation" | "contact_message" | "support_ticket";
  id: number;
};

export const adminMessageKey = (target: AdminMessageTarget): string => `${target.kind}:${target.id}`;

export function matchingMessageKeys<T>(rows: T[], targetOf: (row: T) => AdminMessageTarget): string[] {
  return [...new Set(rows.map(targetOf)
    .filter(target => Number.isSafeInteger(target.id) && target.id > 0)
    .map(adminMessageKey))];
}

export function retainMatchingSelection(selected: Set<string>, matching: string[]): Set<string> {
  const allowed = new Set(matching);
  return new Set([...selected].filter(key => allowed.has(key)));
}

export function matchingSelectionState(selected: Set<string>, matching: string[]): boolean | "indeterminate" {
  if (matching.length > 0 && matching.every(key => selected.has(key))) return true;
  return matching.some(key => selected.has(key)) ? "indeterminate" : false;
}

export function selectedMessageTargets<T>(rows: T[], selected: Set<string>, targetOf: (row: T) => AdminMessageTarget): AdminMessageTarget[] {
  return [...new Map(rows.map(targetOf)
    .filter(target => Number.isSafeInteger(target.id) && target.id > 0 && selected.has(adminMessageKey(target)))
    .map(target => [adminMessageKey(target), target])).values()];
}

/** Every target is explicitly dispatched; a failed operation never blocks other sources. */
export async function deleteAdminMessageTargets(
  targets: AdminMessageTarget[],
  operations: {
    conversations: (ids: number[]) => Promise<{ success?: boolean; deleted?: number; deletedIds?: number[] }>;
    contactMessage: (id: number) => Promise<{ success?: boolean; id?: number } | undefined>;
    supportTicket: (id: number) => Promise<{ success?: boolean } | undefined>;
  },
): Promise<{ deletedKeys: string[]; failedKeys: string[] }> {
  const unique = [...new Map(targets.map(target => [adminMessageKey(target), target])).values()];
  const deleted = new Set<string>();
  const conversations = unique.filter(target => target.kind === "conversation");
  const jobs: Promise<void>[] = [];
  if (conversations.length) {
    jobs.push((async () => {
      // The confirmed server contract truncates each bulk request at 200 IDs.
      for (let offset = 0; offset < conversations.length; offset += 200) {
        try {
          const ids = conversations.slice(offset, offset + 200).map(target => target.id);
          const response = await operations.conversations(ids);
          const confirmed = Array.isArray(response.deletedIds)
            ? response.deletedIds.filter(id => ids.includes(id))
            : response.success !== false && response.deleted === ids.length ? ids : [];
          for (const id of confirmed) deleted.add(adminMessageKey({ kind: "conversation", id }));
        } catch { /* Preserve this batch; continue processing the remaining batches. */ }
      }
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
          if (target.kind === "contact_message") {
            // Contact Us confirms the actual archived identity, not just a count.
            if (response?.success === true && "id" in response && response.id === target.id) deleted.add(adminMessageKey(target));
          } else if (response?.success !== false) deleted.add(adminMessageKey(target));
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