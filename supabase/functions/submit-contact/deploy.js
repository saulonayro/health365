// server/contact.mjs
var origins = /* @__PURE__ */ new Set(["https://health365-homologacao.pages.dev", "https://localhost", "capacitor://localhost", "http://localhost:5500", "http://127.0.0.1:5500"]);
var hosts = /* @__PURE__ */ new Set(["health365-homologacao.pages.dev", "localhost", "127.0.0.1"]);
function contactPayload(v) {
  if (!v || typeof v !== "object" || Array.isArray(v) || Object.keys(v).some((k) => !["nome", "email", "mensagem", "turnstileToken"].includes(k))) return null;
  if (["nome", "email", "mensagem", "turnstileToken"].some((k) => typeof v[k] !== "string")) return null;
  if (v.nome.length > 120 || v.email.length > 254 || v.mensagem.length > 5e3 || v.turnstileToken.length < 20 || v.turnstileToken.length > 4096) return null;
  const { turnstileToken } = v, nome = v.nome.trim(), email = v.email.trim().toLowerCase(), mensagem = v.mensagem.trim();
  return nome.length >= 2 && mensagem.length >= 10 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? { nome, email, mensagem, turnstileToken } : null;
}
function createContactHandler(config, { fetch: fetcher = globalThis.fetch } = {}) {
  return async (request) => {
    const origin = request.headers.get("origin");
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...origins.has(origin) ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {}
    };
    const reply = (status, error) => new Response(JSON.stringify(status === 201 ? { success: true } : { error }), { status, headers });
    if (origin && !origins.has(origin)) return reply(403, "origin_not_allowed");
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...headers, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info" } });
    if (request.method !== "POST") return reply(405, "method_not_allowed");
    if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(415, "invalid_content_type");
    if (!config.url || !config.serviceKey || !config.turnstileSecret) return reply(503, "contact_not_configured");
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12e3)]);
    try {
      const reader = request.body?.getReader();
      let size = 0, parts = [];
      if (reader) while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 32768) {
          await reader.cancel();
          return reply(413, "payload_too_large");
        }
        parts.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const p of parts) {
        bytes.set(p, offset);
        offset += p.length;
      }
      const payload = contactPayload(JSON.parse(new TextDecoder().decode(bytes)));
      if (!payload) return reply(400, "invalid_payload");
      const verification = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: new URLSearchParams({ secret: config.turnstileSecret, response: payload.turnstileToken }), signal });
      const challenge = verification.ok ? await verification.json() : null;
      if (challenge?.success !== true || !hosts.has(challenge.hostname)) return reply(400, "human_verification_failed");
      const adminHeaders = { apikey: config.serviceKey, ...config.serviceKey.startsWith("sb_secret_") ? {} : { Authorization: `Bearer ${config.serviceKey}` }, "Content-Type": "application/json" };
      let userId = null;
      const auth = request.headers.get("authorization");
      if (auth) {
        const token = auth.match(/^Bearer\s+(\S+)$/i)?.[1];
        if (!token) return reply(401, "invalid_session");
        const authResponse = await fetcher(`${config.url}/auth/v1/user`, { headers: { apikey: config.serviceKey, Authorization: `Bearer ${token}` }, signal });
        if (!authResponse.ok) return reply(401, "invalid_session");
        const user = await authResponse.json();
        if (typeof user.id !== "string") return reply(401, "invalid_session");
        userId = user.id;
      }
      const quota = await fetcher(`${config.url}/rest/v1/rpc/claim_contact_budget`, { method: "POST", headers: adminHeaders, body: "{}", signal });
      if (!quota.ok) return reply(503, "contact_unavailable");
      if (await quota.json() !== true) return reply(429, "rate_limited");
      const response = await fetcher(`${config.url}/rest/v1/contact_messages`, { method: "POST", headers: adminHeaders, body: JSON.stringify({ nome: payload.nome, email: payload.email, mensagem: payload.mensagem, user_id: userId }), signal });
      return response.ok ? reply(201) : reply(503, "contact_unavailable");
    } catch {
      return reply(503, "contact_unavailable");
    }
  };
}

// supabase/functions/submit-contact/index.ts
var keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
Deno.serve(createContactHandler({ url: Deno.env.get("SUPABASE_URL"), serviceKey: keys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), turnstileSecret: Deno.env.get("TURNSTILE_SECRET_KEY") }));
