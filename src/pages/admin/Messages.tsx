import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AdminLayout from "@/components/admin/AdminLayout";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import MessageComposerInput from "@/components/marketplace/MessageComposerInput";
import MessageAttachmentView from "@/components/marketplace/MessageAttachmentView";
import { loadAdminInbox } from "@/lib/messagingInbox";
import { adminMessageKey, deleteAdminMessageTargets, retainMatchingSelection, matchingMessageKeys, matchingSelectionState, selectedMessageTargets, type AdminMessageTarget } from "@/lib/adminMessageSelection";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Send, MoreHorizontal, Trash2, Search, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  adminMessagingService,
  adminService,
  MESSAGE_ATTACHMENT_ACCEPT_ATTR,
  messagingService,
  validateMessageAttachment,
  type AdminConversation,
  type Message,
  type SupportTicket,
} from "@/lib/apiServices";
import VoiceComposer from "@/components/marketplace/VoiceComposer";
import VoiceMessagePlayer from "@/components/marketplace/VoiceMessagePlayer";
import type { VoiceDraft } from "@/lib/voiceRecording";

type InboxRow = AdminConversation & { ticketId?: number; selectionTarget?: AdminMessageTarget };

const targetOf = (c: InboxRow): AdminMessageTarget => c.selectionTarget ?? { kind: "conversation", id: c.id };
const keyOf = (c: InboxRow) => adminMessageKey(targetOf(c));
const isSelectableConversation = (c: InboxRow) => Number.isSafeInteger(targetOf(c).id) && targetOf(c).id > 0;

const deleteTargets = (targets: AdminMessageTarget[]) => deleteAdminMessageTargets(targets, {
  conversations: ids => adminMessagingService.bulkDeleteConversations(ids),
  contactMessage: id => adminService.archiveContactMessage(id),
  // Legacy support-ticket rows are not part of the Contact Us archive scope.
  supportTicket: async () => { throw new Error("This support ticket type cannot be archived from Customer Messages."); },
});

const ticketToRow = (t: SupportTicket): InboxRow => ({
  id: -t.id,
  ticketId: t.id,
  selectionTarget: { kind: t.adminMessageKind ?? "support_ticket", id: t.id },
  customerId: t.customerId ?? 0,
  providerId: 0,
  providerName: "MoE Support",
  customerName: t.email.split("@")[0] || "Contact",
  artisanName: "Contact Us",
  lastMessage: t.description,
  lastMessageTime: t.createdAt,
  lastMessageAt: t.createdAt,
  status: t.status,
  unreadCount: t.status === "open" ? 1 : 0,
  artisanId: 0,
  source: "contact_us",
  contactEmail: t.email,
});

const STATUS_LABELS: Record<string, string> = {
  unread: "Unread",
  replied: "Replied",
  resolved: "Resolved",
  needs_follow_up: "Needs Follow-Up",
};

const PAGE_SIZE = 10;
type CategoryKey = "all" | "contact_us" | "artisan" | "new" | "resolved";
const CATEGORY_TABS: { key: CategoryKey; label: string; match: (c: InboxRow) => boolean }[] = [
  { key: "all", label: "All", match: () => true },
  { key: "contact_us", label: "Contact Us", match: (c) => c.source === "contact_us" },
  { key: "artisan", label: "Artisan conversations", match: (c) => c.source !== "contact_us" },
  { key: "new", label: "New", match: (c) => c.unreadCount > 0 },
  { key: "resolved", label: "Resolved", match: (c) => c.status === "resolved" || c.status === "closed" },
];

const AdminMessages = () => {
  const navigate = useNavigate();
  const { conversationId } = useParams();
  const [conversations, setConversations] = useState<InboxRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [thread, setThread] = useState<{
    conversation: AdminConversation;
    messages: Message[];
  } | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [sendingVoice, setSendingVoice] = useState(false);
  const [replyAttachment, setReplyAttachment] = useState<File | null>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const [pendingDelete, setPendingDelete] = useState<InboxRow | null>(null);
  const [pendingBulkDelete, setPendingBulkDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [category, setCategory] = useState<CategoryKey>("all");
  const [page, setPage] = useState(1);
  const listRequestRef = useRef(0);
  const sendLockRef = useRef(false);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const deletingLockRef = useRef(false);
  const activeTab = CATEGORY_TABS.find((t) => t.key === category) ?? CATEGORY_TABS[0];
  const filtered = useMemo(
    () => conversations.filter(activeTab.match).filter(c => !searchQuery || [c.customerName, c.customerEmail, c.contactEmail, c.artisanName, c.providerName, c.lastMessage, String(c.ticketId ?? c.id)].join(" ").toLowerCase().includes(searchQuery.toLowerCase())),
    [conversations, activeTab, searchQuery],
  );
  const visibleRows = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  );
  // The existing loader completes all server pages before client-side pagination.
  // Selection therefore uses the filtered directory, never the display-page slice.
  const matchingSelectableIds = useMemo(
    () => matchingMessageKeys(filtered, targetOf),
    [filtered],
  );
  const selectAllChecked = matchingSelectionState(selectedIds, matchingSelectableIds);
  const selectedTargets = useMemo(() => selectedMessageTargets(filtered, selectedIds, targetOf), [filtered, selectedIds]);

  const clearSelection = () => setSelectedIds(new Set());

  const loadList = (q?: string, opts?: { clearSelection?: boolean; background?: boolean }) => {
    if (deletingLockRef.current) return;
    if (!opts?.background) setIsLoading(true);
    const query = (q ?? searchQuery).trim();
    const requestId = ++listRequestRef.current;
    const shouldClearSelection = opts?.clearSelection !== false;
    if (shouldClearSelection) clearSelection();
    Promise.all([
      loadAdminInbox(page => adminMessagingService.listConversations({
        page, pageSize: 100, ...(query ? { q: query } : {}),
      })),
      adminService.listContactMessages(),
    ])
      .then(([convRes, tickets]) => {
        if (requestId !== listRequestRef.current) return;
        const convRows: InboxRow[] = convRes.map((c) => ({
          ...c,
          source: c.source ?? "conversation",
        }));
        const contactRows = tickets
          .map(ticketToRow)
          .filter((row) => {
            if (!query) return true;
            const hay = [
              row.customerName,
              row.contactEmail,
              row.lastMessage,
              String(row.ticketId ?? ""),
            ]
              .join(" ")
              .toLowerCase();
            return hay.includes(query.toLowerCase());
          });
        const merged = [...contactRows, ...convRows].sort((a, b) => {
          const ta = new Date(a.lastMessageAt ?? a.lastMessageTime).getTime();
          const tb = new Date(b.lastMessageAt ?? b.lastMessageTime).getTime();
          return tb - ta;
        });
        setConversations(merged);
        if (shouldClearSelection) clearSelection();
        else {
          // Drop ids that are no longer in the active list (e.g. soft-deleted elsewhere).
          const alive = new Set(
            merged.filter(isSelectableConversation).map(keyOf),
          );
          setSelectedIds((prev) => {
            const next = new Set<string>();
            for (const id of prev) if (alive.has(id)) next.add(id);
            return next;
          });
        }
      })
      .catch((e: Error) => { if (requestId === listRequestRef.current) toast.error(e.message || "Failed to load conversations"); })
      .finally(() => { if (requestId === listRequestRef.current) setIsLoading(false); });
  };

  useEffect(() => {
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => loadList(searchQuery, { clearSelection: false, background: true }), 30_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  useEffect(() => {
    setSelectedIds(previous => retainMatchingSelection(previous, matchingSelectableIds));
  }, [matchingSelectableIds]);

  useEffect(() => {
    // Clear selection when tab/filter changes so hidden rows are never bulk-acted.
    clearSelection();
    setPendingBulkDelete(false);
    setPage(1);
  }, [category]);

  useEffect(() => {
    setPage(p => Math.min(p, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))));
  }, [filtered.length]);

  useEffect(() => {
    if (!conversationId) {
      setThread(null);
      return;
    }
    const numericId = Number(conversationId);
    if (numericId < 0) {
      const row = conversations.find((c) => c.id === numericId);
      if (row) {
        setThread({
          conversation: row,
          messages: [
            {
              id: row.ticketId ?? 0,
              conversationId: row.id,
              senderId: 0,
              senderType: "customer",
              senderRole: "customer",
              content: row.lastMessage,
              sentAt: row.lastMessageAt ?? row.lastMessageTime,
            },
          ],
        });
      }
      return;
    }
    adminMessagingService
      .getConversation(numericId)
      .then(setThread)
      .catch((e: Error) => toast.error(e.message || "Failed to load thread"));
  }, [conversationId, conversations]);

  const handleSendReply = async () => {
    if (!conversationId || Number(conversationId) <= 0 || (!reply.trim() && !replyAttachment) || sending || sendingVoice || sendLockRef.current) return;
    sendLockRef.current = true;
    setSending(true);
    try {
      if (replyAttachment) {
        await adminMessagingService.replyWithAttachment(Number(conversationId), {
          content: reply.trim() || undefined,
          file: replyAttachment,
          clientKey: crypto.randomUUID(),
        });
      } else {
        await adminMessagingService.reply(Number(conversationId), reply.trim());
      }
      setReply("");
      setReplyAttachment(null);
      if (attachmentInputRef.current) attachmentInputRef.current.value = "";
      const updated = await adminMessagingService.getConversation(Number(conversationId));
      setThread(updated);
      loadList();
      toast.success("Reply sent");
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to send reply");
    } finally {
      sendLockRef.current = false;
      setSending(false);
    }
  };

  const handleReplyAttachment = (file?: File) => {
    if (!file) return;
    try {
      validateMessageAttachment(file);
      setReplyAttachment(file);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unsupported attachment");
      if (attachmentInputRef.current) attachmentInputRef.current.value = "";
    }
  };

  const handleSendVoice = async (draft: VoiceDraft) => {
    if (!conversationId || sending || sendingVoice || sendLockRef.current) {
      throw new Error("Send already in progress");
    }
    setSendingVoice(true);
    try {
      await adminMessagingService.replyWithVoice(Number(conversationId), {
        file: draft.file,
        durationMs: draft.durationMs,
        clientKey: draft.clientKey,
      });
      const updated = await adminMessagingService.getConversation(Number(conversationId));
      setThread(updated);
      loadList();
      toast.success("Voice note saved");
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Voice note failed to send");
      throw e;
    } finally {
      setSendingVoice(false);
    }
  };

  const handleStatusChange = async (status: string) => {
    if (!conversationId) return;
    try {
      await adminMessagingService.updateStatus(Number(conversationId), status);
      const updated = await adminMessagingService.getConversation(Number(conversationId));
      setThread(updated);
      loadList();
      toast.success("Status updated");
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to update status");
    }
  };

  const toggleSelect = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleSelectAllMatching = (checked: boolean) => {
    setSelectedIds(checked ? new Set(matchingSelectableIds) : new Set());
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const next = searchInput.trim();
    setSearchQuery(next);
    setPage(1);
    // Search context changed — clear prior selection to avoid deleting hidden rows.
    clearSelection();
    setPendingBulkDelete(false);
    loadList(next, { clearSelection: true });
  };

  const handleDeleteConversation = async (e?: MouseEvent) => {
    e?.preventDefault();
    if (deletingLockRef.current) return;
    const removed = pendingDelete;
    if (!removed) return;
    if (!isSelectableConversation(removed)) {
      toast.error("This message has no valid server identifier; it has not been deleted.");
      return;
    }
    deletingLockRef.current = true;
    ++listRequestRef.current;
    setIsLoading(false);
    setDeleting(true);
    try {
      if (targetOf(removed).kind === "conversation") {
        const response = await adminMessagingService.deleteConversation(targetOf(removed).id);
        if (response?.success === false) throw new Error("The server did not archive this conversation.");
      } else if (targetOf(removed).kind === "contact_message") {
        const response = await adminService.archiveContactMessage(targetOf(removed).id);
        if (response?.success !== true || response.id !== targetOf(removed).id) throw new Error("The server did not confirm this Contact Us message was archived.");
      } else {
        throw new Error("This support ticket type cannot be archived from Customer Messages.");
      }
      setConversations((prev) => prev.filter((c) => keyOf(c) !== keyOf(removed)));
      setSelectedIds((prev) => {
        if (!prev.has(keyOf(removed))) return prev;
        const next = new Set(prev);
        next.delete(keyOf(removed));
        return next;
      });
      setPendingDelete(null);
      toast.success("Conversation archived");
      if (conversationId && Number(conversationId) === removed.id) {
        navigate("/admin/messages");
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to delete conversation");
      // Keep dialog open / selection intact for retry.
    } finally {
      deletingLockRef.current = false;
      setDeleting(false);
    }
  };

  const handleBulkDelete = async (e?: MouseEvent) => {
    e?.preventDefault();
    if (deletingLockRef.current) return;
    const targets = selectedTargets;
    if (targets.length === 0) return;
    deletingLockRef.current = true;
    ++listRequestRef.current;
    setIsLoading(false);
    setDeleting(true);
    try {
      const result = await deleteTargets(targets);
      const removedIds = new Set(result.deletedKeys);
      setConversations(prev => prev.filter(c => !removedIds.has(keyOf(c))));
      setSelectedIds(prev => new Set([...prev].filter(id => !removedIds.has(id))));
      if (result.deletedKeys.length > 0) {
        setPendingBulkDelete(false);
        toast.success(`Archived ${result.deletedKeys.length} conversation${result.deletedKeys.length === 1 ? "" : "s"}`);
      }
      if (result.failedKeys.length > 0) {
        const contactsFailed = targets.some(target => target.kind !== "conversation" && result.failedKeys.includes(adminMessageKey(target)));
        toast.error(`${result.failedKeys.length} conversation${result.failedKeys.length === 1 ? " was" : "s were"} not archived; still selected for retry.${contactsFailed ? " Contact Us archiving was not confirmed, or this legacy support ticket is unsupported." : " The server did not confirm deletion; refresh before retrying."}`);
      }
      if (conversationId && targets.some(target => removedIds.has(adminMessageKey(target)) && target.kind === "conversation" && target.id === Number(conversationId))) navigate("/admin/messages");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Bulk delete failed");
      // Preserve selection for retry; leave confirmation dialog open.
    } finally {
      deletingLockRef.current = false;
      setDeleting(false);
    }
  };

  if (conversationId) {
    return (
      <AdminLayout>
        <div className="space-y-4 max-w-3xl">
          <Button variant="ghost" size="sm" onClick={() => navigate("/admin/messages")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to inbox
          </Button>

          {thread ? (
            <>
              <div>
                <h1 className="text-2xl font-display font-bold">
                  {thread.conversation.customerName}
                </h1>
                <p className="text-sm text-muted-foreground">
                  {thread.conversation.source === "contact_us"
                    ? "Contact Us submission"
                    : `Re: ${thread.conversation.artisanName ?? thread.conversation.providerName}`}
                </p>
                {thread.conversation.contactEmail && (
                  <p className="text-xs text-muted-foreground">{thread.conversation.contactEmail}</p>
                )}
              </div>

              {thread.conversation.artisanNote && (
                <Card className="p-4 border-amber-300 bg-amber-50 dark:bg-amber-950/30" data-testid="admin-private-note">
                  <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
                    Private note
                  </p>
                  <p className="text-xs text-muted-foreground mb-1">
                    From artisan — not visible to customer
                  </p>
                  <p className="text-sm mt-1 whitespace-pre-wrap">{thread.conversation.artisanNote}</p>
                </Card>
              )}

              <Card className="p-4 space-y-3 max-h-[50vh] overflow-y-auto overscroll-contain">
                {thread.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`min-w-0 text-sm p-3 rounded-lg [overflow-wrap:anywhere] ${
                      m.senderRole === "admin" || m.senderType === "provider"
                        ? "bg-primary/10 ml-8"
                        : "bg-muted mr-8"
                    }`}
                  >
                    <p className="font-medium text-xs text-muted-foreground mb-1">
                      {m.senderRole === "admin" || m.senderType === "provider"
                        ? "MoE Support"
                        : thread.conversation.customerName}
                    </p>
                    {m.content ? <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.content}</p> : null}
                    {m.attachment ? <MessageAttachmentView attachment={m.attachment} durationMs={m.durationMs} compact /> : null}
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(m.sentAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </Card>

              {thread.conversation.source !== "contact_us" && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">Reply as MoE Support</label>
                  <MessageComposerInput
                    value={reply} onChange={setReply} onSend={() => void handleSendReply()}
                    placeholder="Type your reply to the customer..." label="Reply as MOE Support"
                    disabled={sending || sendingVoice}
                  />
                  <input
                    ref={attachmentInputRef}
                    type="file"
                    accept={MESSAGE_ATTACHMENT_ACCEPT_ATTR}
                    className="sr-only"
                    onChange={(e) => handleReplyAttachment(e.target.files?.[0])}
                    data-testid="admin-message-file-input"
                  />
                  {replyAttachment ? (
                    <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
                      <span className="min-w-0 truncate">{replyAttachment.name}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => {
                          setReplyAttachment(null);
                          if (attachmentInputRef.current) attachmentInputRef.current.value = "";
                        }}
                        aria-label="Remove attachment"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : null}
                  <VoiceComposer
                    disabled={sending}
                    sending={sendingVoice}
                    onSend={handleSendVoice}
                    className="w-full"
                  />
                  <div className="flex flex-wrap gap-3 items-center">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => attachmentInputRef.current?.click()}
                      disabled={sending || sendingVoice}
                      data-testid="admin-message-attach"
                    >
                      <Paperclip className="h-4 w-4 mr-2" />
                      Attach file
                    </Button>
                    <Button
                      onClick={handleSendReply}
                      disabled={sending || sendingVoice || (!reply.trim() && !replyAttachment)}
                    >
                      <Send className="h-4 w-4 mr-2" />
                      Send Reply
                    </Button>
                    <Select
                      value={thread.conversation.status ?? "unread"}
                      onValueChange={handleStatusChange}
                    >
                      <SelectTrigger className="w-[200px]">
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(STATUS_LABELS).map(([v, label]) => (
                          <SelectItem key={v} value={v}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </>
          ) : (
            <Skeleton className="h-64 w-full" />
          )}
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-display font-bold">Customer Messages</h1>
          <p className="text-muted-foreground mt-1">
            Manage customer inquiries on behalf of artisans
          </p>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-wrap gap-2 items-center"
          data-testid="admin-messages-search"
        >
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              disabled={deleting}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, email, artisan, subject, ID, message…"
              className="pl-9"
              aria-label="Search conversations"
            />
          </div>
          <Button type="submit" variant="secondary" disabled={isLoading || deleting}>
            Search
          </Button>
          {searchQuery ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                if (deletingLockRef.current) return;
                setPendingBulkDelete(false);
                setSearchInput("");
                setSearchQuery("");
                setPage(1);
                loadList("", { clearSelection: true });
              }}
              disabled={deleting}
            >
              Clear search
            </Button>
          ) : null}
        </form>

        {!isLoading && (
          <div role="tablist" aria-label="Message types" className="flex flex-wrap gap-2 border-b border-border">
            {CATEGORY_TABS.map((t) => {
              const count = conversations.filter(t.match).length;
              const active = category === t.key;
              return (
                <Button
                  key={t.key}
                  variant="ghost"
                  role="tab"
                  disabled={deleting}
                  aria-selected={active}
                  onClick={() => setCategory(t.key)}
                  className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "border-primary text-primary"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.label}
                  <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs">{count}</span>
                </Button>
              );
            })}
          </div>
        )}

        {selectedIds.size > 0 ? (
          <div
            className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 px-3 py-2"
            data-testid="admin-messages-selection-bar"
          >
            <span className="text-sm font-medium" data-testid="admin-messages-selected-count">
              {selectedIds.size} selected
            </span>
            <span className="text-sm text-muted-foreground" data-testid="admin-messages-selection-scope">
              {selectAllChecked === true ? `All ${matchingSelectableIds.length} matching messages selected across all pages` : `${selectedIds.size} of ${matchingSelectableIds.length} matching messages selected across all pages`}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={deleting}
              onClick={clearSelection}
              data-testid="admin-messages-clear-selection"
            >
              Clear Selection
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setPendingBulkDelete(true)}
              disabled={deleting || isLoading}
              data-testid="admin-messages-bulk-delete"
            >
              <Trash2 className="h-4 w-4 mr-1" />
              Bulk Delete
            </Button>
          </div>
        ) : null}

        {isLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : conversations.length === 0 ? (
          <Card className="p-8 text-center text-muted-foreground">
            {searchQuery ? "No conversations match your search" : "No conversations yet"}
          </Card>
        ) : filtered.length === 0 ? (
          <Card className="p-8 text-center text-muted-foreground">No messages in this category</Card>
        ) : (
          <div className="space-y-2">
            {matchingSelectableIds.length > 0 ? (
              <div className="flex items-center gap-2 px-1">
                <Checkbox
                  id="admin-messages-select-all"
                  disabled={deleting}
                  checked={selectAllChecked}
                  onCheckedChange={(v) => toggleSelectAllMatching(v === true)}
                  aria-label="Select all matching messages across all pages"
                  data-testid="admin-messages-select-all"
                />
                <label htmlFor="admin-messages-select-all" className="text-sm text-muted-foreground">
                  Select all matching messages across all pages
                </label>
              </div>
            ) : null}
            {visibleRows.map((c) => {
              const selectable = isSelectableConversation(c);
              return (
                <Card
                  key={keyOf(c)}
                  className="p-4 hover:border-primary transition-colors"
                  data-testid="admin-message-row"
                  data-conversation-id={c.id}
                  data-selection-key={keyOf(c)}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                    <div className="flex w-full items-start gap-3 min-w-0 flex-1">
                      {selectable ? (
                        <div
                          className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center"
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => e.stopPropagation()}
                        >
                          <Checkbox
                            disabled={deleting}
                            checked={selectedIds.has(keyOf(c))}
                            onCheckedChange={(v) => toggleSelect(keyOf(c), v === true)}
                            aria-label={`Select conversation ${c.id}`}
                            data-testid="admin-message-select"
                            data-conversation-id={c.id}
                          />
                        </div>
                      ) : (
                        <span className="w-8" />
                      )}
                      <div
                        className="min-w-0 flex-1 cursor-pointer"
                        onClick={() => navigate(`/admin/messages/${c.id}`)}
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold">{c.customerName}</h3>
                          {c.source === "contact_us" ? (
                            <Badge variant="secondary" className="text-xs">
                              Contact Us
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs">
                              Re: {c.artisanName ?? c.providerName}
                            </Badge>
                          )}
                          {c.unreadCount > 0 && <Badge>New</Badge>}
                          {c.id > 0 ? (
                            <span className="text-[10px] text-muted-foreground">#{c.id}</span>
                          ) : null}
                        </div>
                        {(c.customerEmail || c.contactEmail) && (
                          <p className="text-xs text-muted-foreground truncate">
                            {c.customerEmail || c.contactEmail}
                          </p>
                        )}
                        <p className="text-sm text-muted-foreground truncate mt-1">
                          {c.lastMessage}
                        </p>
                      </div>
                    </div>
                    <div className="flex w-full items-start justify-between gap-2 shrink-0 sm:w-auto">
                      <div className="text-right">
                        <Badge variant="secondary">
                          {STATUS_LABELS[c.status ?? "unread"] ?? c.status}
                        </Badge>
                        <p className="text-xs text-muted-foreground mt-1">
                          {new Date(c.lastMessageAt ?? c.lastMessageTime).toLocaleDateString()}
                        </p>
                      </div>
                      {selectable ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => e.stopPropagation()}
                              aria-label="Conversation actions"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => setPendingDelete(c)}
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </div>
                  </div>
                </Card>
              );
            })}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3" aria-label="Message pagination">
              <span className="text-sm text-muted-foreground">Page {page} of {Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))} · {filtered.length} messages</span>
              <div className="flex gap-2">
                <Button variant="outline" disabled={page === 1 || deleting} onClick={() => setPage(p => p - 1)}>Previous</Button>
                <Button variant="outline" disabled={page * PAGE_SIZE >= filtered.length || deleting} onClick={() => setPage(p => p + 1)}>Next</Button>
              </div>
            </div>
          </div>
        )}
      </div>

      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(o) => {
          if (!o && !deleting) setPendingDelete(null);
        }}
      >
        <AlertDialogContent data-testid="admin-messages-delete-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>Archive this conversation?</AlertDialogTitle>
            <AlertDialogDescription>
              Only this conversation will be submitted for removal, following its existing retention rules.
              {pendingDelete && targetOf(pendingDelete).kind === "support_ticket" ? " This legacy support-ticket type has no archive operation; it will remain visible." : " Message history is retained for audit."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => void handleDeleteConversation(e)}
              disabled={deleting}
              data-testid="admin-messages-delete-confirm"
            >
              {deleting ? "Archiving..." : "Archive"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={pendingBulkDelete}
        onOpenChange={(o) => {
          if (!deleting) setPendingBulkDelete(o);
        }}
      >
        <AlertDialogContent data-testid="admin-messages-bulk-delete-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Archive {selectedIds.size} conversation{selectedIds.size === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Selected conversations across all pages will leave active lists. Related user accounts, orders, and
              products are not affected. Existing retention rules are preserved.
              {selectedTargets.some(target => target.kind === "support_ticket") ? " Legacy support-ticket removals are unsupported and will remain selected." : " Message history is retained for audit; unconfirmed removals remain selected for retry."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => void handleBulkDelete(e)}
              disabled={deleting}
              data-testid="admin-messages-bulk-delete-confirm"
            >
              {deleting ? "Archiving..." : "Archive selected"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
};

export default AdminMessages;
