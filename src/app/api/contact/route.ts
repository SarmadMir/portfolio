import { CONTACT_LIMITS, validateContact, type ContactErrors, type ContactValues } from "@/lib/contact";
import { createRateLimiter } from "@/lib/rate-limit";

/**
 * The contact form's endpoint. Sends the message through Resend with the
 * visitor as reply-to. The key and the addresses are server-only; when they
 * are not set the form reports that it could not send. The site owner's
 * address never reaches the browser.
 *
 * Two kinds of caller. The page's script posts JSON and gets JSON back. The
 * form itself posts urlencoded when scripts are off (or have not loaded yet);
 * that gets a 303 to /contact/sent or /contact/not-sent, with the same checks.
 *
 * Abuse control, in the order a request meets it: the Origin must be this
 * site's own, the body must be JSON or a form, the fields must be valid, and one
 * address may send five messages in ten minutes. That last limit lives in
 * this instance's memory, so it is per instance (a cold start forgets it):
 * the deploy should add a Vercel Firewall rate-limit rule on /api/contact.
 */

const limiter = createRateLimiter({ limit: 5, windowMs: 10 * 60 * 1000 });
const PROVIDER_TIMEOUT_MS = 8000;
/**
 * The longest valid message, written the most expensive way, and a little room: a form post writes each
 * character outside ASCII as up to three %XX escapes (9 bytes for one UTF-16 unit), so 5,520 characters of
 * Chinese or Urdu come to about 50 KB. Anything larger cannot be a valid message.
 */
const MAX_BODY_BYTES = (CONTACT_LIMITS.name + CONTACT_LIMITS.email + CONTACT_LIMITS.message) * 9 + 1024;

const text = (value: unknown) => (typeof value === "string" ? value : "");
const fail = (status: number, error: string, headers?: HeadersInit) => Response.json({ ok: false, error }, { status, headers });

/** How a request wants to be answered: JSON for the page's script, a redirect for a plain form post. */
type Reply = { ok: () => Response; refuse: (status: number, error: string, headers?: HeadersInit) => Response; invalid: (errors: ContactErrors) => Response };
const json: Reply = {
  ok: () => Response.json({ ok: true }),
  refuse: fail,
  invalid: (errors) => Response.json({ ok: false, error: "invalid", errors }, { status: 400 }),
};
const redirect = (to: string) => new Response(null, { status: 303, headers: { Location: to } });
const page: Reply = {
  ok: () => redirect("/contact/sent"),
  refuse: () => redirect("/contact/not-sent"),
  invalid: () => redirect("/contact/not-sent"),
};

/**
 * Whether the request comes from one of this site's own pages: the host in Origin is the host the
 * request was sent to (x-forwarded-host behind a proxy, else Host, else the URL's). The scheme is
 * not compared, because a proxy may hand the app an http URL for an https page.
 */
function sameSite(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  const served = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host") || new URL(request.url).host;
  return host === served;
}

/** The first address of x-forwarded-for, else x-real-ip. */
function clientAddress(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}

/** The body as text, or null (and the stream cancelled) as soon as it passes `limit` bytes. */
async function readLimited(request: Request, limit: number): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function POST(request: Request) {
  // A browser always sends Origin on a cross-site POST. Only this site's own pages may use the endpoint.
  if (!sameSite(request)) return fail(403, "forbidden");
  // Only this site's own form can send these: JSON from its script, urlencoded from the form itself.
  const type = request.headers.get("content-type")?.toLowerCase() ?? "";
  const asForm = type.startsWith("application/x-www-form-urlencoded");
  if (!asForm && !type.startsWith("application/json")) return fail(415, "unsupported");
  const reply = asForm ? page : json;

  // Size before anything is parsed: the declared length first, then the bytes as they arrive (a missing
  // or false content-length must not let a large body through, and a chunked one is never buffered whole).
  const declared = request.headers.get("content-length");
  // A form post is answered with the not-sent page, never raw JSON.
  if (declared !== null) {
    if (!/^\d+$/.test(declared)) return reply.refuse(400, "invalid");
    if (Number(declared) > MAX_BODY_BYTES) return reply.refuse(413, "too-large");
  }
  const raw = await readLimited(request, MAX_BODY_BYTES);
  if (raw === null) return reply.refuse(413, "too-large");

  let body: Record<string, unknown>;
  if (asForm) {
    body = Object.fromEntries(new URLSearchParams(raw));
  } else {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return fail(400, "invalid");
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return fail(400, "invalid");
    body = parsed as Record<string, unknown>;
  }

  // A field people never see. Whatever fills it is not a person: answer as if it went through.
  if (text(body.company) !== "") return reply.ok();

  const values: ContactValues = { name: text(body.name), email: text(body.email), message: text(body.message) };
  const errors = validateContact(values);
  if (Object.keys(errors).length > 0) return reply.invalid(errors);

  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const to = process.env.CONTACT_TO_EMAIL;
  if (!key || !from || !to) return reply.refuse(503, "not-configured");

  const address = clientAddress(request);
  const wait = limiter.retryAfter(address);
  if (wait > 0) return reply.refuse(429, "rate-limited", { "Retry-After": String(wait) });
  limiter.record(address);

  // The name goes into a header-like line: a line break in it must not start another.
  const name = values.name.replace(/[\r\n]+/g, " ").trim();
  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    body: JSON.stringify({
      from,
      to,
      reply_to: values.email.trim(),
      subject: `sarmadmir.dev · ${name}`,
      text: `${values.message.trim()}\n\n${values.name.trim()} <${values.email.trim()}>`,
    }),
  }).catch(() => null);

  if (!sent?.ok) {
    // Status only (0 when the request never got an answer): never the visitor's words or any address.
    console.error("contact: provider", sent?.status ?? 0);
    return reply.refuse(502, "send-failed");
  }
  return reply.ok();
}
