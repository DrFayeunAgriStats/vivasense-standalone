export const WEEKLY_ARCHIVE = "/learning/weekly";
export const EPISODE_01 = WEEKLY_ARCHIVE + "/before-anova";
export const PRACTICE_CSV = "/learning/datasets/episode-01/VivaSense_Weekly_01_Maize_Yield.csv";
export const EPISODE_THUMBNAIL = "/learning/weekly/episode-01.webp";
export const YOUTUBE_CHANNEL = "https://www.youtube.com/@VivaSenseStat";
export const YOUTUBE_VIDEO = "https://youtu.be/J4qftSQlqLk";
export const RELEASE_TIME = Date.parse("2027-01-04T08:00:00+01:00");
export const PUBLICATION = "https://fayeun.com.ng/publications/vivasense-stat-2026";
export const FIA = "https://www.fieldtoinsightacademy.com.ng";
export const ARTICLE = "https://fayeun.com.ng/vivasense-weekly/before-anova";
export const PRACTICAL = FIA + "/vivasense-weekly/before-anova";
export const EPISODE_TITLE = "Before ANOVA: understand your data first";
export const COMMUNITY_FORM = "https://tally.so/r/VpVWaj";
export const COMMUNITY_EMAIL = "mailto:support@vivasensestat.com?subject=VivaSense%20Community%20Enquiry";
export const COLLABORATE_PATH = "/collaborate";
export const COLLABORATION_FORM = "https://tally.so/r/zEZ85M";
export const COLLABORATION_EMAIL = "mailto:support@vivasensestat.com?subject=VivaSense%20Collaboration%20Enquiry";
export const publicPaths = new Set(["/", "/platform", WEEKLY_ARCHIVE, EPISODE_01, "/validation", "/community", "/research", COLLABORATE_PATH]);

export function isPublicPage(pathname: string) {
  return publicPaths.has(pathname === "/" ? "/" : pathname.replace(/\/$/, ""));
}
export function episodeReleased(now: number = Date.now()) {
  return now >= RELEASE_TIME;
}
// Legacy Supabase auth links can land on the root. Preserve the prior root-to-workspace fallback.
export function hasAuthCallback(search: string, hash: string) {
  const params = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.replace(/^#/, ""));
  return ["code", "access_token", "refresh_token", "error", "error_code", "type", "token_hash"].some(
    (key) => params.has(key) || fragment.has(key),
  );
}
