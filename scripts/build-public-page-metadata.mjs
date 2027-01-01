// Generate crawler-readable, route-specific social metadata without changing
// the SPA's authenticated routes or introducing a server-side dependency.
import { readFileSync, writeFileSync } from "node:fs";
const root = "https://www.vivasensestat.com";
const index = readFileSync("dist/index.html", "utf8");
const escape = (text) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const pages = [
  {
    filename: "weekly-archive.html", path: "/learning/weekly",
    title: "VivaSense Weekly — Practical Agricultural Statistics",
    description: "One statistical concept, a five-minute demonstration and a practice dataset every Monday.",
  },
  {
    filename: "weekly-episode-01.html", path: "/learning/weekly/before-anova",
    title: "Before ANOVA: understand your data first | VivaSense Weekly 01",
    description: "Use descriptive statistics with the simulated maize-yield dataset. Episode 01: 4 January 2027. Includes a short tutorial and downloadable CSV.",
  },
];
for (const {filename, path, title, description} of pages) {
  const url = root + path;
  const image = root + "/learning/weekly/episode-01-share.jpg";
  const html = index
    .replace(/<title>[^<]*<\/title>/, '<title>' + escape(title) + '</title>')
    .replace(/(<meta name="description" content=")[^"]*(")/, '$1' + escape(description) + '$2')
    .replace(/(<link rel="canonical" href=")[^"]*(")/, '$1' + url + '$2')
    .replace(/(<meta property="og:url" content=")[^"]*(")/, '$1' + url + '$2')
    .replace(/(<meta property="og:title" content=")[^"]*(")/, '$1' + escape(title) + '$2')
    .replace(/(<meta property="og:description" content=")[^"]*(")/, '$1' + escape(description) + '$2')
    .replace(/(<meta property="og:image" content=")[^"]*(")/, '$1' + image + '$2')
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, '$1' + escape(title) + '$2')
    .replace(/(<meta name="twitter:description" content=")[^"]*(")/, '$1' + escape(description) + '$2')
    .replace(/(<meta name="twitter:image" content=")[^"]*(")/, '$1' + image + '$2');
  if (!html.includes(url) || !html.includes(escape(title))) throw new Error("Could not generate metadata: " + filename);
  writeFileSync("dist/" + filename, html);
}
