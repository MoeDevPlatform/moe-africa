import AdminLayout from "@/components/admin/AdminLayout";
import { useAdminRedesign } from "@/lib/adminRedesign";
import PerformanceView, { type PerformanceColumn } from "@/components/performance/PerformanceView";
import { performanceApi } from "@/lib/performanceApi";
import type { MetricDef } from "@/lib/performanceMetrics";

const COLUMNS: PerformanceColumn[] = [
  { key: "onboardedAt", label: "Onboarded", format: "date", group: "Catalogue" },
  { key: "profileViews", label: "Profile views", format: "number", group: "Engagement" },
  { key: "totalProducts", label: "Products", format: "number", group: "Catalogue" },
  { key: "approvedProducts", label: "Approved", format: "number", group: "Catalogue" },
  { key: "orders", label: "Orders", format: "number", group: "Sales" },
  { key: "completedOrders", label: "Completed", format: "number", group: "Sales" },
  { key: "reviewCount", label: "Reviews", format: "number", group: "Quality" },
  { key: "averageRating", label: "Rating", format: "rating", group: "Quality" },
  { key: "disputes", label: "Disputes", format: "number", group: "Quality" },
  { key: "lastProfileInteractionAt", label: "Last profile interaction", format: "date", group: "Engagement" },
  { key: "lastProductUpdateAt", label: "Last product update", format: "date", group: "Catalogue" },
  { key: "lastLoginAt", label: "Last login", format: "date", group: "Engagement" },
];

const SUMMARY: MetricDef[] = [
  { key: "totalArtisans", label: "Total artisans", format: "number", group: "Catalogue" },
  { key: "newArtisans", label: "Newly onboarded", format: "number", group: "Catalogue" },
  { key: "activeArtisans", label: "Active", format: "number", group: "Engagement" },
  { key: "profileViews", label: "Profile views", format: "number", group: "Engagement" },
  { key: "totalProducts", label: "Total products", format: "number", group: "Catalogue" },
  { key: "approvedProducts", label: "Approved products", format: "number", group: "Catalogue" },
  { key: "orders", label: "Total orders", format: "number", group: "Sales" },
  { key: "completedOrders", label: "Completed orders", format: "number", group: "Sales" },
  { key: "reviewCount", label: "Customer reviews", format: "number", group: "Quality" },
  { key: "averageRating", label: "Average rating", format: "rating", group: "Quality" },
  { key: "disputes", label: "Disputes", format: "number", group: "Quality" },
];

const TREND: MetricDef[] = [
  { key: "profileViews", label: "Profile views", format: "number", group: "Engagement" },
  { key: "orders", label: "Orders", format: "number", group: "Sales" },
  { key: "newArtisans", label: "New artisans", format: "number", group: "Catalogue" },
];

const ArtisanPerformance = () => {
  const redesignEnabled = useAdminRedesign();
  return <AdminLayout>
    <div className={redesignEnabled ? "admin-page-redesign admin-artisan-performance-redesign space-y-6" : "space-y-6"}>
      <div>
        <h1 className="text-2xl font-display font-bold">Artisan Performance</h1>
        <p className="mt-1 text-sm text-muted-foreground">Activity, sales and customer feedback per artisan. Select an artisan to update the summary and trend.</p>
      </div>
      <PerformanceView
        queryKey="admin-artisan-performance"
        fetchList={performanceApi.adminArtisans}
        fetchDetail={performanceApi.adminArtisan}
        nameKey="name" nameLabel="Artisan"
        columns={COLUMNS} summary={SUMMARY} trendSeries={TREND}
        searchPlaceholder="Search artisans"
        emptyText="No artisans match these filters."
        paginationLabel="artisans"
      />
    </div>
  </AdminLayout>;
};

export default ArtisanPerformance;
