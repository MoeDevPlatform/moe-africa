import { ArrowLeft } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";

const CONTEXTS: Record<string, { href: string; label: string }> = {
  users: { href: "/admin/users", label: "Back to users" },
  artisans: { href: "/admin/artisans", label: "Back to artisans" },
  products: { href: "/admin/products", label: "Back to products" },
  sections: { href: "/admin/sections", label: "Back to sections" },
  "test-orders": { href: "/admin/test-orders", label: "Back to test orders" },
  disputes: { href: "/admin/disputes", label: "Back to disputes" },
  messages: { href: "/admin/messages", label: "Back to messages" },
};

export default function AdminContextBack({ fallback, label }: { fallback: string; label: string }) {
  const location = useLocation();
  const key = new URLSearchParams(location.search).get("from");
  const context = key ? CONTEXTS[key] : undefined;
  const href = context?.href ?? fallback;
  const text = context?.label ?? label;
  return <Button asChild variant="ghost" size="sm" className="gap-2"><Link to={href}><ArrowLeft className="h-4 w-4" />{text}</Link></Button>;
}
