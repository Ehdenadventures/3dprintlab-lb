// Remembers whether a visitor came from Instagram or Facebook, so a website order made later is marked with it.
// Works with free posts: Instagram and Facebook open links in their own in-app browser (seen in the user agent),
// and send a referrer or fbclid. A link can also say it outright with ?src=ig or ?src=fb.
export type VisitSource = "instagram" | "facebook";

const KEY = "visit-source";
const DAYS = 30;

export function detectSource(url: URL, referrer: string, ua: string): VisitSource | null {
  const src = (url.searchParams.get("src") || url.searchParams.get("utm_source") || "").toLowerCase();
  if (/^(ig|insta|instagram)/.test(src)) return "instagram";
  if (/^(fb|facebook)/.test(src)) return "facebook";
  if (/instagram/i.test(ua) || /(^|\.)instagram\.com/i.test(hostOf(referrer))) return "instagram";
  if (/FBAN|FBAV|FB_IAB/i.test(ua) || /(^|\.)facebook\.com|(^|\.)fb\.com/i.test(hostOf(referrer))) return "facebook";
  // The Instagram bio page is only linked from Instagram.
  if (url.pathname === "/ig" || url.pathname.startsWith("/ig/")) return "instagram";
  if (url.searchParams.has("fbclid")) return "facebook";
  return null;
}

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname;
  } catch {
    return "";
  }
};

export function rememberSource(s: VisitSource) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ s, t: Date.now() }));
  } catch {}
}

export function savedSource(): VisitSource | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (v && (v.s === "instagram" || v.s === "facebook") && Date.now() - v.t < DAYS * 864e5) return v.s;
  } catch {}
  return undefined;
}
