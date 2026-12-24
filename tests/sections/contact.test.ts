import { describe, expect, it } from "vitest";
import { CONTACT_LIMITS, validateContact } from "@/lib/contact";

const good = { name: "Ada Lovelace", email: "ada@example.com", message: "A site for the engine, by June." };

describe("the contact form's rules", () => {
  it("accepts a name, a full address and a message", () => {
    expect(validateContact(good)).toEqual({});
  });

  it("asks for each missing field by name", () => {
    expect(validateContact({ name: "  ", email: "", message: "" })).toEqual({
      name: "Enter your name.",
      email: "Enter a full address, like name@domain.com.",
      message: "Enter a message.",
    });
  });

  it("says how to fix an address that is not whole", () => {
    for (const email of ["visitor@", "visitor", "@domain.com", "a b@c.d", "a@b"]) {
      expect(validateContact({ ...good, email }).email, email).toBe("Enter a full address, like name@domain.com.");
    }
    expect(validateContact({ ...good, email: " ada@example.com " })).toEqual({});
  });

  it("keeps each field within a sane length", () => {
    expect(validateContact({ ...good, name: "n".repeat(CONTACT_LIMITS.name + 1) }).name).toMatch(/shorter/);
    expect(validateContact({ ...good, message: "m".repeat(CONTACT_LIMITS.message + 1) }).message).toMatch(/shorter/);
  });

  it("checks an address in time linear in its length, however it is built (no backtracking blow-up)", () => {
    // A domain of dots that never ends well makes a backtracking pattern try every split: quadratic in its length.
    const hostile = [`a@${".".repeat(4000)}@`, `a@${"a.".repeat(2000)}@`];
    for (const email of hostile) {
      const started = performance.now();
      expect(validateContact({ ...good, email }).email).toBe("Enter a full address, like name@domain.com.");
      expect(performance.now() - started, email.slice(0, 12)).toBeLessThan(5);
    }
    // Within the length limit too: the pattern itself must not backtrack.
    const withinLimit = `a@${".".repeat(CONTACT_LIMITS.email - 3)}@`;
    const started = performance.now();
    for (let i = 0; i < 50; i += 1) validateContact({ ...good, email: withinLimit });
    expect(performance.now() - started).toBeLessThan(10);
    // Ordinary addresses still pass, and a domain needs a dot between non-empty labels.
    for (const email of ["ada@example.com", "a.b+c@mail.example.co.uk", "x@y.z"]) expect(validateContact({ ...good, email }), email).toEqual({});
    for (const email of ["a@.com", "a@b..c", "a@b.", "a@b.c."]) expect(validateContact({ ...good, email }).email, email).toBeDefined();
  });
});
