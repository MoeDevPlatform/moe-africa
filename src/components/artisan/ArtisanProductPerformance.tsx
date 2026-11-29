import PerformanceView from "@/components/performance/PerformanceView";
import { performanceApi } from "@/lib/performanceApi";
import { PRODUCT_METRICS, visibleMetricDefs, type MetricDef } from "@/lib/performanceMetrics";

const SUMMARY: MetricDef[] = PRODUCT_METRICS.filter((m) => !["availability", "nextReviewAt", "lastOrderAt"].includes(m.key));
const TREND: MetricDef[] = PRODUCT_METRICS.filter((m) => ["views", "orders", "revenue"].includes(m.key));

/** Seller view: shows only metrics the admin enabled (server-provided visibleMetrics). */
const ArtisanProductPerformance = () => (
  <div className="space-y-4">
    <div>
      <h2 className="text-lg font-semibold">Product performance</h2>
      <p className="text-sm text-muted-foreground">See which products attract attention, which turn into orders and which need a look.</p>
    </div>
    <PerformanceView
      queryKey="my-product-performance"
      fetchList={performanceApi.myProducts}
      fetchDetail={performanceApi.myProduct}
      nameKey="name" nameLabel="Product"
      columns={PRODUCT_METRICS} summary={SUMMARY} trendSeries={TREND}
      filterVisible={(defs, res) => visibleMetricDefs(defs, res.visibleMetrics)}
      searchPlaceholder="Search your products"
      emptyText="No products to show for this period."
    />
  </div>
);

export default ArtisanProductPerformance;
