import { expect, test } from "bun:test";
import { adminMessageKey, deleteAdminMessageTargets, retainVisibleSelection, selectedPageKeys, type AdminMessageTarget } from "../src/lib/adminMessageSelection";

const targets: AdminMessageTarget[] = [
  { kind: "conversation", id: 41 },
  { kind: "contact_message", id: 41 },
  { kind: "support_ticket", id: 41 },
  { kind: "conversation", id: 42 },
];
const ops = {
  conversations: async (ids: number[]) => ({ deletedIds: ids }),
  contactMessage: async (_id: number) => ({ success: true }),
  supportTicket: async (_id: number) => ({ success: true }),
};

test("artisan and Contact Us IDs remain independently selectable", () => {
  expect(selectedPageKeys(targets, target => target)).toEqual(["conversation:41", "contact_message:41", "support_ticket:41", "conversation:42"]);
});
test("new customer conversations are immediately selectable", () => {
  expect(selectedPageKeys([...targets, { kind: "conversation", id: 43 }], target => target)).toContain("conversation:43");
});
test("page/filter selection never contains hidden targets", () => {
  expect([...retainVisibleSelection(new Set(targets.map(adminMessageKey)), ["contact_message:41"])]).toEqual(["contact_message:41"]);
});
test("incoming rows do not auto-select themselves", () => {
  expect([...retainVisibleSelection(new Set(["conversation:41"]), ["conversation:41", "conversation:43"])]).toEqual(["conversation:41"]);
});
test("mixed deletion dispatches each source using only its real selected IDs", async () => {
  const calls: unknown[] = [];
  const result = await deleteAdminMessageTargets(targets, {
    conversations: async ids => { calls.push(["conversation", ids]); return { deletedIds: ids }; },
    contactMessage: async id => { calls.push(["contact_message", id]); return { success: true }; },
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