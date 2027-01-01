/**
 * Genetic Analysis → Mating Designs. Identical in every mating-design
 * branch: each module adds its own file under ./modules/, so Line × Tester
 * and Diallel can be merged and released independently.
 *
 * A module is listed only when its VITE_* flag is exactly "true" AND the
 * backend /status reports it enabled with authentication required, so a
 * disabled backend can never be reached from here.
 */
import { useState } from "react";
import type { DatasetContext } from "@/types/geneticsUpload";
import { Button } from "@/components/ui/button";
import { useServerModule, type MatingModule } from "./matingShared";

const found = import.meta.glob<{ matingModule: MatingModule }>("./modules/*.tsx", { eager: true });
export const MATING_MODULES: MatingModule[] = Object.values(found).map(m => m.matingModule).filter(Boolean)
  .sort((a, b) => a.order - b.order);

function useAvailable(m: MatingModule | undefined) {
  return useServerModule(m?.statusPath ?? "", !!m?.frontendEnabled);
}

export function MatingDesignsSection({ datasetContext }: { datasetContext: DatasetContext | null }) {
  // Hooks are called for a fixed number of slots (at most two modules).
  const a = useAvailable(MATING_MODULES[0]);
  const b = useAvailable(MATING_MODULES[1]);
  const available = MATING_MODULES.filter((_, i) => (i === 0 ? a : i === 1 ? b : false));
  const [active, setActive] = useState<string | null>(null);
  if (!available.length) return null;
  const current = available.find(m => m.id === active);
  return <section className="mt-8 rounded-xl border border-border bg-card p-6 space-y-4" aria-label="Mating designs">
    <div>
      <span className="inline-flex items-center rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary">Genetic Analysis</span>
      <h2 className="mt-2 text-xl font-semibold">Mating Designs</h2>
      <p className="text-sm text-muted-foreground">Combining ability analysis of balanced crossing experiments. Research preview: review the methodology tab before using results.</p>
    </div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a mating design analysis">
      {available.map(m => <Button key={m.id} variant={active === m.id ? "default" : "outline"} onClick={() => setActive(m.id)}>{m.title}</Button>)}
    </div>
    {!current && <div className="grid gap-3 sm:grid-cols-2">{available.map(m => <div key={m.id} className="rounded-md border p-3 text-sm">
      <p className="font-medium">{m.title}</p><p className="text-muted-foreground">{m.description}</p></div>)}</div>}
    {current && <current.Panel key={current.id} datasetContext={datasetContext} />}
  </section>;
}
