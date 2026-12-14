// Dijital Dünya Saati – Sunucu (Cloudflare Worker + Workers AI + D1 veritabanı)
// Uçlar:
//   POST /                 → yapay zekâ cevabı (soru D1'e de kaydedilir)
//   POST /api/meetings     → toplantı planı kaydeder, {id} döner
//   GET  /api/meetings?id= → kayıtlı planı getirir
//   GET  /api/stats        → veritabanındaki kayıt sayıları
// Gerekli bağlantılar (binding): AI (Workers AI) ve DB (D1, adı "DB").

const ALLOWED_ORIGINS = ["https://sedefelmass.github.io"];

// Sırayla denenir; sonuncusu yedek modeldir.
const MODELS = [
  { id: "@cf/google/gemma-4-26b-a4b-it", tokens: "max_completion_tokens" },
  { id: "@cf/zai-org/glm-4.7-flash", tokens: "max_completion_tokens" },
  { id: "@cf/meta/llama-3.1-8b-instruct", tokens: "max_tokens" },
];

const validTz = (tz) => {
  if (typeof tz !== "string" || tz.length > 40) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; }
};
const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => (x % 36).toString(36)).join("");

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    const allowed =
      ALLOWED_ORIGINS.includes(origin) ||
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

    const cors = {
      "Access-Control-Allow-Origin": allowed ? origin : ALLOWED_ORIGINS[0],
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
    };
    const json = (obj, status = 200) =>
      new Response(JSON.stringify(obj), {
        status,
        headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
      });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (!allowed) return json({ error: "Bu adresin kullanım izni yok." }, 403);

    const url = new URL(request.url);

    // ---- Veritabanı uçları ----
    if (url.pathname === "/api/stats" && request.method === "GET") {
      if (!env.DB) return json({ error: "Veritabanı bağlı değil." }, 503);
      try {
        const r = await env.DB.prepare(
          "SELECT (SELECT COUNT(*) FROM meetings) AS meetings, (SELECT COUNT(*) FROM ai_log) AS questions"
        ).first();
        return json({ meetings: r.meetings, questions: r.questions });
      } catch (e) { return json({ error: "Veritabanı hatası." }, 500); }
    }

    if (url.pathname === "/api/meetings") {
      if (!env.DB) return json({ error: "Veritabanı bağlı değil." }, 503);

      if (request.method === "GET") {
        const id = (url.searchParams.get("id") || "").slice(0, 16);
        if (!/^[a-z0-9]{4,16}$/.test(id)) return json({ error: "Geçersiz plan numarası." }, 400);
        try {
          const row = await env.DB.prepare("SELECT title, date, tzs, slots FROM meetings WHERE id = ?").bind(id).first();
          if (!row) return json({ error: "Plan bulunamadı." }, 404);
          return json({ title: row.title, date: row.date, tzs: JSON.parse(row.tzs), slots: JSON.parse(row.slots) });
        } catch (e) { return json({ error: "Veritabanı hatası." }, 500); }
      }

      if (request.method === "POST") {
        let b;
        try { b = await request.json(); } catch { return json({ error: "Geçersiz istek." }, 400); }
        const title = String(b.title || "").trim().slice(0, 60);
        const date = String(b.date || "");
        const tzs = Array.isArray(b.tzs) ? b.tzs : [];
        const slots = Array.isArray(b.slots) ? b.slots : [];
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: "Geçersiz tarih." }, 400);
        if (tzs.length < 2 || tzs.length > 5 || !tzs.every(validTz)) return json({ error: "2–5 geçerli ülke gerekli." }, 400);
        if (slots.length > 3 || !slots.every((x) => Number.isFinite(x))) return json({ error: "Geçersiz saat listesi." }, 400);
        const id = newId();
        try {
          await env.DB.prepare("INSERT INTO meetings (id, title, date, tzs, slots, created_at) VALUES (?, ?, ?, ?, ?, ?)")
            .bind(id, title, date, JSON.stringify(tzs), JSON.stringify(slots), Date.now()).run();
          return json({ id });
        } catch (e) { return json({ error: "Kayıt yapılamadı." }, 500); }
      }
      return json({ error: "Desteklenmeyen yöntem." }, 405);
    }

    // ---- Yapay zekâ ----
    if (request.method !== "POST") return json({ error: "Sadece POST kabul edilir." }, 405);

    let body;
    try { body = await request.json(); } catch { return json({ error: "Geçersiz istek." }, 400); }

    const system = String(body.system || "").slice(0, 2000);
    const prompt = String(body.prompt || "").slice(0, 8000);
    if (!prompt.trim()) return json({ error: "Soru boş." }, 400);

    const temperature = Math.min(1, Math.max(0, Number(body.temperature ?? 0.3) || 0.3));
    const messages = [];
    if (system.trim()) messages.push({ role: "system", content: system });
    messages.push({ role: "user", content: prompt });

    let lastError = "";
    for (const m of MODELS) {
      try {
        const r = await env.AI.run(m.id, { messages, [m.tokens]: 800, temperature });
        const text =
          (r && r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content) ||
          (r && r.response) ||
          "";
        if (String(text).trim()) {
          if (env.DB) {
            // Sorunun yalnızca "Soru:" satırı kaydedilir (veri bloğu kaydedilmez).
            const q = (prompt.split("\n\n")[0] || "").slice(0, 200);
            const log = env.DB.prepare("INSERT INTO ai_log (q, model, created_at) VALUES (?, ?, ?)")
              .bind(q, m.id, Date.now()).run().catch(() => {});
            ctx && ctx.waitUntil ? ctx.waitUntil(log) : await log;
          }
          return json({ text: String(text).trim(), model: m.id });
        }
        lastError = "Model boş cevap verdi.";
      } catch (e) {
        lastError = String((e && e.message) || e);
      }
    }
    return json({ error: "Cevap alınamadı: " + lastError }, 502);
  },
};