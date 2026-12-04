import { FlaskConical } from "lucide-react";
import { isDemoSession } from "@/lib/moeApi";

/** Visible only when the staging demo build and demo session are both enabled. */
const DemoModeBanner = () => {
  if (!isDemoSession()) return null;
  return (
    <div className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 bg-amber-500 px-3 py-1.5 text-center text-xs font-semibold text-black shadow">
      <FlaskConical className="h-3.5 w-3.5" /> DEMO MODE · isolated staging data · simulated payments only
    </div>
  );
};

export default DemoModeBanner;
