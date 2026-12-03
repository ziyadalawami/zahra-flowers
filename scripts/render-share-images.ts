import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { BloomMark } from "../src/components/brand/botanical-marks";
import { BLOOM_VIEW_BOX } from "../src/lib/brand/bloom-geometry";
import { getDirection, getOtherLocale } from "../src/i18n/locale-config";
import { routing, type AppLocale } from "../src/i18n/routing";
import { COLOR_TOKENS } from "../src/lib/design-tokens";
import { SHARE_IMAGE, shareImagePath } from "../src/lib/share-image";

/**
 * Draws the store's link-preview images and app icons (SEO round 2026-12-02). Dev only: run
 * `npm run share:images` when the logo, the hero photo or the store's line changes, and commit
 * the output.
 *
 * - `public/images/og/zahra-{locale}.jpg` (1200 x 630): the whole hero photo, darkened toward the
 *   foot like the home hero (2026-12-02, option B), with the logo and the store's line in white at
 *   the bottom on the reading-start side, that language's name first.
 *   Chromium draws it with the brand fonts (Alexandria, IBM Plex Sans/Arabic from Google Fonts),
 *   so Arabic is shaped as on the site.
 * - `src/app/icon.svg`: the open bloom mark in the primary colour on a cream rounded square
 *   (logo round 2026-12-03).
 * - `src/app/apple-icon.png` (180 x 180) and `src/app/favicon.ico` (16, 32, 48): the site icon
 *   for iPhones and for clients that only ask for `/favicon.ico`.
 */

const ROOT = process.cwd();
const FONTS =
  "https://fonts.googleapis.com/css2?family=Alexandria:wght@300;400&family=IBM+Plex+Sans+Arabic:wght@400&family=IBM+Plex+Sans:wght@400&display=block";

function token(name: string): string {
  const found = COLOR_TOKENS.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`Missing design token ${name}`);
  return found.hex;
}

type Messages = { common: { logoWord: string }; metadata: { defaultDescription: string } };

async function messages(locale: AppLocale): Promise<Messages> {
  return JSON.parse(await readFile(join(ROOT, "messages", `${locale}.json`), "utf8")) as Messages;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function shareImageHtml(locale: AppLocale, photo: string): Promise<string> {
  const twin = getOtherLocale(locale);
  const [own, other] = await Promise.all([messages(locale), messages(twin)]);
  const mark = renderToStaticMarkup(createElement(BloomMark, {}));
  return `<!doctype html><html lang="${locale}" dir="${getDirection(locale)}"><head>
  <link rel="stylesheet" href="${FONTS}">
  <style>
    html, body { margin: 0; }
    #card { position: relative; overflow: hidden; width: ${SHARE_IMAGE.width}px; height: ${SHARE_IMAGE.height}px; background: ${token("foreground")} url(${photo}) center / cover no-repeat; color: #fff; }
    #shade { position: absolute; inset: 0; background: linear-gradient(to top, rgb(30 18 20 / 0.8), rgb(30 18 20 / 0.3) 45%, transparent 70%); }
    #text { position: absolute; inset-inline: 64px; bottom: 56px; }
    #logo { display: flex; align-items: center; gap: 18px; }
    #mark { width: 52px; height: 52px; color: #fff; }
    #mark svg { width: 100%; height: 100%; display: block; }
    #name { display: flex; align-items: baseline; gap: 19px; font-family: Alexandria; line-height: 1; font-size: 76px; }
    #name .own { font-weight: 400; letter-spacing: -0.02em; }
    #name .twin { font-weight: 300; letter-spacing: -0.02em; color: ${token("secondary")}; }
    #name :lang(ar) { letter-spacing: 0; }
    #line { margin-top: 20px; max-width: 900px; text-wrap: balance; font: 400 26px/1.45 "IBM Plex Sans"; color: rgb(255 255 255 / 0.88); }
    :lang(ar) #line { font-family: "IBM Plex Sans Arabic"; }
  </style></head><body><div id="card">
    <div id="shade"></div>
    <div id="text">
      <div id="logo"><div id="mark">${mark}</div><div id="name"><span class="own">${escapeHtml(own.common.logoWord)}</span><span class="twin" lang="${twin}" dir="${getDirection(twin)}">${escapeHtml(other.common.logoWord)}</span></div></div>
      <div id="line">${escapeHtml(own.metadata.defaultDescription)}</div>
    </div>
  </div></body></html>`;
}

/** The site icon: the open mark, a little inset, on a cream square with soft corners. */
function iconSvg(): string {
  const [x, y, size] = BLOOM_VIEW_BOX.split(" ").map(Number);
  const frame = size * 1.12;
  const fx = x - (frame - size) / 2;
  const fy = y - (frame - size) / 2;
  const mark = renderToStaticMarkup(createElement(BloomMark, {})).replace(
    "<svg ",
    `<svg x="${x}" y="${y}" width="${size}" height="${size}" color="${token("primary")}" `,
  );
  const f = (value: number) => value.toFixed(2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(fx)} ${f(fy)} ${f(frame)} ${f(frame)}"><rect x="${f(fx)}" y="${f(fy)}" width="${f(frame)}" height="${f(frame)}" rx="${f(frame * 0.27)}" fill="${token("background")}"/>${mark}</svg>
`;
}

/** An .ico holding PNG images (supported by every current browser). */
function icoFromPngs(pngs: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const entries: Buffer[] = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, data } of pngs) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(data.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(entry);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((png) => png.data)]);
}

async function main(): Promise<void> {
  const photo = await sharp(join(ROOT, "src/assets/images/hero/florist-studio.jpg"))
    .resize({ width: SHARE_IMAGE.width, height: SHARE_IMAGE.height, fit: "cover" })
    .jpeg({ quality: 88 })
    .toBuffer();
  const photoUrl = `data:image/jpeg;base64,${photo.toString("base64")}`;

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: SHARE_IMAGE.width, height: SHARE_IMAGE.height } });
    for (const locale of routing.locales) {
      await page.setContent(await shareImageHtml(locale, photoUrl), { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      const png = await page.locator("#card").screenshot();
      const output = join(ROOT, "public", shareImagePath(locale));
      await mkdir(join(output, ".."), { recursive: true });
      await sharp(png).jpeg({ quality: 82, mozjpeg: true }).toFile(output);
      console.info(`Wrote ${output}`);
    }
  } finally {
    await browser.close();
  }

  await writeFile(join(ROOT, "src/app/icon.svg"), iconSvg());
  console.info("Wrote src/app/icon.svg");

  // iPhones draw their own rounded corners and fill transparency with black, so the apple icon is
  // the mark on a full cream square.
  const icon = await readFile(join(ROOT, "src/app/icon.svg"));
  const appleSvg = icon.toString("utf8").replace(/ rx="[^"]*"/, "");
  await sharp(Buffer.from(appleSvg), { density: 600 }).resize(180, 180).png().toFile(join(ROOT, "src/app/apple-icon.png"));
  const sizes = [16, 32, 48];
  const pngs = await Promise.all(
    sizes.map(async (size) => ({ size, data: await sharp(icon, { density: 600 }).resize(size, size).png().toBuffer() })),
  );
  await writeFile(join(ROOT, "src/app/favicon.ico"), icoFromPngs(pngs));
  console.info("Wrote src/app/apple-icon.png and src/app/favicon.ico");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
