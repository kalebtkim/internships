// A local page for rating a folder of resume PDFs from 1 to 5, without seeing the reviewer's scores. Ratings go to a file outside the repository.
//
//   node research/resumes/rate.mjs <folder> [ratings.json] [port=8940]
//   open http://localhost:8940, press 1-5 to rate, S to skip, B to go back
//
// The order is shuffled with a fixed seed so a rating session can be stopped and resumed. Nothing is uploaded: the server listens on localhost only.

import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [folder, out = "/tmp/ratings.json", port = "8940"] = process.argv.slice(2);
if (!folder || !existsSync(folder)) { console.error("usage: node research/resumes/rate.mjs <folder> [ratings.json] [port]"); process.exit(2); }
const root = resolve(folder);
const files = readdirSync(root, { recursive: true }).filter((f) => f.toLowerCase().endsWith(".pdf")).sort();
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const order = files.map((f, i) => i).sort(() => rnd() - 0.5);
const ratings = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : {};

const PAGE = `<!doctype html><meta charset=utf-8><title>Rate resumes</title><style>
body{margin:0;font:16px system-ui;background:#111;color:#eee;display:flex;flex-direction:column;height:100vh}
#bar{padding:10px 16px;display:flex;gap:12px;align-items:center;border-bottom:1px solid #333}
button{font:inherit;padding:8px 16px;background:#222;color:#eee;border:1px solid #444;border-radius:6px;cursor:pointer}button:hover{background:#333}
button.on{background:#2a6;border-color:#2a6}#bar span{color:#999}object{flex:1;border:0;background:#fff}</style>
<div id=bar><b id=n></b><span id=what>1 = really bad, 3 = okay, 5 = really good. Rate the resume as it is.</span>
${[1, 2, 3, 4, 5].map((v) => `<button data-v=${v}>${v}</button>`).join("")}<button data-v=skip>Skip (S)</button><button data-v=back>Back (B)</button></div>
<object id=pdf type="application/pdf"></object>
<script>
let i=0,state=null;
const $=s=>document.querySelector(s);
async function load(){state=await (await fetch("/state")).json();i=state.next;show()}
function show(){
  const done=Object.keys(state.ratings).length;
  if(i>=state.total){$("#n").textContent="All done ("+done+" rated). You can close this.";$("#pdf").removeAttribute("data");return}
  $("#n").textContent=(i+1)+" / "+state.total+"  ("+done+" rated)";
  $("#pdf").data="/pdf/"+i+"#view=FitH";
  document.querySelectorAll("button[data-v]").forEach(b=>b.classList.toggle("on",String(state.ratings[state.order[i]])===b.dataset.v));
}
async function act(v){
  if(v==="back"){i=Math.max(0,i-1);show();return}
  if(v!=="skip"){await fetch("/rate",{method:"POST",body:JSON.stringify({i,v:+v})});state.ratings[state.order[i]]=+v}
  i++;show();
}
document.addEventListener("click",e=>{const v=e.target.dataset?.v;if(v)act(v)});
document.addEventListener("keydown",e=>{if("12345".includes(e.key))act(e.key);else if(e.key==="s"||e.key==="S")act("skip");else if(e.key==="b"||e.key==="B")act("back")});
load();
</script>`;

createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end(PAGE); }
  if (url.pathname === "/state") {
    const next = order.findIndex((k) => ratings[files[k]] == null);
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ total: files.length, order, next: next < 0 ? files.length : next, ratings: Object.fromEntries(order.map((k) => [k, ratings[files[k]]]).filter(([, v]) => v != null)) }));
  }
  const pdf = /^\/pdf\/(\d+)$/.exec(url.pathname);
  if (pdf) {
    const k = order[+pdf[1]];
    if (k == null) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": "application/pdf" });
    return res.end(readFileSync(join(root, files[k])));
  }
  if (url.pathname === "/rate" && req.method === "POST") {
    let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
      const { i, v } = JSON.parse(body);
      if (order[i] != null && v >= 1 && v <= 5) { ratings[files[order[i]]] = v; writeFileSync(out, JSON.stringify(ratings, null, 1)); }
      res.writeHead(204); res.end();
    });
    return;
  }
  res.writeHead(404); res.end();
}).listen(+port, "127.0.0.1", () => console.log(`${files.length} resumes; rate at http://localhost:${port} (saving to ${out})`));
