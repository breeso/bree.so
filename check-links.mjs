// Fails if any internal link in dist/ points at a missing page or anchor.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";

const dist = join(import.meta.dirname, "dist");
const files = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".html")) files.push(p);
  }
})(dist);

const ids = new Map(files.map((f) => [f, new Set([...readFileSync(f, "utf8").matchAll(/ id="([^"]+)"/g)].map((m) => m[1]))]));
const problems = [];
for (const f of files) {
  const from = "/" + relative(dist, f).replace(/\\/g, "/").replace(/index\.html$/, "");
  for (const [, href] of readFileSync(f, "utf8").matchAll(/ href="([^"]+)"/g)) {
    if (/^(https?:|mailto:)/.test(href) && !href.startsWith("https://bree.so")) continue;
    const url = new URL(href.replace(/&amp;/g, "&"), "https://bree.so" + from);
    let target = join(dist, decodeURIComponent(url.pathname));
    if (url.pathname.endsWith("/")) target = join(target, "index.html");
    if (!existsSync(target)) { problems.push(`${from}: ${href} (no such page)`); continue; }
    const hash = decodeURIComponent(url.hash.slice(1));
    if (hash && target.endsWith(".html") && !ids.get(target)?.has(hash)) problems.push(`${from}: ${href} (no such anchor)`);
  }
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`${files.length} pages, every internal link resolves`);
