import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import PerformanceView, { type PerformanceColumn } from "@/components/performance/PerformanceView";
import { performanceApi } from "@/lib/performanceApi";
import type { MetricDef } from "@/lib/performanceMetrics";

const COLUMNS: PerformanceColumn[] = [
  { key: "artisanName", label: "Artisan", format: "text", group: "Catalogue" },
  { key: "category", label: "Category", format: "text", group: "Catalogue" },
  { key: "createdAt", label: "Created", format: "date", group: "Catalogue" },
  { key: "lastReviewAt", label: "Last availability check", format: "date", group: "Catalogue" },
  { key: "nextReviewAt", label: "Next availability check", format: "date", group: "Catalogue" },
  { key: "views", label: "Views", format: "number", group: "Engagement" },
  { key: "orders", label: "Orders", format: "number", group: "Sales" },
  { key: "completedOrders", label: "Completed", format: "number", group: "Sales" },
  { key: "disputes", label: "Disputes", format: "number", group: "Quality" },
  { key: "averageRating", label: "Rating", format: "rating", group: "Quality" },
  { key: "lastOrderAt", label: "Last order", format: "date", group: "Sales" },
  { key: "revenue", label: "Revenue", format: "currency", group: "Sales" },
  { key: "availability", label: "Availability", format: "text", group: "Catalogue" },
];

const SUMMARY: MetricDef[] = [
  { key: "totalProducts", label: "Total products", format: "number", group: "Catalogue" },
  { key: "approvedProducts", label: "Approved", format: "number", group: "Catalogue" },
  { key: "pendingApproval", label: "Pending approval", format: "number", group: "Catalogue" },
  { key: "dueForReview", label: "Due for review", format: "number", group: "Catalogue" },
  { key: "views", label: "Product views", format: "number", group: "Engagement" },
  { key: "orders", label: "Total orders", format: "number", group: "Sales" },
  { key: "completedOrders", label: "Completed orders", format: "number", group: "Sales" },
  { key: "cancelledOrders", label: "Cancelled orders", format: "number", group: "Sales" },
  { key: "disputes", label: "Disputes", format: "number", group: "Quality" },
  { key: "averageRating", label: "Average rating", format: "rating", group: "Quality" },
  { key: "conversionRate", label: "Avg. conversion", format: "percent", group: "Sales" },
  { key: "revenue", label: "Revenue", format: "currency", group: "Sales" },
];

const TREND: MetricDef[] = [
  { key: "views", label: "Views", format: "number", group: "Engagement" },
  { key: "orders", label: "Orders", format: "number", group: "Sales" },
  { key: "revenue", label: "Revenue", format: "currency", group: "Sales" },
];

const ProductPerformance = () => {
  const redesignEnabled = useAdminRedesign();
  return <AdminLayout>
    <div className={redesignEnabled ? "admin-page-redesign admin-product-performance-redesign space-y-6" : "space-y-6"}>
      <div>
        <h1 className="text-2xl font-display font-bold">Product Performance</h1>
        <p className="mt-1 text-sm text-muted-foreground">Views, orders and quality across the catalogue. Select a product to update the summary and trend.</p>
      </div>
      <PerformanceView
        queryKey="admin-product-performance"
        fetchList={performanceApi.adminProducts}
        fetchDetail={performanceApi.adminProduct}
        nameKey="name" nameLabel="Product"
        columns={COLUMNS} summary={SUMMARY} trendSeries={TREND}
        searchPlaceholder="Search products or artisans"
        emptyText="No products match these filters."
        paginationLabel="products"
      />
    </div>
  </AdminLayout>;
};

export default ProductPerformance;
