import { expect, test } from "bun:test";
import { adminMessageKey, deleteAdminMessageTargets, retainMatchingSelection, matchingMessageKeys, matchingSelectionState, selectedMessageTargets, type AdminMessageTarget } from "../src/lib/adminMessageSelection";

const targets: AdminMessageTarget[] = [
  { kind: "conversation", id: 41 },
  { kind: "contact_message", id: 41 },
  { kind: "support_ticket", id: 41 },
  { kind: "conversation", id: 42 },
];
const ops = {
  conversations: async (ids: number[]) => ({ deletedIds: ids }),
  contactMessage: async (id: number) => ({ success: true, id }),
  supportTicket: async (_id: number) => ({ success: true }),
};

test("artisan and Contact Us IDs remain independently selectable", () => {
  expect(matchingMessageKeys(targets, target => target)).toEqual(["conversation:41", "contact_message:41", "support_ticket:41", "conversation:42"]);
});
test("new customer conversations are immediately selectable", () => {
  expect(matchingMessageKeys([...targets, { kind: "conversation", id: 43 }], target => target)).toContain("conversation:43");
});
test("filter selection never contains unrelated targets", () => {
  expect([...retainMatchingSelection(new Set(targets.map(adminMessageKey)), ["contact_message:41"])]).toEqual(["contact_message:41"]);
});
test("incoming rows do not auto-select themselves", () => {
  expect([...retainMatchingSelection(new Set(["conversation:41"]), ["conversation:41", "conversation:43"])]).toEqual(["conversation:41"]);
});
test("mixed deletion dispatches each source using only its real selected IDs", async () => {
  const calls: unknown[] = [];
  const result = await deleteAdminMessageTargets(targets, {
    conversations: async ids => { calls.push(["conversation", ids]); return { deletedIds: ids }; },
    contactMessage: async id => { calls.push(["contact_message", id]); return { success: true, id }; },
    supportTicket: async id => { calls.push(["support_ticket", id]); return { success: true }; },
  });
  expect(calls).toContainEqual(["conversation", [41, 42]]);
  expect(calls).toContainEqual(["contact_message", 41]);
  expect(calls).toContainEqual(["support_ticket", 41]);
  expect(result).toEqual({ deletedKeys: targets.map(adminMessageKey), failedKeys: [] });
});
test("partial failure retains failed types and allows retry", async () => {
  const first = await deleteAdminMessageTargets(targets, { ...ops, contactMessage: async () => { throw new Error("unavailable"); } });
  expect(first.deletedKeys).toEqual(["conversation:41", "support_ticket:41", "conversation:42"]);
  expect(first.failedKeys).toEqual(["contact_message:41"]);
  const retry = await deleteAdminMessageTargets(targets.filter(target => first.failedKeys.includes(adminMessageKey(target))), ops);
  expect(retry.deletedKeys).toEqual(["contact_message:41"]);
});
test("unavailable Contact Us operations report every failure without skipping selected rows", async () => {
  const unavailable = async () => { throw new Error("No confirmed endpoint"); };
  const result = await deleteAdminMessageTargets(targets, { ...ops, contactMessage: unavailable, supportTicket: unavailable });
  expect(result.failedKeys).toEqual(["contact_message:41", "support_ticket:41"]);
  expect(result.deletedKeys).toEqual(["conversation:41", "conversation:42"]);
});
test("partial conversation results never remove an unrelated ID", async () => {
  const result = await deleteAdminMessageTargets(targets, { ...ops, conversations: async () => ({ deletedIds: [41, 999] }) });
  expect(result.deletedKeys).not.toContain("conversation:999");
  expect(result.failedKeys).toEqual(["conversation:42"]);
});
test("ambiguous count-only partial responses leave both conversation IDs selected", async () => {
  const result = await deleteAdminMessageTargets(targets, { ...ops, conversations: async () => ({ deleted: 1 }) });
  expect(result.failedKeys).toEqual(["conversation:41", "conversation:42"]);
});
test("one failed source does not stop other selected sources", async () => {
  const result = await deleteAdminMessageTargets(targets, { ...ops, conversations: async () => { throw new Error("failed"); } });
  expect(result.deletedKeys).toEqual(["contact_message:41", "support_ticket:41"]);
});
test("duplicate targets dispatch once", async () => {
  let calls = 0;
  await deleteAdminMessageTargets([targets[1], targets[1]], { ...ops, contactMessage: async () => { calls++; return { success: true }; } });
  expect(calls).toBe(1);
});

const threePages: AdminMessageTarget[] = Array.from({ length: 30 }, (_, index) => ({
  kind: index % 3 === 0 ? "contact_message" : "conversation",
  id: index + 1,
}));
test("Select All includes all 30 matching records spanning three ten-row pages", () => {
  const matching = matchingMessageKeys(threePages, target => target);
  const selected = new Set(matching);
  expect(selected.size).toBe(30);
  expect(selected.has(adminMessageKey(threePages[20]))).toBe(true);
  expect(matchingSelectionState(selected, matching)).toBe(true);
});
test("navigation retains selections outside the ten displayed rows", () => {
  const matching = matchingMessageKeys(threePages, target => target);
  const selected = retainMatchingSelection(new Set(matching), matching);
  expect(selected.size).toBe(30);
  expect(selected.has(adminMessageKey(threePages[0]))).toBe(true);
  expect(selected.has(adminMessageKey(threePages[29]))).toBe(true);
});
test("excluding one record preserves the other 29 and makes master selection indeterminate", () => {
  const matching = matchingMessageKeys(threePages, target => target);
  const selected = new Set(matching);
  selected.delete(adminMessageKey(threePages[10]));
  expect(selected.size).toBe(29);
  expect(matchingSelectionState(selected, matching)).toBe("indeterminate");
  expect(selectedMessageTargets(threePages, selected, target => target)).not.toContainEqual(threePages[10]);
});
test("bulk deletion submits every selected page while leaving the excluded record untouched", async () => {
  const selected = new Set(matchingMessageKeys(threePages, target => target));
  selected.delete(adminMessageKey(threePages[10]));
  const requested = selectedMessageTargets(threePages, selected, target => target);
  const result = await deleteAdminMessageTargets(requested, ops);
  expect(result.deletedKeys.length).toBe(29);
  expect(result.deletedKeys).toContain(adminMessageKey(threePages[29]));
  expect(result.deletedKeys).not.toContain(adminMessageKey(threePages[10]));
});
test("cross-page partial failures retain only unconfirmed records for retry", async () => {
  const result = await deleteAdminMessageTargets(threePages, {
    ...ops,
    conversations: async ids => ({ deletedIds: ids.filter(id => id !== 29) }),
    contactMessage: async id => { if (id === 22) throw new Error("isolated failure"); return { success: true, id }; },
  });
  expect(result.deletedKeys.length).toBe(28);
  expect(result.failedKeys).toEqual(["contact_message:22", "conversation:29"]);
  const retry = selectedMessageTargets(threePages, new Set(result.failedKeys), target => target);
  expect(retry).toEqual([{ kind: "contact_message", id: 22 }, { kind: "conversation", id: 29 }]);
});
test("invalid identifiers are not eligible for all-matching selection", () => {
  expect(matchingMessageKeys([{ kind: "conversation", id: 0 }, { kind: "conversation", id: -1 }, { kind: "conversation", id: 1.5 }], target => target)).toEqual([]);
});
test("all 501 selected conversations are dispatched within the server's 200-ID limit", async () => {
  const rows: AdminMessageTarget[] = Array.from({ length: 501 }, (_, i) => ({ kind: "conversation", id: i + 1 }));
  const batches: number[][] = [];
  const result = await deleteAdminMessageTargets(rows, {
    ...ops, conversations: async ids => { batches.push(ids); return { deletedIds: ids }; },
  });
  expect(batches.map(ids => ids.length)).toEqual([200, 200, 101]);
  expect(batches.flat()).toEqual(rows.map(row => row.id));
  expect(result.deletedKeys).toHaveLength(501);
});
test("a failed 200-ID batch preserves its records without skipping later pages", async () => {
  const rows: AdminMessageTarget[] = Array.from({ length: 401 }, (_, i) => ({ kind: "conversation", id: i + 1 }));
  const result = await deleteAdminMessageTargets(rows, {
    ...ops, conversations: async ids => { if (ids[0] === 201) throw new Error("isolated failed batch"); return { deletedIds: ids }; },
  });
  expect(result.deletedKeys).toHaveLength(201);
  expect(result.deletedKeys).toContain("conversation:401");
  expect(result.failedKeys).toEqual(rows.slice(200, 400).map(adminMessageKey));
});
test("Contact Us archive requires the confirmed matching server identity", async () => {
  for (const response of [undefined, { success: true }, { success: true, id: 999 }, { success: false, id: 41 }]) {
    const result = await deleteAdminMessageTargets([targets[1]], { ...ops, contactMessage: async () => response });
    expect(result).toEqual({ deletedKeys: [], failedKeys: ["contact_message:41"] });
  }
});