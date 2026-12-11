// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { cursorOver } from "@/components/shell/cursor-state";

const within = (html: string, selector: string): Element => {
  document.body.innerHTML = html;
  const found = document.querySelector(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
};

describe("what the cursor's dot does over an element", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("rests over plain content, and with nothing under the pointer", () => {
    expect(cursorOver(within("<p>Software engineer.</p>", "p"))).toBe("rest");
    expect(cursorOver(null)).toBe("rest");
  });

  it("grows over a link, and over anything inside one", () => {
    expect(cursorOver(within('<a href="#work">Work</a>', "a"))).toBe("over");
    expect(cursorOver(within('<a href="#work"><svg><path /></svg></a>', "path"))).toBe("over");
  });

  it("grows over a button and over what stands in for one", () => {
    expect(cursorOver(within("<button>Send</button>", "button"))).toBe("over");
    expect(cursorOver(within('<div role="button" tabindex="0">Square e4</div>', "div"))).toBe("over");
    expect(cursorOver(within('<input type="submit" value="Send" />', "input"))).toBe("over");
  });

  it("rests over a button that cannot be pressed", () => {
    expect(cursorOver(within("<button disabled>Copy email</button>", "button"))).toBe("rest");
  });

  it("leaves where text is typed, so it never sits on the caret", () => {
    expect(cursorOver(within('<input type="email" />', "input"))).toBe("away");
    expect(cursorOver(within("<input />", "input"))).toBe("away");
    expect(cursorOver(within("<textarea></textarea>", "textarea"))).toBe("away");
  });

  it("leaves over a field's label too: pressing it moves the caret into the field", () => {
    expect(cursorOver(within('<label for="name">Name</label><input id="name" />', "label"))).toBe("away");
  });
});
