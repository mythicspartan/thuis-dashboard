// Kleine server zonder dependencies: serveert public/ en proxyt /api/chat naar Claude.
// Start:  ANTHROPIC_API_KEY=sk-... node server.js   (zonder sleutel: demo-modus)
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "public");
const PORT = process.env.PORT || 3000;
const MODEL = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
const KEY = process.env.ANTHROPIC_API_KEY;

const SYSTEM = `Je bent Claude, de spraakassistent van dit thuis-dashboard.
Je antwoorden worden hardop voorgelezen, dus:
- Antwoord in het Nederlands, tenzij de gebruiker een andere taal spreekt.
- Hou het kort: één tot drie zinnen.
- Geen markdown, lijstjes, emoji's of URL's; schrijf getallen en tijden zoals je ze zou uitspreken.
- Als je iets niet weet of niet kunt doen (zoals apparaten in huis bedienen), zeg dat eerlijk.`;

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };

async function chat(messages) {
  if (!KEY) {
    const last = messages.at(-1)?.content ?? "";
    return `Demo-modus: ik heb je gehoord. Je zei: ${last}. Zet ANTHROPIC_API_KEY om echt met mij te praten.`;
  }
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: 400, system: SYSTEM, messages }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data?.error?.message || `API-fout ${r.status}`);
  return data.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
}

http.createServer(async (req, res) => {
  try {
    if (req.method === "POST" && req.url === "/api/chat") {
      let body = "";
      for await (const c of req) { body += c; if (body.length > 1e5) throw new Error("te groot"); }
      const { messages } = JSON.parse(body);
      if (!Array.isArray(messages) || !messages.length) throw new Error("geen berichten");
      const clean = messages.slice(-20).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content) }));
      const reply = await chat(clean);
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ reply }));
    }
    const path = req.url.split("?")[0];
    const file = normalize(join(ROOT, path === "/" ? "index.html" : path));
    if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    const buf = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
    res.end(buf);
  } catch (e) {
    const notFound = e.code === "ENOENT";
    res.writeHead(notFound ? 404 : 500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: notFound ? "niet gevonden" : e.message }));
  }
}).listen(PORT, () => console.log(`Spraakassistent op http://localhost:${PORT} (${KEY ? MODEL : "demo-modus"})`));
