/**
 * Descriptive Statistics research-beta label: exact owner-approved wording, shown on the module page and on the
 * Research Workspace card, and never a claim of certification.
 */
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { DESCRIPTIVE_BETA_LABEL } from "@/lib/descriptiveStatistics";
import { DescriptiveStatisticsCard } from "@/components/vivasense/workspace/v3/DescriptiveStatisticsCard";

vi.mock("@/components/layout/Layout", () => ({ Layout: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/vivasense/descriptive/DescriptiveStatisticsWorkspace", () => ({
  DescriptiveStatisticsWorkspace: () => <div data-testid="descriptive-workspace-stub" />,
}));

import DescriptiveStatisticsAnalysis from "@/pages/DescriptiveStatisticsAnalysis";

describe("Descriptive Statistics research-beta label", () => {
  it("uses the exact owner-approved wording", () => {
    expect(DESCRIPTIVE_BETA_LABEL).toBe("Research Beta — Independently Benchmarked; Scientific Review Pending.");
  });

  it("does not claim scientific certification or validation", () => {
    expect(DESCRIPTIVE_BETA_LABEL).not.toMatch(/certified|validated|approved/i);
  });

  it("is shown under the module page title", () => {
    render(<MemoryRouter><DescriptiveStatisticsAnalysis /></MemoryRouter>);
    expect(screen.getByRole("heading", { level: 1, name: "Descriptive Statistics" })).toBeInTheDocument();
    expect(screen.getByTestId("descriptive-beta-label")).toHaveTextContent(DESCRIPTIVE_BETA_LABEL);
  });

  it("is shown on the Research Workspace card", () => {
    render(<MemoryRouter><DescriptiveStatisticsCard /></MemoryRouter>);
    expect(screen.getByTestId("workspace-descriptive-beta-label")).toHaveTextContent(DESCRIPTIVE_BETA_LABEL);
  });
});
