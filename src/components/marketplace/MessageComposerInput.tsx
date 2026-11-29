import { useLayoutEffect, useRef } from "react";
import { Textarea } from "@/components/ui/textarea";
import { shouldSendOnEnter } from "@/lib/messagingInbox";
import { cn } from "@/lib/utils";

export default function MessageComposerInput({ value, onChange, onSend, disabled, placeholder = "Type your message...", className, label = "Message text", testId }: {
  value: string; onChange: (value: string) => void; onSend: () => void; disabled?: boolean;
  placeholder?: string; className?: string; label?: string; testId?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);
  return <Textarea ref={ref} rows={1} value={value} onChange={e => onChange(e.target.value)}
    onKeyDown={e => { if (shouldSendOnEnter({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing, keyCode: e.nativeEvent.keyCode })) { e.preventDefault(); if (!disabled) onSend(); } }}
    disabled={disabled} placeholder={placeholder} aria-label={label} data-testid={testId}
    className={cn("min-h-10 max-h-40 min-w-0 flex-1 resize-none overflow-y-auto whitespace-pre-wrap break-words", className)} />;
}