import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import MarketplaceNavbar from "@/components/marketplace/Navbar";
import MarketplaceFooter from "@/components/marketplace/Footer";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MessageSquare, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { messagingService } from "@/lib/apiServices";
import { useAuth } from "@/contexts/AuthContext";
import { loadMessagingInbox, conversationName } from "@/lib/messagingInbox";
import ChatThread from "@/components/marketplace/ChatThread";

interface Conversation {
  id?: number;
  providerId: number;
  providerName: string;
  lastMessage: string;
  lastMessageTime: string;
  unread: boolean;
  createdBy?: number;
  createdAt?: string;
  viewerContext?: "as_customer" | "as_provider";
}

const LOCAL_STUB_TTL_MS = 30 * 60 * 1000;

const Messages = () => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [clearing, setClearing] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const listKey = `conversations_${user?.id != null ? String(user.id) : "guest"}`;
  const scope = user?.id != null ? String(user.id) : "guest";
  useEffect(() => {
    let cancelled = false;

    const readLocal = (): Conversation[] => {
      try {
        const raw = localStorage.getItem(listKey);
        const parsed = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(parsed)) return [];
        return parsed.map((c: any) => ({
          id: c.id,
          providerId: c.providerId,
          providerName: c.providerName,
          lastMessage: c.lastMessage,
          lastMessageTime: c.lastMessageTime,
          unread: !!c.unread,
          createdBy: c.createdBy,
          createdAt: c.createdAt,
          viewerContext: c.viewerContext,
        }));
      } catch {
        return [];
      }
    };

    const loadConversations = async () => {
      const local = readLocal();
      try {
        const res = await loadMessagingInbox(user?.role, messagingService.listConversations);
        if (cancelled) return;
        const server: Conversation[] = res.data.map((c) => ({
          id: c.id,
          providerId: c.providerId,
          providerName: conversationName(c),
          viewerContext: c.viewerContext,
          lastMessage: c.lastMessage,
          lastMessageTime: c.lastMessageTime,
          unread: c.unreadCount > 0,
        }));
        // Issue #1 — strict merge. Only keep local stub if created by current
        // user within last 30 min AND server hasn't surfaced it yet. Prevents
        // cross-account stale leakage.
        const seen = new Set(server.filter(c => c.viewerContext !== "as_provider").map((c) => c.providerId));
        const now = Date.now();
        const keptLocal = local.filter((c) => {
          if (c.id || seen.has(c.providerId) || c.viewerContext === "as_provider") return false;
          if (!user?.id || c.createdBy !== user.id) return false;
          if (!c.createdAt) return false;
          return now - new Date(c.createdAt).getTime() < LOCAL_STUB_TTL_MS;
        });
        const merged = [...server, ...keptLocal];
        try { localStorage.setItem(listKey, JSON.stringify(merged)); } catch { /* noop */ }
        setConversations(merged);
        setLoadError(false);
      } catch {
        if (!cancelled) { setConversations(local); setLoadError(true); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    setLoading(true);
    loadConversations();
    const interval = window.setInterval(loadConversations, 30000);
    const onVisible = () => {
      if (document.visibilityState === "visible") loadConversations();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [listKey, user?.id, user?.role]);

  useEffect(() => {
    const cid =
      searchParams.get("conversationId") ??
      searchParams.get("c");
    if (cid && /^\d+$/.test(cid)) {
      navigate(`/marketplace/messages/${cid}`, { replace: true });
    }
  }, [searchParams, navigate]);

  const handleOpenConversation = (conversation: Conversation) => {
    setSelectedConversation(conversation);
    setConversations((prev) =>
      prev.map((c) => (c.id === conversation.id ? { ...c, unread: false } : c)),
    );
  };

  const clearLocalConversationCache = () => {
    try {
      const scope = user?.id != null ? String(user.id) : "guest";
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && (k === `conversations_${scope}` || k.startsWith(`conversation_${scope}_`))) {
          localStorage.removeItem(k);
        }
      }
    } catch { /* noop */ }
  };

  const handleClearAll = async () => {
    if (clearing) return;
    setClearing(true);
    try {
      const res = await messagingService.deleteAllConversations({ as: "customer" });
      clearLocalConversationCache();
      setConversations(prev => prev.filter(c => c.viewerContext === "as_provider"));
      if (selectedConversation?.viewerContext !== "as_provider") setSelectedConversation(null);
      toast({ title: "Personal conversations cleared", description: `${res?.deleted ?? 0} conversations removed.` });
    } catch (err: unknown) {
      toast({ title: "Conversations were not cleared", description: err instanceof Error ? err.message : "Please try again.", variant: "destructive" });
    } finally { setClearing(false); }
  };

  const handleDeleteOne = async (conversation: Conversation, e: React.MouseEvent) => {
    e.stopPropagation();
    if (conversation.viewerContext === "as_provider") return;
    if (!conversation.id) {
      setConversations((prev) => prev.filter((c) => c.providerId !== conversation.providerId));
      try {
        localStorage.removeItem(`conversation_${scope}_${conversation.providerId}`);
      } catch { /* noop */ }
      return;
    }
    setDeletingId(conversation.id);
    try {
      await messagingService.deleteConversation(conversation.id);
      if (selectedConversation?.id === conversation.id) setSelectedConversation(null);
      setConversations((prev) => prev.filter((c) => c.id !== conversation.id));
      try {
        localStorage.removeItem(`conversation_${scope}_${conversation.providerId}`);
      } catch { /* noop */ }
      toast({ title: "Conversation deleted" });
    } catch (err: unknown) {
      toast({ title: "Conversation was not deleted", description: err instanceof Error ? err.message : "Please try again.", variant: "destructive" });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="marketplace-page customer-page messages-page min-h-screen">
      <MarketplaceNavbar />
      <main className="container mx-auto px-4 py-12">
        <div className="min-w-0">
          <div className="page-heading flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-display font-bold mb-2">Messages</h1>
              <p className="text-muted-foreground">Your conversations with service providers</p>
            </div>
            {conversations.some(c => c.viewerContext !== "as_provider") && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" disabled={clearing} aria-label="Clear personal conversations">
                    <Trash2 className="h-4 w-4 mr-2" />
                    {clearing ? "Clearing..." : "Clear all"}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Clear personal conversations?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This removes your personal conversations from your inbox. Incoming customer inquiries are not affected.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleClearAll}>Delete all</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>

          {loading ? <p className="py-8 text-muted-foreground">Loading conversations…</p> : loadError && conversations.length === 0 ? <p className="py-8 text-destructive">Could not load conversations. Please refresh to try again.</p> : conversations.length === 0 ? (
            <Card className="commerce-empty">
              <div className="flex flex-col items-center gap-4">
                <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center">
                  <MessageSquare className="h-8 w-8 text-muted-foreground" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg mb-1">No messages yet</h3>
                  <p className="text-sm text-muted-foreground">
                    Start a conversation with a service provider to see it here
                  </p>
                </div>
              </div>
            </Card>
          ) : (
            <div className="message-workspace" data-selected={selectedConversation !== null}>
              <aside className="message-sidebar" aria-label="Conversations">
              {conversations
                .slice().sort((a, b) => new Date(b.lastMessageTime).getTime() - new Date(a.lastMessageTime).getTime())
                .map((conversation) => (
                  <div
                    key={`${conversation.id ?? "local"}_${conversation.providerId}`}
                    className="message-conversation flex items-center gap-1 pr-2"
                  >
                    <Button
                      variant="ghost"
                      className="h-auto min-w-0 flex-1 justify-start whitespace-normal rounded-none p-4 text-left"
                      aria-label={`Open conversation with ${conversation.providerName}`}
                      aria-pressed={selectedConversation?.id === conversation.id}
                      onClick={() => handleOpenConversation(conversation)}
                    >
                    <div className="flex w-full min-w-0 items-start gap-3">
                      <Avatar className="h-10 w-10 shrink-0">
                        <AvatarFallback className="bg-primary text-primary-foreground">
                          {conversation.providerName.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
                          <h3 className="font-semibold">Re: {conversation.providerName}</h3>
                          <span className="text-xs text-muted-foreground whitespace-nowrap">
                            {new Date(conversation.lastMessageTime).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground">{conversation.viewerContext === "as_provider" ? "Customer Inquiry" : "Personal conversation"}</p>
                        <p className="text-sm text-muted-foreground truncate">{conversation.lastMessage}</p>
                      </div>
                      {conversation.unread && <Badge variant="default" className="shrink-0">New</Badge>}
                    </div>
                    </Button>
                      {conversation.viewerContext !== "as_provider" && <Button
                        variant="ghost"
                        size="icon"
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={(e) => handleDeleteOne(conversation, e)}
                        disabled={deletingId === conversation.id}
                        aria-label={`Delete conversation with ${conversation.providerName}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>}
                  </div>
                ))}
              </aside>
              <section className="message-main" aria-label="Message area">
                {selectedConversation ? (
                  <>
                    <div className="flex shrink-0 items-center justify-between gap-3 border-b bg-card px-4 py-3">
                      <div className="min-w-0">
                        <h2 className="font-semibold break-words">Re: {selectedConversation.providerName}</h2>
                        <p className="text-sm text-muted-foreground">{selectedConversation.viewerContext === "as_provider" ? "Customer Inquiry · MOE Support manages replies" : "Replies from MoE Support"}</p>
                      </div>
                      <Button variant="outline" size="sm" className="md:hidden" onClick={() => setSelectedConversation(null)}>Back</Button>
                    </div>
                    <ChatThread
                      key={`${selectedConversation.id ?? "local"}_${selectedConversation.providerId}`}
                      providerId={selectedConversation.providerId}
                      providerName={selectedConversation.providerName}
                      initialConversationId={selectedConversation.id}
                      viewerContext={selectedConversation.viewerContext}
                      draft={drafts[String(selectedConversation.id ?? selectedConversation.providerId)] ?? ""}
                      onDraftChange={value => setDrafts(prev => ({ ...prev, [String(selectedConversation.id ?? selectedConversation.providerId)]: value }))}
                      embedded
                    />
                  </>
                ) : (
                  <div className="message-placeholder">
                    <MessageSquare className="h-10 w-10 text-primary" aria-hidden="true" />
                    <h2 className="text-xl font-display font-semibold">Your conversations</h2>
                    <p className="text-sm text-muted-foreground">No conversation selected</p>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </main>
      <MarketplaceFooter />
    </div>
  );
};

export default Messages;
