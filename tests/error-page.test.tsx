// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ErrorPage from "@/app/error";

afterEach(cleanup);

describe("the error boundary", () => {
  it("says what happened, offers a retry and a way home, and logs the error", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const retry = vi.fn();
    const error = new Error("a CSS variable is missing");
    render(<ErrorPage error={error} retry={retry} />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Something went wrong");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: "Back to home" }).getAttribute("href")).toBe("/");
    expect(log).toHaveBeenCalledWith(error);
    log.mockRestore();
  });
});
