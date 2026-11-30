import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EndpointUnavailableError, performanceApi } from "@/lib/performanceApi";
import { metricVisibilityDelta, supportedMetricDefs, type MetricGroup } from "@/lib/performanceMetrics";

const GROUPS: MetricGroup[] = ["Engagement", "Sales", "Quality", "Catalogue"];

/** Admin chooses which product metrics artisans see; the server stores and enforces the choice. */
const ArtisanMetricVisibility = () => {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["artisan-metric-visibility"], queryFn: performanceApi.getMetricVisibility, retry: false, refetchOnWindowFocus: false });
  const [draft, setDraft] = useState<Record<string, boolean>>({});
  useEffect(() => { if (query.data?.metrics) setDraft(query.data.metrics); }, [query.data]);
  const save = useMutation({
    mutationFn: async (changes: Record<string, boolean>) => {
      const response = await performanceApi.setMetricVisibility(changes);
      if (Object.entries(changes).some(([key, enabled]) => response.metrics[key] !== enabled)) {
        throw new Error("The server did not confirm the requested visibility changes.");
      }
      return response;
    },
    onSuccess: (res) => { setDraft(res.metrics); qc.setQueryData(["artisan-metric-visibility"], res); toast.success("Artisan metric visibility saved"); },
    onError: (e) => { setDraft(query.data?.metrics ?? {}); toast.error(e instanceof Error ? e.message : "Couldn't save settings"); },
  });
  const changes = metricVisibilityDelta(query.data?.metrics ?? {}, draft);
  const dirty = Object.keys(changes).length > 0;
  const catalogue = supportedMetricDefs(query.data?.metrics ?? {});

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Artisan performance metrics</CardTitle>
        <CardDescription>Choose what artisans see in their Product Performance tab. Your own admin reports are unaffected.</CardDescription>
      </CardHeader>
      <CardContent>
        {query.isLoading ? <Skeleton className="h-40 w-full" /> : query.error instanceof EndpointUnavailableError ? (
          <p className="text-sm text-muted-foreground">Metric settings could not be retrieved. <Button variant="link" className="h-auto p-0" onClick={() => query.refetch()}>Retry</Button></p>
        ) : query.isError ? (
          <p className="text-sm text-destructive">Couldn't load settings. <Button variant="link" className="h-auto p-0" onClick={() => query.refetch()}>Retry</Button></p>
        ) : catalogue.length === 0 ? (
          <p className="text-sm text-muted-foreground">No supported metric settings were returned.</p>
        ) : (
          <div className="space-y-5">
            {GROUPS.filter(group => catalogue.some(m => m.group === group)).map((group) => (
              <fieldset key={group}>
                <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group}</legend>
                <div className="divide-y rounded-md border">
                  {catalogue.filter((m) => m.group === group).map((m) => (
                    <label key={m.key} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                      <span>{m.label}{m.sensitive && <span className="ml-2 text-xs text-muted-foreground">Sensitive</span>}</span>
                      {query.data?.catalogue?.[m.key] && <span className="sr-only">{query.data.catalogue[m.key]}</span>}
                      <Switch disabled={save.isPending} checked={draft[m.key] === true} onCheckedChange={(v) => setDraft((d) => ({ ...d, [m.key]: v }))} aria-label={`Show ${m.label} to artisans`} />
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <div className="flex justify-end">
              <Button onClick={() => save.mutate(changes)} disabled={!dirty || save.isPending}>{save.isPending ? "Saving…" : "Save visibility"}</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default ArtisanMetricVisibility;
