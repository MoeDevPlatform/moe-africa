import { useLocation } from "react-router-dom";

const redesignEnabled = import.meta.env.VITE_ADMIN_REDESIGN_ENABLED === "true";

/**
 * Route-scoped rollout for the Admin redesign. Held order, Finance and
 * verification workflows deliberately remain on the existing presentation
 * until their separate acceptance gates are complete.
 */
export const isAdminRedesignRoute = (pathname: string, search = "") => {
  if (!redesignEnabled) return false;
  if (pathname === "/admin" || pathname === "/admin/dashboard") return true;
  if (pathname === "/admin/users" || /^\/admin\/users\/[^/]+$/.test(pathname)) return true;
  if (pathname === "/admin/artisans" || /^\/admin\/artisans\/[^/]+$/.test(pathname)) return true;
  if (pathname === "/admin/artisans/performance" || pathname === "/admin/artisans/scores") return true;
  if (pathname === "/admin/products" || /^\/admin\/products\/[^/]+$/.test(pathname)) return true;
  if (pathname === "/admin/products/performance") return true;
  if (pathname === "/admin/categories" || pathname === "/admin/sections" || pathname.startsWith("/admin/sections/")) return true;
  if (pathname === "/admin/behaviour" || pathname === "/admin/messages" || pathname.startsWith("/admin/messages/")) return true;
  if (pathname === "/admin/settings") return true;
  // Query-string Finance views share /admin/orders and are always held.
  void search;
  return false;
};

export const useAdminRedesign = () => {
  const location = useLocation();
  return isAdminRedesignRoute(location.pathname, location.search);
};
