// Builds bree.so into dist/: the landing page, and the docs rendered from the
// markdown in breeso/bree and breeso/bree-go.
//
// The sources are read from BREE_SRC and BREE_GO_SRC when set, otherwise from
// ../bree and ../bree-go when they exist, otherwise cloned from GitHub.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Marked } from "marked";
import { createHighlighter } from "shiki";

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, "dist");
const SITE = "https://bree.so";

// ---------------------------------------------------------------- sources

function source(envName, sibling, repo) {
  if (process.env[envName]) return resolve(process.env[envName]);
  const local = resolve(root, "..", sibling);
  if (existsSync(join(local, "docs"))) return local;
  const dir = join(root, ".sources", sibling);
  if (!existsSync(dir)) {
    execFileSync("git", ["clone", "--depth", "1", `https://github.com/${repo}`, dir], { stdio: "inherit" });
  }
  return dir;
}

const repos = {
  bree: { dir: source("BREE_SRC", "bree", "breeso/bree"), name: "breeso/bree", prefix: "/docs/" },
  go: { dir: source("BREE_GO_SRC", "bree-go", "breeso/bree-go"), name: "breeso/bree-go", prefix: "/docs/go/" },
};

// ---------------------------------------------------------------- the docs

// The order here is the order of the sidebar.
const groups = [
  { title: "Start", pages: [["bree", "getting-started"], ["bree", "editors"], ["bree", "cli"]] },
  { title: "Writing rules", pages: [["bree", "rules"], ["bree", "testing"], ["bree", "guarantees"]] },
  { title: "Running rules", pages: [["bree", "runtime"], ["bree", "reloading"], ["bree", "shipping-rule-changes"]] },
  { title: "From Rust", pages: [["bree", "rust"], ["bree", "laravel-rust"]] },
  { title: "From Go", pages: [["go", "getting-started"], ["go", "laravel-go"], ["go", "reference"]] },
  { title: "From other languages", pages: [["bree", "http-api"]] },
];

const pages = groups.flatMap((g) =>
  g.pages.map(([repo, slug]) => {
    const file = join(repos[repo].dir, "docs", `${slug}.md`);
    const markdown = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    const title = markdown.match(/^# (.+)$/m)[1];
    return { repo, slug, group: g.title, title, markdown, url: `${repos[repo].prefix}${slug}/` };
  }),
);

// Every doc page must be in the sidebar, so a new page is not silently left out.
for (const repo of Object.keys(repos)) {
  const listed = new Set(pages.filter((p) => p.repo === repo).map((p) => p.slug));
  const files = execFileSync("git", ["-C", repos[repo].dir, "ls-files", "docs/*.md"], { encoding: "utf8" })
    .split("\n").filter(Boolean).map((f) => posix.basename(f, ".md"));
  const missing = files.filter((f) => !listed.has(f));
  if (missing.length) throw new Error(`${repos[repo].name} docs not in the sidebar: ${missing.join(", ")}`);
}

// ---------------------------------------------------------------- code

const theme = JSON.parse(readFileSync(join(root, "src/theme.json"), "utf8"));
// The docs use the dark theme in theme.json; the landing page uses github-light.
const LIGHT = "github-light";
const highlighter = await createHighlighter({
  themes: [theme, LIGHT],
  langs: ["luau", "rust", "go", "toml", "bash", "shellsession", "json", "text", "c"],
});
const LANGS = { lua: "luau", luau: "luau", rust: "rust", rs: "rust", go: "go", toml: "toml", bash: "bash", sh: "bash", shell: "bash", console: "shellsession", json: "json", c: "c" };

function escape(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function highlight(code, lang, themeName = theme.name) {
  const language = LANGS[(lang || "").toLowerCase()] || "text";
  const html = highlighter.codeToHtml(code.replace(/\r\n/g, "\n").replace(/\n$/, ""), { lang: language, theme: themeName });
  return html.replace("<pre ", `<pre data-lang="${escape(lang || "text")}" `);
}

// ---------------------------------------------------------------- links

// GitHub's heading anchors, so links like rust.md#loading-rules keep working.
function slugify(text) {
  return text.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s/g, "-");
}

const docUrl = (repo, slug, hash = "") => {
  const page = pages.find((p) => p.repo === repo && p.slug === slug);
  if (!page) throw new Error(`link to a page the site does not have: ${repo} ${slug}`);
  return page.url + hash;
};

function rewriteLink(href, page) {
  let m;
  if ((m = href.match(/^https:\/\/github\.com\/breeso\/bree\/blob\/main\/docs\/([\w-]+)\.md(#.*)?$/))) return docUrl("bree", m[1], m[2]);
  if ((m = href.match(/^https:\/\/github\.com\/breeso\/bree-go\/blob\/main\/docs\/([\w-]+)\.md(#.*)?$/))) return docUrl("go", m[1], m[2]);
  if (/^(https?:|mailto:|#)/.test(href)) return href;
  // A relative link: to another doc page, or to a file in the repository.
  const [path, hash = ""] = href.split("#");
  const target = posix.normalize(posix.join("docs", path));
  if ((m = target.match(/^docs\/([\w-]+)\.md$/))) return docUrl(page.repo, m[1], hash ? `#${hash}` : "");
  const kind = posix.extname(target) ? "blob" : "tree";
  return `https://github.com/${repos[page.repo].name}/${kind}/main/${target.replace(/\/$/, "")}${hash ? `#${hash}` : ""}`;
}

function render(page) {
  const headings = [];
  const marked = new Marked({
    gfm: true,
    renderer: {
      code({ text, lang }) {
        return highlight(text, lang);
      },
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const id = slugify(inner);
        if (depth === 2) headings.push({ id, text: inner.replace(/<[^>]+>/g, "") });
        if (depth === 1) return `<h1>${inner}</h1>\n`;
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}">${inner}</a></h${depth}>\n`;
      },
      link({ href, title, tokens }) {
        const url = rewriteLink(href, page);
        const external = /^https?:/.test(url) && !url.startsWith(SITE);
        return `<a href="${escape(url)}"${title ? ` title="${escape(title)}"` : ""}${external ? ' rel="noopener"' : ""}>${this.parser.parseInline(tokens)}</a>`;
      },
    },
  });
  // Wrap tables so a wide one scrolls on a small screen instead of the page.
  const html = marked.parse(page.markdown)
    .replace(/<table>/g, '<div class="table"><table>')
    .replace(/<\/table>/g, "</table></div>");
  return { html, headings };
}

// ---------------------------------------------------------------- templates

const layout = readFileSync(join(root, "src/layout.html"), "utf8");

function fill(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`template value missing: ${key}`);
    return values[key];
  });
}

const headerTemplate = readFileSync(join(root, "src/header.html"), "utf8").replace(/^<!--.*-->\n/, "");

// The header links to the landing page's sections; off the home page they need the path.
const header = (home) => fill(headerTemplate, { home: home ? "" : "/", brandHref: home ? "#signal-hero" : "/" });

// Every page but the landing page: the header sits above the content as a white bar.
function inner(values) {
  return fill(layout, { header: header(false), brandHref: "/", themeColor: "#ffffff", preloadFont: "/fonts/bricolage.woff2", ...values });
}

function sidebar(current) {
  return groups.map((g) => {
    const items = pages.filter((p) => p.group === g.title).map((p) =>
      `<li><a href="${p.url}"${p === current ? ' aria-current="page"' : ""}>${p.title}</a></li>`).join("");
    return `<li><span class="group">${g.title}</span><ul>${items}</ul></li>`;
  }).join("");
}

function writePage(url, html) {
  const file = join(dist, url, "index.html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

// ---------------------------------------------------------------- build

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const docTemplate = readFileSync(join(root, "src/doc.html"), "utf8");
pages.forEach((page, i) => {
  const { html, headings } = render(page);
  const prev = pages[i - 1];
  const next = pages[i + 1];
  const toc = headings.length > 1
    ? `<nav class="toc" aria-label="On this page"><p>On this page</p><ul>${headings.map((h) => `<li><a href="#${h.id}">${h.text}</a></li>`).join("")}</ul></nav>`
    : "";
  const body = fill(docTemplate, {
    sidebar: sidebar(page),
    content: html,
    toc,
    edit: `https://github.com/${repos[page.repo].name}/edit/main/docs/${page.slug}.md`,
    prev: prev ? `<a class="prev" href="${prev.url}"><span>Previous</span>${prev.title}</a>` : "<span></span>",
    next: next ? `<a class="next" href="${next.url}"><span>Next</span>${next.title}</a>` : "",
  });
  const description = page.markdown.split("\n\n").find((p) => p && !p.startsWith("#") && !p.startsWith("```") && !p.startsWith("|") && !p.startsWith("<"))
    ?.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[`*]/g, "").replace(/\s+/g, " ").slice(0, 200) ?? "";
  writePage(page.url, inner({
    title: `${page.title} · Bree`,
    description: escape(description),
    url: SITE + page.url,
    bodyClass: "docs",
    body,
  }));
});

// /docs/: every page, by group.
writePage("/docs/", inner({
  title: "Documentation · Bree",
  description: "Bree's documentation: writing rules in Luau, testing them, and calling them from Rust, Go, Laravel Rust and Laravel Go.",
  url: `${SITE}/docs/`,
  bodyClass: "docs",
  body: fill(readFileSync(join(root, "src/docs-index.html"), "utf8"), {
    sidebar: sidebar(null),
    groups: groups.map((g) => `<section><h2>${g.title}</h2><ul>${pages.filter((p) => p.group === g.title)
      .map((p) => `<li><a href="${p.url}">${p.title}</a></li>`).join("")}</ul></section>`).join(""),
  }),
}));

// The landing page. Its rule and tests are the ones `bree init` writes.
const cli = readFileSync(join(repos.bree.dir, "crates/bree-cli/src/main.rs"), "utf8").replace(/\r\n/g, "\n");
const constant = (name) => {
  const m = cli.match(new RegExp(`const ${name}: &str = r#"([\\s\\S]*?)"#;`));
  if (!m) throw new Error(`bree-cli has no ${name}`);
  return m[1];
};
const rule = constant("EXAMPLE_RULE");
const test = constant("EXAMPLE_TEST");
// The diff demo and the receipt are written for this rule: free shipping from 5000 cents in
// the US, decided with >=. Fail the build if `bree init` writes something else.
const ruleLines = rule.replace(/\n$/, "").split("\n");
const thresholdIndex = ruleLines.findIndex((l) => l.startsWith("local THRESHOLD_CENTS"));
const returnIndex = ruleLines.findIndex((l) => l.includes(" >= THRESHOLD_CENTS"));
if (thresholdIndex < 0 || returnIndex < 0 || !ruleLines[thresholdIndex].includes("US = 5000")) {
  throw new Error("the example rule changed: update the $50 test on the landing page");
}
const [returnBefore, returnAfter] = ruleLines[returnIndex].trim().split(">=");

// The first test checks the $50 threshold; changing >= to > fails it and only it.
const testLines = test.split("\n");
const testCount = testLines.filter((l) => /^test\(/.test(l)).length;
const failLine = testLines.findIndex((l) => l.includes("order_total_cents = 5000")) + 1;
const failName = test.match(/^test\("([^"]+)"/m)?.[1];
if (!failLine || !failName?.includes("$50") || testCount < 2) {
  throw new Error("the example tests changed: update the $50 test on the landing page");
}

const landing = fill(readFileSync(join(root, "src/index.html"), "utf8"), {
  header: header(true),
  rule: highlight(rule, "lua", LIGHT),
  test: highlight(test, "lua", LIGHT),
  rust: highlight(readFileSync(join(root, "src/snippets/main.rs"), "utf8"), "rust", LIGHT),
  go: highlight(readFileSync(join(root, "src/snippets/main.go"), "utf8"), "go", LIGHT),
  run: highlight(readFileSync(join(root, "src/snippets/run.console"), "utf8"), "console", LIGHT),
  tryit: highlight(readFileSync(join(root, "src/snippets/try.sh"), "utf8"), "bash", LIGHT),
  goinstall: highlight(readFileSync(join(root, "src/snippets/go.sh"), "utf8"), "bash", LIGHT),
  rustinstall: highlight(readFileSync(join(root, "src/snippets/Cargo.toml"), "utf8"), "toml", LIGHT),
  thresholdNo: String(thresholdIndex + 1),
  thresholdLine: escape(ruleLines[thresholdIndex]),
  returnNo: String(returnIndex + 1),
  returnBefore: escape(returnBefore),
  returnAfter: escape(returnAfter),
  testCount: String(testCount),
  passedWhenBroken: String(testCount - 1),
  failLine: String(failLine),
  failName: escape(failName),
});
writeFileSync(join(dist, "index.html"), fill(layout, {
  title: "Bree · Business rules for Rust and Go",
  description: "Write business rules in Luau, with their types and tests beside them. Catch failing tests during cargo build or go generate, then evaluate rules inside your application.",
  url: `${SITE}/`,
  bodyClass: "home",
  header: "",
  brandHref: "#signal-hero",
  themeColor: "#060c21",
  preloadFont: "/fonts/geist-pixel.woff2",
  body: landing,
}));

writeFileSync(join(dist, "404.html"), inner({
  title: "Not found · Bree",
  description: "",
  url: `${SITE}/404.html`,
  bodyClass: "missing",
  body: `<main id="main" class="missing"><h1>There is no page here</h1><p>The address may be from an older version of the docs. <a href="/docs/">All documentation</a> lists every page.</p></main>`,
}));

// Assets.
cpSync(join(root, "src/style.css"), join(dist, "style.css"));
cpSync(join(root, "src/site.js"), join(dist, "site.js"));
cpSync(join(root, "src/favicon.svg"), join(dist, "favicon.svg"));
cpSync(join(root, "src/images"), join(dist, "images"), { recursive: true });
mkdirSync(join(dist, "fonts"), { recursive: true });
cpSync(join(root, "node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2"), join(dist, "fonts/bricolage.woff2"));
for (const w of [400, 700]) {
  cpSync(join(root, `node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`), join(dist, `fonts/jetbrains-mono-${w}.woff2`));
}
// Geist Pixel Square, from the geist 1.9.2 npm package. It is committed because that package
// needs Next.js, and the Fontsource Geist Pixel is a different style. Its licence (the SIL Open
// Font License) travels with it.
cpSync(join(root, "src/fonts/geist-pixel-square.woff2"), join(dist, "fonts/geist-pixel.woff2"));
cpSync(join(root, "src/fonts/geist-pixel-OFL.txt"), join(dist, "fonts/geist-pixel-OFL.txt"));
writeFileSync(join(dist, "CNAME"), "bree.so\n");
writeFileSync(join(dist, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
writeFileSync(join(dist, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
  ["/", "/docs/", ...pages.map((p) => p.url)].map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join("\n")}\n</urlset>\n`);

console.log(`built ${pages.length} doc pages from ${repos.bree.dir} and ${repos.go.dir}`);
