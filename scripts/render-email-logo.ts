import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BloomMark } from "../src/components/brand/botanical-marks";
import { COLOR_TOKENS } from "../src/lib/design-tokens";
import { EMAIL_LOGO_PATH, EMAIL_LOGO_SIZE } from "../src/lib/email/email-theme";

/**
 * Draws the flower mark the emails show above the store name (specs/014-order-emails research
 * R6; brand round 2026-11-28; new flower 2026-12-03): the site's open `BloomMark` in the primary
 * color on the header band's blush background, at twice
 * its display size, saved to `public/email/logo-mark.png`. Dev only: run `npm run email:logo` when
 * the mark changes and commit the PNG. The mark has no text, so one image serves both languages.
 */

function token(name: string): string {
  const found = COLOR_TOKENS.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`Missing design token ${name}`);
  return found.hex;
}

async function main(): Promise<void> {
  const svg = renderToStaticMarkup(createElement(BloomMark, {}));
  const { width, height } = EMAIL_LOGO_SIZE;
  const html = `<!doctype html><html><head><style>
    html, body { margin: 0; background: ${token("secondary")}; }
    #mark { width: ${width}px; height: ${height}px; color: ${token("primary")}; }
    #mark svg { width: 100%; height: 100%; display: block; }
  </style></head><body><div id="mark">${svg}</div></body></html>`;

  const output = join(process.cwd(), "public", EMAIL_LOGO_PATH);
  await mkdir(join(output, ".."), { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: width + 40, height: height + 40 } });
    await page.setContent(html);
    await page.locator("#mark").screenshot({ path: output });
  } finally {
    await browser.close();
  }
  console.info(`Wrote ${output} (${width * 2} x ${height * 2})`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
