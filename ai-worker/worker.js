// Zestcare AI — a tiny Cloudflare Worker that answers health questions with Workers AI (free daily allowance).
// Only the Zestcare website may call it; requests are size-limited and rate-limited per visitor. Nothing is stored.
// © 2026 Abhiram Upadrashta · Mr Zestaro & Co · MIT
const ALLOWED = ["https://zestaro.foo.ng", "http://localhost:8765", "https://appassets.androidplatform.net"];
export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const cors = { "Access-Control-Allow-Origin": ALLOWED.includes(origin) ? origin : ALLOWED[0], "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Vary": "Origin" };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (req.method !== "POST" || !ALLOWED.includes(origin)) return new Response("Zestcare AI", { status: 403, headers: cors });
    if (env.LIMITER) { const { success } = await env.LIMITER.limit({ key: req.headers.get("CF-Connecting-IP") || "x" }); if (!success) return new Response(JSON.stringify({ error: "Too many questions — please wait a minute." }), { status: 429, headers: { ...cors, "Content-Type": "application/json" } }); }
    let body; try { body = await req.json(); } catch { return new Response("Bad request", { status: 400, headers: cors }); }
    const messages = (Array.isArray(body.messages) ? body.messages : []).slice(-9)
      .filter(m => ["system", "user", "assistant"].includes(m.role) && typeof m.content === "string")
      .map(m => ({ role: m.role, content: m.content.slice(0, m.role === "system" ? 9000 : 2000) }));
    if (!messages.some(m => m.role === "user")) return new Response("Bad request", { status: 400, headers: cors });
    try {
      const stream = await env.AI.run(env.MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast", { messages, stream: true, max_tokens: 700, temperature: 0.3 });
      return new Response(stream, { headers: { ...cors, "Content-Type": "text/event-stream", "Cache-Control": "no-store" } });
    } catch (e) {
      return new Response(JSON.stringify({ error: "The AI is busy right now (daily free limit may be used up). Please try again later." }), { status: 503, headers: { ...cors, "Content-Type": "application/json" } });
    }
  },
};
