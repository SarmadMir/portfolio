import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { BOOT_ATTRIBUTE, BOOT_STORAGE_KEY, bootInitScript, hasSeenBoot, markBootSeen, sessionStore } from "@/components/boot/session";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

function runScript(storage: unknown) {
  const attributes: Record<string, string> = {};
  const document = { documentElement: { setAttribute: (name: string, value: string) => (attributes[name] = value) } };
  runInNewContext(bootInitScript, { sessionStorage: storage, document });
  return attributes;
}

describe("once per session", () => {
  it("has not seen the boot until it is marked", () => {
    const storage = fakeStorage();
    expect(hasSeenBoot(storage)).toBe(false);
    markBootSeen(storage);
    expect(hasSeenBoot(storage)).toBe(true);
    expect(storage.data[BOOT_STORAGE_KEY]).toBe("seen");
  });

  it("survives storage that throws: a visitor with storage blocked sees the boot, never an error", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(hasSeenBoot(blocked)).toBe(false);
    expect(() => markBootSeen(blocked)).not.toThrow();
  });
});

describe("reaching the session's storage", () => {
  it("is the window's sessionStorage where the browser allows it", () => {
    const storage = fakeStorage();
    expect(sessionStore({ sessionStorage: storage as unknown as Storage })).toBe(storage);
  });

  it("is null where reading the property itself throws (cookies blocked, a sandboxed frame)", () => {
    const refused = {
      get sessionStorage(): Storage {
        throw new DOMException("Access is denied for this document.", "SecurityError");
      },
    };
    expect(sessionStore(refused)).toBeNull();
  });

  it("with no storage at all, the boot has not been seen and marking it is a no-op", () => {
    expect(hasSeenBoot(null)).toBe(false);
    expect(() => markBootSeen(null)).not.toThrow();
  });
});

describe("the inline script in <head>", () => {
  it("marks <html> done when the session has seen the boot, before first paint", () => {
    expect(runScript(fakeStorage({ [BOOT_STORAGE_KEY]: "seen" }))).toEqual({ [BOOT_ATTRIBUTE]: "done" });
  });

  it("leaves a first visit alone", () => {
    expect(runScript(fakeStorage())).toEqual({});
  });

  it("does not throw when storage does", () => {
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
    };
    expect(runScript(blocked)).toEqual({});
  });

  it("uses the same key and value as the app", () => {
    expect(bootInitScript).toContain(JSON.stringify(BOOT_STORAGE_KEY));
    expect(bootInitScript).toContain(JSON.stringify(BOOT_ATTRIBUTE));
  });
});
