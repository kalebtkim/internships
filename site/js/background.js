/* The small helper the ascii-magic.com pieces import as "../lib/kit.js".
   That file was not part of what was pasted, only the animations were, so
   this is a standalone implementation of the surface they actually use:
   a character grid with a colour index per cell, and the handful of drawing
   calls the pieces make against it.

   A piece calls these and returns g.frame(); the player in js/ascii-bg.js
   paints that frame onto a canvas. Colours are palette indices written as
   single hex digits ("0" to "a"), which is how the pieces write them. */
window.ASCII_KIT = (function () {
  "use strict";

  /* the pieces pass a list of hex colours; the player reads it back off meta */
  function palette(list) { return list.slice(); }

  var TAU = Math.PI * 2;

  /* A cell's colour is written as one character, and KEYS is the alphabet
     those characters come from: KEYS[i] stands for palette entry i. The
     first sixteen are the hex digits, which is what the earlier pieces
     write by hand, so they keep working unchanged - the rest only exist
     because a piece with a fifty-colour palette cannot say what it means
     in one hex digit. */
  var KEYS = ("0123456789abcdefghijklmnopqrstuvwxyz" +
              "ABCDEFGHIJKLMNOPQRSTUVWXYZ+/").split("");
  var INDEX = {};
  KEYS.forEach(function (k, i) { INDEX[k] = i; });
  function keyIndex(k) { var i = INDEX[k]; return i === undefined ? 0 : i; }

  function clamp(v, lo, hi) {
    if (lo === undefined) { lo = 0; hi = 1; }
    return v < lo ? lo : v > hi ? hi : v;
  }

  function parseHex(h) {
    var n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function toHex(c) {
    return "#" + c.map(function (v) {
      v = Math.max(0, Math.min(255, Math.round(v)));
      return (v < 16 ? "0" : "") + v.toString(16);
    }).join("");
  }

  /* n colours spread evenly along a run of stops. */
  function gradient(stops, n) {
    var pts = stops.map(parseHex), out = [];
    for (var i = 0; i < n; i++) {
      var u = n === 1 ? 0 : (i / (n - 1)) * (pts.length - 1);
      var a = Math.min(Math.floor(u), pts.length - 2), f = u - a;
      out.push(toHex([0, 1, 2].map(function (k) {
        return pts[a][k] + (pts[a + 1][k] - pts[a][k]) * f;
      })));
    }
    return out;
  }

  /* mulberry32: a small seeded generator, so a piece draws the same thing
     on every machine and on every reload. */
  function rng(seed) {
    var a = seed | 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function spot(ix, iy, seed) {
    var h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^
            Math.imul(seed | 0, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  /* Value noise, smoothstepped between lattice points, in 0..1. */
  function noise2(x, y, seed) {
    var x0 = Math.floor(x), y0 = Math.floor(y);
    var fx = x - x0, fy = y - y0;
    var sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    var a = spot(x0, y0, seed), b = spot(x0 + 1, y0, seed);
    var c = spot(x0, y0 + 1, seed), d = spot(x0 + 1, y0 + 1, seed);
    var top = a + (b - a) * sx, bot = c + (d - c) * sx;
    return top + (bot - top) * sy;
  }

  var BOX = {
    round: ["╭", "╮", "╰", "╯", "─", "│"],
    light: ["┌", "┐", "└", "┘", "─", "│"],
    heavy: ["┏", "┓", "┗", "┛", "━", "┃"]
  };

  function Grid(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.ch = new Array(cols * rows);
    this.co = new Array(cols * rows);
    this.clear();
  }

  Grid.prototype.clear = function (ch, col) {
    if (ch !== undefined) {
      for (var j = 0, m = this.cols * this.rows; j < m; j++) {
        this.ch[j] = ch;
        this.co[j] = col === undefined ? "0" : col;
      }
      return;
    }
    for (var i = 0, n = this.cols * this.rows; i < n; i++) {
      this.ch[i] = " ";
      this.co[i] = "0";
    }
  };

  /* every write goes through here, so one bounds check covers the lot and a
     piece drawing off the edge is simply clipped rather than corrupting a
     neighbouring row */
  Grid.prototype.set = function (x, y, c, col) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) { return; }
    if (c === undefined || c === null) { return; }
    var i = y * this.cols + x;
    this.ch[i] = c;
    this.co[i] = col === undefined ? "0" : col;
  };

  Grid.prototype.text = function (x, y, s, col) {
    s = String(s === undefined || s === null ? "" : s);
    for (var i = 0; i < s.length; i++) { this.set(x + i, y, s[i], col); }
  };

  Grid.prototype.hline = function (x0, x1, y, c, col) {
    if (x1 < x0) { var t = x0; x0 = x1; x1 = t; }
    for (var x = Math.round(x0); x <= Math.round(x1); x++) { this.set(x, y, c, col); }
  };

  Grid.prototype.vline = function (x, y0, y1, c, col) {
    if (y1 < y0) { var t = y0; y0 = y1; y1 = t; }
    for (var y = Math.round(y0); y <= Math.round(y1); y++) { this.set(x, y, c, col); }
  };

  Grid.prototype.fill = function (x, y, w, h, c, col) {
    for (var r = 0; r < h; r++) {
      for (var k = 0; k < w; k++) { this.set(x + k, y + r, c, col); }
    }
  };

  /* w and h are the full outside size, matching how the pieces call it:
     box(0, 0, W, H, ...) draws the frame around the whole grid */
  Grid.prototype.box = function (x, y, w, h, style, col) {
    var b = BOX[style] || BOX.light;
    x = Math.round(x); y = Math.round(y);
    w = Math.round(w); h = Math.round(h);
    var x1 = x + w - 1, y1 = y + h - 1;
    this.hline(x + 1, x1 - 1, y, b[4], col);
    this.hline(x + 1, x1 - 1, y1, b[4], col);
    this.vline(x, y + 1, y1 - 1, b[5], col);
    this.vline(x1, y + 1, y1 - 1, b[5], col);
    this.set(x, y, b[0], col);
    this.set(x1, y, b[1], col);
    this.set(x, y1, b[2], col);
    this.set(x1, y1, b[3], col);
  };

  Grid.prototype.frame = function () {
    return { cols: this.cols, rows: this.rows, ch: this.ch, co: this.co };
  };

  return {
    Grid: Grid, palette: palette, KEYS: KEYS, keyIndex: keyIndex,
    gradient: gradient, noise2: noise2, rng: rng, clamp: clamp, TAU: TAU
  };
})();
/* "tab-bar" from ascii-magic.com, MIT licensed.
   https://www.ascii-magic.com  -  project by Kailash
   Unchanged apart from the kit import and the module exports, which
   became one global so it runs with no build step. The kit itself is
   reimplemented in js/ascii-kit.js. */
window.PIECE_TAB_BAR = (function () {
var Grid = window.ASCII_KIT.Grid, palette = window.ASCII_KIT.palette;

/* tab-bar: editor tabs switching while the active underline slides to the new tab. */

var meta = {
  slug: "tab-bar",
  name: "Tab Bar",
  category: "screens",
  note: "An editor tab bar where the active underline slides between files and the content swaps beneath.",
  tags: ["tabs", "editor", "ide", "app", "navigation"],
  cols: 80, rows: 20, fps: 30,
  palette: palette(["#e6edf3", "#8b949e", "#7ee787", "#79c0ff", "#ffa657", "#ff7b72", "#d2a8ff", "#484f58", "#30363d", "#a5d6ff", "#f2cc60"]),
};

const TABS = [
  ["index.ts", "3", "src / index.ts", [
    "§5import§0 { createServer } §5from§9 \"./server\"§0;",
    "§5import§0 { routes } §5from§9 \"./routes\"§0;",
    "",
    "§5const§0 port = §3Number§0(process.env.PORT ?? §38080§0);",
    "§5const§0 app = §6createServer§0(routes);",
    "",
    "app.§6listen§0(port, () => {",
    "  console.§6log§0(§9`listening on :${port}`§0);",
    "});",
  ]],
  ["server.go", "9", "cmd / server.go", [
    "§5package§0 main",
    "",
    "§5func§0 §6main§0() {",
    "    mux := http.§6NewServeMux§0()",
    "    mux.§6HandleFunc§0(§9\"/health\"§0, health)",
    "    log.§6Fatal§0(http.§6ListenAndServe§0(§9\":8080\"§0, mux))",
    "}",
  ]],
  ["README.md", "0", "README.md", [
    "§3# api-gateway",
    "",
    "Edge router for all public traffic.",
    "",
    "§3## Quick start",
    "",
    "§1```sh",
    "§0npm install && npm run dev",
    "§1```",
  ]],
  ["theme.css", "6", "web / theme.css", [
    "§2:root§0 {",
    "  §9--bg§0: §4#0d1117§0;",
    "  §9--ink§0: §4#e6edf3§0;",
    "  §9--accent§0: §4#79c0ff§0;",
    "}",
    "",
    "§2.card§0 {",
    "  §9border-radius§0: §48px§0;",
    "  §9padding§0: §416px 20px§0;",
    "}",
  ]],
  ["app.py", "a", "worker / app.py", [
    "§5from§0 queue §5import§0 Worker",
    "",
    "§5def§0 §6handle§0(job):",
    "    §5if§0 job.kind == §9\"email\"§0:",
    "        §5return§0 §6send_email§0(job.payload)",
    "    §5raise§0 §3ValueError§0(job.kind)",
    "",
    "Worker(§9\"jobs\"§0).§6run§0(handle)",
  ]],
];
const ORDER = [0, 2, 1, 4, 3, 1];
const STEP = 2;
const ease = (v) => { v = Math.max(0, Math.min(1, v)); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };

function seg(g, x, y, s) {
  let c = "0", i = 0;
  for (let k = 0; k < s.length; k++) {
    if (s[k] === "§") { c = s[k + 1]; k++; continue; }
    g.set(x + i++, y, s[k], c);
  }
}

function create() {
  const g = new Grid(meta.cols, meta.rows);
  const W = meta.cols, H = meta.rows;
  const xs = []; let x = 1;
  for (const [n] of TABS) { xs.push([x, n.length + 6]); x += n.length + 7; }
  return (t) => {
    g.clear();
    const n = ORDER.length, lt = t % (n * STEP);
    const i = Math.floor(lt / STEP), f = (lt % STEP);
    const from = ORDER[(i + n - 1) % n], to = ORDER[i];
    const e = ease(f / 0.45);
    const active = e > 0.5 ? to : from;
    g.box(0, 0, W, H, "round", "7");
    TABS.forEach(([name, c], k) => {
      const [tx, tw] = xs[k];
      const on = k === active;
      g.set(tx + 2, 1, "•", c);
      g.text(tx + 4, 1, name, on ? "0" : "1");
      g.set(tx + tw, 1, "│", "8");
      if (k === 1) g.set(tx + tw - 1, 1, "●", on ? "0" : "1");
      else if (on) g.set(tx + tw - 1, 1, "×", "1");
    });
    g.hline(1, W - 2, 2, "─", "8");
    const [ax, aw] = xs[from], [bx, bw] = xs[to];
    const ux = Math.round(ax + (bx - ax) * e), uw = Math.round(aw + (bw - aw) * e);
    g.hline(ux, ux + uw - 1, 2, "━", "3");
    const tab = TABS[active];
    g.text(2, 3, tab[2], "1");
    const reveal = e > 0.5 ? Math.min(1, (f - 0.22) / 0.35) : 1;
    tab[3].forEach((line, r) => {
      const y = 5 + r;
      g.text(2, y, String(r + 1).padStart(3), "7");
      if (r / tab[3].length <= reveal) seg(g, 7, y, line);
    });
    g.hline(1, W - 2, H - 3, "─", "8");
    g.text(2, H - 2, "◆ main", "6");
    g.text(11, H - 2, `${TABS.length} open · ${tab[0]}`, "1");
    g.text(W - 26, H - 2, "Ln 1, Col 1   UTF-8   LF", "1");
    return g.frame();
  };
}

return { meta: meta, create: create };
})();
/* "inbox-list" from ascii-magic.com, MIT licensed.
   https://www.ascii-magic.com  -  project by Kailash
   Unchanged apart from the kit import and the module exports, which
   became one global so it runs with no build step. The kit itself is
   reimplemented in js/ascii-kit.js. */
window.PIECE_INBOX_LIST = (function () {
var Grid = window.ASCII_KIT.Grid, palette = window.ASCII_KIT.palette;

/* inbox-list: an email inbox with unread dots where new mail slides in at the top. */

var meta = {
  slug: "inbox-list",
  name: "Inbox List",
  category: "screens",
  note: "An email inbox with unread dots, stars and previews, where new mail slides in at the top.",
  tags: ["email", "inbox", "app", "mail", "list"],
  cols: 84, rows: 24, fps: 24,
  palette: palette(["#e6edf3", "#8b949e", "#7ee787", "#79c0ff", "#ffa657", "#ff7b72", "#d2a8ff", "#484f58", "#30363d", "#f2cc60"]),
};

const MAIL = [
  ["Maya Chen", "Q4 roadmap review", "Pulled the notes together, the big open question is billing v2", "4"],
  ["Billing", "Your invoice INV-2291 is ready", "Amount due $480.00, payment scheduled for Nov 1", "1"],
  ["Omar Haddad", "Re: staging outage", "Root cause was the connection pool, fix is in review", "5"],
  ["Design Weekly", "12 tiny details that make UI feel fast", "Optimistic updates, skeletons and the art of waiting", "6"],
  ["Lena Park", "Offsite on the 24th?", "Thinking somewhere near the lake, cabins for 14 people", "2"],
  ["CI Bot", "Build #4821 passed on main", "All 312 checks passed in 6m 41s", "2"],
  ["Ana Ruiz", "Contract draft v3", "Made the edits to section 4, ready for your signature", "3"],
  ["Security", "New sign-in from Lisbon", "Chrome on macOS, if this was you no action needed", "5"],
  ["Dev Patel", "Lunch tomorrow?", "There's a new ramen place on 5th, my treat", "4"],
  ["Calendar", "Reminder: 1:1 with Maya at 3pm", "Agenda: hiring plan, launch retro, career goals", "3"],
  ["Support", "Ticket #8812 resolved", "The customer confirmed the export now works", "2"],
  ["Kai Sato", "Photos from the launch", "Uploaded 84 photos to the shared album", "6"],
];
const STEP = 2.4;
const fit = (s, w) => (s.length <= w ? s : s.slice(0, w - 2).trimEnd() + "..");
const ease = (v) => { v = Math.max(0, Math.min(1, v)); return 1 - Math.pow(1 - v, 3); };
const h = (n) => { let x = Math.imul(n ^ 0x5bd1e995, 2654435761) >>> 0; return (x ^ (x >>> 15)) / 4294967296 % 1; };

function create() {
  const g = new Grid(meta.cols, meta.rows);
  const W = meta.cols, H = meta.rows;
  return (t) => {
    g.clear();
    const k = Math.floor(t / STEP), f = (t % STEP);
    const e = ease(f / 0.5);
    g.box(0, 0, W, H, "round", "7");
    const unread = 9 + (k % 5);
    g.text(2, 1, "Inbox", "0"); g.text(8, 1, `${unread} unread`, "3");
    g.text(W - 34, 1, "[", "8"); g.text(W - 32, 1, "Search mail", "7"); g.text(W - 6, 1, "/", "7"); g.text(W - 4, 1, "]", "8");
    g.text(2, 3, "Primary", "0"); g.hline(2, 8, 4, "━", "3");
    g.text(12, 3, "Updates  3", "1"); g.text(25, 3, "Promotions", "1");
    g.hline(1, W - 2, 4, "─", "8"); g.hline(2, 8, 4, "━", "3");
    const rowsVis = Math.floor((H - 6) / 2);
    const ct = (x, y, str, c) => { for (let i = 0; i < str.length; i++) if (x + i >= 1 && x + i <= W - 2) g.set(x + i, y, str[i], c); };
    for (let j = rowsVis; j >= 0; j--) { // older rows first, the fresh row lands on top
      const n = k - j; // mail serial
      const m = MAIL[((n % MAIL.length) + MAIL.length) % MAIL.length];
      // existing rows sit one slot lower after the new one arrives
      const slot = j === 0 ? 0 : j - 1 + e;
      const y = Math.round(5 + slot * 2);
      if (y > H - 3) continue;
      const fresh = j === 0;
      const dx = fresh ? Math.round((1 - e) * W) : 0;
      if (fresh && e <= 0) continue;
      const isUnread = j < 3 || h(n) > 0.55;
      const x = 2 + dx;
      g.fill(1, y, W - 2, 2, " ");
      if (fresh && f < 1.2) ct(x - 1, y, "░".repeat(W), "8"), ct(x - 1, y + 1, "░".repeat(W), "8");
      ct(x, y, isUnread ? "●" : " ", "3");
      ct(x + 2, y, h(n * 3) > 0.7 ? "■" : "□", h(n * 3) > 0.7 ? "9" : "7");
      ct(x + 4, y, m[0], isUnread ? "0" : "1");
      ct(x + 20, y, fit(m[1], W - 36), isUnread ? "0" : "1");
      const mins = 9 * 60 + 41 + n * 3;
      const tm = `${String(Math.floor(mins / 60) % 12 || 12)}:${String(mins % 60).padStart(2, "0")} ${Math.floor(mins / 60) % 24 >= 12 ? "pm" : "am"}`;
      ct(W - 3 - tm.length + dx, y, tm, fresh ? "3" : "1");
      ct(x + 18, y, "▌", m[3]);
      ct(x + 20, y + 1, fit(m[2], W - 28), "7");
    }
    g.vline(W - 1, 1, H - 2, "│", "7"); // sliding rows tuck under the frame
    return g.frame();
  };
}

return { meta: meta, create: create };
})();
/* "file-tree" from ascii-magic.com, MIT licensed.
   https://www.ascii-magic.com  -  project by Kailash
   Unchanged apart from the kit import and the module exports, which
   became one global so it runs with no build step. The kit itself is
   reimplemented in js/ascii-kit.js. */
window.PIECE_FILE_TREE = (function () {
var Grid = window.ASCII_KIT.Grid, palette = window.ASCII_KIT.palette;

/* file-tree: a project explorer with folders expanding and collapsing under a moving cursor. */

var meta = {
  slug: "file-tree",
  name: "File Tree",
  category: "screens",
  note: "A project explorer where a cursor walks the tree, opening and closing folders as it goes.",
  tags: ["ide", "editor", "explorer", "terminal", "readme"],
  cols: 54, rows: 26, fps: 20,
  palette: palette(["#e6edf3", "#8b949e", "#7ee787", "#79c0ff", "#ffa657", "#ff7b72", "#d2a8ff", "#484f58", "#30363d", "#f2cc60"]),
};

const D = (name, kids, open = false) => ({ name, kids, open });
const F = (name, git = "") => ({ name, git });
const tree = () => D("api-gateway", [
  D(".github", [D("workflows", [F("ci.yml"), F("release.yml")])]),
  D("src", [
    D("routes", [F("auth.ts", "M"), F("billing.ts", "U"), F("users.ts")]),
    D("middleware", [F("cors.ts"), F("rateLimit.ts", "M")]),
    F("index.ts"), F("server.ts"),
  ]),
  D("tests", [F("auth.test.ts"), F("users.test.ts")]),
  F(".env.example"), F("package.json", "M"), F("tsconfig.json"), F("README.md"),
], true);

// d = down, u = up, o = toggle folder at cursor
const SCRIPT = "ddoddoddduuuoddoddduuuuuoddoddduuuuoduuu".split("");
const STEP = 0.42;

function flatten(node, depth, prefix, last, out) {
  out.push({ node, depth, prefix, last });
  if (node.kids && node.open) node.kids.forEach((k, i) => {
    const l = i === node.kids.length - 1;
    flatten(k, depth + 1, depth === 0 ? "" : prefix + (last ? "   " : "│  "), l, out);
  });
  return out;
}
const extCol = (n) => n.endsWith(".ts") ? "3" : n.endsWith(".yml") ? "6" : n.endsWith(".json") ? "9" : n.endsWith(".md") ? "0" : "1";

function create() {
  const g = new Grid(meta.cols, meta.rows);
  const PERIOD = SCRIPT.length * STEP + 1.5;
  return (t) => {
    g.clear();
    const lt = t % PERIOD;
    const root = tree();
    let cur = 0;
    const steps = Math.min(SCRIPT.length, Math.floor(lt / STEP));
    let rows = flatten(root, 0, "", true, []);
    for (let i = 0; i < steps; i++) {
      const a = SCRIPT[i];
      if (a === "d") cur = Math.min(rows.length - 1, cur + 1);
      else if (a === "u") cur = Math.max(0, cur - 1);
      else if (rows[cur].node.kids) { rows[cur].node.open = !rows[cur].node.open; rows = flatten(root, 0, "", true, []); }
    }
    const W = meta.cols, H = meta.rows;
    g.box(0, 0, W, H, "round", "7");
    g.text(2, 0, " EXPLORER ", "1");
    g.text(W - 12, 0, " ◆ main ", "6");
    g.text(2, 1, "api-gateway", "0"); g.text(W - 14, 1, "3 changes", "4");
    g.hline(1, W - 2, 2, "─", "8");
    rows.forEach((r, i) => {
      const y = 3 + i;
      if (y > H - 4) return;
      const sel = i === cur;
      if (sel) { g.fill(1, y, W - 2, 1, "░", "8"); g.set(1, y, "▌", "3"); }
      const n = r.node;
      let x = 3;
      if (r.depth > 0) { const p = r.prefix + (r.last ? "└─ " : "├─ "); for (let k = 0; k < p.length; k++) if (p[k] !== " ") g.set(x + k, y, p[k], "7"); x += p.length; }
      if (n.kids) {
        g.set(x, y, n.open ? "▼" : "▶", sel ? "0" : "1");
        g.text(x + 2, y, n.name + "/", sel ? "0" : "3");
      } else {
        g.set(x, y, "•", extCol(n.name));
        g.text(x + 2, y, n.name, sel ? "0" : n.git === "M" ? "4" : n.git === "U" ? "2" : "0");
        if (n.git) g.set(W - 3, y, n.git, n.git === "M" ? "4" : "2");
      }
    });
    const node = rows[cur].node;
    g.hline(1, W - 2, H - 3, "─", "8");
    g.text(2, H - 2, node.kids ? (node.open ? "▼ " : "▶ ") + node.name + "/" : "• " + node.name, "0");
    g.text(W - 20, H - 2, node.kids ? `${node.kids.length} items` : "TypeScript", "1");
    g.text(W - 9, H - 2, `${cur + 1}/${rows.length}`, "1");
    return g.frame();
  };
}

return { meta: meta, create: create };
})();
/* "code-editor" from ascii-magic.com, MIT licensed.
   https://www.ascii-magic.com  -  project by Kailash
   Unchanged apart from the kit import and the module exports, which
   became one global so it runs with no build step. The kit itself is
   reimplemented in js/ascii-kit.js. The remaining "export" lines are
   inside SRC: they are the TypeScript this piece types out on screen. */
window.PIECE_CODE_EDITOR = (function () {
var Grid = window.ASCII_KIT.Grid, palette = window.ASCII_KIT.palette;

/* code-editor: an editor window where TypeScript is typed line by line with syntax colours. */

var meta = {
  slug: "code-editor",
  name: "Code Editor",
  category: "screens",
  note: "An editor window with line numbers where a small rate limiter is typed out in syntax colours.",
  tags: ["code", "editor", "ide", "developer", "hero", "typing"],
  cols: 86, rows: 30, fps: 30,
  palette: palette(["#e6edf3", "#8b949e", "#7ee787", "#79c0ff", "#ffa657", "#ff7b72", "#d2a8ff", "#484f58", "#30363d", "#a5d6ff", "#161b22"]),
};

const SRC = `import { Store } from "./store";

export interface Limit {
  windowMs: number;
  max: number;
}

// Sliding window rate limiter, one key per client.
export async function allow(
  store: Store,
  key: string,
  limit: Limit,
): Promise<boolean> {
  const now = Date.now();
  const start = now - limit.windowMs;
  await store.trim(key, start);
  const count = await store.count(key);
  if (count >= limit.max) {
    return false;
  }
  await store.push(key, now);
  return true;
}`;
const KW = new Set(["import", "from", "export", "interface", "async", "function", "const", "await", "if", "return", "true", "false"]);
const TY = new Set(["Store", "Limit", "Promise", "boolean", "number", "string", "Date"]);

function colour(line) {
  const out = new Array(line.length).fill("0");
  const ci = line.indexOf("//");
  if (ci >= 0) for (let i = ci; i < line.length; i++) out[i] = "1";
  const end = ci >= 0 ? ci : line.length;
  let i = 0;
  while (i < end) {
    const c = line[i];
    if (c === '"') { let j = i + 1; while (j < end && line[j] !== '"') j++; for (let k = i; k <= j; k++) out[k] = "9"; i = j + 1; continue; }
    if (/[A-Za-z_]/.test(c)) {
      let j = i; while (j < end && /[A-Za-z0-9_]/.test(line[j])) j++;
      const w = line.slice(i, j);
      const col = KW.has(w) ? (w === "true" || w === "false" ? "3" : "5") : TY.has(w) ? "4" : line[j] === "(" ? "6" : line[i - 1] === "." ? "3" : "0";
      for (let k = i; k < j; k++) out[k] = col;
      i = j; continue;
    }
    if (/[0-9]/.test(c)) { out[i] = "3"; i++; continue; }
    if (/[{}()<>;:,.=\-]/.test(c)) out[i] = c === "=" || c === ">" || c === "-" ? "5" : "1";
    i++;
  }
  return out;
}

function create() {
  const g = new Grid(meta.cols, meta.rows);
  const W = meta.cols, H = meta.rows;
  const lines = SRC.split("\n");
  const cols = lines.map(colour);
  // keystroke times: indentation appears instantly, small pause at line ends
  const keys = []; let tt = 0.3;
  lines.forEach((l, li) => {
    const ind = l.length - l.trimStart().length;
    for (let i = 0; i < l.length; i++) { if (i >= ind) tt += /[ (.]/.test(l[i]) ? 0.03 : 0.016 + ((i * 7 + li * 13) % 5) * 0.004; keys.push([li, i, tt]); }
    tt += l.length ? 0.16 : 0.06;
    keys.push([li + 1, -1, tt]);
  });
  const PERIOD = tt + 2.5;
  const TOP = 4, VIS = H - 7;
  return (t) => {
    g.clear();
    const lt = t % PERIOD;
    let cl = 0, cc = 0, n = 0;
    while (n < keys.length && keys[n][2] <= lt) n++;
    if (n) { const k = keys[n - 1]; cl = k[0]; cc = k[1] + 1; if (k[1] < 0) cc = lines[cl] ? lines[cl].length - lines[cl].trimStart().length : 0; }
    else { cl = 0; cc = 0; }
    g.box(0, 0, W, H, "round", "7");
    g.text(2, 0, "●", "5"); g.text(4, 0, "●", "4"); g.text(6, 0, "●", "2");
    g.text(W / 2 - 12, 0, " rate-limit.ts · api-gateway ", "1");
    g.text(2, 1, "• rate-limit.ts", "0"); g.set(18, 1, "●", "0"); g.text(21, 1, "• store.ts", "1"); g.text(33, 1, "• index.ts", "1");
    g.hline(1, W - 2, 2, "─", "8"); g.hline(2, 17, 2, "━", "3");
    g.text(2, 3, "src / middleware / rate-limit.ts", "7");
    const scroll = Math.max(0, cl - VIS + 2);
    for (let r = 0; r < VIS; r++) {
      const li = r + scroll, y = TOP + r;
      if (li >= lines.length || li > cl) break;
      g.text(2, y, String(li + 1).padStart(3), li === cl ? "0" : "7");
      const L = lines[li];
      const len = li < cl ? L.length : Math.min(L.length, cc);
      for (let i = 0; i < len; i++) g.set(7 + i, y, L[i], cols[li][i]);
      // minimap
      const m = Math.min(12, Math.ceil(L.trim().length / 4)), ind = Math.floor((L.length - L.trimStart().length) / 2);
      for (let k = 0; k < m; k++) g.set(W - 15 + ind + k, y, "▪", li === cl ? "1" : "8");
    }
    g.vline(W - 17, 3, H - 4, "│", "8");
    const cy = TOP + cl - scroll;
    if (cl < lines.length && Math.floor(lt * 2.5) % 2 === 0) g.set(7 + cc, cy, "▌", "3");
    g.hline(1, W - 2, H - 3, "─", "8");
    g.text(2, H - 2, "◆ main", "6"); g.text(10, H - 2, "✓ 0 problems", "2");
    g.text(W - 46, H - 2, `Ln ${Math.min(cl, lines.length - 1) + 1}, Col ${cc + 1}`.padEnd(14) + "Spaces: 2   UTF-8   TypeScript", "1");
    return g.frame();
  };
}

return { meta: meta, create: create };
})();
/* Paints ascii-magic pieces as a background layer running the length of
   the page.

   The layout is worked out here rather than written down in CSS, because
   how many tiles it takes to cover a page depends on how tall that page
   turns out to be, and that is not known until it has been laid out. Tiles
   are spaced down the field on a regular rhythm and alternate between a
   left and a right band, with the piece, the exact offset, the width and
   the opacity all jittered: regular enough not to read as litter, varied
   enough not to read as wallpaper.

   These are decoration, so the whole thing is built around costing little:

   - each tile is watched on its own, and a tile that is not on screen is
     not painted at all, so a long page costs no more per frame than a
     short one;
   - one timer drives every visible tile, at a fraction of the pieces' own
     frame rates;
   - the layer re-lays itself out when the page changes height, debounced,
     and only when the change is big enough to call for another tile;
   - reduced motion gets one still frame and no timer.

   Markup: <div class="bgfield" data-pieces="a,b,c"></div> */
window.initAsciiBackground = function () {
  "use strict";

  var FPS = 3;            /* the layer's own rate, well under the pieces' own */

  /* Placement is seeded, not random. Expanding a "see more" changes the
     page's height, which relayouts the field - and with Math.random the
     whole scatter was redealt each time. Tile i now draws from its own
     stream, so it gets the same piece, offset and opacity on every
     layout, and a taller page only adds tiles after the last one. */
  function seeded(n) {
    var a = (n * 1831565813 + 0x6D2B79F5) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var CELL = 7;           /* px per character before CSS scales the tile */
  var SPACING = 210;      /* roughly one tile per this many px of page */
  var MAX = 18;

  var fields = document.querySelectorAll(".bgfield");
  if (!fields.length || !window.ASCII_KIT) { return; }

  var tiles = [];
  var io = null;
  var visible = 0;

  function pieceFor(slug) {
    return window["PIECE_" + String(slug).trim().toUpperCase().replace(/-/g, "_")];
  }

  function build(field) {
    var names = (field.getAttribute("data-pieces") || "").split(",")
      .map(function (n) { return n.trim(); })
      .filter(function (n) { return n && pieceFor(n); });
    if (!names.length) { return; }

    var want = Math.max(2, Math.min(MAX, Math.round(field.offsetHeight / SPACING)));

    /* a bag, reshuffled when it empties, so no piece repeats until every
       one of them has had a turn */
    var bag = [], bagRound = 0;
    function nextName() {
      if (!bag.length) {
        bag = names.slice();
        var br = seeded(bagRound++);
        for (var i = bag.length - 1; i > 0; i--) {
          var j = Math.floor(br() * (i + 1));
          var t = bag[i]; bag[i] = bag[j]; bag[j] = t;
        }
      }
      return bag.pop();
    }

    for (var i = 0; i < want; i++) {
      var piece = pieceFor(nextName());
      var meta = piece.meta;

      var cv = document.createElement("canvas");
      cv.className = "bgtile";
      cv.setAttribute("aria-hidden", "true");
      cv.width = meta.cols * CELL;
      cv.height = meta.rows * CELL;

      /* The rhythm: one band per tile down the field, sides alternating,
         every value nudged off the grid by a little. In pixels from the
         top, not a percentage of the field - a percentage moves every
         tile when the page grows, which is the other half of why a
         "see more" redealt the whole scatter. */
      var r = seeded(i);
      var top = (i + 0.5) * SPACING + (r() - 0.5) * SPACING * 0.5;
      var left = i % 2 ? 44 + r() * 18 : 1 + r() * 16;
      cv.style.top = top.toFixed(1) + "px";
      cv.style.left = left.toFixed(2) + "%";
      cv.style.width = (34 + r() * 14).toFixed(1) + "%";
      cv.style.opacity = (0.62 + r() * 0.3).toFixed(3);
      /* Tiles that fall behind a block of rows get softened: glyph-shaped
         noise behind glyph-shaped text is the one place the field stops
         being texture and starts competing to be read. */
      var soft = document.getElementById("background");
      if (soft) {
        var sb = soft.getBoundingClientRect();
        var fb = field.getBoundingClientRect();
        var y0 = sb.top - fb.top, y1 = y0 + sb.height;
        if (top + cv.height / 2 > y0 && top - cv.height / 2 < y1) {
          cv.className = "bgtile soft";
        }
      }
      field.appendChild(cv);

      var ctx = cv.getContext("2d", { alpha: true });
      ctx.font = CELL + "px " + (getComputedStyle(document.documentElement)
        .getPropertyValue("--term") || "monospace");
      ctx.textBaseline = "middle";
      ctx.textAlign = "center";

      tiles.push({
        frame: piece.create(),
        meta: meta,
        ctx: ctx,
        cv: cv,
        on: false,
        offset: Math.random() * 20
      });
    }
  }

  /* The pieces ship with their own palettes - terminal greens, editor
     blues. None of that belongs on a page this light, and the point of
     the layer is to be felt rather than read, so the palette is thrown
     away and every cell is painted in one grey a few steps off the
     background. What varies is which glyphs are lit, not their colour. */
  var ASH = "#26262d";

  function paint(tile, t) {
    var m = tile.meta, ctx = tile.ctx, fr = tile.frame(t);
    ctx.clearRect(0, 0, tile.cv.width, tile.cv.height);
    ctx.fillStyle = ASH;
    for (var r = 0; r < m.rows; r++) {
      var y = r * CELL + CELL / 2;
      for (var x = 0; x < m.cols; x++) {
        var i = r * m.cols + x;
        var ch = fr.ch[i];
        if (!ch || ch === " ") { continue; }
        ctx.fillText(ch, x * CELL + CELL / 2, y);
      }
    }
  }

  var running = false, t0 = 0, raf = 0, step = -1;

  function loop(now) {
    if (!running) { return; }
    raf = window.requestAnimationFrame(loop);
    if (!t0) { t0 = now; }
    var s = Math.floor(((now - t0) / 1000) * FPS);
    if (s === step) { return; }
    step = s;
    for (var i = 0; i < tiles.length; i++) {
      if (tiles[i].on) { paint(tiles[i], s / FPS + tiles[i].offset); }
    }
  }
  function start() {
    if (running) { return; }
    running = true; t0 = 0;
    raf = window.requestAnimationFrame(loop);
  }
  function stop() {
    running = false;
    if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
  }

  function watch() {
    if (!window.IntersectionObserver) {
      tiles.forEach(function (t) { t.on = true; });
      visible = tiles.length;
      start();
      return;
    }
    io = new window.IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var tile = null;
        for (var i = 0; i < tiles.length; i++) {
          if (tiles[i].cv === e.target) { tile = tiles[i]; break; }
        }
        if (!tile || tile.on === e.isIntersecting) { return; }
        tile.on = e.isIntersecting;
        visible += e.isIntersecting ? 1 : -1;
        /* a tile coming into view gets a frame at once rather than waiting
           for the next tick, so nothing scrolls into an empty rectangle */
        if (e.isIntersecting) { paint(tile, tile.offset); }
      });
      if (visible > 0) { start(); } else { stop(); }
    }, { rootMargin: "200px 0px" });
    tiles.forEach(function (t) { io.observe(t.cv); });
  }

  function layout() {
    if (io) { io.disconnect(); io = null; }
    stop();
    visible = 0;
    tiles.forEach(function (t) { t.cv.remove(); });
    tiles = [];
    Array.prototype.forEach.call(fields, build);
    tiles.forEach(function (t) { paint(t, t.offset); });

    if (window.reducedMotion && window.reducedMotion()) { return; }
    watch();
  }

  function wanted() {
    var n = 0;
    Array.prototype.forEach.call(fields, function (f) {
      n += Math.max(2, Math.min(MAX, Math.round(f.offsetHeight / SPACING)));
    });
    return n;
  }

  layout();
  var lastWant = wanted();

  /* The page grows when a see-more opens and shrinks when it closes, and a
     taller page wants more tiles. Relaid out only when the count would
     actually change, so a few pixels of reflow does not reshuffle the whole
     layer under the reader. */
  var queued = false;
  function maybeRelayout() {
    if (queued) { return; }
    queued = true;
    window.setTimeout(function () {
      queued = false;
      var w = wanted();
      if (w !== lastWant) { lastWant = w; layout(); }
    }, 260);
  }
  /* The layer stops while the page is moving. Its repaints are cheap but
     not free, and a scroll is the one time a frame has somewhere else to
     be - the drawing, the progress rule, the page itself. It picks up
     again a moment after the scrolling stops, which is when there is
     anyone looking at it. */
  var scrollIdle = 0;
  window.addEventListener("scroll", function () {
    if (running) { stop(); }
    clearTimeout(scrollIdle);
    scrollIdle = setTimeout(function () { if (visible > 0) { start(); } }, 220);
  }, { passive: true });

  window.addEventListener("resize", maybeRelayout, { passive: true });
  if (window.ResizeObserver) {
    var ro = new window.ResizeObserver(maybeRelayout);
    Array.prototype.forEach.call(fields, function (f) { ro.observe(f); });
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { stop(); } else if (visible > 0) { start(); }
  });
};
window.reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
window.initAsciiBackground();
