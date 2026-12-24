import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/contact/route";
import { CONTACT_LIMITS } from "@/lib/contact";

const ORIGIN = "https://sarmadmir.dev";
const good = { name: "Ada Lovelace", email: "ada@example.com", message: "A site for the engine, by June." };

let ip = 0;
/** A fresh address per test: the limiter keeps its counts for the life of the module. */
const nextIp = () => `203.0.113.${++ip}`;

function post(body: unknown, init: { origin?: string | null; type?: string | null; ip?: string | null; raw?: string } = {}) {
  const headers = new Headers();
  const origin = init.origin === undefined ? ORIGIN : init.origin;
  if (origin !== null) headers.set("origin", origin);
  const type = init.type === undefined ? "application/json" : init.type;
  if (type !== null) headers.set("content-type", type);
  const address = init.ip === undefined ? nextIp() : init.ip;
  if (address !== null) headers.set("x-forwarded-for", `${address}, 10.0.0.1`);
  return new Request(`${ORIGIN}/api/contact`, { method: "POST", headers, body: init.raw ?? JSON.stringify(body) });
}

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("RESEND_API_KEY", "re_test_key");
  vi.stubEnv("RESEND_FROM_EMAIL", "site@example.test");
  vi.stubEnv("CONTACT_TO_EMAIL", "owner@example.test");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("POST /api/contact", () => {
  it("sends a valid message through the provider and says so", async () => {
    const response = await POST(post(good));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.Authorization).toBe("Bearer re_test_key");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body)).toEqual({
      from: "site@example.test",
      to: "owner@example.test",
      reply_to: "ada@example.com",
      subject: "sarmadmir.dev · Ada Lovelace",
      text: "A site for the engine, by June.\n\nAda Lovelace <ada@example.com>",
    });
  });

  it("takes the site's own host from the Host header when a proxy hands the app an internal URL", async () => {
    // Behind a proxy the URL the app sees can be http://localhost:3000; the Host header is the site's.
    const headers = new Headers({ origin: ORIGIN, "content-type": "application/json", host: "sarmadmir.dev", "x-forwarded-for": nextIp() });
    const request = new Request("http://localhost:3000/api/contact", { method: "POST", headers, body: JSON.stringify(good) });
    expect((await POST(request)).status).toBe(200);
    const forwarded = new Headers({ origin: ORIGIN, "content-type": "application/json", host: "internal:3000", "x-forwarded-host": "sarmadmir.dev", "x-forwarded-for": nextIp() });
    const viaProxy = new Request("http://internal:3000/api/contact", { method: "POST", headers: forwarded, body: JSON.stringify(good) });
    expect((await POST(viaProxy)).status).toBe(200);
  });

  it("refuses another site even when it names this one in a header it can set", async () => {
    const headers = new Headers({ origin: "https://evil.example", "content-type": "application/json", host: "sarmadmir.dev", "x-forwarded-for": nextIp() });
    const request = new Request(`${ORIGIN}/api/contact`, { method: "POST", headers, body: JSON.stringify(good) });
    expect((await POST(request)).status).toBe(403);
  });

  it("refuses a request without an Origin header, or from another site, with 403", async () => {
    for (const origin of [null, "https://evil.example", "https://sarmadmir.dev.evil.example", "null"]) {
      const response = await POST(post(good, { origin }));
      expect(response.status, String(origin)).toBe(403);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts the origin of whatever host serves it (previews, localhost)", async () => {
    const request = new Request("http://localhost:3122/api/contact", {
      method: "POST",
      headers: { origin: "http://localhost:3122", "content-type": "application/json; charset=utf-8", "x-real-ip": nextIp() },
      body: JSON.stringify(good),
    });
    expect((await POST(request)).status).toBe(200);
  });

  it("refuses anything but JSON with 415", async () => {
    for (const type of ["text/plain", "multipart/form-data; boundary=x", null]) {
      const response = await POST(post(good, { type, raw: JSON.stringify(good) }));
      expect(response.status, String(type)).toBe(415);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 400 to a body that is not an object", async () => {
    for (const raw of ["null", "[]", "[1,2]", '"text"', "42", "{not json"]) {
      const response = await POST(post(null, { raw }));
      expect(response.status, raw).toBe(400);
      expect(await response.json()).toEqual({ ok: false, error: "invalid" });
    }
  });

  it("names each field that is not valid", async () => {
    const response = await POST(post({ name: "", email: "nope", message: "" }));
    expect(response.status).toBe(400);
    expect((await response.json()).errors).toMatchObject({ email: "Enter a full address, like name@domain.com." });
  });

  it("drops the honeypot's catch without sending", async () => {
    const response = await POST(post({ ...good, company: "Acme" }));
    expect(response.status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports 503 when the keys are not set", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const response = await POST(post(good));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, error: "not-configured" });
  });

  it("limits one address to five messages in ten minutes, then 429 with Retry-After", async () => {
    const address = nextIp();
    for (let i = 0; i < 5; i++) expect((await POST(post(good, { ip: address }))).status).toBe(200);
    const sixth = await POST(post(good, { ip: address }));
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toEqual({ ok: false, error: "rate-limited" });
    const wait = Number(sixth.headers.get("retry-after"));
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThanOrEqual(600);
    expect(fetchMock).toHaveBeenCalledTimes(5);
    // Another address is not held back.
    expect((await POST(post(good, { ip: nextIp() }))).status).toBe(200);
  });

  it("frees an address once the window has passed", async () => {
    vi.useFakeTimers();
    try {
      const address = nextIp();
      for (let i = 0; i < 5; i++) await POST(post(good, { ip: address }));
      expect((await POST(post(good, { ip: address }))).status).toBe(429);
      vi.advanceTimersByTime(10 * 60 * 1000 + 1000);
      expect((await POST(post(good, { ip: address }))).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reads x-real-ip when there is no x-forwarded-for", async () => {
    const address = nextIp();
    const make = () =>
      new Request(`${ORIGIN}/api/contact`, {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json", "x-real-ip": address },
        body: JSON.stringify(good),
      });
    for (let i = 0; i < 5; i++) await POST(make());
    expect((await POST(make())).status).toBe(429);
  });

  it("does not count a message the form would have refused", async () => {
    const address = nextIp();
    for (let i = 0; i < 8; i++) await POST(post({ name: "", email: "", message: "" }, { ip: address }));
    expect((await POST(post(good, { ip: address }))).status).toBe(200);
  });

  it("answers 502 when the provider fails, refuses or times out", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    expect((await POST(post(good))).status).toBe(502);
    fetchMock.mockRejectedValueOnce(new DOMException("The operation timed out.", "TimeoutError"));
    const timedOut = await POST(post(good));
    expect(timedOut.status).toBe(502);
    expect(await timedOut.json()).toEqual({ ok: false, error: "send-failed" });
  });

  it("never lets a line break from the name into the subject", async () => {
    await POST(post({ ...good, name: "Ada\r\nBcc: victim@example.com\nX: y" }));
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(sent.subject).not.toMatch(/[\r\n]/);
    expect(sent.subject).toBe("sarmadmir.dev · Ada Bcc: victim@example.com X: y");
  });
});

describe("POST /api/contact, a form post (no script)", () => {
  const form = (fields: Record<string, string>, init: { origin?: string | null; type?: string; ip?: string } = {}) => {
    const headers = new Headers({ "content-type": init.type ?? "application/x-www-form-urlencoded", "x-forwarded-for": init.ip ?? nextIp() });
    const origin = init.origin === undefined ? ORIGIN : init.origin;
    if (origin !== null) headers.set("origin", origin);
    return new Request(`${ORIGIN}/api/contact`, { method: "POST", headers, body: new URLSearchParams(fields).toString() });
  };
  const goes = (response: Response, location: string) => {
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(location);
  };

  it("sends a valid message and redirects to /contact/sent", async () => {
    goes(await POST(form({ ...good, company: "" })), "/contact/sent");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ reply_to: "ada@example.com", subject: "sarmadmir.dev · Ada Lovelace" });
  });

  it("accepts a charset on the content type", async () => {
    goes(await POST(form(good, { type: "application/x-www-form-urlencoded; charset=UTF-8" })), "/contact/sent");
  });

  it("redirects invalid fields to /contact/not-sent without sending", async () => {
    goes(await POST(form({ name: "", email: "nope", message: "" })), "/contact/not-sent");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers a honeypot hit as a success without sending", async () => {
    goes(await POST(form({ ...good, company: "Acme" })), "/contact/sent");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("redirects to not-sent when the keys are not set, the address is limited or the provider fails", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    goes(await POST(form(good)), "/contact/not-sent");
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    const address = nextIp();
    for (let i = 0; i < 5; i++) goes(await POST(form(good, { ip: address })), "/contact/sent");
    goes(await POST(form(good, { ip: address })), "/contact/not-sent");
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    goes(await POST(form(good)), "/contact/not-sent");
  });

  it("redirects a body that is too large, or a malformed length, to not-sent rather than showing JSON", async () => {
    const declared = form(good);
    declared.headers.set("content-length", String(20 * 1024 * 1024));
    goes(await POST(declared), "/contact/not-sent");
    const malformed = form(good);
    malformed.headers.set("content-length", "abc");
    goes(await POST(malformed), "/contact/not-sent");
    const big = form({ ...good, message: "x".repeat(64 * 1024) });
    big.headers.delete("content-length");
    goes(await POST(big), "/contact/not-sent");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still refuses a foreign or missing Origin with 403", async () => {
    for (const origin of [null, "https://evil.example"]) expect((await POST(form(good, { origin }))).status, String(origin)).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still refuses other content types with 415", async () => {
    for (const type of ["text/plain", "multipart/form-data; boundary=x"]) {
      expect((await POST(form(good, { type }))).status, type).toBe(415);
    }
  });
});

describe("POST /api/contact, body size", () => {
  // Past any valid message however it is written: the longest valid one is 5,520 characters, at most 9 bytes each.
  const big = "x".repeat(64 * 1024);

  it("takes the longest valid message in any script, as a form post and as JSON", async () => {
    // Each of these characters is 3 bytes in UTF-8, and a form post writes each byte as a %XX escape.
    const longest = {
      name: "名".repeat(CONTACT_LIMITS.name),
      email: `${"a".repeat(CONTACT_LIMITS.email - 12)}@example.com`,
      message: "語".repeat(CONTACT_LIMITS.message),
    };
    const form = new URLSearchParams(longest).toString();
    expect(form.length).toBeGreaterThan(16 * 1024);
    const asForm = await POST(post(null, { type: "application/x-www-form-urlencoded", raw: form }));
    expect(asForm.status).toBe(303);
    expect(asForm.headers.get("location")).toBe("/contact/sent");
    expect((await POST(post(longest))).status).toBe(200);
  });

  // JSON callers get the status; a form post gets the not-sent page (303), tested with the form posts.
  const refused = (type: string) => (type === "application/json" ? 413 : 303);

  it("answers 413 before parsing when content-length is over the limit", async () => {
    for (const type of ["application/json", "application/x-www-form-urlencoded"]) {
      const request = post(good, { type });
      request.headers.set("content-length", String(20 * 1024 * 1024));
      const json = vi.spyOn(request, "json");
      const read = vi.spyOn(request, "text");
      expect((await POST(request)).status, type).toBe(refused(type));
      expect(json).not.toHaveBeenCalled();
      expect(read).not.toHaveBeenCalled();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 413 when the text is over the limit although content-length is missing", async () => {
    for (const [type, raw] of [
      ["application/json", JSON.stringify({ ...good, message: big })],
      ["application/x-www-form-urlencoded", new URLSearchParams({ ...good, message: big }).toString()],
    ]) {
      const request = post(null, { type, raw });
      request.headers.delete("content-length");
      expect((await POST(request)).status, type).toBe(refused(type));
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stops reading a streamed body over the limit that declares no length, and cancels the stream", async () => {
    let cancelled = false;
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new TextEncoder().encode("a".repeat(4096)));
      },
      cancel() {
        cancelled = true;
      },
    });
    const headers = new Headers({ origin: ORIGIN, "content-type": "application/json", "x-forwarded-for": nextIp() });
    const request = new Request(`${ORIGIN}/api/contact`, { method: "POST", headers, body: stream, duplex: "half" } as RequestInit);
    expect((await POST(request)).status).toBe(413);
    expect(cancelled).toBe(true);
    expect(pulled).toBeLessThan(20);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 400 to a content-length that is not a non-negative integer", async () => {
    for (const value of ["abc", "-5", "1.5", "", "12abc", "1e3"]) {
      const request = post(good);
      request.headers.set("content-length", value);
      expect((await POST(request)).status, value).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still takes a body just under the limit", async () => {
    const response = await POST(post({ ...good, padding: "y".repeat(8 * 1024) }));
    expect(response.status).toBe(200);
  });
});

describe("POST /api/contact, provider failures are logged", () => {
  it("logs the provider's status and nothing the visitor wrote", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      fetchMock.mockResolvedValueOnce(new Response("{}", { status: 422 }));
      expect((await POST(post(good))).status).toBe(502);
      expect(spy).toHaveBeenCalledWith("contact: provider", 422);
      fetchMock.mockRejectedValueOnce(new DOMException("The operation timed out.", "TimeoutError"));
      await POST(post(good));
      expect(spy).toHaveBeenCalledTimes(2);
      const logged = JSON.stringify(spy.mock.calls);
      for (const secret of ["Ada", "ada@example.com", "engine", "owner@example.test", "site@example.test", "re_test_key"]) {
        expect(logged, secret).not.toContain(secret);
      }
    } finally {
      spy.mockRestore();
    }
  });

  it("logs nothing for a success", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await POST(post(good));
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});
