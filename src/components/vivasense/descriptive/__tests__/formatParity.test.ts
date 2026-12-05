/**
 * On-screen numbers must match the CSV / Word exports character for character (Phase II, section 4).
 * Fixture: 9,702 (value, decimals) cases formatted by the backend's own basic_descriptive_export._round,
 * including exact binary ties (k / 2^j), subnormals, the largest double, ±0 and the fixed/scientific boundaries.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }));
import { show } from "@/lib/descriptiveStatistics";
import parity from "./fixtures/format_parity.json";

describe("show() matches the export formatter", () => {
  it("agrees on every fixture case", () => {
    const bad = (parity.cases as { v: string; d: number; expected: string }[])
      .filter((c) => show(Number(c.v), c.d) !== c.expected)
      .slice(0, 10)
      .map((c) => `${c.v} @${c.d}: got ${show(Number(c.v), c.d)}, export ${c.expected}`);
    expect(bad).toEqual([]);
    expect(parity.cases.length).toBeGreaterThan(9000);
  });

  it("rounds exact ties half to even, like the exports", () => {
    expect(show(0.125, 2)).toBe("0.12");
    expect(show(0.375, 2)).toBe("0.38");
    expect(show(2.5, 0)).toBe("2");
    expect(show(-2.5, 0)).toBe("-2");
  });

  it("never invents a number", () => {
    expect(show(null, 3)).toBe("—");
    expect(show(undefined, 3)).toBe("—");
    expect(show(Number.NaN, 3)).toBe("—");
    expect(show(Infinity, 3)).toBe("—");
  });
});
