import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import { CartProvider } from "@/contexts/CartContext";
import { WishlistProvider } from "@/contexts/WishlistContext";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { PreferencesProvider } from "@/contexts/PreferencesContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { CategoriesProvider } from "@/contexts/CategoriesContext";
import Index from "./pages/Index";
import Login from "./pages/admin/Login";
import Dashboard from "./pages/admin/Dashboard";
import Artisans from "./pages/admin/Artisans";
import ArtisanDetailAdmin from "./pages/admin/ArtisanDetail";
import Products from "./pages/admin/Products";
import ProductDetailAdmin from "./pages/admin/ProductDetail";
import Users from "./pages/admin/Users";
import UserDetailAdmin from "./pages/admin/UserDetail";
import AdminSettings from "./pages/admin/Settings";
import Categories from "./pages/admin/Categories";
import AdminMessages from "./pages/admin/Messages";
import Orders from "./pages/admin/Orders";
import OrderDetails from "./pages/admin/OrderDetails";
import AdminSections from "./pages/admin/Sections";
import AdminSectionDetail from "./pages/admin/SectionDetail";
import AdminArtisanScores from "./pages/admin/ArtisanScores";
import AdminDisputes from "./pages/admin/Disputes";
import AdminCustomOrders from "./pages/admin/CustomOrders";
import AdminBehaviour from "./pages/admin/Behaviour";
import AdminTestOrders from "./pages/admin/TestOrders";
import AdminProductPerformance from "./pages/admin/ProductPerformance";
import AdminArtisanPerformance from "./pages/admin/ArtisanPerformance";
import AdminVerification from "./pages/admin/Verification";
import NotFound from "./pages/NotFound";
import Landing from "./pages/marketplace/Landing";
import MarketplaceHome from "./pages/marketplace/Home";
import ProviderDetail from "./pages/marketplace/ProviderDetail";
import ProductDetail from "./pages/marketplace/ProductDetail";
import Cart from "./pages/marketplace/Cart";
import Checkout from "./pages/marketplace/Checkout";
import PaymentCallback from "./pages/marketplace/PaymentCallback";
import OrderConfirmation from "./pages/marketplace/OrderConfirmation";
import Messages from "./pages/marketplace/Messages";
import MessageThread from "./pages/marketplace/MessageThread";
import Wishlist from "./pages/marketplace/Wishlist";
import CategoryProviders from "./pages/marketplace/CategoryProviders";
import CategoryProducts from "./pages/marketplace/CategoryProducts";
import CustomerOrders from "./pages/marketplace/Orders";
import OrderDetail from "./pages/marketplace/OrderDetail";
import Settings from "./pages/marketplace/Settings";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/auth/ResetPassword";
import VerifyEmail from "./pages/auth/VerifyEmail";
import AuthCallback from "./pages/AuthCallback";
import SSOCallback from "./pages/auth/SSOCallback";
import AllProducts from "./pages/marketplace/AllProducts";
import AllArtisans from "./pages/marketplace/AllArtisans";
import MarketplaceSearch from "./pages/marketplace/Search";
import CustomOrders from "./pages/marketplace/CustomOrders";
import RouteEntry from "./components/common/RouteEntry";
import ArtisanDashboard from "./pages/artisan/Dashboard";
import ProtectedRoute from "./components/ProtectedRoute";

// Support Pages
import HelpCenter from "./pages/marketplace/support/HelpCenter";
import FAQs from "./pages/marketplace/support/FAQs";
import ContactUs from "./pages/marketplace/support/ContactUs";
import OrderSupport from "./pages/marketplace/support/OrderSupport";
import ReportIssue from "./pages/marketplace/support/ReportIssue";
import TrackOrder from "./pages/marketplace/support/TrackOrder";
import ReturnPolicy from "./pages/marketplace/support/ReturnPolicy";
import PaymentsHelp from "./pages/marketplace/support/help/PaymentsHelp";
import ShippingHelp from "./pages/marketplace/support/help/ShippingHelp";
import ContactArtisansHelp from "./pages/marketplace/support/help/ContactArtisansHelp";
import GettingStartedHelp from "./pages/marketplace/support/help/GettingStartedHelp";

// Footer Pages
import About from "./pages/marketplace/About";
import HowItWorks from "./pages/marketplace/HowItWorks";
import Blog from "./pages/marketplace/Blog";
import BlogDetail from "./pages/marketplace/BlogDetail";
import ShippingInfo from "./pages/marketplace/ShippingInfo";
import PrivacyPolicy from "./pages/marketplace/PrivacyPolicy";
import TermsOfService from "./pages/marketplace/TermsOfService";
import CookiePolicy from "./pages/marketplace/CookiePolicy";
import ScrollToTopButton from "./components/common/ScrollToTopButton";
import ScrollToTopOnRouteChange from "./components/common/ScrollToTopOnRouteChange";
import FloatingMessagesButton from "./components/marketplace/FloatingMessagesButton";
import { MessagingDockProvider } from "./contexts/MessagingDockContext";
import ClerkSessionBridge from "./components/auth/ClerkSessionBridge";
import { isClerkEnabled } from "./lib/clerk";
import DemoModeBanner from "./components/common/DemoModeBanner";
import AdminConcepts from "./pages/design-prototypes/AdminConcepts";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
    {isClerkEnabled && <ClerkSessionBridge />}
    <CategoriesProvider>
    <NotificationProvider>
      <WishlistProvider>
        <CartProvider>
          <PreferencesProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner />
              <DemoModeBanner />
              <ScrollToTopButton />
              <BrowserRouter>
                <MessagingDockProvider>
                <FloatingMessagesButton />
                <ScrollToTopOnRouteChange />
                <RouteEntry>
                <Routes>
                  <Route path="/" element={<Landing />} />
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/auth/reset-password" element={<ResetPassword />} />
                  <Route path="/auth/verify-email" element={<VerifyEmail />} />
                  <Route path="/auth/callback" element={<AuthCallback />} />
                  <Route path="/sso-callback" element={<SSOCallback />} />
                  
                  {/* Footer & Static Pages */}
                  <Route path="/about" element={<About />} />
                  <Route path="/how-it-works" element={<HowItWorks />} />
                  <Route path="/blog" element={<Blog />} />
                  <Route path="/blog/:id" element={<BlogDetail />} />
                  <Route path="/shipping" element={<ShippingInfo />} />
                  <Route path="/privacy" element={<PrivacyPolicy />} />
                  <Route path="/terms" element={<TermsOfService />} />
                  <Route path="/cookies" element={<CookiePolicy />} />
                  
                  {/* Marketplace Routes */}
                  <Route path="/marketplace" element={<MarketplaceHome />} />
                  <Route path="/marketplace/products" element={<AllProducts />} />
                  <Route path="/marketplace/artisans" element={<AllArtisans />} />
                  <Route path="/marketplace/search" element={<MarketplaceSearch />} />
                  <Route path="/marketplace/custom-orders" element={<CustomOrders />} />
                  <Route path="/marketplace/artisan/:id" element={<ProviderDetail />} />
                  <Route path="/marketplace/category/:category" element={<CategoryProviders />} />
                  <Route path="/marketplace/category/:category/products" element={<CategoryProducts />} />
                  <Route path="/marketplace/provider/:id" element={<ProviderDetail />} />
                  <Route path="/marketplace/product/:id" element={<ProductDetail />} />
                  <Route path="/marketplace/cart" element={<Cart />} />
                  <Route path="/marketplace/checkout" element={<Checkout />} />
                  <Route path="/marketplace/payment/callback" element={<PaymentCallback />} />
                  <Route path="/marketplace/order-confirmation/:orderId" element={<OrderConfirmation />} />
                  <Route path="/marketplace/messages" element={<Messages />} />
                  <Route path="/marketplace/messages/:conversationId" element={<MessageThread />} />
                  <Route path="/marketplace/wishlist" element={<Wishlist />} />
                  <Route path="/marketplace/orders" element={<CustomerOrders />} />
                  <Route path="/marketplace/orders/:orderId" element={<OrderDetail />} />
                  <Route path="/marketplace/settings" element={<Settings />} />
                  
                  {/* Support Routes */}
                  <Route path="/marketplace/support/help" element={<HelpCenter />} />
                  <Route path="/marketplace/support/faqs" element={<FAQs />} />
                  <Route path="/marketplace/support/contact" element={<ContactUs />} />
                  <Route path="/marketplace/support/order-support" element={<OrderSupport />} />
                  <Route path="/marketplace/support/report" element={<ReportIssue />} />
                  <Route path="/marketplace/support/track-order" element={<TrackOrder />} />
                  <Route path="/marketplace/support/return-policy" element={<ReturnPolicy />} />

                  {/* Help Center topic pages */}
                  <Route path="/help/payments" element={<PaymentsHelp />} />
                  <Route path="/help/shipping" element={<ShippingHelp />} />
                  <Route path="/help/contact-artisans" element={<ContactArtisansHelp />} />
                  <Route path="/help/getting-started" element={<GettingStartedHelp />} />
                  
                  {/* Artisan Routes */}
                  <Route path="/artisan/dashboard" element={<ProtectedRoute requiredRole="artisan"><ArtisanDashboard /></ProtectedRoute>} />

                  {/* Admin Routes */}
                  <Route path="/admin/login" element={<Login />} />
                  <Route path="/design-prototypes/admin" element={<AdminConcepts />} />
                  <Route path="/admin" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><Dashboard /></ProtectedRoute>} />
                  <Route path="/admin/dashboard" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><Dashboard /></ProtectedRoute>} />
                  <Route path="/admin/artisans/scores" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminArtisanScores /></ProtectedRoute>} />
                  <Route path="/admin/artisans/performance" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminArtisanPerformance /></ProtectedRoute>} />
                  {/* Backward-compatible aliases for links/bookmarks from the earlier performance URLs. */}
                  <Route path="/admin/performance/artisans" element={<Navigate to="/admin/artisans/performance" replace />} />
                  <Route path="/admin/verification" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminVerification /></ProtectedRoute>} />
                  <Route path="/admin/artisans" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><Artisans /></ProtectedRoute>} />
                  <Route path="/admin/artisans/:id" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><ArtisanDetailAdmin /></ProtectedRoute>} />
                  <Route path="/admin/sections" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminSections /></ProtectedRoute>} />
                  <Route path="/admin/sections/:sectionKey" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminSectionDetail /></ProtectedRoute>} />
                  <Route path="/admin/providers" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><Artisans /></ProtectedRoute>} />
                  <Route path="/admin/products/performance" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminProductPerformance /></ProtectedRoute>} />
                  <Route path="/admin/performance/products" element={<Navigate to="/admin/products/performance" replace />} />
                  <Route path="/admin/products" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><Products /></ProtectedRoute>} />
                  <Route path="/admin/products/:id" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><ProductDetailAdmin /></ProtectedRoute>} />
                  <Route path="/admin/users" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><Users /></ProtectedRoute>} />
                  <Route path="/admin/users/:id" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><UserDetailAdmin /></ProtectedRoute>} />
                  <Route path="/admin/messages" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminMessages /></ProtectedRoute>} />
                  <Route path="/admin/messages/:conversationId" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminMessages /></ProtectedRoute>} />
                  <Route path="/admin/settings" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminSettings /></ProtectedRoute>} />
                  <Route path="/admin/categories" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><Categories /></ProtectedRoute>} />
                  <Route path="/admin/orders" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><Orders /></ProtectedRoute>} />
                  <Route path="/admin/orders/:id" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><OrderDetails /></ProtectedRoute>} />
                  <Route path="/admin/test-orders" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminTestOrders /></ProtectedRoute>} />
                  <Route path="/admin/disputes" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminDisputes /></ProtectedRoute>} />
                  <Route path="/admin/custom-orders" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminCustomOrders /></ProtectedRoute>} />
                  <Route path="/admin/behaviour" element={<ProtectedRoute requiredRole="admin" redirectTo="/admin/login"><AdminBehaviour /></ProtectedRoute>} />
                  
                  {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                  <Route path="*" element={<NotFound />} />
                </Routes>
                </RouteEntry>
                </MessagingDockProvider>
              </BrowserRouter>
            </TooltipProvider>
          </PreferencesProvider>
        </CartProvider>
      </WishlistProvider>
    </NotificationProvider>
    </CategoriesProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
