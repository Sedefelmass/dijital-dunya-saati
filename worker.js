// Dijital Dünya Saati – Yapay Zekâ sunucusu (Cloudflare Worker + Workers AI)
// Sitedeki "Yapay Zeka" sayfası sorularını buraya gönderir; Worker modeli çalıştırıp cevabı döner.
// API anahtarı gerekmez, Workers AI "AI" bağlantısı (binding) üzerinden çalışır.

// Hangi sitelerin bu sunucuyu kullanabileceği (kendi GitHub Pages adresin):
const ALLOWED_ORIGINS = ["https://sedefelmass.github.io"];

// Sırayla denenecek modeller (Workers Free planında kullanılabilen modeller):
const MODELS = ["@cf/google/gemma-4-26b-a4b-it", "@cf/zai-org/glm-4.7-flash"];

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed =
      ALLOWED_ORIGINS.includes(origin) ||
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

    const cors = {
      "Access-Control-Allow-Origin": allowed ? origin : ALLOWED_ORIGINS[0],
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
    };
    const json = (obj, status = 200) =>
      new Response(JSON.stringify(obj), {
        status,
        headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
      });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return json({ error: "Sadece POST kabul edilir." }, 405);
    if (!allowed) return json({ error: "Bu adresin kullanım izni yok." }, 403);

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
    for (const model of MODELS) {
      try {
        const r = await env.AI.run(model, { messages, max_completion_tokens: 800, temperature });
        const text =
          (r && r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content) ||
          (r && r.response) ||
          "";
        if (String(text).trim()) return json({ text: String(text).trim(), model });
        lastError = "Model boş cevap verdi.";
      } catch (e) {
        lastError = String((e && e.message) || e);
      }
    }
    return json({ error: "Cevap alınamadı: " + lastError }, 502);
  },
};