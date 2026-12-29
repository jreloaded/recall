// The page a person sees when Recall cannot start. It is a file, so it needs no Recall to open

const TEXTS = {
  en: {
    title: "Recall did not open",
    unknown: "Recall did not answer in time.",
    safe: "Nothing in your memory has changed.",
    todo: "Open Recall again. If it happens again, restart the computer and try once more.",
    help: "Still not working? Open an issue and, if this file is there, attach it. It holds no text from your memory:",
    link: "Open an issue",
  },
  it: {
    title: "Recall non si è aperto",
    unknown: "Recall non ha risposto in tempo.",
    safe: "Nella tua memoria non è cambiato niente.",
    todo: "Apri di nuovo Recall. Se succede ancora, riavvia il computer e riprova.",
    help: "Non funziona ancora? Apri una segnalazione e, se c'è, allega questo file. Non contiene testi della tua memoria:",
    link: "Apri una segnalazione",
  },
};

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function problemPage(message: string | null, lang: keyof typeof TEXTS, log: string): string {
  const t = TEXTS[lang];
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.title}</title>
<style>
  :root { color-scheme:light dark; }
  body { max-width:560px; margin:12vh auto 0; padding:0 24px; font:16px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  h1 { font-size:26px; line-height:1.25; margin:0 0 16px; }
  .why { border:1px solid; border-radius:8px; padding:12px 16px; overflow-wrap:anywhere; }
  code { overflow-wrap:anywhere; }
</style>
</head>
<body>
<h1>${t.title}</h1>
<p class="why">${escape(message ?? t.unknown)}</p>
<p>${t.safe}</p>
<p>${t.todo}</p>
<p>${t.help} <code>${escape(log)}</code></p>
<p><a href="https://github.com/jreloaded/recall/issues">${t.link}</a></p>
</body>
</html>
`;
}
