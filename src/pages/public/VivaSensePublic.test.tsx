import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VivaSenseHome, VivaSenseWeekly, VivaSenseWeeklyEpisode } from "./VivaSensePublic";
import { EPISODE_01, PRACTICE_CSV, RELEASE_TIME, WEEKLY_ARCHIVE, episodeReleased, hasAuthCallback, isPublicPage } from "./weeklyContent";

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("VivaSense public homepage", () => {
  it("keeps the existing workspace entry and public lesson links distinct", () => {
    render(<MemoryRouter><VivaSenseHome /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: /From field trials to confident decisions/i })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Start an analysis/i })[0]).toHaveAttribute("href", "/workspace");
    expect(screen.getAllByRole("link", { name: /Explore episode|Watch & practise/i }).some(link => link.getAttribute("href") === EPISODE_01)).toBe(true);
    expect(screen.getByRole("link", { name: "Practice CSV" })).toHaveAttribute("href", PRACTICE_CSV);
    expect(screen.getByText(/no error bars or significance claims/i)).toBeInTheDocument();
    expect(screen.getByText("Overall descriptive CV")).toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: "Open navigation" });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(within(screen.getByRole("navigation", { name: "Mobile navigation" })).getByRole("link", {name:"Learn"})).toHaveAttribute("href", WEEKLY_ARCHIVE);
  });

  it("preserves root auth callbacks and protects existing app paths from public classification", () => {
    expect(hasAuthCallback("?code=example", "")).toBe(true);
    expect(hasAuthCallback("", "#access_token=fake&type=recovery")).toBe(true);
    expect(hasAuthCallback("", "#weekly")).toBe(false);
    for (const path of ["/workspace", "/workspace-v2", "/auth", "/help", "/data-capture"]) expect(isPublicPage(path)).toBe(false);
    expect(isPublicPage(EPISODE_01 + "/")).toBe(true);
    function CallbackTarget() { const {search,hash} = useLocation(); return <div>{search}{hash}</div>; }
    render(<MemoryRouter initialEntries={["/?code=example#type=recovery"]}><Routes><Route path="/" element={<VivaSenseHome/>}/><Route path="/workspace" element={<CallbackTarget/>}/></Routes></MemoryRouter>);
    expect(screen.getByText("?code=example#type=recovery")).toBeInTheDocument();
  });
});

describe("VivaSense Weekly episode one", () => {
  it("links directly to the gated descriptive module without changing the practice CSV", () => {
    vi.stubEnv("VITE_DESCRIPTIVE_STATISTICS_V1", "true");
    render(<MemoryRouter initialEntries={[EPISODE_01]}><VivaSenseWeeklyEpisode/></MemoryRouter>);
    for (const link of screen.getAllByRole("link", { name: /Try this example in VivaSense/ })) {
      expect(link).toHaveAttribute("href", "/basic-statistics/descriptive");
    }
    expect(screen.getByRole("link", {name:/Download practice CSV/i})).toHaveAttribute("href", PRACTICE_CSV);
    expect(screen.getByText(/overall descriptive CV is 100/i)).toBeInTheDocument();
  });

  it("falls back to ordinary workspace when descriptive module is gated off", () => {
    vi.stubEnv("VITE_DESCRIPTIVE_STATISTICS_V1", "false");
    render(<MemoryRouter initialEntries={[EPISODE_01]}><VivaSenseWeeklyEpisode/></MemoryRouter>);
    expect(screen.queryByRole("link", { name: /Try this example/ })).not.toBeInTheDocument();
    for (const link of screen.getAllByRole("link", {name:"Open VivaSense workspace"})) expect(link).toHaveAttribute("href", "/workspace");
  });

  it("keeps the archive public and the video scheduled until 08:00 WAT", () => {
    vi.useFakeTimers();
    vi.setSystemTime(RELEASE_TIME - 1000);
    expect(episodeReleased()).toBe(false);
    expect(episodeReleased(RELEASE_TIME)).toBe(true);
    const {unmount} = render(<MemoryRouter initialEntries={[WEEKLY_ARCHIVE]}><VivaSenseWeekly/></MemoryRouter>);
    expect(screen.getByRole("heading", {name:"VivaSense Weekly"})).toBeInTheDocument();
    expect(screen.getByText(/Video scheduled for Monday/i)).toBeInTheDocument();
    unmount();
    render(<MemoryRouter initialEntries={[EPISODE_01]}><VivaSenseWeeklyEpisode/></MemoryRouter>);
    expect(screen.getByText(/Video scheduled for Monday/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", {name:"Play episode on YouTube"})).not.toBeInTheDocument();
    expect(screen.getByRole("link", {name:/Download practice CSV/i})).toHaveAttribute("href", PRACTICE_CSV);
  });
  it("enables the direct video and opt-in embed at release without changing the dataset", () => {
    vi.useFakeTimers();
    vi.setSystemTime(RELEASE_TIME);
    render(<MemoryRouter initialEntries={[EPISODE_01]}><VivaSenseWeeklyEpisode/></MemoryRouter>);
    expect(screen.getByRole("link", {name:/Watch directly on YouTube/i})).toHaveAttribute("href", "https://youtu.be/J4qftSQlqLk");
    expect(screen.queryByTitle("VivaSense Weekly episode 01 YouTube tutorial")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {name:"Play episode on YouTube"}));
    expect(screen.getByTitle("VivaSense Weekly episode 01 YouTube tutorial")).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/J4qftSQlqLk?autoplay=1");
    expect(screen.getByRole("link", {name:/Download practice CSV/i})).toHaveAttribute("href", PRACTICE_CSV);
  });
});
