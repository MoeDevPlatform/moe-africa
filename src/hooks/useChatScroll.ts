import { useLayoutEffect, useRef, type RefObject } from "react";

/** Follow new messages only while the reader remains at the end of the thread. */
export function useChatScroll({
  rootRef, identity, ready, revision, savedOffset, onOffsetChange,
}: {
  rootRef: RefObject<HTMLDivElement>;
  identity: string;
  ready: boolean;
  revision: unknown;
  savedOffset?: number;
  onOffsetChange?: (offset: number) => void;
}) {
  const initialized = useRef(false);
  const following = useRef(true);
  const saved = useRef(savedOffset);
  const notify = useRef(onOffsetChange);
  saved.current = savedOffset;
  notify.current = onOffsetChange;

  const viewport = () => {
    const root = rootRef.current;
    return root?.querySelector<HTMLDivElement>("[data-radix-scroll-area-viewport]") ?? root;
  };

  useLayoutEffect(() => {
    initialized.current = false;
    following.current = true;
  }, [identity]);

  useLayoutEffect(() => {
    const element = viewport();
    if (!element || !ready) return;
    if (!initialized.current) {
      element.scrollTop = saved.current ?? element.scrollHeight;
      following.current = element.scrollHeight - element.clientHeight - element.scrollTop <= 48;
      initialized.current = true;
    } else if (following.current) {
      element.scrollTop = element.scrollHeight;
    }
    // Saved offsets are outputs of scrolling, not commands to scroll again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, ready, revision]);

  useLayoutEffect(() => {
    const element = viewport();
    if (!element || !ready) return;
    const handleScroll = () => {
      if (!initialized.current) return;
      following.current = element.scrollHeight - element.clientHeight - element.scrollTop <= 48;
      notify.current?.(element.scrollTop);
    };
    element.addEventListener("scroll", handleScroll, { passive: true });
    const resize = new ResizeObserver(() => {
      if (initialized.current && following.current) element.scrollTop = element.scrollHeight;
    });
    resize.observe(element);
    if (element.firstElementChild) resize.observe(element.firstElementChild);
    return () => {
      element.removeEventListener("scroll", handleScroll);
      resize.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, ready]);
}