import { expect, test } from "bun:test";
import { loadMessagingInbox, loadAdminInbox, publicMessageHistory, shouldSendOnEnter, confirmedDeletedIds, contactDirectoryMayBeTruncated } from "../src/lib/messagingInbox";
import type { Conversation, Message } from "../src/lib/apiServices";

const conversation = (id: number): Conversation => ({ id, customerId: 2, providerId: 9, customerName: "Ada", providerName: "Studio", lastMessage: "Hello", lastMessageTime: "2026-11-24T10:00:00Z", unreadCount: 1 });
test("artisans see the same incoming inquiry ID in their combined inbox", async () => {
  const res = await loadMessagingInbox("artisan", async p => ({ data: p.as === "provider" ? [conversation(41)] : [conversation(42)] }));
  expect(res.data.map(c => [c.id, c.viewerContext])).toEqual([[42, "as_customer"], [41, "as_provider"]]);
});
test("customers never request the receiving artisan inbox", async () => {
  const scopes: string[] = [];
  await loadMessagingInbox("customer", async p => { scopes.push(p.as); return { data: [] }; });
  expect(scopes).toEqual(["customer"]);
});
test("a conversation returned in both scopes is not duplicated", async () => {
  const res = await loadMessagingInbox("artisan", async () => ({ data: [conversation(41)] }));
  expect(res.data).toHaveLength(1);
  expect(res.data[0].id).toBe(41);
});
test("admin search inputs load subsequent server pages and keep actual IDs", async () => {
  const pages: number[] = [];
  const rows = await loadAdminInbox(async page => { pages.push(page); return { data: [{ id: 40 + page }], pagination: { totalPages: 2 } }; });
  expect(pages).toEqual([1, 2]); expect(rows.map(c => c.id)).toEqual([41, 42]);
});
test("Enter sends", () => expect(shouldSendOnEnter({ key: "Enter", shiftKey: false })).toBe(true));
test("Shift+Enter preserves a newline", () => expect(shouldSendOnEnter({ key: "Enter", shiftKey: true })).toBe(false));
test("IME Enter never submits", () => expect(shouldSendOnEnter({ key: "Enter", shiftKey: false, isComposing: true })).toBe(false));
test("IME legacy composition never submits", () => expect(shouldSendOnEnter({ key: "Enter", shiftKey: false, keyCode: 229 })).toBe(false));
test("private notes are excluded and public messages retain chronological order", () => {
  const rows = [
    { id: 3, senderRole: "artisan_note", content: "Private", sentAt: "2026-11-24T12:00:00Z" },
    { id: 2, senderRole: "admin", content: "Line one\nLine two", sentAt: "2026-11-24T11:00:00Z" },
    { id: 1, senderRole: "customer", content: "Hello", sentAt: "2026-11-24T10:00:00Z" },
  ] as Message[];
  expect(publicMessageHistory(rows).map(m => m.id)).toEqual([1, 2]);
  expect(publicMessageHistory(rows)[1].content).toBe("Line one\nLine two");
});
test("server-confirmed messages with repeated IDs appear once", () => {
  const m = { id: 7, sentAt: "2026-11-24T10:00:00Z", content: "Hello" } as Message;
  expect(publicMessageHistory([m,m])).toHaveLength(1);
});
test("partial bulk archive removes only confirmed IDs", () => expect(confirmedDeletedIds([41,42], { success: true, deleted: 1, deletedIds: [41] })).toEqual([41]));
test("failed bulk archive retains every selected ID", () => expect(confirmedDeletedIds([41,42], { success: false, deleted: 0 })).toEqual([]));
test("ambiguous count-only partial archive does not hide unconfirmed rows", () => expect(confirmedDeletedIds([41,42], { success: true, deleted: 1 })).toEqual([]));
test("complete legacy bulk archive confirms every requested ID", () => expect(confirmedDeletedIds([41,42], { success: true, deleted: 2 })).toEqual([41,42]));
test("the server's 500 Contact Us cap must never be labelled a complete directory", () => {
  expect(contactDirectoryMayBeTruncated(499)).toBe(false);
  expect(contactDirectoryMayBeTruncated(500)).toBe(true);
  expect(contactDirectoryMayBeTruncated(501)).toBe(true);
});