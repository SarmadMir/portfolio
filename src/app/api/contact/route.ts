import { validateContact, type ContactValues } from "@/lib/contact";

/**
 * The contact form's endpoint. Sends the message through Resend with the
 * visitor as reply-to. The key and the addresses are server-only; when they
 * are not set the form reports that it could not send. The site owner's
 * address never reaches the browser.
 */

const text = (value: unknown) => (typeof value === "string" ? value : "");

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ ok: false, error: "invalid" }, { status: 400 });
  }

  // A field people never see. Whatever fills it is not a person: answer as if it went through.
  if (text(body.company) !== "") return Response.json({ ok: true });

  const values: ContactValues = { name: text(body.name), email: text(body.email), message: text(body.message) };
  const errors = validateContact(values);
  if (Object.keys(errors).length > 0) return Response.json({ ok: false, error: "invalid", errors }, { status: 400 });

  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const to = process.env.CONTACT_TO_EMAIL;
  if (!key || !from || !to) return Response.json({ ok: false, error: "not-configured" }, { status: 503 });

  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to,
      reply_to: values.email.trim(),
      subject: `sarmadmir.dev · ${values.name.trim()}`,
      text: `${values.message.trim()}\n\n${values.name.trim()} <${values.email.trim()}>`,
    }),
  }).catch(() => null);

  if (!sent?.ok) return Response.json({ ok: false, error: "send-failed" }, { status: 502 });
  return Response.json({ ok: true });
}
