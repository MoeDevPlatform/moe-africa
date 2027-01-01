import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3, Bell, BriefcaseBusiness, ChevronRight, ClipboardList, FileCheck2, Home,
  Inbox, LogOut, Menu, Package, Settings, ShoppingBag, Sparkles, Store, UserRound, Wallet, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import logo from "@/assets/logo.png";
import NotificationCenter from "@/components/marketplace/NotificationCenter";
import "./seller-centre.css";

export type SellerNavTab = "overview" | "products" | "orders" | "custom-orders" | "inquiries" | "verification" | "performance" | "earnings" | "profile";

type SellerProfile = {
  id?: number;
  businessName?: string | null;
  storeImageUrl?: string | null;
  images?: string[];
  verified?: boolean;
  status?: string | null;
};

type SellerLayoutProps = {
  enabled?: boolean;
  profile: SellerProfile | null;
  activeTab: SellerNavTab;
  onTabChange: (tab: SellerNavTab) => void;
  onAddProduct: () => void;
  children: React.ReactNode;
};

const navGroups = [
  { label: "Overview", items: [{ label: "Dashboard", tab: "overview" as const, icon: Home }] },
  { label: "Sales", items: [
    { label: "Orders", tab: "orders" as const, icon: ShoppingBag },
    { label: "Custom Orders", tab: "custom-orders" as const, icon: Sparkles },
    { label: "Customer Enquiries", tab: "inquiries" as const, icon: Inbox },
  ] },
  { label: "Catalogue", items: [{ label: "My Products", tab: "products" as const, icon: Package }] },
  { label: "Growth", items: [
    { label: "Performance", tab: "performance" as const, icon: BarChart3 },
    { label: "Reviews", tab: "orders" as const, orderView: "completed", icon: Bell },
  ] },
  { label: "Finance", items: [{ label: "Earnings & Payouts", tab: "earnings" as const, icon: Wallet }] },
  { label: "Business", items: [
    { label: "Business Profile", tab: "profile" as const, icon: BriefcaseBusiness },
    { label: "Document Verification", tab: "verification" as const, icon: FileCheck2 },
  ] },
];

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "MO";

const SellerLayout = ({ enabled = true, profile, activeTab, onTabChange, onAddProduct, children }: SellerLayoutProps) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const businessName = profile?.businessName || user?.name || "Your storefront";
  const avatar = profile?.storeImageUrl || profile?.images?.[0] || user?.avatarUrl || "";

  const selectTab = (tab: SellerNavTab, orderView?: string) => {
    const params = new URLSearchParams(location.search);
    params.set("tab", tab);
    if (orderView) params.set("orderView", orderView); else if (tab !== "orders") params.delete("orderView");
    params.delete("productId");
    onTabChange(tab);
    navigate(`/artisan/dashboard?${params.toString()}`);
    setDrawerOpen(false);
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    window.setTimeout(() => menuButtonRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") closeDrawer(); };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener("keydown", onKeyDown); };
  }, [drawerOpen]);

  if (!enabled) return <>{children}</>;

  const renderNav = (mobile = false) => (
    <nav className={mobile ? "seller-mobile-nav-list" : "seller-sidebar-nav"} aria-label="Seller Centre">
      {navGroups.map((group) => <div className="seller-nav-group" key={group.label}>
        <p className="seller-nav-label">{group.label}</p>
        {group.items.map((item) => {
          const currentOrderView = new URLSearchParams(location.search).get("orderView");
          const active = activeTab === item.tab && (!item.orderView ? !(item.tab === "orders" && currentOrderView === "completed") : currentOrderView === item.orderView);
          const Icon = item.icon;
          return <button key={`${group.label}-${item.label}`} type="button" className={`seller-nav-item ${active ? "is-active" : ""}`} aria-current={active ? "page" : undefined} onClick={() => selectTab(item.tab, item.orderView)}><Icon className="h-4 w-4" aria-hidden="true" /><span>{item.label}</span></button>;
        })}
      </div>)}
      <button type="button" className="seller-nav-item seller-add-product" onClick={() => { setDrawerOpen(false); onAddProduct(); }}><Package className="h-4 w-4" aria-hidden="true" /><span>Add Product</span></button>
    </nav>
  );

  return <div className="seller-centre" data-testid="seller-centre">
    {drawerOpen ? <button type="button" className="seller-drawer-scrim" aria-label="Close navigation" onClick={closeDrawer} /> : null}
    <aside className={`seller-sidebar ${drawerOpen ? "is-open" : ""}`} aria-label="Seller Centre sidebar">
      <Link to="/artisan/dashboard?tab=overview" className="seller-brand" aria-label="Seller Centre dashboard"><img src={logo} alt="MOE" /><span>Seller Centre</span></Link>
      <div className="seller-identity"><div className="seller-avatar">{avatar ? <img src={avatar} alt="" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : initials(businessName)}</div><div className="min-w-0"><strong>{businessName}</strong><span>{profile?.verified ? "Verified artisan" : profile?.status || "Artisan account"}</span></div></div>
      <div className="seller-sidebar-scroll">{renderNav()}</div>
      <div className="seller-sidebar-footer"><div className="seller-sidebar-tools"><NotificationCenter /><Button variant="ghost" size="icon" aria-label="Account" onClick={() => selectTab("profile")}><UserRound className="h-4 w-4" /></Button></div><Button variant="outline" className="w-full" asChild><Link to={profile?.id ? `/marketplace/provider/${profile.id}` : "/marketplace/artisans"}><Store className="mr-2 h-4 w-4" />View storefront</Link></Button><Button variant="ghost" className="w-full justify-start text-muted-foreground" onClick={() => { logout(); navigate("/"); }}><LogOut className="mr-2 h-4 w-4" />Sign out</Button></div>
    </aside>
    <div className="seller-main">
      <header className="seller-mobile-header"><Button ref={menuButtonRef} variant="ghost" size="icon" aria-label="Open Seller Centre navigation" onClick={() => setDrawerOpen(true)}><Menu className="h-5 w-5" /></Button><Link to="/artisan/dashboard?tab=overview" className="seller-mobile-brand"><img src={logo} alt="MOE" /><span>Seller Centre</span></Link><div className="seller-mobile-tools"><NotificationCenter /><Button variant="ghost" size="icon" aria-label="Account" onClick={() => selectTab("profile")}><UserRound className="h-5 w-5" /></Button></div></header>
      <nav className="seller-context" aria-label="Breadcrumb">
        <Link to="/artisan/dashboard?tab=overview" className="seller-breadcrumb-link">Seller Centre</Link>
        <ChevronRight className="h-3.5 w-3.5 seller-breadcrumb-chevron" aria-hidden="true" />
        <span aria-current="page">{navGroups.flatMap((group) => group.items).find((item) => item.tab === activeTab && !item.orderView)?.label || "Dashboard"}</span>
      </nav>
       <div className="seller-content">{children}</div>
      <nav className="seller-bottom-nav" aria-label="Seller Centre mobile navigation">{[
        ["Home", "overview", Home], ["Orders", "orders", ShoppingBag], ["Products", "products", Package], ["Inbox", "inquiries", Inbox], ["More", "profile", Menu],
      ].map(([label, tab, Icon]) => <button key={String(label)} type="button" className={label === "More" ? "" : activeTab === tab ? "is-active" : ""} onClick={() => label === "More" ? setDrawerOpen(true) : selectTab(tab as SellerNavTab)}><Icon className="h-4 w-4" aria-hidden="true" /><span>{label}</span></button>)}</nav>
    </div>
    {drawerOpen ? <div className="seller-mobile-drawer" role="dialog" aria-modal="true" aria-label="Seller Centre navigation"><div className="seller-mobile-drawer-head"><strong>Seller Centre</strong><Button variant="ghost" size="icon" aria-label="Close navigation" onClick={closeDrawer}><X className="h-5 w-5" /></Button></div>{renderNav(true)}</div> : null}
  </div>;
};

export default SellerLayout;
