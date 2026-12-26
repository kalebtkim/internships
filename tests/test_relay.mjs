import assert from "node:assert/strict";
import { AUDIENCE, REPO, allowed, relay, verify } from "../relay.js";

// ---- the token: signed here with a key made for the test, exactly as GitHub's are
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const other = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", publicKey)), kid: "k1", use: "sig" };
const url = (o) => btoa(typeof o === "string" ? o : JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const now = 1_800_000_000;
const good = { iss: "https://token.actions.githubusercontent.com", aud: AUDIENCE, exp: now + 300, nbf: now - 10, repository: REPO, job_workflow_ref: `${REPO}/.github/workflows/refresh.yml@refs/heads/main` };
async function token(claims = {}, { key = privateKey, head = { alg: "RS256", kid: "k1" } } = {}) {
  const body = `${url(head)}.${url({ ...good, ...claims })}`;
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(body)));
  return `${body}.${url(String.fromCharCode(...sig))}`;
}
assert.equal((await verify(await token(), [jwk], now)).repository, REPO, "a genuine token of this repository");
assert.equal(await verify(await token({ aud: "https://example.com" }), [jwk], now), null, "wrong audience");
assert.equal(await verify(await token({ repository: "someone/else", job_workflow_ref: "someone/else/.github/workflows/x.yml@main" }), [jwk], now), null, "another repository");
assert.equal(await verify(await token({ job_workflow_ref: `${REPO}/other/refresh.yml@main` }), [jwk], now), null, "not from a workflow file");
assert.equal(await verify(await token({ exp: now - 1 }), [jwk], now), null, "expired");
assert.equal(await verify(await token({ nbf: now + 3600 }), [jwk], now), null, "not yet valid");
assert.equal(await verify(await token({ iss: "https://evil.example" }), [jwk], now), null, "wrong issuer");
assert.equal(await verify(await token({}, { key: other.privateKey }), [jwk], now), null, "signed with another key");
assert.equal(await verify(await token({}, { head: { alg: "RS256", kid: "nope" } }), [jwk], now), null, "unknown key id");
assert.equal(await verify(await token({}, { head: { alg: "none", kid: "k1" } }), [jwk], now), null, "alg none");
assert.equal(await verify("", [jwk], now), null); assert.equal(await verify("a.b", [jwk], now), null); assert.equal(await verify("not a token at all", [jwk], now), null);
assert.equal((await verify(await token({ aud: ["x", AUDIENCE] }), [jwk], now)).iss, good.iss, "an audience list that includes ours");

// ---- which addresses may be asked
for (const u of ["https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/External/jobs", "https://acme.wd1.myworkdayjobs.com/wday/cxs/acme/External_Careers/job/US-CA-Remote/Software-Intern_R123",
  "https://x.wd503.myworkdaysite.com/wday/cxs/x/Site/jobs"]) assert.ok(allowed(u), u);
for (const u of ["https://evil.example/wday/cxs/a/b/jobs", "https://acme.wd5.myworkdayjobs.com.evil.example/wday/cxs/a/b/jobs", "http://acme.wd5.myworkdayjobs.com/wday/cxs/a/b/jobs", "https://acme.wd5.myworkdayjobs.com/other", "https://acme.wd5.myworkdayjobs.com/wday/cxs/a/b/admin",
  "https://169.254.169.254/wday/cxs/a/b/jobs", "https://acme.wd5.myworkdayjobs.com/wday/cxs/a/b/jobs?x=1", null, 5]) assert.ok(!allowed(u), String(u));
// bot-walled job sites (research/sources/WALLED.md): only their list and detail addresses
for (const u of ["https://www.indeed.com/jobs?q=internship&l=United%20States&page=2", "https://www.indeed.com/viewjob?jk=7818797854be7343",
  "https://www.glassdoor.com/Job/intern-jobs-SRCH_KO0,6.htm?page=2", "https://www.glassdoor.com/job-listing/idb-invest-business-JV_KO0,66_KE67,72.htm?jl=1010358631660",
  "https://jobs.ieee.org/jobs/internship/", "https://jobs.ieee.org/jobs/internship/?site%5Fid=23764&max=25&str=26", "https://jobs.acm.org/job/87554833/",
  "https://careers.swe.org/jobs/?keywords=internship", "https://careers.swe.org/jobs/2/?keywords=internship", "https://careers.swe.org/job/85409128/engineering-internship/",
  "https://www.citadel.com/careers/open-opportunities/?experience-filter=Internships", "https://www.citadel.com/careers/details/software-engineer-intern-us",
  "https://www.citadelsecurities.com/careers/open-opportunities/?experience-filter=Internships", "https://www.metacareers.com/jobsearch/sitemap.xml",
  "https://www.metacareers.com/profile/job_details/971210335715482/", "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=internship&location=United%20States&start=0",
  "https://job-search-ui.efinancialcareers.com/v1/efc/jobs/search?q=internship&page=1", "https://hiringcafe.com/"]) assert.ok(allowed(u), u);
for (const u of ["https://www.indeed.com.evil.example/jobs?q=x", "https://evil.example/indeed.com/jobs?q=x", "https://www.glassdoor.com/Job/intern-jobs-SRCH_KO0,6.htm#top",
  "https://www.indeed.com/jobs?q=x&" + "a".repeat(600), "https://www.indeed.com/viewjob?jk=nothex", "https://hiringcafe.com/job/x", "https://evil.example/jobs.ieee.org/job/1/"]) assert.ok(!allowed(u), u);

// ---- the relay
const req = (body, auth, method = "POST") => new Request("https://intern.kalebkim.dev/api/relay", { method, headers: { ...(auth && { Authorization: `Bearer ${auth}` }), "Content-Type": "application/json" }, ...(method === "POST" && { body: JSON.stringify(body) }) });
const asked = [], fetcher = async (u, init) => { asked.push({ u, method: init.method, body: init.body }); return u.includes("/job/") ? new Response("nope", { status: 404 }) : u.includes("slow") ? Promise.reject(new Error("timeout")) : new Response(`{"total":1}`, { status: 200, headers: { "Retry-After": "7" } }); };
const deps = { fetcher, keyList: [jwk], now };
const ok = await token(), A = "https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/External";
{
  assert.equal((await relay(req({ requests: [] }, null), deps)).status, 403, "no token");
  assert.equal((await relay(req({ requests: [{ u: `${A}/jobs` }] }, await token({ repository: "a/b", job_workflow_ref: "a/b/.github/workflows/x@m" })), deps)).status, 403, "wrong repository");
  assert.equal((await relay(req({}, ok, "GET"), deps)).status, 405);
  assert.equal((await relay(req({ requests: [] }, ok), deps)).status, 400); assert.equal((await relay(req({ requests: Array(25).fill({ u: `${A}/jobs` }) }, ok), deps)).status, 400, "at most 24");
  assert.equal(asked.length, 0, "nothing was fetched for any refused call");
  const r = await relay(req({ requests: [{ u: `${A}/jobs`, body: { limit: 20, offset: 0 } }, { u: `${A}/job/US/Intern_R1` }, { u: "https://evil.example/x" }, { u: "https://acme.wd5.myworkdayjobs.com/wday/cxs/a/b/jobs", body: "string" }, { u: `${A.replace("acme.wd5", "slow.wd5")}/jobs` }] }, ok), deps);
  assert.equal(r.status, 200);
  const { results } = await r.json();
  assert.deepEqual(results.map((x) => x.status), [200, 404, 0, 0, 0], "answers come back in the order asked");
  assert.equal(results[0].body, `{"total":1}`); assert.equal(results[0].retryAfter, "7"); assert.match(results[2].error, /not allowed/); assert.match(results[4].error, /timeout/);
  assert.deepEqual(asked.map((a) => `${a.method} ${a.u.endsWith("/jobs") ? "list" : "detail"}`).sort(), ["GET detail", "GET list", "POST list"], "a body means POST, none means GET");
  assert.equal(asked.some((a) => a.u.includes("evil")), false, "an address that is not Workday's never leaves");
  assert.equal(asked[0].body, JSON.stringify({ limit: 20, offset: 0 }));
}
{
  // over the day's budget: turned away with 429 before anything is fetched
  const before = asked.length;
  const over = await relay(req({ requests: [{ u: `${A}/jobs` }] }, ok), { ...deps, allow: async () => false });
  assert.equal(over.status, 429); assert.equal(asked.length, before, "nothing fetched when over budget");
  const under = await relay(req({ requests: [{ u: `${A}/jobs` }] }, ok), { ...deps, allow: async () => true });
  assert.equal(under.status, 200);
  // an unauthorised caller does not spend any of the budget
  let spent = 0;
  await relay(req({ requests: [{ u: `${A}/jobs` }] }, null), { ...deps, allow: async () => { spent++; return true; } });
  assert.equal(spent, 0, "the budget is only counted for callers with a valid token");
}
{
  // a 429 is asked again (twice at most) and the later answer is the one returned; a 429 that persists is returned as 429
  let n = 0;
  const flaky = async () => (++n < 3 ? new Response("slow", { status: 429, headers: { "Retry-After": "5" } }) : new Response("{}", { status: 200 }));
  const r1 = await (await relay(req({ requests: [{ u: `${A}/jobs` }] }, ok), { ...deps, fetcher: flaky, pause: 0 })).json();
  assert.equal(r1.results[0].status, 200); assert.equal(n, 3, "asked three times");
  n = -10;
  const r2 = await (await relay(req({ requests: [{ u: `${A}/jobs` }] }, ok), { ...deps, fetcher: flaky, pause: 0 })).json();
  assert.equal(r2.results[0].status, 429); assert.equal(r2.results[0].retryAfter, "5"); assert.equal(n, -7, "three tries and no more");
  let m = 0;
  await relay(req({ requests: [{ u: `${A}/jobs` }] }, ok), { ...deps, pause: 0, fetcher: async () => { m++; return new Response("x", { status: 500 }); } });
  assert.equal(m, 1, "only a 429 is repeated");
}
console.log("relay ok");
