// What a person does with the dashboard, in a real browser: Chrome, or Edge, already on the computer
import { promises as fs } from "node:fs";
import type http from "node:http";
import path from "node:path";
import { type Browser, type Page, chromium } from "playwright-core";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadSettings, saveSettings } from "../src/computer/settings.js";
import { Kb } from "../src/memory/kb.js";
import { remember } from "../src/memory/memory.js";
import { initIfEmpty } from "../src/memory/templates.js";
import { FolderStore } from "../src/store/folder.js";
import { readRunning } from "../src/web/running.js";
import { serveDashboard } from "../src/web/serve.js";
import { fakeUser } from "./fake-user.js";

const browser: Browser | null = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch({ channel: "msedge" })).catch((e) => {
  // On GitHub there is one: without it these tests would pass without looking at anything
  if (process.env.CI) throw e;
  return null;
});
afterAll(() => browser?.close());

describe.skipIf(!browser)("in the browser", () => {
  let user: ReturnType<typeof fakeUser>;
  let server: http.Server;
  let page: Page;
  let wrong: string[];
  let kb: string;

  const serve = async () => void (server = await serveDashboard({ launch: { command: "recall", args: [] }, target: null, exit: () => undefined }));
  async function stop() {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
  // As Recall opens it, with the token in the address
  async function open() {
    await serve();
    const { port, token } = (await readRunning())!;
    await page.goto(`http://127.0.0.1:${port}/#t=${token}`);
  }
  async function trip() {
    await fs.mkdir(kb);
    const store = new FolderStore(kb);
    await initIfEmpty(new Kb(store), "en");
    await store.save(async (d) => {
      await d.write("wiki/greece/greece.md", "---\ntype: topic\n---\n\n# Greece\n\nThe hotel is in [[greece-hotel]].\n");
      await d.write("wiki/greece/greece-hotel.md", "---\ntype: topic\n---\n\n# Hotel in Naxos\n\nThree nights.\n");
    });
    await remember(new Kb(store), { kind: "decision", text: "We go to Naxos in June.", topic: "greece", confirmed_by_user: true }, { lang: "en" });
    await saveSettings({ kb, lang: "en", updates: "off", theme: "dark" });
  }

  beforeEach(async () => {
    user = fakeUser();
    kb = path.join(user.home, "Memory");
    await saveSettings({ updates: "off", port: 20000 + (process.pid % 20000) });
    page = await browser!.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(15000);
    wrong = [];
    page.on("pageerror", (e) => wrong.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error") wrong.push(m.text()); });
    page.on("request", (r) => { if (!/^(http:\/\/127\.0\.0\.1:|data:)/.test(r.url())) wrong.push(`asked ${r.url()}`); });
  });
  afterEach(async () => {
    await page.close();
    await stop();
    user.leave();
  });

  it("starts for the first time: folder, language, app, and the dashboard", async () => {
    await fs.mkdir(path.join(user.home, ".cursor"));
    await open();
    await page.fill("#folder", kb);
    await page.selectOption("#lang", "it");
    await page.getByRole("switch", { name: "Cursor" }).waitFor();
    await page.click(".welcome-go button");
    await page.locator("#toast", { hasText: "Recall è collegato a Cursor" }).waitFor();
    await page.locator("#modes button", { hasText: "Panoramica" }).waitFor();
    expect(page.url()).not.toContain("t=");
    expect(await loadSettings()).toMatchObject({ kb, lang: "it" });
    expect(await fs.readFile(path.join(kb, "index.md"), "utf8")).toContain("# ");
    expect(await fs.readFile(path.join(user.home, ".cursor", "mcp.json"), "utf8")).toContain("recall");
    expect(wrong).toEqual([]);
  });

  it("finds a page, follows its links, and shows the memory in three ways", async () => {
    await trip();
    // A big memory takes a moment, and a person does not wait to type
    let go = () => {};
    const loaded = new Promise<void>((r) => (go = r));
    await page.route("**/api/overview", async (route) => { await loaded; await route.continue(); });
    await open();
    await page.click("#search");
    await page.keyboard.type("gre");
    expect(await page.locator("#results").isVisible()).toBe(false);
    go();
    await page.locator("#results [role=option]", { hasText: "Greece" }).waitFor();
    await page.press("#search", "Enter");
    const title = page.locator("#right h3");
    await title.filter({ hasText: "Greece" }).waitFor();
    await page.locator("#right .links button", { hasText: "Hotel in Naxos" }).first().click();
    await title.filter({ hasText: "Hotel in Naxos" }).waitFor();
    await page.locator("#right").getByRole("button", { name: "Back", exact: true }).click();
    await title.filter({ hasText: "Greece" }).waitFor();
    // The graph is a drawing: something must be on it
    await page.waitForFunction(() => {
      const c = document.querySelector<HTMLCanvasElement>("#graph canvas");
      return c && c.width && c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data.some((v) => v);
    });
    await page.locator("#modes button", { hasText: "Timeline" }).click();
    await page.locator("#time .ev").first().click();
    await page.locator("#right", { hasText: "We go to Naxos in June." }).waitFor();
    await page.locator("#modes button", { hasText: "List" }).click();
    await page.locator("#list button", { hasText: "Hotel in Naxos" }).click();
    await title.filter({ hasText: "Hotel in Naxos" }).waitFor();
    expect(wrong).toEqual([]);
  });

  it("keeps the theme and the language after a reload", async () => {
    await trip();
    await open();
    await page.locator("#dash .foot.to-settings").click();
    await page.locator("#nav button", { hasText: "Themes" }).click();
    await page.locator("input[name=theme][value=light]").check();
    await page.locator("#toast.show").waitFor();
    await page.locator("#nav button", { hasText: "Memory" }).click();
    await page.selectOption("#lang", "it");
    await page.locator("#nav button", { hasText: "Temi" }).waitFor();
    await page.reload();
    await page.locator("#nav button", { hasText: "Temi" }).waitFor();
    expect(await page.locator("html").getAttribute("data-look")).toBe("light");
    expect(await page.locator("body").evaluate((b) => getComputedStyle(b).backgroundColor)).toBe("rgb(255, 255, 255)");
    await page.locator("#back").click();
    await page.locator("#modes button", { hasText: "Panoramica" }).waitFor();
    expect(wrong).toEqual([]);
  });

  it("says that Recall is closed, and comes back with it", async () => {
    await trip();
    await open();
    await page.locator("#dash .quit").click();
    await page.locator("#closed", { hasText: "Recall is closed" }).waitFor();
    // Esc must not leave the person on a page that does nothing
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    // Chrome closes the window at the second one, and the page opens it again
    await page.waitForTimeout(300);
    expect(await page.locator("#closed").isVisible()).toBe(true);
    await serve();
    await page.locator("#closed").waitFor({ state: "hidden" });
    await page.locator("#modes button", { hasText: "Overview" }).waitFor();
    // Nobody answered while Recall was closed, and the browser writes that down
    expect(wrong.filter((w) => !w.includes("ERR_CONNECTION_REFUSED"))).toEqual([]);
  });
});
