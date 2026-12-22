// Which country a new find is in. Job boards write places any way they like, so this looks for a country or a big city.
// Shared by the page (app.js) and the email alerts (accounts.js).

const STATES = "A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]";
// Also US states or cities, or US territories
const SKIP = new Set(["US", "GE", "JE", "PR", "GU", "VI", "AS", "MP", "UM", "ZZ"]);
const MORE = {
  GB: ["UK", "England", "Scotland", "Wales", "London"], KR: ["Korea", "Seoul"], TR: ["Turkey"], CZ: ["Czech Republic", "Prague"], HK: ["Hong Kong"], CA: ["Toronto", "Vancouver", "Montreal", "Montréal", "Ottawa", "Waterloo"],
  IN: ["Bangalore", "Bengaluru", "Hyderabad", "Mumbai", "Pune", "Chennai"], FR: ["Paris"], DE: ["Berlin", "Munich", "München", "Hamburg"], NL: ["Amsterdam"], IE: ["Dublin"], ES: ["Madrid", "Barcelona"], IT: ["Milan"], PL: ["Warsaw", "Krakow", "Kraków"],
  RO: ["Bucharest"], IL: ["Tel Aviv"], JP: ["Tokyo"], CN: ["Shanghai", "Beijing", "Shenzhen"], TW: ["Taipei"], AU: ["Sydney", "Melbourne"], BR: ["Sao Paulo", "São Paulo"], MX: ["Mexico City"],
};
let codes, abroad;
function prepare() {
  const names = new Intl.DisplayNames("en", { type: "region" });
  codes = new Map();
  for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
    const c = String.fromCharCode(a, b), n = names.of(c);
    // Retired codes, such as DD, carry the name of the country that replaced them
    if (n && n !== c && !SKIP.has(c) && Intl.getCanonicalLocales(`und-${c}`)[0] === `und-${c}`) codes.set(n, c);
  }
  for (const c in MORE) for (const n of MORE[c]) codes.set(n, c);
  const any = [...codes.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  abroad = new RegExp(`(?:^|[^\\p{L}])(${any})(?![\\p{L}])(?!(?: City)?,?\\s*(?:${STATES})\\b)`, "u");
}

function find(text) {
  if (/\bUnited States\b|\bU\.?S\.?A?\b/.test(text)) return "US";
  if (!codes) prepare();
  return codes.get(text.replace(/\bNew (?:Mexico|Jersey)\b/g, " ").match(abroad)?.[1]) || "";
}

// job: { t, loc, url }. Anything unclear counts as the US: showing one job too many beats missing one.
export function countryOf(job) {
  const loc = job.loc || "";
  let path = "";
  try { path = decodeURIComponent(job.url?.match(/\/job\/([^/]+)\//)?.[1] || "").replace(/-+/g, " "); } catch { /* odd address: the place alone decides */ }
  // "7 Locations" says nothing, so the title may
  const said = find(loc) || find(path) || (!loc || /^\d+ Locations?$/i.test(loc) ? find(job.t || "") : "");
  return said || (/\bH\/F\b/.test(job.t || "") ? "FR" : "US");   // French law has titles say "H/F", for men and women
}
