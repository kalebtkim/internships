// Load speed for the portfolio reviewer, from Google's PageSpeed Insights API. Needs a Google API key (free) in the Worker secret PSI_KEY:
// without one Google answers every request with "quota exceeded", so the reviewer leaves this out.
//
// Thresholds are web.dev's Core Web Vitals, judged at the 75th percentile: LCP 2.5 s, INP 200 ms, CLS 0.1.
// Field numbers are what real Chrome visitors measured (CrUX) and exist only for pages with enough visits; lab numbers are one Lighthouse run on a phone.

import { allowed } from "./pagefetch.js";

const API = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
export const LIMITS = { lcp: 2500, inp: 200, cls: 0.1 };

/** The parts of a PageSpeed Insights answer the reviewer shows. */
export function summarize(json) {
  const audit = (id) => json.lighthouseResult?.audits?.[id]?.numericValue;
  const metrics = json.loadingExperience?.metrics ?? {};
  const field = (name, scale = 1) => (metrics[name] ? { value: metrics[name].percentile / scale, category: metrics[name].category } : null);
  const lab = { lcp: audit("largest-contentful-paint") ?? null, cls: audit("cumulative-layout-shift") ?? null, tbt: audit("total-blocking-time") ?? null };
  const real = { lcp: field("LARGEST_CONTENTFUL_PAINT_MS"), inp: field("INTERACTION_TO_NEXT_PAINT"), cls: field("CUMULATIVE_LAYOUT_SHIFT_SCORE", 100) };   // CLS arrives times 100
  return {
    lab: { ...lab, lcpGood: lab.lcp == null ? null : lab.lcp <= LIMITS.lcp, clsGood: lab.cls == null ? null : lab.cls <= LIMITS.cls },
    field: Object.values(real).some(Boolean) ? { ...real, passes: ["lcp", "inp", "cls"].every((k) => real[k] && real[k].value <= LIMITS[k]) } : null,
    score: json.lighthouseResult?.categories?.performance?.score ?? null,
  };
}

/** { lab, field, score } or { error }. `get` is fetch, or a stand-in. */
export async function fetchVitals(href, key, get = fetch) {
  if (!key) return { error: "not set up" };
  const u = allowed(/^[a-z][a-z\d+.-]*:\/\//i.test(href) ? href : `https://${href}`);
  if (!u) return { error: "That does not look like a web address this can open." };
  let r;
  try { r = await get(`${API}?${new URLSearchParams({ url: u.href, strategy: "mobile", category: "performance", key })}`, { signal: AbortSignal.timeout(40_000) }); } catch { return { error: "Google did not answer in time." }; }
  if (!r.ok) return { error: r.status === 429 ? "Google's speed test is busy. Try again later." : `Google answered ${r.status}.` };
  return summarize(await r.json());
}
