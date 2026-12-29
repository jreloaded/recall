// Recall opens with no window, so when it cannot start it says why on a page
import { promises as fs } from "node:fs";
import { openBrowser } from "../computer/install.js";
import type { Lang } from "../memory/labels.js";
import { inHome } from "../store/home.js";
import { problemPage } from "../ui/problem-page.js";

// message: what is wrong, null when nobody knows
export async function showProblem(message: string | null, lang: Lang, browser = true): Promise<void> {
  const file = inHome("problem.html");
  await fs.writeFile(file, problemPage(message, lang, inHome("errors.log")));
  if (browser) openBrowser(file);
}
