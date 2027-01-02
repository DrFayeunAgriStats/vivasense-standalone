import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import {
  ArrowRight, ArrowUpRight, BarChart3, BookOpen, CalendarDays, CheckCircle2,
  ClipboardList, Download, FlaskConical, GraduationCap, Leaf, Menu, Play,
  ShieldCheck, Users, X, CirclePlay, Handshake, Code2,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import {
  EPISODE_01, EPISODE_THUMBNAIL, EPISODE_TITLE, WEEKLY_ARCHIVE, PRACTICE_CSV,
  YOUTUBE_CHANNEL, YOUTUBE_VIDEO, RELEASE_TIME, episodeReleased, hasAuthCallback,
  PUBLICATION, FIA, ARTICLE, PRACTICAL, COMMUNITY_FORM, COMMUNITY_EMAIL,
  COLLABORATE_PATH, COLLABORATION_FORM, COLLABORATION_EMAIL,
} from "./weeklyContent";
import "./public.css";

const nav = [
  { label: "Platform", href: "/platform" },
  { label: "Learn", href: WEEKLY_ARCHIVE },
  { label: "Validation", href: "/validation" },
  { label: "Community", href: "/community" },
  { label: "Research", href: "/research" },
  { label: "Collaborate", href: COLLABORATE_PATH },
];

function useReleaseStatus() {
  const [released, setReleased] = useState(() => episodeReleased());
  useEffect(() => {
    if (released) return;
    const id = window.setTimeout(() => setReleased(episodeReleased()), Math.max(0, RELEASE_TIME - Date.now()));
    return () => window.clearTimeout(id);
  }, [released]);
  return released;
}

function PublicShell({ children, title }: { children: ReactNode; title?: string }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname, hash } = useLocation();
  useEffect(() => {
    const previous = document.title;
    document.title = title || "VivaSense Stat — Agricultural Statistics & Learning";
    return () => { document.title = previous; };
  }, [title]);
  useEffect(() => {
    setMenuOpen(false);
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      target?.scrollIntoView();
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);

  return (
    <div className="vsp">
      <a className="vsp-skip" href="#public-main">Skip to main content</a>
      <header className="vsp-header">
        <div className="vsp-container vsp-header-inner">
          <Link to="/" className="vsp-brand" aria-label="VivaSense home">
            <Logo className="vsp-logo" />
          </Link>
          <nav aria-label="Main navigation" className="vsp-desktop-nav">
            {nav.map(({ label, href }) => <Link key={label} to={href} aria-current={pathname === href || pathname === href + "/" || pathname.startsWith(href + "/") ? "page" : undefined}>{label}</Link>)}
          </nav>
          <a className="vsp-button vsp-button-primary vsp-header-cta" href="/workspace">Open workspace <ArrowRight size={17} aria-hidden="true" /></a>
          <button className="vsp-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="vsp-mobile-nav" aria-label={menuOpen ? "Close navigation" : "Open navigation"} onClick={() => setMenuOpen(v => !v)}>
            {menuOpen ? <X size={25} /> : <Menu size={25} />}
          </button>
        </div>
        {menuOpen && <nav className="vsp-mobile-nav" id="vsp-mobile-nav" aria-label="Mobile navigation">
          {nav.map(({ label, href }) => <Link key={label} to={href} aria-current={pathname === href || pathname === href + "/" || pathname.startsWith(href + "/") ? "page" : undefined} onClick={() => setMenuOpen(false)}>{label}</Link>)}
          <a href="/workspace" className="vsp-button vsp-button-primary">Open workspace <ArrowRight size={17} aria-hidden="true" /></a>
        </nav>}
      </header>
      <main id="public-main">{children}</main>
      <footer className="vsp-footer">
        <div className="vsp-container vsp-footer-grid">
          <div><Link to="/" aria-label="VivaSense home"><Logo theme="white" className="vsp-footer-logo" /></Link><p>Statistical analysis and practical learning for agricultural research.</p></div>
          <div><h3>Explore</h3><Link to="/platform">Platform</Link><Link to={WEEKLY_ARCHIVE}>VivaSense Weekly</Link><Link to="/validation">Scientific validation</Link><Link to="/community">Community</Link><Link to="/research">Research</Link><Link to={COLLABORATE_PATH}>Collaborate</Link></div>
          <div><h3>Connect</h3><a href={COMMUNITY_EMAIL}>support@vivasensestat.com</a><a href={YOUTUBE_CHANNEL}>VivaSense on YouTube <ArrowUpRight size={14} aria-hidden="true" /></a><a href={FIA}>Field to Insight Academy <ArrowUpRight size={14} aria-hidden="true" /></a><a href="https://fayeun.com.ng">Dr. Lawrence Stephen Fayeun <ArrowUpRight size={14} aria-hidden="true" /></a></div>
        </div>
        <div className="vsp-container vsp-footer-bottom">VivaSense Stat · Developed by Field to Insight Academy. Academic affiliation of project lead: FUTA. Not an official university platform.</div>
      </footer>
    </div>
  );
}

const groupMeans = [
  { label: "A", value: 4.400 },
  { label: "B", value: 5.133 },
  { label: "C", value: 4.000 },
  { label: "D", value: 5.633 },
];
function TrialPreview() {
  return (
    <div className="vsp-product" role="group" aria-label="Illustrative descriptive statistics example using the episode one practice dataset">
      <div className="vsp-product-top"><Logo theme="white" className="vsp-product-logo" /><span>Practice example</span></div>
      <div className="vsp-product-content">
        <div className="vsp-product-sidebar" aria-hidden="true">
          <span className="vsp-product-selected"><BarChart3 size={17} /> Analysis</span>
          <span><ClipboardList size={17} /> Data</span>
          <span><FlaskConical size={17} /> Design</span>
          <span><CheckCircle2 size={17} /> Results</span>
        </div>
        <div className="vsp-product-main">
          <div className="vsp-product-heading"><div><h2>Mean grain yield by genotype</h2><p>Simulated maize data · t/ha</p></div><span className="vsp-sample">12 observations</span></div>
          <div className="vsp-chart">
            <div className="vsp-chart-axis" aria-hidden="true"><span>6</span><span>4</span><span>2</span><span>0</span></div>
            <div className="vsp-chart-grid">
              {groupMeans.map(({label, value}) => <div key={label} className="vsp-chart-column"><div className="vsp-chart-bar-wrap"><div className="vsp-chart-bar" style={{ height: (value / 6 * 100) + "%" }}><span>{value.toFixed(2)}</span></div></div><span className="vsp-chart-label">{label}</span></div>)}
            </div>
          </div>
          <p className="vsp-chart-note">A–D are four genotypes, each with three replications. Bars show means only; no error bars or significance claims.</p>
          <div className="vsp-product-result"><span><strong>4.792</strong>Overall mean (t/ha)</span><span><strong>0.679</strong>Sample SD (t/ha)</span><span><strong>14.17%</strong>Overall descriptive CV</span></div>
        </div>
      </div>
      <div className="vsp-product-bottom"><span><FlaskConical size={17} /> Experimental design</span><span><BarChart3 size={17} /> ANOVA</span><span><Leaf size={17} /> Genotype-by-environment</span></div>
    </div>
  );
}
function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return to === "/workspace" ? <a className="vsp-text-link" href={to}>{children} <ArrowRight size={16} aria-hidden="true" /></a> : to.startsWith("https://") ? <a className="vsp-text-link" href={to}>{children} <ArrowUpRight size={16} aria-hidden="true" /></a> : <Link className="vsp-text-link" to={to}>{children} <ArrowRight size={16} aria-hidden="true" /></Link>;
}

function FeaturedEpisode() {
  const released = useReleaseStatus();
  return (
    <article className="vsp-episode-card">
      <Link to={EPISODE_01} className="vsp-episode-cover" aria-label={"Open episode one: " + EPISODE_TITLE}>
        <img src={EPISODE_THUMBNAIL} alt="VivaSense Weekly episode one thumbnail: Before ANOVA" width={1280} height={720} loading="lazy" />
        <span className="vsp-duration">5:06</span>
      </Link>
      <div className="vsp-episode-text">
        <div className="vsp-meta"><span>Episode 01</span><span><CalendarDays size={15} aria-hidden="true" /> 4 January 2027</span></div>
        <h3>{EPISODE_TITLE}</h3>
        <p>Learn to use descriptive statistics to check your data before analysis of variance. Work through a simulated maize trial with an actual VivaSense demonstration and a downloadable practice CSV.</p>
        {!released && <p className="vsp-release">Video scheduled for Monday, 4 January · 8:00 a.m. WAT.</p>}
        <div className="vsp-actions">
          <Link to={EPISODE_01} className="vsp-button vsp-button-primary">{released ? "Watch & practise" : "Explore episode"} <ArrowRight size={17} aria-hidden="true" /></Link>
          <a href={PRACTICE_CSV} download className="vsp-button vsp-button-outline"><Download size={17} aria-hidden="true" /> Practice CSV</a>
        </div>
      </div>
    </article>
  );
}

export function VivaSenseHome() {
  const { search, hash } = useLocation();
  if (hasAuthCallback(search, hash)) return <Navigate to={"/workspace" + search + hash} replace />;
  const legacyPaths: Record<string, string> = {"#platform":"/platform", "#weekly":WEEKLY_ARCHIVE, "#audiences":"/platform#starting-points", "#validation":"/validation", "#community":"/community", "#research":"/research"};
  if (Object.prototype.hasOwnProperty.call(legacyPaths, hash)) return <Navigate to={legacyPaths[hash]} replace />;
  return (
    <PublicShell>
      <section className="vsp-hero">
        <div className="vsp-container vsp-hero-inner">
          <div className="vsp-hero-copy">
            <h1>From field trials to <span>confident decisions.</span></h1>
            <div className="vsp-gold-rule" />
            <p>Statistical analysis for agricultural researchers, educators and students.</p>
            <div className="vsp-actions">
              <a href="/workspace" className="vsp-button vsp-button-primary">Start an analysis <ArrowRight size={19} aria-hidden="true" /></a>
              <Link to={WEEKLY_ARCHIVE} className="vsp-button vsp-button-outline"><Play size={17} aria-hidden="true" /> Watch & practise</Link>
            </div>
            <p className="vsp-small">Open the analysis workspace. Sign in or create an account to get started.</p>
          </div>
          <TrialPreview />
        </div>
        <div className="vsp-field-photo" role="img" aria-label="Illustrative landscape of green agricultural research plots" />
      </section>
      <div className="vsp-workflow" aria-label="Research workflow"><span>Design</span><i/><span>Analyse</span><i/><span>Interpret</span><i/><span>Report</span></div>
      <section className="vsp-container vsp-home-index" aria-label="Explore VivaSense">
        <div className="vsp-home-destinations">
          <Link to="/platform"><BarChart3 size={25} aria-hidden="true"/><span><strong>Platform</strong><small>Tools &amp; workflows</small></span><ArrowRight size={17} aria-hidden="true"/></Link>
          <Link to={WEEKLY_ARCHIVE}><BookOpen size={25} aria-hidden="true"/><span><strong>Learn</strong><small>VivaSense Weekly</small></span><ArrowRight size={17} aria-hidden="true"/></Link>
          <Link to="/validation"><ShieldCheck size={25} aria-hidden="true"/><span><strong>Validation</strong><small>Evidence &amp; limitations</small></span><ArrowRight size={17} aria-hidden="true"/></Link>
          <Link to="/community"><Users size={25} aria-hidden="true"/><span><strong>Community</strong><small>Learn together</small></span><ArrowRight size={17} aria-hidden="true"/></Link>
          <Link to="/research"><FlaskConical size={25} aria-hidden="true"/><span><strong>Research</strong><small>Publications &amp; team</small></span><ArrowRight size={17} aria-hidden="true"/></Link>
          <Link to={COLLABORATE_PATH}><Handshake size={25} aria-hidden="true"/><span><strong>Collaborate</strong><small>Research partnerships</small></span><ArrowRight size={17} aria-hidden="true"/></Link>
        </div>
        <Link className="vsp-latest-lesson" to={EPISODE_01}>
          <img src={EPISODE_THUMBNAIL} alt="" width={1280} height={720} loading="lazy"/>
          <span><small>VivaSense Weekly · Episode 01 · 4 January 2027</small><strong>{EPISODE_TITLE}</strong></span>
          <ArrowRight size={20} aria-hidden="true"/>
        </Link>
      </section>
    </PublicShell>
  );
}

function PageHero({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <section className="vsp-page-hero"><div className="vsp-container"><Link className="vsp-breadcrumb" to="/">Home</Link><h1>{title}</h1><p>{description}</p>{children}</div></section>;
}

export function VivaSensePlatform() {
  return <PublicShell title="Platform | VivaSense Stat">
    <PageHero title="The VivaSense platform" description="Plan agricultural experiments, organise data, select appropriate analyses and interpret results within a single research workflow.">
      <a className="vsp-button vsp-button-primary" href="/workspace">Open analysis workspace <ArrowRight size={17} aria-hidden="true"/></a>
    </PageHero>
    <section className="vsp-container vsp-section vsp-platform-detail">
      <div><h2 className="vsp-heading">From design to interpretation</h2><div className="vsp-process">
        <article><FlaskConical size={24} aria-hidden="true"/><div><h3>Design &amp; collect</h3><p>Plan experimental layouts and organise plot-level observations.</p></div></article>
        <article><BarChart3 size={24} aria-hidden="true"/><div><h3>Analyse</h3><p>Explore descriptive summaries and select methods appropriate to your experimental design.</p></div></article>
        <article><ClipboardList size={24} aria-hidden="true"/><div><h3>Interpret &amp; report</h3><p>Check results, assumptions and method limitations before drawing conclusions.</p></div></article>
      </div><TextLink to="/validation">Understand method availability and validation</TextLink></div>
      <TrialPreview/>
    </section>
      <section className="vsp-container vsp-section" id="starting-points">
        <h2 className="vsp-heading">Choose your starting point</h2>
        <div className="vsp-audiences">
          <article><FlaskConical size={27} aria-hidden="true"/><h3>Researchers</h3><p>Plan experiments and analyse your research data with appropriate statistical methods.</p><TextLink to="/workspace">Start an analysis</TextLink></article>
          <article><GraduationCap size={27} aria-hidden="true"/><h3>Educators</h3><p>Use worked examples and practice datasets in statistics teaching and practical classes.</p><TextLink to={WEEKLY_ARCHIVE}>Find teaching resources</TextLink></article>
          <article><BookOpen size={27} aria-hidden="true"/><h3>Students</h3><p>Build confidence by following step-by-step tutorials and practising with example data.</p><TextLink to={EPISODE_01}>Try the first lesson</TextLink></article>
        </div>
      </section>

  </PublicShell>;
}

export function VivaSenseValidation() {
  return <PublicShell title="Scientific Validation | VivaSense Stat">
    <PageHero title="Scientific validation" description="Understand the evidence, release status and limitations of VivaSense methods before using them for research."/>
      <section className="vsp-validation">
        <div className="vsp-container vsp-section vsp-validation-grid">
          <div><p className="vsp-eyebrow">Scientific rigour</p><h2 className="vsp-heading">Evidence before claims.</h2><p>VivaSense is developed for agricultural research with method-specific benchmarking and progressive verification. The published development paper reports internal comparisons with R and GenStat for selected methods; comprehensive scientific and usability evaluation is ongoing.</p><TextLink to={PUBLICATION}>Read the development paper</TextLink><TextLink to="https://zenodo.org/records/25391075">View published conference proceedings</TextLink></div>
          <div className="vsp-validation-card"><h3>Methods and release status</h3><ul><li><CheckCircle2 size={19} aria-hidden="true"/><span><strong>Available workflows</strong>Experimental design, field data capture and ANOVA are accessible in the workspace within their stated scope. Availability is not scientific certification.</span></li><li><ShieldCheck size={19} aria-hidden="true"/><span><strong>Research beta · independently benchmarked</strong>The Descriptive Statistics module has undergone independent benchmarking. Formal scientific review is pending. Check the module-specific validation and release status within the workspace.</span></li><li><FlaskConical size={19} aria-hidden="true"/><span><strong>Experimental beta / restricted methods</strong>Advanced methods are subject to method-specific release controls. Locked methods remain unavailable; exploratory results are not confirmatory evidence.</span></li></ul><p className="vsp-small">Benchmark agreement is not a substitute for checking your design, assumptions and interpretation.</p></div>
        </div>
      </section>

  </PublicShell>;
}

export function VivaSenseCommunity() {
  return <PublicShell title="Community | VivaSense Stat">
    <PageHero title="Join the VivaSense learning community" description="Learn statistics through practical experience, help improve VivaSense and build a network of agricultural and biological data analysts.">
      <a href={COMMUNITY_FORM} className="vsp-button vsp-button-primary">Apply to join <ArrowUpRight size={17} aria-hidden="true"/></a>
    </PageHero>
    <section className="vsp-container vsp-section vsp-community-detail">
      <div><h2 className="vsp-heading">What we ask of members</h2>
        <div className="vsp-process">
          <article><CalendarDays size={24} aria-hidden="true"/><div><h3>Practise every week</h3><p>Use VivaSense at least once a week and follow the weekly practical lessons.</p></div></article>
          <article><BookOpen size={24} aria-hidden="true"/><div><h3>Learn and give feedback</h3><p>Discuss statistics, share constructive feedback regularly and help others learn.</p></div></article>
          <article><Users size={24} aria-hidden="true"/><div><h3>Be an ambassador</h3><p>Share useful VivaSense resources responsibly, including with your professional network and WhatsApp status.</p></div></article>
        </div>
        <TextLink to={WEEKLY_ARCHIVE}>Start with VivaSense Weekly</TextLink>
        <p className="vsp-small vsp-collaborate-community-note">Interested in scientific or technical partnership instead? <TextLink to={COLLABORATE_PATH}>Explore research collaborations</TextLink></p>
      </div>
      <aside className="vsp-resource-card vsp-join-card">
        <h2>How to join</h2>
        <ol className="vsp-list vsp-ordered"><li>Complete the short membership interest form.</li><li>The learning team reviews your application.</li><li>Receive next steps by email or WhatsApp if you provide your number.</li></ol>
        <a href={COMMUNITY_FORM} className="vsp-button vsp-button-primary">Complete the application <ArrowUpRight size={17} aria-hidden="true"/></a>
        <p className="vsp-small">Submitting a form does not automatically grant group membership. Please do not submit unpublished research data or passwords.</p>
        <p>Questions? <a className="vsp-email" href={COMMUNITY_EMAIL}>support@vivasensestat.com</a></p>
      </aside>
    </section>
  </PublicShell>;
}

export function VivaSenseResearch() {
  return <PublicShell title="Research | VivaSense Stat">
    <PageHero title="Research and academic development" description="Supporting agricultural research, teaching and capacity building with transparent development and practical learning."/>
      <section className="vsp-research">
        <div className="vsp-container vsp-section vsp-research-inner"><div><p className="vsp-eyebrow">Research &amp; academic development</p><h2 className="vsp-heading">Built for research, teaching and capacity building.</h2><p>Developed by Field to Insight Academy (FIA), led by Dr. Lawrence Stephen Fayeun, Reader in Plant Breeding and Seed Science, Federal University of Technology, Akure (FUTA).</p><p className="vsp-small">FUTA is the project lead’s academic affiliation, not an institutional endorsement of the platform.</p><div className="vsp-actions"><TextLink to={PUBLICATION}>Explore the research</TextLink><TextLink to={FIA}>Training through Field to Insight Academy</TextLink></div></div></div>
      </section>

    <section className="vsp-container vsp-section"><h2 className="vsp-heading">Publications and evidence</h2>
      <div className="vsp-audiences vsp-research-links">
        <article><BookOpen size={27} aria-hidden="true"/><h3>VivaSense development paper</h3><p>Read about the development and reported benchmarking of selected methods.</p><TextLink to={PUBLICATION}>Read the paper</TextLink></article>
        <article><ClipboardList size={27} aria-hidden="true"/><h3>Conference proceedings</h3><p>Access the published proceedings on Zenodo.</p><TextLink to="https://zenodo.org/records/25391075">View proceedings</TextLink></article>
        <article><ShieldCheck size={27} aria-hidden="true"/><h3>Scientific validation</h3><p>Review release status and interpretation limitations.</p><TextLink to="/validation">Review validation</TextLink></article>
      </div>
      <div className="vsp-collaborate-crosslink"><div><h3>Help advance VivaSense research</h3><p>Propose a validation, methodological or teaching project.</p></div><Link to={COLLABORATE_PATH} className="vsp-button vsp-button-outline">Collaborate with VivaSense <ArrowRight size={17} aria-hidden="true"/></Link></div>
    </section>
  </PublicShell>;
}

const collaborationAreas = [
  { title: "Biometrics & quantitative genetics", icon: FlaskConical, description: "Review methodological scope, assumptions, interpretation and the suitability of methods for agricultural experiments." },
  { title: "Validation & reproducibility", icon: ShieldCheck, description: "Design independent benchmarks, compare against established methods and document discrepancies and limitations." },
  { title: "Applied agricultural research", icon: BarChart3, description: "Propose representative use cases and research datasets that can be shared with appropriate permission." },
  { title: "Teaching & capacity building", icon: GraduationCap, description: "Develop practical exercises, teaching resources and structured learning activities for agricultural statistics." },
  { title: "Software engineering", icon: Code2, description: "Improve accessibility, documentation, testing and reliability through scoped technical contributions." },
  { title: "Postgraduate research", icon: BookOpen, description: "Propose supervised methodological, validation or reproducibility studies with a clear research question." },
];

export function VivaSenseCollaborate() {
  return <PublicShell title="Collaborate with VivaSense | VivaSense Stat">
    <PageHero title="Collaborate with VivaSense" description="Help develop a trustworthy agricultural and biological statistics platform through scientific validation, methodological research, practical teaching and responsible software development.">
      <a href={COLLABORATION_FORM} className="vsp-button vsp-button-primary">Submit expression of interest <ArrowUpRight size={17} aria-hidden="true"/></a>
    </PageHero>
    <section className="vsp-container vsp-section vsp-collaboration-intro">
      <div>
        <h2 className="vsp-heading">A call for research and development partners</h2>
        <p>VivaSense is an agricultural statistics platform developed by Field to Insight Academy. We invite agricultural scientists, biometricians, statisticians, quantitative geneticists, educators, postgraduate researchers and software developers, in Africa and internationally, to contribute their expertise.</p>
        <p>Our priority is to strengthen scientific evidence and reproducibility. We welcome critical, independent evaluation, including findings that identify limitations or disagree with current results.</p>
        <TextLink to="/validation">Review our scientific validation approach</TextLink>
      </div>
      <aside className="vsp-collaboration-priority">
        <ShieldCheck size={28} aria-hidden="true"/>
        <h3>Evidence before claims</h3>
        <p>Propose a defined contribution with a clear question, documented methodology and reproducible deliverables. Independent verification and review inform release readiness; collaboration does not itself certify a method.</p>
      </aside>
    </section>
    <section className="vsp-container vsp-section vsp-collaboration-areas" aria-labelledby="collaboration-areas">
      <h2 id="collaboration-areas" className="vsp-heading">Where you can contribute</h2>
      <div className="vsp-collaboration-grid">
        {collaborationAreas.map(({title, icon: Icon, description}) => <article key={title}><Icon size={26} aria-hidden="true"/><div><h3>{title}</h3><p>{description}</p></div></article>)}
      </div>
    </section>
    <section className="vsp-collaboration-join">
      <div className="vsp-container vsp-section vsp-community-detail">
        <div>
          <h2 className="vsp-heading">How collaboration works</h2>
          <div className="vsp-process">
            <article><ClipboardList size={24} aria-hidden="true"/><div><h3>Express interest</h3><p>Share your expertise, intended contribution and availability.</p></div></article>
            <article><Users size={24} aria-hidden="true"/><div><h3>Discuss a defined project</h3><p>Suitable applicants may be contacted to agree scope, responsibilities, deliverables and timelines.</p></div></article>
            <article><CheckCircle2 size={24} aria-hidden="true"/><div><h3>Contribute and document evidence</h3><p>Work toward agreed outputs with transparent reporting and appropriate recognition of contributions.</p></div></article>
          </div>
          <p className="vsp-note"><strong>Collaboration terms:</strong> Authorship, intellectual property, data access, funding and any compensation must be agreed separately. Expressions of interest are not appointments, job offers or promises of funding or authorship.</p>
        </div>
        <aside className="vsp-resource-card vsp-join-card">
          <h2>Express your interest</h2>
          <p>Tell us what you can contribute. Please do not include confidential datasets, unpublished research files or credentials in the form.</p>
          <a href={COLLABORATION_FORM} className="vsp-button vsp-button-primary">Complete the application <ArrowUpRight size={17} aria-hidden="true"/></a>
          <p className="vsp-small">Applications are reviewed by the VivaSense team. Suitable applicants may be contacted by email.</p>
          <p>Questions? <a className="vsp-email" href={COLLABORATION_EMAIL}>support@vivasensestat.com</a></p>
          <TextLink to="/community">Looking for the learning community?</TextLink>
        </aside>
      </div>
    </section>
    <section className="vsp-container vsp-credit vsp-collaboration-credit">
      <p><strong>Scientific and strategic lead:</strong> Dr. Lawrence Stephen Fayeun · Field to Insight Academy<br/>Academic affiliation: Federal University of Technology, Akure (FUTA). This is a VivaSense initiative, not an official university call.</p>
    </section>
  </PublicShell>;
}

export function VivaSenseWeekly() {
  return (
    <PublicShell title="VivaSense Weekly — Practical Agricultural Statistics">
      <section className="vsp-page-hero"><div className="vsp-container"><Link className="vsp-breadcrumb" to="/">Home</Link><p className="vsp-eyebrow">Learn with VivaSense</p><h1>VivaSense Weekly</h1><p>Every Monday, explore one practical agricultural statistics concept, watch a short demonstration and try it yourself with a practice dataset.</p><a href={YOUTUBE_CHANNEL} className="vsp-button vsp-button-outline"><CirclePlay size={19} aria-hidden="true"/> Subscribe on YouTube <ArrowUpRight size={16} aria-hidden="true"/></a></div></section>
      <section className="vsp-container vsp-section"><h2 className="vsp-heading">Lesson library</h2><FeaturedEpisode/></section>
      <section className="vsp-container vsp-credit"><p><strong>Produced by the VivaSense Learning Team</strong><br/>Led by Dr. Lawrence Stephen Fayeun · Field to Insight Academy<br/>Academic affiliation: Federal University of Technology, Akure (FUTA)</p></section>
    </PublicShell>
  );
}

export function VivaSenseWeeklyEpisode() {
  // Native link crosses from the public entry into the existing authenticated app.
  // Respect the same build-time gate, and never alter authentication or routes.
  const descriptivePracticeEnabled = import.meta.env.VITE_DESCRIPTIVE_STATISTICS_V1 === "true";
  const practiceHref = descriptivePracticeEnabled ? "/basic-statistics/descriptive" : "/workspace";
  const practiceLabel = descriptivePracticeEnabled ? "Try this example in VivaSense" : "Open VivaSense workspace";
  const released = useReleaseStatus();
  const [play, setPlay] = useState(false);
  return (
    <PublicShell title={EPISODE_TITLE + " | VivaSense Weekly 01"}>
      <section className="vsp-page-hero"><div className="vsp-container"><Link className="vsp-breadcrumb" to={WEEKLY_ARCHIVE}>VivaSense Weekly</Link><div className="vsp-meta"><span>Episode 01</span><span><CalendarDays size={15} aria-hidden="true"/> Monday, 4 January 2027</span><span>5:06</span></div><h1>{EPISODE_TITLE}</h1><p>Descriptive statistics in agricultural research: understand the centre, spread and structure of your dataset before fitting an analysis of variance (ANOVA) model.</p></div></section>
      <section className="vsp-container vsp-section vsp-lesson-grid">
        <div>
          <div className="vsp-video">
            {play && released ? <iframe title="VivaSense Weekly episode 01 YouTube tutorial" src="https://www.youtube-nocookie.com/embed/J4qftSQlqLk?autoplay=1" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> : <>
              <img src={EPISODE_THUMBNAIL} alt="Before ANOVA, understand your data first — VivaSense Weekly episode 01" width={1280} height={720}/>
              {released && <button className="vsp-play" onClick={() => setPlay(true)} aria-label="Play episode on YouTube"><Play size={27} fill="currentColor" aria-hidden="true"/></button>}
            </>}
          </div>
          {released ? <p className="vsp-small"><a href={YOUTUBE_VIDEO} className="vsp-text-link"><CirclePlay size={18} aria-hidden="true"/> Watch directly on YouTube <ArrowUpRight size={15} aria-hidden="true"/></a></p> : <p className="vsp-release">Video scheduled for Monday, 4 January 2027, 8:00 a.m. WAT. The practice dataset is available now.</p>}
          <div className="vsp-actions vsp-mobile-lesson-actions">
            <a href={PRACTICE_CSV} download className="vsp-button vsp-button-primary"><Download size={17} aria-hidden="true"/> Download CSV</a>
            <a href={practiceHref} className="vsp-button vsp-button-outline">{practiceLabel} <ArrowRight size={17} aria-hidden="true"/></a>
          </div>
          <h2 className="vsp-heading">What you will learn</h2>
          <ul className="vsp-list"><li>Check the dataset's variables, sample size, range and missing values.</li><li>Use the mean, median, sample standard deviation and coefficient of variation to describe grain yield.</li><li>Compare genotype summaries without treating differences as statistical significance.</li></ul>
          <h2 className="vsp-heading">Practical demonstration</h2>
          <ol className="vsp-list vsp-ordered"><li>The simulated maize-yield dataset contains 12 plot records, four genotypes and three replications per genotype. Download it if you want a local copy.</li><li>{descriptivePracticeEnabled ? <>Open Descriptive Statistics using “Try this example in VivaSense”, sign in if prompted, then select “VivaSense Weekly 01 — maize yield (12 plots)” in the sample menu or upload the CSV.</> : <>Open the workspace and select Descriptive Statistics when available, then upload the CSV.</>}</li><li>Summarise <code>GrainYield_t_ha</code>; compare the results across genotypes and examine their distributions.</li><li>Inspect unusual values and the experimental design before proceeding to ANOVA. A descriptive summary alone cannot establish significance or verify all ANOVA assumptions.</li></ol>
          <div className="vsp-answer"><h3>Check your results</h3><div className="vsp-answer-grid"><span>Mean<strong>4.792 t/ha</strong></span><span>Median<strong>4.800 t/ha</strong></span><span>Sample SD<strong>0.679 t/ha</strong></span><span>Overall descriptive CV<strong>14.17%</strong></span></div><p>Range: 3.8–5.8 t/ha. The overall descriptive CV is 100 × sample SD / overall mean, calculated across all 12 observations. It is not the ANOVA residual CV.</p></div>
          <p className="vsp-note"><strong>Research beta — scientific review pending.</strong> Use this demonstration for learning. Verify the method and interpretation for real research.</p>
        </div>
        <aside className="vsp-lesson-aside">
          <div className="vsp-resource-card"><h2>Practise with the dataset</h2><p>Simulated maize trial · CSV · 12 rows</p><a href={PRACTICE_CSV} download className="vsp-button vsp-button-primary"><Download size={19} aria-hidden="true"/> Download practice CSV</a><a href={practiceHref} className="vsp-button vsp-button-outline">{practiceLabel} <ArrowRight size={17} aria-hidden="true"/></a><p className="vsp-small">{descriptivePracticeEnabled ? "Sign in if prompted, then load the Episode 01 sample. Review the variable settings before running." : "Sign in to view currently available methods."}</p></div>
          <div className="vsp-resource-card"><h2>Continue learning</h2>{released ? <><TextLink to={ARTICLE}>Read the academic article</TextLink><TextLink to={PRACTICAL}>Follow FIA's guided practical</TextLink></> : <p>Companion article and guided practical are planned for the Monday launch.</p>}<TextLink to={WEEKLY_ARCHIVE}>All VivaSense Weekly lessons</TextLink></div>
          <div className="vsp-resource-card"><h2>Join the conversation</h2><p>Share your results and feedback with the VivaSense learning community.</p><TextLink to="/community">Apply to join the community</TextLink><TextLink to={YOUTUBE_CHANNEL}>Follow VivaSense on YouTube</TextLink></div>
        </aside>
      </section>
      <section className="vsp-container vsp-credit"><p><strong>Produced by the VivaSense Learning Team</strong><br/>Led by Dr. Lawrence Stephen Fayeun · Field to Insight Academy<br/>Academic affiliation: Federal University of Technology, Akure (FUTA)</p></section>
    </PublicShell>
  );
}
