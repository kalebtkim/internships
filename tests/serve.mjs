import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { stat as statSync } from "node:fs";
import { join, normalize } from "node:path";

const ROOT = "/home/caeroseoul/internships";
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".pdf": "application/pdf", ".css": "text/css", ".json": "application/json", ".jsonl": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };

const server = createServer(async (req, res) => {
  let path = decodeURIComponent(req.url.split("?")[0]);
  if (path === "/api/live") return res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({now:Date.now(),asked:Date.now(),boards:1100,jobs:[],closed:[]}));
  if (path === "/api/check") return res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({open:null}));
  // A stand-in for the posting reader, which needs Workers AI: any text gives the same software internship.
  if (path === "/api/posting") return res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({ title: "Software Engineer Intern", company: "Acme", level: "internship", field: "software", group: "Software", titleTerms: ["software", "web", "backend"], required: ["Python", "SQL", "Git", "Docker"], preferred: ["Kubernetes", "AWS"], majors: ["Computer science"], citizen: false, clearance: false, source: "paste", chars: 900 }));
  // A stand-in for the page reader: one small portfolio.
  if (path === "/api/page") return res.writeHead(200, {"content-type":"application/json"}).end(JSON.stringify({ url: "https://folio.example.org/", status: 200, html: `<!doctype html><html lang="en"><head><title>Kaleb Kim, firmware engineer</title><meta name="description" content="Embedded software projects"><meta name="viewport" content="width=device-width"></head><body style="font:20px sans-serif;margin:60px"><h1>Kaleb Kim</h1><p>I write firmware. I debugged a motor driver and ported an RTOS in C. Test scripts in Python.</p><h2>Projects</h2><p><a href="https://github.com/k/rover">Rover firmware</a></p><p><a href="mailto:k@example.org">Email me</a></p></body></html>` }));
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
