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
});
