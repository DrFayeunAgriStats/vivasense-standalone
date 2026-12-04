/** Generation Mean Analysis release control. Default CLOSED.
 * Requires VITE_GMA_ENABLED=true at build time AND a backend deployed with
 * VIVASENSE_GMA_ENABLED=true. Client visibility is never a substitute for
 * backend authorization or for scientific validation.
 */
export const gmaEnabled = import.meta.env.VITE_GMA_ENABLED === "true";

export const gmaReadinessBanner = "Generation Mean Analysis — Scientific Validation in Progress.";
export const gmaReadinessNotice =
  "Implemented and tested against an independent reference implementation; published-benchmark reproduction is incomplete. " +
  "Results are exploratory and not approved for confirmatory research or selection decisions.";
