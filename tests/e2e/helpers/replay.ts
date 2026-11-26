import { expect, type APIRequestContext, type APIResponse, type Browser, type Locator, type Page } from "@playwright/test";

// specs/020-roles-security-hardening research R1: read a real form as the person allowed to use
// it, then send the same request as someone else (or with fields changed) to check that the server
// itself refuses it. Hiding a form is not access control (constitution VI).

export type CapturedForm = {
  /** The page path the form posts to (a Server Action posts to the page it is on). */
  url: string;
  /** Every text field the browser would send, hidden ones included (Next's `$ACTION_…`, `locale`). */
  fields: [string, string][];
};

/**
 * The fields `form` would submit right now, as if `submitter` (a submit button) were pressed.
 * Open the page with JavaScript off, so the form is the plain no-JavaScript post and its hidden
 * action id is part of the fields. File inputs are left out; pass them to `replayForm` as `files`.
 */
export async function captureForm(form: Locator, submitter?: Locator): Promise<CapturedForm> {
  const button = submitter ? await submitter.elementHandle() : null;
  const { action, fields } = await form.evaluate((element, submitButton) => {
    const formElement = element as HTMLFormElement;
    const data = new FormData(formElement, (submitButton as HTMLElement | null) ?? undefined);
    const entries: [string, string][] = [];
    for (const [name, value] of data.entries()) if (typeof value === "string") entries.push([name, value]);
    return { action: formElement.action || window.location.href, fields: entries };
  }, button);
  const url = new URL(action);
  return { url: `${url.pathname}${url.search}`, fields };
}

export type ReplayFile = { name: string; mimeType: string; buffer: Buffer };

export type ReplayOptions = {
  /** Replaces the value of fields that already exist. */
  overrides?: Record<string, string>;
  /** Adds fields the form doesn't have (tampering). */
  extra?: Record<string, string>;
  files?: Record<string, ReplayFile>;
  headers?: Record<string, string>;
};

/**
 * Sends `captured` as a multipart POST through `request` (whose cookies decide who is asking).
 * Redirects are not followed, so the caller sees the server's first answer. Repeated field names
 * keep their last value.
 */
export async function replayForm(
  request: APIRequestContext,
  captured: CapturedForm,
  { overrides = {}, extra = {}, files = {}, headers }: ReplayOptions = {},
): Promise<APIResponse> {
  const multipart: Record<string, string | ReplayFile> = {};
  for (const [name, value] of captured.fields) multipart[name] = overrides[name] ?? value;
  Object.assign(multipart, extra, files);
  return request.post(captured.url, { multipart, headers, maxRedirects: 0 });
}

/**
 * Opens `path` with JavaScript off from client IP `ip` and captures its first form that sends a
 * `locale` (every store form does), pressing its last submit button. Works even when the form is
 * in streamed content a JavaScript-off browser keeps hidden (the auth pages' "Loading…").
 */
export async function noJsForm(
  browser: Browser,
  { baseURL, path, ip }: { baseURL: string | undefined; path: string; ip: string },
): Promise<{ page: Page; form: CapturedForm }> {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, extraHTTPHeaders: { "X-Forwarded-For": ip } });
  const page = await context.newPage();
  await page.goto(path);
  // The page's own form, not the Google button's form above it (specs/021-google-login).
  const form = page.locator('form:has(input[name="locale"]):not([data-slot="google-login"])').first();
  await expect(form).toBeAttached();
  return { page, form: await captureForm(form, form.locator('button[type="submit"]').last()) };
}
