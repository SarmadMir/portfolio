import { validateContact, type ContactValues } from "@/lib/contact";
import { createRateLimiter } from "@/lib/rate-limit";

/**
 * The contact form's endpoint. Sends the message through Resend with the
 * visitor as reply-to. The key and the addresses are server-only; when they
 * are not set the form reports that it could not send. The site owner's
 * address never reaches the browser.
 *
 * Abuse control, in the order a request meets it: the Origin must be this
 * site's own, the body must be JSON, the fields must be valid, and one
 * address may send five messages in ten minutes. That last limit lives in
 * this instance's memory, so it is per instance (a cold start forgets it):
 * the deploy should add a Vercel Firewall rate-limit rule on /api/contact.
 */

const limiter = createRateLimiter({ limit: 5, windowMs: 10 * 60 * 1000 });
const PROVIDER_TIMEOUT_MS = 8000;

const text = (value: unknown) => (typeof value === "string" ? value : "");
const fail = (status: number, error: string, headers?: HeadersInit) => Response.json({ ok: false, error }, { status, headers });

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

export async function POST(request: Request) {
  // A browser always sends Origin on a cross-site POST. Only this site's own pages may use the endpoint.
  if (!sameSite(request)) return fail(403, "forbidden");
  // Not JSON means not this site's form (a no-cors form post can only be text/plain, urlencoded or multipart).
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return fail(415, "unsupported");

  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return fail(400, "invalid");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return fail(400, "invalid");
  const body = parsed as Record<string, unknown>;

  // A field people never see. Whatever fills it is not a person: answer as if it went through.
  if (text(body.company) !== "") return Response.json({ ok: true });

  const values: ContactValues = { name: text(body.name), email: text(body.email), message: text(body.message) };
  const errors = validateContact(values);
  if (Object.keys(errors).length > 0) return Response.json({ ok: false, error: "invalid", errors }, { status: 400 });

  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const to = process.env.CONTACT_TO_EMAIL;
  if (!key || !from || !to) return fail(503, "not-configured");

  const address = clientAddress(request);
  const wait = limiter.retryAfter(address);
  if (wait > 0) return fail(429, "rate-limited", { "Retry-After": String(wait) });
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

  if (!sent?.ok) return fail(502, "send-failed");
  return Response.json({ ok: true });
}
