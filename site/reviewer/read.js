// Reads a portfolio page the visitor asked for: cleans its HTML so nothing in it can run, shows it at 1920 px wide in a frame that cannot
// run scripts, and measures where things are. Browser only; portfolio.js does the judging.

import { SCREEN } from "./attention.js";

const CSP = "default-src 'none'; img-src * data: blob:; style-src * 'unsafe-inline'; font-src * data:; media-src *; script-src 'none'; frame-src 'none'; connect-src 'none'; form-action 'none'";

/** Words a visitor could read in the HTML as sent: not scripts, styles or templates. */
function wordsIn(doc) {
  const body = doc.body?.cloneNode(true);
  if (!body) return 0;
  body.querySelectorAll("script, style, noscript, template").forEach((el) => el.remove());
  return body.textContent.replace(/\s+/g, " ").trim().split(" ").filter(Boolean).length;
}

/** The page's HTML with nothing in it that can run, loads another page, or send anything, and what was read off it before cleaning. */
export function clean(html, url) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const meta = (name) => doc.querySelector(`meta[name="${name}" i]`)?.getAttribute("content") ?? "";
  const facts = {
    title: doc.title ?? "", lang: doc.documentElement.getAttribute("lang") ?? "", viewport: meta("viewport"), description: meta("description"),
    robots: [meta("robots"), meta("googlebot")].join(" "), scripts: doc.querySelectorAll("script").length,
    words: wordsIn(doc),
  };
  doc.querySelectorAll("script, noscript, iframe, frame, object, embed, applet, base, meta[http-equiv], link[rel~=preload i], link[rel~=modulepreload i], link[rel~=prefetch i], link[rel~=prerender i], form").forEach((el) => el.remove());
  for (const el of doc.querySelectorAll("*")) for (const a of [...el.attributes]) {
    if (/^on/i.test(a.name) || a.name === "srcdoc" || a.name === "formaction" || (/^(?:href|src|xlink:href|action)$/i.test(a.name) && /^\s*(?:javascript|data:text\/html|vbscript):/i.test(a.value))) el.removeAttribute(a.name);
  }
  const head = doc.head ?? doc.documentElement.insertBefore(doc.createElement("head"), doc.body);
  const base = doc.createElement("base"); base.href = url;
  const csp = doc.createElement("meta"); csp.httpEquiv = "Content-Security-Policy"; csp.content = CSP;
  head.prepend(base, csp);
  return { html: `<!doctype html>${doc.documentElement.outerHTML}`, facts };
}

const rectOf = (el, win) => { const r = el.getBoundingClientRect(); return [r.left + win.scrollX, r.top + win.scrollY, r.right + win.scrollX, r.bottom + win.scrollY].map(Math.round); };
const visible = (el, win) => { const s = win.getComputedStyle(el), r = el.getBoundingClientRect(); return s.visibility !== "hidden" && s.display !== "none" && r.width > 1 && r.height > 1; };

/** Puts the cleaned page in the frame and measures it once it has loaded. Resolves with what portfolio.js reads. */
export function show(frame, cleaned) {
  return new Promise((resolve) => {
    frame.setAttribute("sandbox", "allow-same-origin");     // no scripts, no forms, no navigation
    frame.style.width = `${SCREEN.width}px`; frame.style.height = `${SCREEN.height}px`;
    frame.onload = async () => {
      const doc = frame.contentDocument, win = frame.contentWindow;
      await Promise.race([Promise.all([doc.fonts?.ready, ...[...doc.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; }))]), new Promise((r) => setTimeout(r, 4000))]);
      const height = Math.max(SCREEN.height, doc.documentElement.scrollHeight, doc.body?.scrollHeight ?? 0);
      // The frame stays one screen tall while it is measured: a section sized "100vh" must come out one screen tall, as it does in a browser window, and not as tall as the
      // whole page (which is what it grows to if the frame is first stretched to the page's height, and moves everything below it down).
      await new Promise((r) => requestAnimationFrame(r));
      const text = (el) => (el.textContent || el.getAttribute("aria-label") || el.getAttribute("title") || el.querySelector("img[alt]")?.getAttribute("alt") || "").replace(/\s+/g, " ").trim();
      resolve({
        ...cleaned.facts, height, text: (doc.body?.innerText ?? doc.body?.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60000),
        headings: [...doc.querySelectorAll("h1, h2, h3, h4")].filter((el) => visible(el, win) && text(el)).map((el) => ({ level: +el.tagName[1], text: text(el), rect: rectOf(el, win) })),
        links: [...doc.querySelectorAll("a[href]")].filter((el) => visible(el, win)).map((el) => ({ text: text(el), href: el.href, rect: rectOf(el, win) })),
        // the places the page's own menu jumps to (href="#projects"): where each section starts, so a section whose heading is hidden or styled away is still found
        sections: [...new Map([...doc.querySelectorAll("a[href^='#']")].map((a) => [decodeURIComponent(a.getAttribute("href").slice(1)), a]).filter(([id]) => id)).entries()]
          .flatMap(([id, a]) => { const el = doc.getElementById(id); return el ? [{ id, label: text(a), rect: rectOf(el, win) }] : []; }),
        images: [...doc.querySelectorAll("img")].filter((el) => visible(el, win)).map((el) => ({ alt: el.getAttribute("alt"), rect: rectOf(el, win) })),
      });
    };
    frame.srcdoc = cleaned.html;
  });
}
