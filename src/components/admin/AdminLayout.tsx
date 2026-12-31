import { useState, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { 
  LayoutDashboard, 
  Users, 
  Package, 
  FolderTree, 
  ShoppingBag, 
  Menu, 
  X,
  LogOut,
  Settings as SettingsIcon,
  MessageSquare,
  LayoutList,
  Gauge,
  AlertTriangle,
  Sparkles,
  Activity,
  FlaskConical,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { adminMessagingService, testOrdersService } from "@/lib/apiServices";
import logo from "@/assets/logo.png";
import "./admin-redesign.css";
import { useAdminRedesign } from "@/lib/adminRedesign";

interface AdminLayoutProps {
  children: React.ReactNode;
}

const AdminLayout = ({ children }: AdminLayoutProps) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [testOrdersAvailable, setTestOrdersAvailable] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const redesignEnabled = useAdminRedesign();
  const capabilities = new Set(user?.adminCapabilities ?? []);
  const isFinanceRecorder = capabilities.has("payout_transfer_record");
  const isFinanceVerifier = capabilities.has("payout_transfer_verify");
  const isFinanceApprover = capabilities.has("payout_amount_approve");
  const canViewFinanceQueues = capabilities.has("finance_queue_view") || capabilities.has("finance_staff_manage");
  const canAccessFinance = canViewFinanceQueues || isFinanceApprover || isFinanceRecorder || isFinanceVerifier;

  useEffect(() => {
    const poll = () => {
      adminMessagingService.unreadCount().then(setUnreadMessages).catch(() => {});
    };
    poll();
    const id = window.setInterval(poll, 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    testOrdersService.config().then(() => setTestOrdersAvailable(true)).catch(() => setTestOrdersAvailable(false));
  }, []);

  type NavItem = { name: string; href: string; icon: typeof Users; badge?: number; children?: { name: string; href: string }[] };
  const navigation: NavItem[] = [
    { name: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
    { name: "Users", href: "/admin/users", icon: Users },
    {
      name: "Artisans", href: "/admin/artisans", icon: Users,
      children: [
        { name: "Artisan View", href: "/admin/artisans" },
        { name: "Artisan Performance", href: "/admin/artisans/performance" },
        { name: "Artisan Scores", href: "/admin/artisans/scores" },
        { name: "Document Verification", href: "/admin/verification" },
      ],
    },
    {
      name: "Products", href: "/admin/products", icon: Package,
      children: [
        { name: "Product View", href: "/admin/products" },
        { name: "Product Performance", href: "/admin/products/performance" },
      ],
    },
    { name: "Sections", href: "/admin/sections", icon: LayoutList },
    { name: "Categories", href: "/admin/categories", icon: FolderTree },
    { name: "Customer Messages", href: "/admin/messages", icon: MessageSquare, badge: unreadMessages },
    { name: "Orders", href: "/admin/orders", icon: ShoppingBag },
    ...(canAccessFinance ? [{
      name: "Finance", href: "/admin/orders?finance=overview", icon: Gauge,
      children: [
        { name: "Finance Overview", href: "/admin/orders?finance=overview" },
        ...(isFinanceApprover ? [{ name: "Pending Payouts", href: "/admin/orders?finance=pending" }] : []),
        ...(isFinanceVerifier ? [{ name: "Transfers Awaiting Verification", href: "/admin/orders?finance=verification" }] : []),
        ...((canViewFinanceQueues || isFinanceRecorder || isFinanceVerifier) ? [{ name: "Payment History", href: "/admin/orders?finance=history" }] : []),
      ],
    }] : []),
    ...(testOrdersAvailable
      ? [{ name: "Test Orders", href: "/admin/test-orders", icon: FlaskConical }]
      : []),
    { name: "Disputes", href: "/admin/disputes", icon: AlertTriangle },
    { name: "Custom Orders", href: "/admin/custom-orders", icon: Sparkles },
    { name: "Behaviour", href: "/admin/behaviour", icon: Activity },
    { name: "Settings", href: "/admin/settings", icon: SettingsIcon },
  ];

  const SUB_PAGES = ["/admin/artisans/performance", "/admin/artisans/scores", "/admin/products/performance", "/admin/verification"];
  const financeView = new URLSearchParams(location.search).get("finance");
  const isFinanceCaseRoute = location.pathname.startsWith("/admin/orders/") && new URLSearchParams(location.search).get("financeCase") === "1";
  const isFinanceRoute = (location.pathname === "/admin/orders" && Boolean(financeView)) || isFinanceCaseRoute;
  const isChildActive = (href: string) => {
    const path = location.pathname;
    const [hrefPath, hrefQuery] = href.split("?");
    if (hrefQuery) {
      const expected = new URLSearchParams(hrefQuery).get("finance");
      return path === hrefPath && financeView === expected;
    }
    if (SUB_PAGES.includes(href)) return path === href || path.startsWith(`${href}/`);
    // "View" entries own the list and its detail pages, but not sibling sub-pages.
    return (path === href || path.startsWith(`${href}/`)) && !SUB_PAGES.some((sp) => path === sp || path.startsWith(`${sp}/`));
  };
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const closeSidebar = () => {
    setSidebarOpen(false);
    window.setTimeout(() => menuButtonRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeSidebar();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [sidebarOpen]);

  useEffect(() => {
    const active = document.querySelector<HTMLElement>("aside nav [aria-current='page']");
    active?.scrollIntoView({ block: "nearest" });
  }, [location.pathname, location.search]);

  const handleLogout = () => {
    logout();
    toast.success("Signed out");
    navigate("/admin/login");
  };

  return (
    <div className={cn("min-h-screen bg-background", redesignEnabled && "admin-shell-hybrid")} data-admin-redesign={redesignEnabled ? "enabled" : "disabled"}>
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-foreground/20 backdrop-blur-sm lg:hidden"
          onClick={closeSidebar}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-72 transform bg-card border-r border-border transition-transform duration-300 ease-in-out lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-20 items-center justify-between border-b border-border px-6">
            {logoFailed ? <span className="admin-logo-fallback" aria-label="MOE">MOE</span> : <img loading="lazy" decoding="async" src={logo} alt="MOE" onError={() => setLogoFailed(true)} className="h-12 w-auto object-contain" />}
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Close menu"
              onClick={closeSidebar}
            >
              <X className="h-5 w-5" />
            </Button>
          </div>

          <nav className="flex-1 min-h-0 overflow-y-auto space-y-1 px-4 py-6">
            {navigation.map((item) => {
              if (item.children) {
                const groupActive = item.name === "Finance" ? isFinanceRoute : item.children.some((c) => isChildActive(c.href));
                const isOpen = expanded[item.name] ?? groupActive;
                return (
                  <div key={item.name}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setExpanded((e) => ({ ...e, [item.name]: !isOpen }))}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-colors",
                        groupActive ? "text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <item.icon className="h-5 w-5 shrink-0" />
                      <span className="flex-1 text-left">{item.name}</span>
                      <ChevronDown className={cn("h-4 w-4 transition-transform", isOpen && "rotate-180")} />
                    </button>
                    {isOpen && (
                      <div className="ml-6 mt-1 space-y-1 border-l border-border pl-3">
                        {item.children.map((child) => {
                          const active = isChildActive(child.href);
                          return (
                            <Link
                              key={child.href}
                              to={child.href}
                              aria-current={active ? "page" : undefined}
                              onClick={closeSidebar}
                              className={cn(
                                "block rounded-md px-3 py-2 text-sm transition-colors",
                                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                              )}
                            >
                              {child.name}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }
              const isActive = !isFinanceRoute && (location.pathname === item.href || location.pathname.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  onClick={closeSidebar}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-all duration-200",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-md"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <item.icon className="h-5 w-5 shrink-0" />
                  <span className="flex-1">{item.name}</span>
                  {item.badge != null && item.badge > 0 && (
                    <Badge variant="destructive" className="h-5 min-w-5 px-1.5 text-xs">
                      {item.badge}
                    </Badge>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-border p-4 shrink-0">
            {user && (
            <div className="mb-2 flex min-w-0 items-center gap-2">
              <span className="admin-account-avatar" aria-hidden="true">{(user?.name || user?.email || "A").slice(0, 1).toUpperCase()}</span>
              <p className="min-w-0 truncate text-xs text-muted-foreground" title={user.email}>{user.name || "Administrator"}<span className="block truncate text-[11px] text-muted-foreground/70">{user.email}</span></p>
            </div>
            )}
            <Button
              variant="ghost"
              className="w-full justify-start gap-3 text-muted-foreground hover:text-foreground"
              onClick={handleLogout}
            >
              <LogOut className="h-5 w-5" />
              Logout
            </Button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 flex h-16 sm:h-20 items-center justify-between gap-2 border-b border-border bg-card px-4 sm:px-6 lg:hidden">
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            aria-label="Open menu"
            ref={menuButtonRef}
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-6 w-6" />
          </Button>
          {logoFailed ? <span className="admin-logo-fallback" aria-label="MOE">MOE</span> : <img loading="lazy" decoding="async" src={logo} alt="MOE" onError={() => setLogoFailed(true)} className="h-9 sm:h-10 w-auto object-contain" />}
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 text-muted-foreground hover:text-foreground"
            aria-label="Log out"
            onClick={handleLogout}
          >
            <LogOut className="h-5 w-5" />
          </Button>
        </header>

        <main className="min-h-[calc(100vh-5rem)] p-6 pr-24 pb-40 lg:p-8 lg:pr-24 lg:pb-40">
          {redesignEnabled && <div className="admin-context-bar" aria-label="Breadcrumb"><Link to="/admin/dashboard">Admin</Link><span aria-hidden="true">/</span><span>{location.pathname === "/admin/dashboard" || location.pathname === "/admin" ? "Dashboard" : (location.pathname.split("/").filter(Boolean).pop()?.replaceAll("-", " ") || "Workspace")}</span></div>}
          {children}
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
