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
  // Where a page is in the window
  const spot = (id: string) => page.evaluate((id) => {
    const g = (globalThis as any).G, n = g.graphData().nodes.find((n: any) => n.id === id), c = g.graph2ScreenCoords(n.x, n.y);
    const r = document.querySelector("#graph canvas")!.getBoundingClientRect();
    return { x: c.x + r.left, y: c.y + r.top };
  }, id);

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
    // A linked page dragged towards the group does not chase it away
    const middle = async () => { const x = (await places()).filter((n) => n.id.startsWith("raw/note")).map((n) => n.x); return x.reduce((a, b) => a + b) / x.length; };
    const was = await middle(), from = await spot("wiki/greece/greece.md"), zoom = await page.evaluate(() => (globalThis as any).G.zoom());
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 300, from.y, { steps: 15 });
    await page.waitForTimeout(900);
    expect(((await middle()) - was) * zoom).toBeLessThan(100);
    await page.mouse.up();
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
      const at = await spot(id);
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

  // Three topics, each with its own pages and sources, all linked to the general pages and a bit to each other
  async function openTangled(topics = 3, wait = 5000) {
    await trip();
    await new FolderStore(kb).save(async (d) => {
      const page = (title: string, links: string[], more = "type: topic") => `---\n${more}\n---\n\n# ${title}\n\n${links.map((l) => `[[${l}]]`).join(" ")}\n`;
      await d.write("memory/profile.md", page("Profile", ["preferences", "decisions"], "type: memory"));
      await d.write("memory/preferences.md", page("Preferences", ["decisions"], "type: memory"));
      for (let t = 0; t < topics; t++) {
        const name = `trip-${t}`;
        await d.write(`wiki/${name}/${name}.md`, page(`Trip ${t}`, ["profile", "preferences", `trip-${(t + 1) % topics}`]));
        for (let i = 0; i < 4; i++) {
          await d.write(`wiki/${name}/${name}-day-${i}.md`, page(`Day ${i} of trip ${t}`, [name, `${name}-day-${(i + 1) % 4}`, "preferences"], `type: topic\nsources: [raw/${name}-guide-${i}.md]`));
          await d.write(`raw/${name}-guide-${i}.md`, page(`Guide ${i}`, [], "type: source"));
        }
      }
      for (let i = 0; i < 5; i++) await d.write(`raw/note-${i}.md`, page(`Note ${i}`, [], "type: source"));
    });
    await open();
    await page.locator("#graph canvas").waitFor();
    await page.waitForTimeout(wait);
  }
  async function untangle() {
    await page.click("#untangle");
    await page.waitForFunction(() => !(globalThis as any).arranging);
    // The pages glide to their places in one second
    await page.waitForTimeout(1500);
  }
  // Full lines that cross each other, and pages under a full line
  const messy = () => page.evaluate(() => {
    const w = globalThis as any, all = w.G.graphData(), full = all.links.filter((l: any) => !w.fullLines || w.fullLines[w.linkKey(l)]);
    let crossings = 0, covered = 0;
    full.forEach((l: any, i: number) => {
      for (const m of full.slice(i + 1)) if (new Set([l.source, l.target, m.source, m.target]).size === 4 && w.crosses(l.source, l.target, m.source, m.target)) crossings++;
      for (const n of all.nodes) if (n !== l.source && n !== l.target && w.touches(n, l.source, l.target, w.radius(n, w.G.zoom()))) covered++;
    });
    return { crossings, covered, full: full.length, all: all.links.length };
  });
  async function allInside() {
    const box = (await page.locator("#graph").boundingBox())!;
    const at = await page.evaluate(() => { const g = (globalThis as any).G; return g.graphData().nodes.map((n: any) => ({ id: n.id, ...g.graph2ScreenCoords(n.x, n.y) })); }) as Array<{ id: string; x: number; y: number }>;
    expect(at.filter((n) => !(n.x > 0 && n.x < box.width && n.y > 0 && n.y < box.height))).toEqual([]);
  }
  const rounded = async () => (await places()).map((n) => `${n.id} ${Math.round(n.x)} ${Math.round(n.y)}`).join("\n");

  it("untangles the graph: no full lines that cross, one zone per topic, and back as it was", async () => {
    await openTangled();
    const before = await rounded();
    expect((await messy()).crossings).toBeGreaterThan(5);
    await untangle();
    expect(await page.locator("#untangle").getAttribute("aria-pressed")).toBe("true");
    const tidy = await messy();
    expect(tidy).toMatchObject({ crossings: 0, covered: 0 });
    expect(tidy.full).toBeGreaterThan(20);
    expect(tidy.full).toBeLessThan(tidy.all);
    const zones = await page.evaluate(() => Object.fromEntries((globalThis as any).G.graphData().nodes.map((n: any) => [n.id, n.zone])));
    expect(zones["wiki/trip-0/trip-0-day-2.md"]).toBe(zones["wiki/trip-0/trip-0.md"]);
    expect(zones["raw/trip-0-guide-1.md"]).toBe(zones["wiki/trip-0/trip-0.md"]);
    expect(new Set(["wiki/trip-0/trip-0.md", "wiki/trip-1/trip-1.md", "wiki/trip-2/trip-2.md", "memory/profile.md"].map((id) => zones[id])).size).toBe(4);
    // Pages without links have their own area too, and it touches no other area
    const [together, near] = await page.evaluate(() => {
      const w = globalThis as any, areas = w.zonePages(), own = areas[w.nodes["raw/note-0.md"].zone] ?? [], line = w.hull(own);
      const others = Object.values(areas).filter((z) => z !== own).flat();
      return [own.map((n: any) => n.id).sort(), others.filter((n: any) => line.some((a: any, i: number) => w.touches(n, a, line[(i + 1) % line.length], 2 * w.ZONE_BORDER))).map((n: any) => n.id)];
    });
    expect(together).toEqual([0, 1, 2, 3, 4].map((i) => `raw/note-${i}.md`));
    expect(near).toEqual([]);
    await allInside();
    const first = await rounded();
    await page.click("#untangle");
    await page.waitForTimeout(1500);
    expect(await rounded()).toBe(before);
    expect(await page.locator("#untangle").getAttribute("aria-pressed")).toBe("false");
    await untangle();
    expect(await rounded()).toBe(first);
    expect(wrong).toEqual([]);
  });

  // The view: zoom and center
  const view = () => page.evaluate(() => { const g = (globalThis as any).G, c = g.centerAt(); return [g.zoom(), c.x, c.y].map((n) => Math.round(n * 100) / 100); });
  // A point of the zone of the first trip with no page under it
  const free = () => page.evaluate(() => {
    const w = globalThis as any, all = w.G.graphData().nodes, of = all.filter((n: any) => n.zone === w.nodes["wiki/trip-0/trip-0.md"].zone), r = document.querySelector("#graph canvas")!.getBoundingClientRect();
    for (const a of of) for (const b of of) {
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      if (all.every((n: any) => Math.hypot(n.x - x, n.y - y) > w.radius(n, w.G.zoom()) + 12)) { const c = w.G.graph2ScreenCoords(x, y); return { x: c.x + r.left, y: c.y + r.top }; }
    }
    throw new Error("no free point in the zone");
  });

  it("enlarges a zone with a double click, and goes back with another one", async () => {
    await openTangled();
    await untangle();
    const whole = await view();
    let at = await free();
    await page.mouse.dblclick(at.x, at.y);
    await page.waitForTimeout(1300);
    expect((await view())[0]).toBeGreaterThan(whole[0] * 1.2);
    const box = (await page.locator("#graph").boundingBox())!;
    const zone = await page.evaluate(() => { const w = globalThis as any, z = w.nodes["wiki/trip-0/trip-0.md"].zone; return w.G.graphData().nodes.filter((n: any) => n.zone === z).map((n: any) => ({ id: n.id, ...w.G.graph2ScreenCoords(n.x, n.y) })); });
    expect(zone.filter((n: any) => !(n.x > 0 && n.x < box.width && n.y > 0 && n.y < box.height))).toEqual([]);
    // No names left at the border for the pages now out of the window
    const [names, inside] = await page.evaluate(() => {
      const w = globalThis as any, ctx = document.querySelector<HTMLCanvasElement>("#graph canvas")!.getContext("2d")!, write = ctx.fillText, names: string[] = [];
      ctx.fillText = (text: string) => void names.push(text);
      w.drawLabels(ctx, w.G.zoom());
      ctx.fillText = write;
      return [names, w.G.graphData().nodes.filter((n: any) => { const s = w.G.graph2ScreenCoords(n.x, n.y); return s.x > -20 && s.x < w.G.width() + 20 && s.y > -20 && s.y < w.G.height() + 20; }).map((n: any) => n.title)];
    });
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((n) => !inside.includes(n))).toEqual([]);
    at = await free();
    await page.mouse.dblclick(at.x, at.y);
    await page.waitForTimeout(1300);
    expect(await view()).toEqual(whole);
    // After "Reset view" a double click enlarges the zone again
    at = await free();
    await page.mouse.dblclick(at.x, at.y);
    await page.waitForTimeout(1300);
    await page.click("#fit");
    await page.waitForTimeout(1300);
    expect(await view()).toEqual(whole);
    at = await free();
    await page.mouse.dblclick(at.x, at.y);
    await page.waitForTimeout(1300);
    expect((await view())[0]).toBeGreaterThan(whole[0] * 1.2);
    expect(wrong).toEqual([]);
  });

  it("moves the view only when the person asks for it", async () => {
    // Just opened, while the forces are still at work
    await openTangled(3, 1500);
    const opened = await view();
    await page.waitForTimeout(5000);
    expect(await view()).toEqual(opened);
    // The same with a page opened right after the graph is untangled
    await page.reload();
    await page.locator("#graph canvas").waitFor();
    await page.waitForTimeout(500);
    await page.click("#untangle");
    await page.waitForFunction(() => !(globalThis as any).arranging);
    await page.waitForTimeout(300);
    await page.evaluate(() => (globalThis as any).select("wiki/trip-0/trip-0.md"));
    await page.waitForTimeout(1300);
    const near = await view();
    const box = (await page.locator("#graph").boundingBox())!;
    const linked = await page.evaluate(() => { const w = globalThis as any; return w.neighbours(w.sel).concat(w.sel).map((id: string) => ({ id, ...w.G.graph2ScreenCoords(w.nodes[id].x, w.nodes[id].y) })); });
    expect(linked.filter((n: any) => !(n.x > 0 && n.x < box.width && n.y > 0 && n.y < box.height))).toEqual([]);
    await page.waitForTimeout(5000);
    expect(await view()).toEqual(near);
    // And with a page opened while the new places are being worked out
    await page.evaluate(() => (globalThis as any).select(null));
    await page.click("#untangle");
    await page.waitForTimeout(1300);
    await page.evaluate(() => { const w = globalThis as any; w.untangle(true); w.select("wiki/trip-0/trip-0.md"); });
    await page.waitForFunction(() => !(globalThis as any).arranging);
    await page.waitForTimeout(1300);
    const fitted = await page.evaluate(() => { const w = globalThis as any, v = w.viewOf(w.neighbours(w.sel).concat(w.sel).map((id: string) => w.nodes[id])); return [v.zoom, v.x, v.y].map((n) => Math.round(n * 100) / 100); });
    expect(await view()).toEqual(fitted);
    // The wheel wins over a movement still going
    await page.click("#fit");
    await page.waitForTimeout(100);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(100);
    const turned = await view();
    await page.waitForTimeout(1200);
    expect(await view()).toEqual(turned);
    expect(wrong).toEqual([]);
  });

  it("knows what is under the mouse as soon as the view stops", async () => {
    await openTangled(3, 1500);
    // The zoom at which force-graph last painted its hidden map of the pages, and the zoom of the view
    const [painted, shown] = await page.evaluate(async () => {
      const w = globalThis as any, paint = w.G.nodePointerAreaPaint();
      let at = 0;
      w.G.nodePointerAreaPaint((n: any, color: string, ctx: unknown, scale: number) => { at = scale; paint(n, color, ctx, scale); });
      w.look(0, 0, w.G.zoom() * 1.5, 300);
      await new Promise((r) => setTimeout(r, 450));
      return [at, w.G.zoom()];
    });
    expect(painted).toBeCloseTo(shown, 5);
    expect(wrong).toEqual([]);
  });

  it("closes the page with a click on a line too", async () => {
    await openTangled(3, 1500);
    await page.evaluate(() => (globalThis as any).select("wiki/trip-0/trip-0.md"));
    // force-graph updates what is under the mouse about once a second
    await page.waitForTimeout(2000);
    // The middle of a line with no page near
    const line = await page.evaluate(() => {
      const w = globalThis as any, all = w.G.graphData(), r = document.querySelector("#graph canvas")!.getBoundingClientRect();
      const l = all.links.find((l: any) => (l.source.id === w.sel || l.target.id === w.sel) && all.nodes.every((n: any) => Math.hypot(n.x - (l.source.x + l.target.x) / 2, n.y - (l.source.y + l.target.y) / 2) > w.radius(n, w.G.zoom()) + 6));
      const c = w.G.graph2ScreenCoords((l.source.x + l.target.x) / 2, (l.source.y + l.target.y) / 2);
      return { x: c.x + r.left, y: c.y + r.top };
    });
    await page.mouse.move(line.x, line.y);
    await page.waitForTimeout(100);
    await page.mouse.click(line.x, line.y);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (globalThis as any).sel)).toBe(null);
    expect(wrong).toEqual([]);
  });

  it("enlarges a zone when a page is open, with animations and without", async () => {
    await openTangled();
    await untangle();
    const whole = await view();
    for (const motion of ["no-preference", "reduce"] as const) {
      await page.emulateMedia({ reducedMotion: motion });
      // This page has links to other zones, so the view is not on its zone
      const at = await spot("wiki/trip-0/trip-0.md");
      await page.mouse.dblclick(at.x, at.y);
      await page.waitForTimeout(1300);
      expect(await page.evaluate(() => (globalThis as any).sel), motion).toBe("wiki/trip-0/trip-0.md");
      const inZone = await free();
      await page.mouse.dblclick(inZone.x, inZone.y, { delay: 40 });
      await page.waitForTimeout(2500);
      expect(await page.evaluate(() => { const w = globalThis as any; return [w.sel, w.largeZone === w.nodes["wiki/trip-0/trip-0.md"].zone]; }), motion).toEqual([null, true]);
      expect((await view())[0], motion).toBeGreaterThan(whole[0] * 1.2);
      await page.click("#fit");
      await page.waitForTimeout(1300);
      expect(await view(), motion).toEqual(whole);
    }
    expect(wrong).toEqual([]);
  });

  it("keeps the physics in the untangled graph: a drag moves the other zones too, and nothing moves by itself", async () => {
    // At this size the pages moved by themselves when the push between them was only estimated
    await page.setViewportSize({ width: 1244, height: 687 });
    await openTangled();
    await untangle();
    const start = await places();
    // The pages are held in place for about four seconds. Then start the forces again, with nothing dragged
    await page.waitForTimeout(4500);
    expect(await page.evaluate(() => (globalThis as any).G.graphData().nodes.filter((n: any) => n.fx !== undefined).length)).toBe(0);
    await page.evaluate(() => void (globalThis as any).G.d3ReheatSimulation());
    await page.waitForTimeout(1500);
    const far = (a: typeof start, b: typeof start) => a.map((n, i) => ({ id: n.id, by: Math.hypot(n.x - b[i].x, n.y - b[i].y) }));
    expect(Math.max(...far(start, await places()).map((n) => n.by))).toBeLessThan(0.05);
    // Pages without links are close together: after a small push they go back to their place instead of moving apart
    await page.evaluate(() => { const g = (globalThis as any).G; g.graphData().nodes.forEach((n: any, i: number) => { if (n.alone) n.x += i % 2 ? 1 : -1; }); g.d3ReheatSimulation(); });
    await page.waitForTimeout(1500);
    expect(Math.max(...far(start, await places()).filter((n) => n.id.includes("note-")).map((n) => n.by))).toBeLessThan(1);
    const id = "wiki/trip-0/trip-0.md";
    const at = await spot(id);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x + (at.x > 640 ? -90 : 90), at.y + 60, { steps: 15 });
    await page.waitForTimeout(900);
    const held = far(start, await places());
    await page.mouse.up();
    const average = (of: typeof held) => of.reduce((sum, n) => sum + n.by, 0) / of.length;
    const own = average(held.filter((n) => n.id !== id && n.id.includes("trip-0"))), others = held.filter((n) => /trip-[12]/.test(n.id));
    expect(others.filter((n) => n.by > 1).length / others.length).toBeGreaterThan(0.6);
    expect(own).toBeGreaterThan(2 * average(others));
    // The page goes back a little when it is let go, like in the usual graph
    const dropped = (await places()).find((n) => n.id === id)!;
    await page.waitForTimeout(1500);
    const after = (await places()).find((n) => n.id === id)!;
    expect(Math.hypot(dropped.x - after.x, dropped.y - after.y)).toBeGreaterThan(5);
    expect(wrong).toEqual([]);
  });

  it("untangles again when the pages shown or the window change", async () => {
    await openTangled();
    await untangle();
    await page.locator("#legend button", { hasText: "Imported sources" }).click();
    await page.waitForTimeout(300);
    await page.waitForFunction(() => !(globalThis as any).arranging);
    await page.waitForTimeout(1500);
    expect((await places()).some((n) => n.id.startsWith("raw/"))).toBe(false);
    expect(await messy()).toMatchObject({ crossings: 0, covered: 0 });
    // An app saves a page with links while the graph is untangled
    await new FolderStore(kb).save(async (d) => { await d.write("wiki/trip-1/trip-1-ferry.md", "---\ntype: topic\n---\n\n# Ferry\n\n[[trip-1]] [[trip-1-day-0]]\n"); });
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForFunction(() => { const w = globalThis as any; return !w.arranging && w.G.graphData().nodes.some((n: any) => n.id.includes("ferry") && n.zone); });
    await page.waitForTimeout(1500);
    expect((await places()).every((n) => Number.isFinite(n.x) && Number.isFinite(n.y))).toBe(true);
    expect(await messy()).toMatchObject({ crossings: 0, covered: 0 });
    await page.setViewportSize({ width: 1000, height: 1000 });
    await page.waitForTimeout(500);
    await page.waitForFunction(() => !(globalThis as any).arranging);
    await page.waitForTimeout(1500);
    await allInside();
    expect(wrong).toEqual([]);
  });

  it("untangles a memory of a few pages, and one with many pages and no links", async () => {
    await trip();
    await open();
    await page.locator("#graph canvas").waitFor();
    await untangle();
    expect(await messy()).toMatchObject({ crossings: 0, covered: 0 });
    await new FolderStore(kb).save(async (d) => {
      await d.write("wiki/greece/greece.md", "# Greece\n");
      for (let i = 0; i < 200; i++) await d.write(`wiki/note-${i}/note-${i}.md`, `# A page about something ${i}\n`);
    });
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForFunction(() => { const w = globalThis as any; return !w.arranging && w.G.graphData().nodes.length > 200; });
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => (globalThis as any).G.graphData().links.length)).toBe(0);
    await allInside();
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
    await page.waitForTimeout(5000);
    // Dull until the mouse is on the page
    expect(await red()).toBe(0);
    const at = await spot("wiki/greece/greece.md");
    await page.mouse.move(at.x, at.y);
    await page.waitForTimeout(300);
    expect(await red()).toBeGreaterThan(5);
    await page.locator("#left button.row", { hasText: "Greece" }).click();
    const old = page.locator("#right .entries li");
    await old.filter({ hasText: "We go to Naxos in June." }).waitFor();
    expect(await old.count()).toBe(1);
    expect(await old.innerText()).toContain("Replaced by: We go to Paros in June.");
    expect(wrong).toEqual([]);
  });

  it("makes the name of the page under the mouse stand out from the names of the pages linked to it", async () => {
    await openGraph();
    const at = await spot("wiki/greece/greece.md");
    await page.mouse.move(at.x, at.y);
    await page.waitForTimeout(300);
    // Draws the names once more and notes how each one is written
    const names = await page.evaluate(() => {
      const w = globalThis as any, ctx = document.querySelector<HTMLCanvasElement>("#graph canvas")!.getContext("2d")!, write = ctx.fillText, out: Array<{ text: string; color: string; font: string }> = [];
      ctx.fillText = (text: string) => void out.push({ text, color: String(ctx.fillStyle), font: ctx.font });
      w.drawLabels(ctx, w.G.zoom());
      ctx.fillText = write;
      return out;
    });
    const main = names.find((n) => n.text === "Greece")!, others = names.filter((n) => n !== main);
    expect(others.length).toBeGreaterThan(3);
    expect(main.font).toContain("600");
    for (const n of others) {
      expect(n.font).not.toContain("600");
      expect(n.color).not.toBe(main.color);
    }
    expect(wrong).toEqual([]);
  });

  // Is the picture of the graph changing by itself?
  async function moves() {
    const picture = () => page.evaluate(() => document.querySelector<HTMLCanvasElement>("#graph canvas")!.toDataURL());
    const first = await picture();
    await page.waitForTimeout(250);
    return first !== await picture();
  }

  it("runs a light along the links of the page under the mouse, and stops when the mouse leaves", async () => {
    await openGraph();
    expect(await moves()).toBe(false);
    const at = await spot("wiki/greece/greece.md");
    await page.mouse.move(at.x, at.y);
    await page.waitForTimeout(300);
    expect(await moves()).toBe(true);
    await page.mouse.move(2, 2);
    await page.waitForTimeout(300);
    expect(await moves()).toBe(false);
    expect(wrong).toEqual([]);
  });

  it("sends a few waves from the pages with a serious problem, then stops", async () => {
    await trip();
    await new FolderStore(kb).save((d) => d.write("wiki/greece/greece-bus.md", "---\ntype: topic\n---\n\n# Bus\n\nSee [[greece]] and [[no-such-page]].\n"));
    await open();
    await page.locator("#graph canvas").waitFor();
    const waving = () => page.evaluate(() => (globalThis as any).G.graphData().nodes.filter((n: any) => (globalThis as any).wave(n) !== null).map((n: any) => n.id));
    await page.waitForFunction(() => (globalThis as any).G.graphData().nodes.some((n: any) => (globalThis as any).wave(n) !== null));
    expect(await waving()).toEqual(["wiki/greece/greece-bus.md"]);
    await page.waitForTimeout(9000);
    expect(await waving()).toEqual([]);
    expect(await moves()).toBe(false);
    expect(wrong).toEqual([]);
  });

  it("does not animate the graph when the computer asks for less motion", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await trip();
    await new FolderStore(kb).save((d) => d.write("wiki/greece/greece-bus.md", "---\ntype: topic\n---\n\n# Bus\n\nSee [[greece]] and [[no-such-page]].\n"));
    await open();
    await page.locator("#graph canvas").waitFor();
    await page.waitForTimeout(600);
    expect(await moves()).toBe(false);
    const at = await spot("wiki/greece/greece.md");
    await page.mouse.move(at.x, at.y);
    await page.waitForTimeout(300);
    expect(await moves()).toBe(false);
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
    for (const b of [...await page.locator("#legend button").all(), ...await page.locator("#modes button").all(), page.locator("#untangle"), page.locator("#fit")]) {
      const at = (await b.boundingBox())!;
      expect(at.x + at.width, await b.innerText()).toBeLessThan(stage.x + stage.width - 14);
    }
    expect(await page.locator("#modes").evaluate((m) => m.scrollWidth - m.clientWidth)).toBe(0);
    // The two buttons on the right cover none of the others, at any width. Linux and Mac have other fonts, and some are
    // as wide as Verdana
    for (const [font, width] of ["", "Verdana"].flatMap((f) => [905, 1000, 1080, 1130, 1185, 1205, 1235, 1250, 1262, 1290].map((w) => [f, w] as const))) {
      await page.setViewportSize({ width, height: 727 });
      await page.evaluate((f) => { document.body.style.fontFamily = f; }, font);
      const covered = await page.evaluate(() => {
        // The longest text of the button
        document.getElementById("untangle")!.textContent = (globalThis as any).L.untangling;
        const at = (id: string) => document.getElementById(id)!.getBoundingClientRect(), c = at("corner");
        return ["modes", "near-label", "caption", "legend"].filter((id) => { const o = at(id); return o.right > c.left && o.left < c.right && o.bottom > c.top && o.top < c.bottom; });
      });
      expect(covered, `at ${width} ${font}`).toEqual([]);
    }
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
