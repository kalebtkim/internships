import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { stat as statSync } from "node:fs";
import { join, normalize } from "node:path";

const ROOT = "/home/caeroseoul/internships";
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".pdf": "application/pdf", ".css": "text/css", ".json": "application/json", ".jsonl": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };

// The small site the stand-ins serve: a home page with navigation and three more pages, whatever host is asked for.
const PAGES = { "/": "folio.html", "/projects": "projects.html", "/about": "about.html", "/contact": "contact.html" };
const fixture = (u) => { let p = "/"; try { p = new URL(u.includes("://") ? u : `https://${u}`).pathname.replace(/\/+$/, "") || "/"; } catch {} return { url: `https://folio.example.org${p === "/" ? "/" : p}`, file: PAGES[p] ?? "folio.html" }; };
const server = createServer(async (req, res) => {
  let path = decodeURIComponent(req.url.split("?")[0]);
  if (path === "/api/live") return res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({now:Date.now(),asked:Date.now(),boards:1100,jobs:[],closed:[]}));
  if (path === "/api/check") return res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({open:null}));
  // A stand-in for the posting reader, which needs Workers AI: any text gives the same software internship.
  if (path === "/api/posting") return res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({ title: "Software Engineer Intern", company: "Acme", level: "internship", field: "software", group: "Software", titleTerms: ["software", "web", "backend"], required: ["Python", "SQL", "Git", "Docker"], preferred: ["Kubernetes", "AWS"], majors: ["Computer science"], citizen: false, clearance: false, source: "paste", chars: 900 }));
  // A stand-in for the page reader: one small portfolio.
  if (path === "/api/page") { const at = fixture(new URL(req.url, "http://x").searchParams.get("u") ?? ""); return res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({ url: at.url, status: 200, html: readFileSync(join(ROOT, "tests/fixtures", at.file), "utf8") })); }
  // Stand-ins for the browser that photographs a page (screenshot.js), which needs Cloudflare. An address containing "nosnap" gets the answer of a Worker
  // without the browser (501), so the fallback to reading the HTML alone can be tried; one containing "busy" gets the service's own error.
  if (path === "/api/links") {
    let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
      const urls = JSON.parse(body || "{}").urls ?? [];
      res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({ links: Object.fromEntries(urls.map((u) => [u, /broken|gone/.test(u) ? "broken" : /private|login/.test(u) ? "unknown" : "ok"])) }));
    });
    return;
  }
  if (path === "/api/snapshot" || path === "/api/screenshot") {
    const u = new URL(req.url, "http://x").searchParams.get("u") ?? "";
    if (/nosnap/.test(u)) return res.writeHead(501, {"content-type":"application/json"}).end(JSON.stringify({ error: "not set up" }));
    if (/busy/.test(u)) return res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({ error: "The screenshot service is busy, or out of time for today. Try again later, or add a screenshot yourself.", busy: true }));
    // GAP_MS=10000 mimics the free plan (one a 10 s; a request that comes sooner is refused and does not reset the clock); DAILY=3 lets only 3 through, then refuses all.
    const gap = +(process.env.GAP_MS ?? 0), daily = +(process.env.DAILY ?? Infinity), nowMs = Date.now();
    if (path === "/api/snapshot" && (nowMs - (globalThis.lastShot ?? 0) < gap || (globalThis.shots ?? 0) >= daily)) { console.log("REFUSED", u); return res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({ error: "The screenshot service is busy, or out of time for today. Try again later, or add a screenshot yourself.", busy: true })); }
    if (path === "/api/snapshot") { globalThis.lastShot = nowMs; globalThis.shots = (globalThis.shots ?? 0) + 1; console.log("SHOT", u); }
    const fx = (f) => readFileSync(join(ROOT, "tests/fixtures", f));
    if (path === "/api/screenshot") return res.writeHead(200, {"content-type":"image/jpeg"}).end(fx("profile.jpg"));
    // REAL=<dir> holds <host>/page.html and <host>/page.jpg (a real home page as a browser rendered it, and its photograph): the home page of that host is served instead of the fixture, to try the reviewer on a page that is not the fixture.
    const realHost = (() => { try { return new URL(u.includes("://") ? u : `https://${u}`).hostname.replace(/^www\./, ""); } catch { return ""; } })(), real = process.env.REAL && realHost ? join(process.env.REAL, realHost) : null;
    if (real && fixture(u).file === "folio.html" && /^(?:https?:\/\/)?[^/]+\/?$/.test(u)) { try { return res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({ url: `https://${realHost}/`, html: readFileSync(join(real, "page.html"), "utf8"), screenshot: readFileSync(join(real, "page.jpg")).toString("base64"), tooTall: false })); } catch {} }
    const at = fixture(u);
    return res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({ url: at.url, html: fx(at.file).toString(), screenshot: fx(at.file === "folio.html" ? "folio.jpg" : "profile.jpg").toString("base64"), tooTall: false }));
  }
  if (path.startsWith("/data/")) path = join(ROOT, "out", path.slice(6));
  else path = join(ROOT, "site", path.endsWith("/") ? path + "index.html" : path);
  path = normalize(path);
  if (!path.startsWith(ROOT)) return res.writeHead(403).end();
  try {
    const size = (await stat(path)).size;
    const range = req.headers.range;
    let start = 0, end = size - 1, status = 200;
    if (range) {
      const m = /bytes=(\d+)-(\d*)/.exec(range);
      if (m) { start = +m[1]; end = m[2] ? +m[2] : size - 1; status = 206; }
    }
    const data = await readFile(path);
    const headers = { "content-type": MIME[path.slice(path.lastIndexOf("."))] || "application/octet-stream", "access-control-allow-origin": "*", "cache-control": "no-store" };
    if (status === 206) headers["content-range"] = `bytes ${start}-${end}/${size}`;
    res.writeHead(status, headers);
    res.end(data.subarray(start, end + 1));
  } catch {
    res.writeHead(404).end("not found");
  }
});
server.listen(8931, () => console.log("serving on 8931"));
