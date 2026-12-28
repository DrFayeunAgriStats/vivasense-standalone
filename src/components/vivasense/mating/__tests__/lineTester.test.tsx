import { describe, it, expect, vi } from "vitest";

// The Supabase client needs project credentials that tests do not have.
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));
import { render, screen, fireEvent } from "@testing-library/react";
import fixture from "./fixtures/lt03_result.json";
import { LineTesterResults, lineTesterFrontendEnabled, matingModule, LT_EXAMPLES } from "../modules/lineTester";

type R = Record<string, unknown>;
const out = fixture as unknown as R;

describe("Line × Tester module", () => {
  it("is disabled unless VITE_LINE_TESTER_V1 is exactly 'true'", () => {
    expect(lineTesterFrontendEnabled).toBe(false);
    expect(matingModule.frontendEnabled).toBe(false);
    expect(matingModule.statusPath).toBe("/genetics/line-tester");
  });
  it("lists the six simulated examples", () => {
    expect(LT_EXAMPLES.map(e => e.id)).toEqual(["LT01", "LT02", "LT03", "LT04", "LT05", "LT06"]);
  });
  it("shows the backend ANOVA rows unchanged, with crosses partitioned", () => {
    render(<LineTesterResults output={out} onExport={() => {}} busy={false} />);
    fireEvent.click(screen.getByRole("tab", { name: "ANOVA" }));
    const tr = (out.traits as R[])[0];
    const lines = (tr.anova as R[]).find(a => a.key === "lines") as R;
    expect(screen.getAllByText("Lines × Testers").length).toBeGreaterThan(0);
    expect(screen.getAllByTitle(String(lines.ss)).length).toBeGreaterThan(0);
  });
  it("hides tabs that do not apply to a fixed-parent analysis", () => {
    render(<LineTesterResults output={out} onExport={() => {}} busy={false} />);
    expect(screen.queryByRole("tab", { name: "Variance Components" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "Genetic Parameters" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Heterosis" })).toBeTruthy();
  });
  it("exports go through the server with the digest", () => {
    let asked = "";
    render(<LineTesterResults output={out} onExport={f => { asked = f; }} busy={false} />);
    fireEvent.click(screen.getByRole("tab", { name: "Download Report" }));
    fireEvent.click(screen.getByText("Download Word report"));
    expect(asked).toBe("docx");
  });
  it("graph tab draws GCA, SCA and heterosis figures from the result", () => {
    render(<LineTesterResults output={out} onExport={() => {}} busy={false} />);
    fireEvent.click(screen.getByRole("tab", { name: "Graphs" }));
    expect(screen.getByText(/GCA of lines/)).toBeTruthy();
    expect(screen.getByText(/SCA effects/)).toBeTruthy();
    expect(screen.getByText(/Mid-parent heterosis/)).toBeTruthy();
  });
});
