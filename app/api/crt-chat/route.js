import { requireIdentity } from "../../../cursor/identity.js";
import {
  allowWrite,
  buildSystemPrompt,
  chatCompletionsUrl,
  createLimiter,
  extractContent,
  providerErrorMessage,
  resolveAiConfig,
  sampleReply,
  sanitizeContext,
  trimMessages,
} from "../../../lib/chat-policy.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const limiter = createLimiter();
const JSON_HEADERS = { "content-type": "application/json", "cache-control": "private, no-store" };

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

async function viewer(request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) {
    const headers = new Headers(identity.headers);
    headers.set("cache-control", "private, no-store");
    return { error: new Response(await identity.text(), { status: identity.status, headers }) };
  }
  if (identity.kind !== "person" && identity.kind !== "key") {
    return { error: json(401, { error: "unauthorized" }) };
  }
  return { identity };
}

export async function GET(request) {
  const gate = await viewer(request);
  if (gate.error) return gate.error;
  const cfg = resolveAiConfig(process.env);
  if (!cfg.ok) return json(500, { available: true, error: cfg.error });
  return json(200, {
    available: true,
    ready: cfg.ready,
    sample: !cfg.ready,
    model: cfg.model,
    provider: cfg.provider,
  });
}

export async function POST(request) {
  const gate = await viewer(request);
  if (gate.error) return gate.error;
  if (!allowWrite(request.headers)) {
    return json(403, { error: "CRT chat only accepts questions from this practice desk." });
  }
  let raw = "";
  try {
    raw = await request.text();
  } catch {
    return json(400, { error: "Could not read the question." });
  }
  if (raw.length > 48000) return json(413, { error: "That question and chart context are too large." });
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: "The question was not valid JSON." });
  }
  const messages = trimMessages(body && body.messages);
  const last = messages[messages.length - 1];
  if (!last || last.role !== "user") return json(400, { error: "Ask a question about the CRTs on the chart." });
  const context = sanitizeContext(body && body.context);
  const cfg = resolveAiConfig(process.env);
  if (!cfg.ok) return json(500, { error: cfg.error });

  const slot = limiter.take(gate.identity.sub);
  if (!slot.ok) return json(429, { error: slot.error });
  try {
    if (!cfg.ready) {
      return json(200, {
        reply: sampleReply(last.content, context),
        sample: true,
        model: cfg.model,
        provider: cfg.provider,
      });
    }
    const reply = await complete(cfg, messages, context);
    return json(200, { reply, sample: false, model: cfg.model, provider: cfg.provider });
  } catch (err) {
    const status = err && err.statusCode ? err.statusCode : 502;
    const message = err && err.publicMessage ? err.publicMessage : "The chat could not get an answer. Try again.";
    return json(status, { error: message });
  } finally {
    slot.release();
  }
}

async function complete(cfg, messages, context) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch(chatCompletionsUrl(cfg.baseUrl), {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + cfg.apiKey,
      },
      body: JSON.stringify({
        model: cfg.model,
        max_tokens: 700,
        messages: [{ role: "system", content: buildSystemPrompt(context) }, ...messages],
      }),
    });
    // The abort signal covers the body too. Clearing the timer before this read
    // would let a provider that sent headers stall the reply with no limit.
    const text = await res.text();
    if (!res.ok) throw publicError(502, providerErrorMessage(res.status));
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw publicError(502, "The AI provider returned an unexpected response.");
    }
    let content = extractContent(data);
    if (!content) throw publicError(502, "The AI provider returned an empty answer.");
    if (cfg.apiKey && cfg.apiKey.length >= 6) content = content.split(cfg.apiKey).join("[redacted]");
    return content.slice(0, 8000);
  } catch (err) {
    if (err && err.publicMessage) throw err;
    const aborted = err && err.name === "AbortError";
    throw publicError(502, aborted ? "The AI provider took too long. Try again." : "Could not reach the AI provider.");
  } finally {
    clearTimeout(timer);
  }
}

function publicError(statusCode, publicMessage) {
  const err = new Error(publicMessage);
  err.statusCode = statusCode;
  err.publicMessage = publicMessage;
  return err;
}
