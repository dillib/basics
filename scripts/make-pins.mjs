/**
 * Make the share pictures for every worksheet from the real printed sheet:
 *   client/public/pins/<slug>.jpg      1000x1500, for Pinterest
 *   client/public/pins/og/<slug>.jpg   1200x630, for links shared anywhere else
 *
 * Run after adding or changing a worksheet, with the site running locally:
 *   npx vite --port 5311 --host 127.0.0.1
 *   node scripts/make-pins.mjs http://127.0.0.1:5311 [slug ...]
 */
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const [base = "http://127.0.0.1:5311", ...only] = process.argv.slice(2);
const OUT = "client/public/pins";
mkdirSync(`${OUT}/og`, { recursive: true });

const browser = await chromium.launch();
const list = await browser.newPage();
await list.goto(`${base}/worksheets`);
await list.locator('a[href^="/worksheets/"]').first().waitFor();
const slugs = only.length ? only : await list.$$eval('a[href^="/worksheets/"]', (as) => [...new Set(as.map((a) => a.getAttribute("href").split("/")[2].split("#")[0]))]);
await list.close();

const MARK = `<svg viewBox="-16 -16 163 294" height="52"><g fill="none" stroke="#F6F2EA" stroke-width="30.902"><path d="M0 0H50A50 50 0 0 1 50 100H0Z"/><path d="M0 100H80.902A80.902 80.902 0 0 1 80.902 261.803H0Z"/></g><circle cx="50" cy="50" r="14.59" fill="#C8A24A"/></svg>`;
const CSS = `*{box-sizing:border-box;margin:0}body{background:#0F1E33!important;color:#F6F2EA;font-family:"Jost Variable",sans-serif;overflow:hidden}
.b{display:flex;align-items:center;gap:16px;font-size:34px}.b b{font-weight:600}h1{font-family:"Fraunces Variable",serif;font-weight:400;line-height:1.1;text-wrap:balance;color:#F6F2EA}
.g{color:#E3C77F;font-weight:500}.s{background:#fff;overflow:hidden;position:absolute}.s img{display:block;width:100%}`;

async function make(slug, sheetPage, cardPage) {
  await sheetPage.emulateMedia({ media: "print" });
  await sheetPage.goto(`${base}/worksheets/${slug}`);
  await sheetPage.locator(".ws-problem").first().waitFor();
  await sheetPage.evaluate(() => document.fonts.ready);
  const h1 = await sheetPage.locator("h1").first().innerText();
  const count = (await sheetPage.locator(".ws-sheet").innerText()).match(/Score: _+ \/ (\d+)/)[1];
  // Only the problems, on a narrow sheet: they have to be readable in a phone feed.
  await sheetPage.addStyleTag({ content: ".ws-sheet h1, .ws-sheet > section:has(ol + *, h2 + ol), .ws-sheet > p { display: none !important } .ws-sheet { padding-bottom: 28px }" });
  const box = await sheetPage.locator(".ws-sheet").boundingBox();
  const sheet = (await sheetPage.screenshot({ type: "png", fullPage: true, clip: { ...box, height: Math.min(box.height, 760) } })).toString("base64");
  const cardHeight = Math.min(980, Math.round((808 / box.width) * box.height) + 36);
  const down = Math.round((980 - cardHeight) / 2); // a short sheet sits in the middle
  // "Grade 1 Math Worksheet: Telling Time (Hour and Half Hour)" -> grade, topic
  const [, grade = "", topic = h1] = h1.match(/^(.*?) (?:Math )?Worksheet: (.*)$/) ?? [];
  const title = topic.replace(/ Worksheet$/, "").replace(/\s*\([^)]{6,}\)$/, "");
  const label = grade ? `${grade} math worksheet` : "Math worksheet";
  const img = `<img src="data:image/png;base64,${sheet}">`;
  const draw = async (w, h, html, path) => {
    await cardPage.setViewportSize({ width: w, height: h });
    await cardPage.evaluate(([css, body]) => { document.head.querySelector("#pin")?.remove(); const s = document.createElement("style"); s.id = "pin"; s.textContent = css; document.head.append(s); document.body.innerHTML = body; }, [CSS, html]);
    await cardPage.evaluate(() => Promise.all([document.fonts.load('40px "Fraunces Variable"'), document.fonts.load('40px "Jost Variable"'), document.fonts.load('600 40px "Jost Variable"'), ...[...document.images].map((i) => i.decode())]));
    const h1Fits = await cardPage.evaluate(() => { const e = document.querySelector("h1"), t = document.querySelector(".t"); return t.scrollHeight <= t.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1; });
    if (!h1Fits) console.log("TITLE TOO LONG", slug, w);
    await cardPage.screenshot({ path, type: "jpeg", quality: 82 });
  };
  const size = title.length > 34 ? 66 : title.length > 20 ? 78 : 96;
  await draw(1000, 1500, `<div class="t" style="position:absolute;left:60px;right:60px;top:${48 + down}px;height:300px"><p class="g" style="font-size:38px">${label}</p><h1 style="font-size:${size}px;margin-top:14px">${title}</h1></div>
    <div class="s" style="left:60px;right:60px;top:${368 + down}px;height:${cardHeight}px;padding:36px 36px 0">${img}</div>
    <div style="position:absolute;left:60px;right:60px;bottom:0;height:152px;display:flex;align-items:center;justify-content:space-between"><span class="b">${MARK}<span><b>Basics</b>Tutor</span></span><span style="font-size:32px">Free, with answer key</span></div>`, `${OUT}/${slug}.jpg`);
  const small = title.length > 34 ? 46 : title.length > 20 ? 54 : 64;
  await draw(1200, 630, `<div class="t" style="position:absolute;left:60px;width:490px;top:60px;height:400px"><p class="g" style="font-size:30px">${label}</p><h1 style="font-size:${small}px;margin-top:14px">${title}</h1><p style="font-size:28px;margin-top:22px">${count} problems. Free, with answer key.</p></div>
    <span class="b" style="position:absolute;left:60px;bottom:54px">${MARK}<span><b>Basics</b>Tutor</span></span>
    <div class="s" style="left:600px;width:540px;top:48px;bottom:0;padding:24px 24px 0">${img}</div>`, `${OUT}/og/${slug}.jpg`);
}

let next = 0;
await Promise.all(Array.from({ length: Math.min(4, slugs.length) }, async () => {
  const sheetPage = await browser.newPage({ viewport: { width: 600, height: 900 }, deviceScaleFactor: 1.5 });
  const cardPage = await browser.newPage();
  await cardPage.goto(`${base}/cards`); // loads the brand fonts
  await cardPage.waitForLoadState("networkidle");
  while (next < slugs.length) await make(slugs[next++], sheetPage, cardPage);
}));
await browser.close();
console.log(`${slugs.length} worksheets, ${slugs.length * 2} pictures`);
