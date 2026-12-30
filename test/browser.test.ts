// Uses the dashboard as a user would, in the Chrome or Edge installed on the computer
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
  // GitHub machines have a browser. If it does not start there, fail instead of skipping these tests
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
  // Opens the page like Recall does, with the token in the address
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
    // Pick a language different from the one the page starts in, which is the language of the computer
    const it = (await page.inputValue("#lang")) !== "it";
    await page.selectOption("#lang", it ? "it" : "en");
    await page.getByRole("switch", { name: "Cursor" }).waitFor();
    await page.click(".welcome-go button");
    await page.locator("#toast", { hasText: it ? "Recall è collegato a Cursor" : "Recall is connected to Cursor" }).waitFor();
    await page.locator("#modes button", { hasText: it ? "Panoramica" : "Overview" }).waitFor();
    expect(page.url()).not.toContain("t=");
    expect(await loadSettings()).toMatchObject({ kb, lang: it ? "it" : "en" });
    expect(await fs.readFile(path.join(kb, "index.md"), "utf8")).toContain("# ");
    expect(await fs.readFile(path.join(user.home, ".cursor", "mcp.json"), "utf8")).toContain("recall");
    expect(wrong).toEqual([]);
  });

  it("finds a page, follows its links, and shows the memory in three ways", async () => {
    await trip();
    // Hold back the memory, to type in the search before it has loaded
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
    // The graph is a canvas: check that something is drawn on it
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

  // Opens a memory with 22 linked pages, 6 of them sources, and 20 sources without links
  async function openGraph() {
    await trip();
    await new FolderStore(kb).save(async (d) => {
      for (let i = 0; i < 20; i++) await d.write(`raw/note-${i}.md`, `---\ntype: source\n---\n\n# Note ${i}\n`);
      for (let i = 0; i < 12; i++) await d.write(`wiki/greece/greece-day-${i}.md`, `---\ntype: topic\n---\n\n# Day ${i}\n\nBack to [[greece]].\n`.replace("type: topic", i < 6 ? `type: topic\nsources: [raw/cited-${i}.md]` : "type: topic"));
      for (let i = 0; i < 6; i++) await d.write(`raw/cited-${i}.md`, `---\ntype: source\n---\n\n# Cited ${i}\n`);
      await d.write("memory/profile.md", "---\ntype: memory\n---\n\n# Profile\n\nSee [[preferences]].\n");
      await d.write("memory/preferences.md", "---\ntype: memory\n---\n\n# Preferences\n");
    });
    await open();
    await page.locator("#graph canvas").waitFor();
    // Wait for the graph to stop moving, which takes four seconds
    await page.waitForTimeout(5000);
  }
  // The position of every page in the graph
  const places = () => page.evaluate(() => (globalThis as any).G.graphData().nodes.map((n: any) => ({ id: n.id, x: n.x, y: n.y })) as Array<{ id: string; x: number; y: number }>);

  it("keeps the pages without links in one group, next to the others", async () => {
    // In a wide window the group goes on the right, in a tall one below
    await page.setViewportSize({ width: 1500, height: 800 });
    await openGraph();
    const grouped = async (name: string, linkedCount: number, aloneCount: number) => {
      const all = await places(), alone = all.filter((n) => n.id.startsWith(name)), linked = all.filter((n) => !n.id.startsWith(name));
      expect([linked.length, alone.length]).toEqual([linkedCount, aloneCount]);
      const x = alone.map((n) => n.x), y = alone.map((n) => n.y);
      expect(Math.min(...x)).toBeGreaterThan(Math.max(...linked.map((n) => n.x)));
      expect(Math.max(...x) - Math.min(...x)).toBeLessThan(250);
      expect(Math.max(...y) - Math.min(...y)).toBeLessThan(250);
    };
    await grouped("raw/note", 22, 20);
    // Without the topics, the sources they cite have no links left and join the group
    await page.locator("#legend button", { hasText: "Topics" }).click();
    await page.waitForTimeout(5000);
    await grouped("raw/", 2, 26);
    expect(wrong).toEqual([]);
  });

  it("keeps the sources close to the pages made from them", async () => {
    await openGraph();
    const at = new Map((await places()).map((n) => [n.id, n]));
    const apart = (a: string, b: string) => Math.hypot(at.get(a)!.x - at.get(b)!.x, at.get(a)!.y - at.get(b)!.y);
    let sources = 0, pages = 0;
    for (let i = 0; i < 6; i++) {
      sources += apart(`wiki/greece/greece-day-${i}.md`, `raw/cited-${i}.md`);
      pages += apart(`wiki/greece/greece-day-${i}.md`, "wiki/greece/greece.md");
    }
    expect(sources / pages).toBeLessThan(0.5);
    expect(wrong).toEqual([]);
  });

  it("draws an arrow from a source to the page made from it", async () => {
    await trip();
    await new FolderStore(kb).save(async (d) => {
      await d.write("raw/guide.md", "---\ntype: source\n---\n\n# Guide\n");
      await d.write("wiki/naxos/naxos.md", "---\ntype: topic\nsources: [raw/guide.md]\n---\n\n# Naxos\n");
    });
    await open();
    await page.locator("#graph canvas").waitFor();
    await page.waitForTimeout(5000);
    // How thick the line is, in pixels, next to each of its two ends
    const [atSource, atPage] = await page.evaluate(() => {
      const w = globalThis as any, n = (id: string) => w.G.graphData().nodes.find((x: any) => x.id === id);
      const c = document.querySelector<HTMLCanvasElement>("#graph canvas")!, ctx = c.getContext("2d")!, dense = c.width / c.clientWidth, zoom = w.G.zoom();
      const thick = (from: any, to: any) => {
        const a = w.G.graph2ScreenCoords(from.x, from.y), b = w.G.graph2ScreenCoords(to.x, to.y), d = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
        const far = w.radius(from, zoom) * zoom + 6;
        let n = 0;
        for (let k = -6; k <= 6; k += 0.5) n += ctx.getImageData((a.x + ux * far - uy * k) * dense, (a.y + uy * far + ux * k) * dense, 1, 1).data[3] > 100 ? 1 : 0;
        return n / 2;
      };
      const source = n("raw/guide.md"), made = n("wiki/naxos/naxos.md");
      return [thick(source, made), thick(made, source)];
    });
    expect(atSource).toBeGreaterThan(0);
    expect(atPage).toBeGreaterThan(atSource + 1);
    expect(wrong).toEqual([]);
  });

  it("moves the other pages when one is dragged, with links or without", async () => {
    await openGraph();
    for (const [id, group] of [["wiki/greece/greece.md", "wiki/"], ["raw/note-0.md", "raw/"]]) {
      const before = await places();
      const at = await page.evaluate((id) => {
        const g = (globalThis as any).G, n = g.graphData().nodes.find((n: any) => n.id === id), c = g.graph2ScreenCoords(n.x, n.y);
        const r = document.querySelector("#graph canvas")!.getBoundingClientRect();
        return { x: c.x + r.left, y: c.y + r.top };
      }, id);
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      await page.mouse.move(at.x - 80, at.y + 80, { steps: 15 });
      await page.waitForTimeout(1000);
      const now = await places();
      await page.mouse.up();
      const moved = before.map((n, i) => ({ id: n.id, by: Math.hypot(n.x - now[i].x, n.y - now[i].y) })).filter((n) => n.id !== id && n.id.startsWith(group));
      expect(moved.reduce((sum, n) => sum + n.by, 0) / moved.length, `after dragging ${id}`).toBeGreaterThan(5);
    }
    expect(wrong).toEqual([]);
  });

  it("marks in the graph the pages with entries that no longer hold, and lists them in the page", async () => {
    await trip();
    await remember(new Kb(new FolderStore(kb)), { kind: "decision", text: "We go to Paros in June.", topic: "greece", supersedes: "Naxos in June", confirmed_by_user: true }, { lang: "en" });
    await open();
    await page.locator("#graph canvas").waitFor();
    const marked = await page.evaluate(() => (globalThis as any).G.graphData().nodes.filter((n: any) => n.dropped).map((n: any) => [n.id, n.dropped]));
    expect(marked).toEqual([["wiki/greece/greece.md", 1]]);
    await page.locator("#caption", { hasText: "red" }).waitFor();
    // Counts the red points on the canvas
    const red = () => page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>("#graph canvas")!, d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 160 && d[i + 2] < 150 && d[i + 3] > 200) n++;
      return n;
    });
    await page.waitForTimeout(500);
    expect(await red()).toBeGreaterThan(5);
    await page.locator("#left button.row", { hasText: "Greece" }).click();
    const old = page.locator("#right .entries li");
    await old.filter({ hasText: "We go to Naxos in June." }).waitFor();
    expect(await old.count()).toBe(1);
    expect(await old.innerText()).toContain("Replaced by: We go to Paros in June.");
    expect(wrong).toEqual([]);
  });

  it("leaves the graph in sight in a narrow window", async () => {
    await trip();
    await saveSettings({ theme: "retro" });
    await page.setViewportSize({ width: 390, height: 800 });
    await open();
    await page.locator("#fit").waitFor();
    expect((await page.locator("#fit").boundingBox())!.height).toBeLessThan(50);
  });

  it("shows all the buttons around the graph when there are three columns in little space", async () => {
    await trip();
    // One page of every kind, so the legend is as long as it can be
    await new FolderStore(kb).save(async (d) => {
      for (const f of ["memory/profile.md", "journal/2026-01-01.md", "raw/note.md", "skills/skill.md"]) await d.write(f, "---\ntype: topic\n---\n\n# Page\n");
    });
    await saveSettings({ theme: "retro", lang: "it" });
    await page.setViewportSize({ width: 905, height: 727 });
    await open();
    await page.locator("#legend button").first().waitFor();
    expect(await page.locator("#legend button").count()).toBe(5);
    const stage = (await page.locator("#stage").boundingBox())!;
    for (const b of [...await page.locator("#legend button").all(), ...await page.locator("#modes button").all(), page.locator("#fit")]) {
      const at = (await b.boundingBox())!;
      expect(at.x + at.width, await b.innerText()).toBeLessThan(stage.x + stage.width - 14);
    }
    expect(await page.locator("#modes").evaluate((m) => m.scrollWidth - m.clientWidth)).toBe(0);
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
    // Esc must not close the "Recall is closed" window, or the user is left on a page that does nothing
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    // Chrome closes it anyway at the second Esc, and the page opens it again
    await page.waitForTimeout(300);
    expect(await page.locator("#closed").isVisible()).toBe(true);
    await serve();
    await page.locator("#closed").waitFor({ state: "hidden" });
    await page.locator("#modes button", { hasText: "Overview" }).waitFor();
    // While Recall was closed the page kept trying to reach it, and the browser logs those errors
    expect(wrong.filter((w) => !w.includes("ERR_CONNECTION_REFUSED"))).toEqual([]);
  });
});
