// What an alert is, shared by the page (app.js) and the emails (accounts.js).
// { role, cos }: a key of ROLES or "" for any role, and company names, or none for any company. Never both empty.

import { ROLES, rolesOf } from "./roles.js";

const words = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}+#&]+/gu, " ").trim().replace(/^the /, "").split(" ");
// Names people type that no job board uses
const NOW = { facebook: "meta", alphabet: "google", aws: "amazon", amazonwebservices: "amazon", raytheon: "rtx", raytheontechnologies: "rtx", exxon: "exxonmobil", generalelectric: "ge", advancedmicrodevices: "amd", internationalbusinessmachines: "ibm", ti: "texasinstruments", amat: "appliedmaterials" };
/** A name as one word, so "JP Morgan" is "J.P. Morgan" is "JPMorgan". */
export const joined = (name) => words(name).join("");
/** Every start of a name that ends at a whole word: "JPMorgan Chase" gives "jpmorgan" and "jpmorganchase". */
export const heads = (name) => { let so = ""; return words(name).map((w) => (so += w)); };
export const wanted = (name) => { const j = joined(name); return Object.hasOwn(NOW, j) ? NOW[j] : j; };

/** Whether postings fit an alert. "Nvidia" is also "NVIDIA Corporation", but "Meta" is not "Metabase". The page's rows carry role and heads, already worked out. */
export function matcher({ role, cos }) {
  const want = new Set(cos.map(wanted));
  return (job) => (!role || (job.role ?? rolesOf(job.t)).includes(role)) && (!want.size || (job.heads ?? heads(job.co)).some((h) => want.has(h)));
}
export const roleText = (role) => role ? ROLES[role][0] : "Any role";

const SUFFIX = /^(?:inc|llc|ltd|corp|co|lp|llp|plc|gmbh|ag|sa)\.?$/i;
/** Names from a typed or pasted list, whatever separates them. "Acme, Inc." is one name. */
export const splitNames = (text) => text.split(/[,;\n\r\t|•]+/).map((x) => x.replace(/^\s*(?:[-*]|\d+[.)])\s+/, "").replace(/\s+/g, " ").trim()).filter((x) => /[\p{L}\p{N}]/u.test(x) && !SUFFIX.test(x));
/** Adds names to a list, keeping one of each. */
export function addNames(have, more) {
  const out = new Map(have.map((x) => [wanted(x), x]));
  for (const x of more) if (!out.has(wanted(x))) out.set(wanted(x), x);
  return [...out.values()];
}
