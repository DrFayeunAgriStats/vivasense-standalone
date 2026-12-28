import { describe, it, expect, vi } from "vitest";

// The Supabase client needs project credentials that tests do not have.
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));
import { render, screen, fireEvent } from "@testing-library/react";
import fixture from "./fixtures/da06_result.json";
import { DiallelResults, diallelFrontendEnabled, matingModule, DA_EXAMPLES } from "../modules/diallel";

type R = Record<string, unknown>;
const out = fixture as unknown as R;

describe("Diallel module", () => {
  it("is disabled unless VITE_DIALLEL_V1 is exactly 'true'", () => {
    expect(diallelFrontendEnabled).toBe(false);
    expect(matingModule.frontendEnabled).toBe(false);
    expect(matingModule.statusPath).toBe("/genetics/diallel");
  });
  it("lists the six simulated examples", () => {
    expect(DA_EXAMPLES.map(e => e.id)).toEqual(["DA01", "DA02", "DA03", "DA04", "DA05", "DA06"]);
  });
  it("shows GCA, SCA and reciprocal partitions from the backend", () => {
    render(<DiallelResults output={out} onExport={() => {}} busy={false} />);
    fireEvent.click(screen.getByRole("tab", { name: "ANOVA" }));
    const tr = (out.traits as R[])[0];
    const gca = (tr.anova as R[]).find(a => a.key === "gca") as R;
    expect(screen.getAllByTitle(String(gca.ss)).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Reciprocal").length).toBeGreaterThan(0);
  });
  it("offers the reciprocal tab for Method I and hides variance components for Model I", () => {
    render(<DiallelResults output={out} onExport={() => {}} busy={false} />);
    expect(screen.getByRole("tab", { name: "Reciprocal Effects" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Variance Components" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Heterosis" })).toBeTruthy();
  });
  it("draws the SCA matrix, reciprocal heatmap and direct-versus-reciprocal plot", () => {
    render(<DiallelResults output={out} onExport={() => {}} busy={false} />);
    fireEvent.click(screen.getByRole("tab", { name: "Graphs" }));
    expect(screen.getByText(/SCA matrix/)).toBeTruthy();
    expect(screen.getByText(/Reciprocal effects —/)).toBeTruthy();
    expect(screen.getByText("Direct versus reciprocal cross means")).toBeTruthy();
  });
  it("exports through the server", () => {
    let asked = "";
    render(<DiallelResults output={out} onExport={f => { asked = f; }} busy={false} />);
    fireEvent.click(screen.getByRole("tab", { name: "Download Report" }));
    fireEvent.click(screen.getByText("Download Excel workbook"));
    expect(asked).toBe("xlsx");
  });
});
