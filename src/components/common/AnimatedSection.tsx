import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export default function AnimatedSection({ children, delay = 0, className, eager = false }: { children: ReactNode; delay?: number; className?: string; eager?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // Eager sections keep their content in the initial document paint. This is
  // important for long homepage shelves: hiding below-the-fold content leaves
  // a large blank gap in full-page captures and for users who do not scroll.
  const [visible, setVisible] = useState(eager);
  useEffect(() => {
    if (eager) return;
    const element = ref.current;
    if (!element) return;
    if (!window.IntersectionObserver || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setVisible(true); observer.disconnect(); }
    }, { threshold: 0.05 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} style={{ animationDelay: `${delay}ms` }} className={cn(visible ? "section-animated" : "section-hidden", className)}>{children}</div>;
}
