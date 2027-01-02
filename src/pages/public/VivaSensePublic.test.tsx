import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VivaSenseHome, VivaSenseWeekly, VivaSenseWeeklyEpisode, VivaSensePlatform, VivaSenseValidation, VivaSenseCommunity, VivaSenseResearch, VivaSenseCollaborate } from "./VivaSensePublic";
import { EPISODE_01, PRACTICE_CSV, RELEASE_TIME, WEEKLY_ARCHIVE, COMMUNITY_FORM, COMMUNITY_EMAIL, COLLABORATE_PATH, COLLABORATION_FORM, COLLABORATION_EMAIL, episodeReleased, hasAuthCallback, isPublicPage } from "./weeklyContent";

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
    expect(screen.getByRole("link", { name: /Before ANOVA: understand your data first/ })).toHaveAttribute("href", EPISODE_01);
    expect(screen.queryByRole("link", { name: "Practice CSV" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Methods and release status|What we ask of members|Publications and evidence|Choose your starting point/ })).not.toBeInTheDocument();
    const desktop = within(screen.getByRole("navigation", { name: "Main navigation" }));
    for (const [label, href] of [["Platform","/platform"], ["Learn",WEEKLY_ARCHIVE], ["Validation","/validation"], ["Community","/community"], ["Research","/research"], ["Collaborate",COLLABORATE_PATH]]) {
      expect(desktop.getByRole("link", { name:label })).toHaveAttribute("href",href);
    }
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
    for (const path of ["/platform","/validation","/community","/research",WEEKLY_ARCHIVE,EPISODE_01,COLLABORATE_PATH]) { expect(isPublicPage(path)).toBe(true); expect(isPublicPage(path+"/")).toBe(true); }
    function CallbackTarget() { const {search,hash} = useLocation(); return <div>{search}{hash}</div>; }
    render(<MemoryRouter initialEntries={["/?code=example#type=recovery"]}><Routes><Route path="/" element={<VivaSenseHome/>}/><Route path="/workspace" element={<CallbackTarget/>}/></Routes></MemoryRouter>);
    expect(screen.getByText("?code=example#type=recovery")).toBeInTheDocument();
  });
});

describe("Dedicated public pages", () => {
  const pages = [
    ["/platform", "Platform", VivaSensePlatform, /The VivaSense platform/, /Choose your starting point/],
    ["/validation", "Validation", VivaSenseValidation, /Scientific validation/, /Methods and release status/],
    ["/community", "Community", VivaSenseCommunity, /Join the VivaSense learning community/, /What we ask of members/],
    ["/research", "Research", VivaSenseResearch, /Research and academic development/, /Publications and evidence/],
    [WEEKLY_ARCHIVE, "Learn", VivaSenseWeekly, /VivaSense Weekly/, /Lesson library/],
    [COLLABORATE_PATH, "Collaborate", VivaSenseCollaborate, /Collaborate with VivaSense/, /Where you can contribute/],
  ] as const;
  for (const [path, label, Component, heading, content] of pages) {
    it("serves distinct content at " + path, () => {
      render(<MemoryRouter initialEntries={[path]}><Component/></MemoryRouter>);
      expect(screen.getByRole("heading", {level:1,name:heading})).toBeInTheDocument();
      expect(screen.getByRole("heading", {name:content})).toBeInTheDocument();
      expect(within(screen.getByRole("navigation", {name:"Main navigation"})).getByRole("link", {name:label})).toHaveAttribute("aria-current","page");
      for (const [otherPath,,,,otherContent] of pages) if (otherPath !== path) expect(screen.queryByRole("heading", {name:otherContent})).not.toBeInTheDocument();
    });
  }
  it("redirects legacy homepage section links to the corresponding page", () => {
    render(<MemoryRouter initialEntries={["/#community"]}><Routes><Route path="/" element={<VivaSenseHome/>}/><Route path="/community" element={<VivaSenseCommunity/>}/></Routes></MemoryRouter>);
    expect(screen.getByRole("heading", {level:1,name:/Join the VivaSense learning community/})).toBeInTheDocument();
  });
  it("directs applicants to the real form and offers an email fallback without promising automatic membership", () => {
    render(<MemoryRouter initialEntries={["/community"]}><VivaSenseCommunity/></MemoryRouter>);
    expect(screen.getByRole("link", {name:"Apply to join"})).toHaveAttribute("href", COMMUNITY_FORM);
    expect(screen.getByRole("link", {name:"Complete the application"})).toHaveAttribute("href", COMMUNITY_FORM);
    expect(screen.getAllByRole("link", {name:"support@vivasensestat.com"})[0]).toHaveAttribute("href", COMMUNITY_EMAIL);
    expect(screen.getByText(/does not automatically grant group membership/)).toBeInTheDocument();
  });
});

describe("VivaSense collaboration", () => {
  it("has its own published expression-of-interest form and transparent collaboration terms", () => {
    render(<MemoryRouter initialEntries={[COLLABORATE_PATH]}><VivaSenseCollaborate/></MemoryRouter>);
    expect(screen.getByRole("link", {name:"Submit expression of interest"})).toHaveAttribute("href",COLLABORATION_FORM);
    expect(screen.getByRole("link", {name:"Complete the application"})).toHaveAttribute("href",COLLABORATION_FORM);
    expect(COLLABORATION_FORM).not.toBe(COMMUNITY_FORM);
    expect(screen.getAllByRole("link", {name:"support@vivasensestat.com"}).some(link => link.getAttribute("href")===COLLABORATION_EMAIL)).toBe(true);
    expect(screen.getByText(/not appointments, job offers or promises of funding or authorship/)).toBeInTheDocument();
    expect(screen.getByRole("link", {name:/Looking for the learning community/})).toHaveAttribute("href","/community");
    expect(screen.queryByRole("link", {name:"Apply to join"})).not.toBeInTheDocument();
  });
  it("links research and community visitors to the dedicated collaboration page without changing membership registration", () => {
    const {unmount}=render(<MemoryRouter initialEntries={["/research"]}><VivaSenseResearch/></MemoryRouter>);
    expect(screen.getByRole("link", {name:"Collaborate with VivaSense"})).toHaveAttribute("href",COLLABORATE_PATH);
    unmount();
    render(<MemoryRouter initialEntries={["/community"]}><VivaSenseCommunity/></MemoryRouter>);
    expect(screen.getByRole("link", {name:"Explore research collaborations"})).toHaveAttribute("href",COLLABORATE_PATH);
    expect(screen.getByRole("link", {name:"Apply to join"})).toHaveAttribute("href",COMMUNITY_FORM);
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
