import { useLocation } from "react-router-dom";

const redesignEnabled = import.meta.env.VITE_ADMIN_REDESIGN_ENABLED === "true";

/**
 * Route-scoped rollout for the Admin redesign. Held order, Finance and
 * held workflows remain on the existing presentation unless explicitly included
 * in the approved route-scoped rollout.
 */
export const isAdminRedesignRoute = (pathname: string, search = "") => {
  if (!redesignEnabled) return false;
  if (pathname === "/admin" || pathname === "/admin/dashboard") return true;
  if (pathname === "/admin/users" || /^\/admin\/users\/[^/]+$/.test(pathname)) return true;
  if (pathname === "/admin/artisans" || /^\/admin\/artisans\/[^/]+$/.test(pathname)) return true;
  if (pathname === "/admin/artisans/performance" || pathname === "/admin/artisans/scores") return true;
  if (pathname === "/admin/products" || /^\/admin\/products\/[^/]+$/.test(pathname)) return true;
  if (pathname === "/admin/products/performance") return true;
  if (pathname === "/admin/orders" || /^\/admin\/orders\/[^/]+$/.test(pathname)) return true;
  if (pathname === "/admin/categories" || pathname === "/admin/sections" || pathname.startsWith("/admin/sections/")) return true;
  if (pathname === "/admin/behaviour" || pathname === "/admin/messages" || pathname.startsWith("/admin/messages/")) return true;
  if (pathname === "/admin/verification" || pathname === "/admin/test-orders") return true;
  if (pathname === "/admin/custom-orders" || pathname === "/admin/disputes") return true;
  if (pathname === "/admin/settings") return true;
  void search;
  return false;
};

export const useAdminRedesign = () => {
  const location = useLocation();
  return isAdminRedesignRoute(location.pathname, location.search);
};
