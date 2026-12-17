import type { ReactNode } from "react";
import type { GmaAccessState } from "@/lib/gma/gmaRelease";

/** Direct navigation to /workspace?module=gma: content renders only after the server confirms access. */
export function GmaAccessGate({ state, onBack, children }: { state: GmaAccessState; onBack: () => void; children: ReactNode }) {
  if (state === "authorised") return <>{children}</>;
  return (
    <div className="mx-auto max-w-3xl px-6 py-16 md:px-10" data-testid="gma-access-gate">
      {state === "checking" ? (
        <p className="text-sm text-muted-foreground">Checking access…</p>
      ) : (
        <div className="rounded-md border border-border p-6" role="alert" data-testid="gma-access-denied">
          <h1 className="text-lg font-semibold">This module is not available</h1>
          <p className="mt-2 text-sm text-muted-foreground">The requested module is not available for this account.</p>
          <button onClick={onBack} className="mt-4 text-sm font-medium text-primary underline">Back to the dashboard</button>
        </div>
      )}
    </div>
  );
}
