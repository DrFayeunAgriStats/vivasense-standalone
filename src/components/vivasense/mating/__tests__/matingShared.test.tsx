import { describe, it, expect, vi } from "vitest";

// The Supabase client needs project credentials that tests do not have.
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));
import { render, screen } from "@testing-library/react";
import { Heatmap, fmt, divergingColor, DataTable } from "../matingShared";
import { MATING_MODULES, MatingDesignsSection } from "../MatingDesignsSection";

describe("mating designs shared components", () => {
  it("never formats a missing value as zero", () => {
    expect(fmt(null)).toBe("—");
    expect(fmt(undefined)).toBe("—");
    expect(fmt(NaN)).toBe("NA");
    expect(fmt(0)).toBe("0");
  });
  it("keeps tiny p-values visible instead of rounding to zero", () => {
    expect(fmt(1e-12, "p_value")).toBe("1.00e-12");
    expect(fmt(0, "p_value")).toBe("< 1e-300");
    expect(fmt(0.04321, "p_adjusted")).toBe("0.0432");
  });
  it("diverging scale is centred at zero", () => {
    expect(divergingColor(0, 5)).toBe("rgb(247,247,247)");
    expect(divergingColor(5, 5)).not.toBe(divergingColor(-5, 5));
  });
  it("draws missing heatmap cells as NA, not zero", () => {
    render(<Heatmap rows={["L1"]} cols={["T1", "T2"]} values={[[1.5, null]]} signed rowTitle="Line" colTitle="Tester" />);
    expect(screen.getByText("NA")).toBeTruthy();
    expect(screen.getByText("1.5")).toBeTruthy();
  });
  it("renders table rows exactly as given", () => {
    render(<DataTable rows={[{ source: "Lines", ss: 12.5, p_value: 0.0001 }]} />);
    expect(screen.getByText("12.5")).toBeTruthy();
    expect(screen.getByText("1.00e-4")).toBeTruthy();
  });
});

describe("mating designs section gating", () => {
  it("discovers the module files", () => {
    expect(MATING_MODULES.length).toBeGreaterThan(0);
    for (const m of MATING_MODULES) expect(m.statusPath.startsWith("/genetics/")).toBe(true);
  });
  it("renders nothing while the VITE flag is unset, whatever the backend says", () => {
    expect(import.meta.env.VITE_LINE_TESTER_V1).toBeUndefined();
    expect(import.meta.env.VITE_DIALLEL_V1).toBeUndefined();
    const { container } = render(<MatingDesignsSection datasetContext={null} />);
    expect(container.innerHTML).toBe("");
  });
});
