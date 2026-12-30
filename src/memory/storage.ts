// What the memory rules know about where the files live: they read through Files and hand every
// change over in one Draft. Everything uses relative paths like "wiki/home/home.md", so a cloud drive
// can replace the local folder without touching the rules

export interface Files {
  // Shown to the model, e.g. the folder path
  readonly label: string;
  // Every file, as relative paths with forward slashes. Hidden folders are skipped, hidden files are not
  list(): Promise<string[]>;
  read(rel: string): Promise<string>;
  exists(rel: string): Promise<boolean>;
  // Does this folder of the computer exist? Only a store on a computer can say
  hasFolder?(abs: string): Promise<boolean>;
}

export interface Storage {
  // Everything fn reads is from the same moment
  view<T>(fn: (files: Files) => Promise<T>): Promise<T>;
  // Saves all the changes of fn, or none. When a page changed meanwhile fn runs again from fresh
  // texts, so it must touch nothing but the draft
  save<T>(fn: (draft: Draft) => Promise<T>): Promise<T>;
}

// One file to change. null: the file is not there, before or after
export interface Change {
  rel: string;
  before: string | null;
  text: string | null;
}

// Changes waiting to be saved. Reading from it gives the memory as it will be after them
export class Draft implements Files {
  // The text of each page when it was read, so the store can tell if someone changed it since then.
  // null: the page did not exist
  private seen = new Map<string, string | null>();
  private listed: Set<string> | null = null;
  private staged = new Map<string, string | null>();

  constructor(private files: Files) {}

  get label(): string {
    return this.files.label;
  }

  hasFolder(abs: string): Promise<boolean> {
    return this.files.hasFolder?.(abs) ?? Promise.resolve(true);
  }

  async list(): Promise<string[]> {
    this.listed ??= new Set(await this.files.list());
    const out = new Set(this.listed);
    for (const [rel, text] of this.staged) text === null ? out.delete(rel) : out.add(rel);
    return [...out];
  }

  async read(rel: string): Promise<string> {
    const text = this.staged.has(rel) ? this.staged.get(rel) : await this.original(rel);
    if (text == null) throw new Error(`${rel} does not exist`);
    return text;
  }

  async exists(rel: string): Promise<boolean> {
    if (this.staged.has(rel)) return this.staged.get(rel) !== null;
    // The list can miss a file that exists: a link, or Log.md on a disk that ignores upper and lower case.
    // write does not check this on purpose: for a file the code did not know about, the store then
    // refuses the save instead of overwriting it
    if ((await this.original(rel)) === null && (await this.files.exists(rel))) this.seen.set(rel, await this.files.read(rel));
    return this.seen.get(rel) !== null;
  }

  async write(rel: string, text: string): Promise<void> {
    await this.original(rel);
    this.staged.set(rel, text);
  }

  async move(from: string, to: string): Promise<void> {
    if (await this.exists(to)) throw new Error(`${to} already exists`);
    await this.write(to, await this.read(from));
    await this.remove(from);
  }

  async remove(rel: string): Promise<void> {
    await this.original(rel);
    this.staged.set(rel, null);
  }

  changes(): Change[] {
    return [...this.staged].map(([rel, text]) => ({ rel, before: this.seen.get(rel)!, text })).filter((c) => c.before !== c.text);
  }

  private async original(rel: string): Promise<string | null> {
    if (!this.seen.has(rel)) {
      const there = this.listed ? this.listed.has(rel) : await this.files.exists(rel);
      this.seen.set(rel, there ? await this.files.read(rel) : null);
    }
    return this.seen.get(rel)!;
  }
}
