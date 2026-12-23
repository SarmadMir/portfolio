"use client";

import { useEffect, useId, useRef, useState, type FocusEvent, type FormEvent } from "react";
import { Pending } from "@/components/ui/Pending";
import { validateContact, type ContactErrors, type ContactValues } from "@/lib/contact";

type Status = "idle" | "sending" | "sent" | "failed" | "limited";

const EMPTY: ContactValues = { name: "", email: "", message: "" };

/**
 * The contact form. Validated when a field loses focus and on Send; an error is the negative
 * border plus a sentence that says how to fix it. Sending disables the
 * button; Sent replaces the form and takes focus (the form, with the focused button, is gone),
 * in the room the form had, so the section does not close up under the visitor;
 * a failure says so and leaves the message intact. Without script the form posts to the endpoint
 * itself, which answers with a redirect to /contact/sent or /contact/not-sent. One live region stays mounted from the
 * start so that the result is announced when it arrives.
 */
export function ContactForm() {
  const id = useId();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [status, setStatus] = useState<Status>("idle");
  const sentRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<HTMLDivElement>(null);
  /** The height the form took when it was sent: Sent keeps it. */
  const [room, setRoom] = useState<number>();

  useEffect(() => {
    if (status === "sent") sentRef.current?.focus();
  }, [status]);

  const set = (field: keyof ContactValues, value: string) => setValues((current) => ({ ...current, [field]: value }));

  const checkOnBlur = (event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const field = event.currentTarget.name as keyof ContactValues;
    const message = validateContact(values)[field];
    setErrors((current) => {
      const next = { ...current };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  };

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validateContact(values);
    setErrors(found);
    const firstInvalid = (["name", "email", "message"] as const).find((field) => found[field]);
    if (firstInvalid) {
      event.currentTarget.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    const height = roomRef.current?.offsetHeight;
    setStatus("sending");
    const company = new FormData(event.currentTarget).get("company");
    const response = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...values, company }),
    }).catch(() => null);
    if (response?.ok) setRoom(height);
    setStatus(response?.ok ? "sent" : response?.status === 429 ? "limited" : "failed");
  };

  const describedBy = (field: keyof ContactValues) => (errors[field] ? `${id}-${field}-error` : undefined);
  const error = (field: keyof ContactValues) =>
    errors[field] ? (
      <p id={`${id}-${field}-error`} className="type-small text-negative">
        {errors[field]}
      </p>
    ) : null;

  const sent = status === "sent";

  return (
    <div ref={roomRef} className="flex flex-col gap-4" style={sent && room ? { minHeight: room } : undefined}>
      <div role="status">
        {sent ? (
          <div ref={sentRef} tabIndex={-1} data-contact-result className="flex flex-col gap-2 outline-none">
            <p className="type-title-3 text-positive">Sent</p>
            <p className="type-small">
              <Pending>[placeholder: reply time]</Pending>
            </p>
          </div>
        ) : null}
      </div>
      {sent ? null : (
        <form method="post" action="/api/contact" noValidate onSubmit={send} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-name`} className="type-small text-ink-2">
              Name
            </label>
            <input
              id={`${id}-name`}
              name="name"
              type="text"
              autoComplete="name"
              required
              value={values.name}
              onChange={(event) => set("name", event.currentTarget.value)}
              onBlur={checkOnBlur}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={describedBy("name")}
              className="field"
            />
            {error("name")}
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-email`} className="type-small text-ink-2">
              Email
            </label>
            <input
              id={`${id}-email`}
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              value={values.email}
              onChange={(event) => set("email", event.currentTarget.value)}
              onBlur={checkOnBlur}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={describedBy("email")}
              className="field"
            />
            {error("email")}
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-message`} className="type-small text-ink-2">
              Message
            </label>
            <textarea
              id={`${id}-message`}
              name="message"
              rows={6}
              required
              placeholder="What are you building, and when?"
              value={values.message}
              onChange={(event) => set("message", event.currentTarget.value)}
              onBlur={checkOnBlur}
              aria-invalid={errors.message ? true : undefined}
              aria-describedby={describedBy("message")}
              className="field h-auto resize-y py-3"
            />
            {error("message")}
          </div>

          {/* Not for people: hidden from sight, from the tab order and from assistive technology. */}
          <div aria-hidden className="hidden">
            <label>
              Company
              <input name="company" type="text" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
            {/*
          Pressing Send must not take focus from the field being typed in first:
          that field's error message would move the button out from under the
          pointer and the press would never become a click.
        */}
            <button
              type="submit"
              disabled={status === "sending"}
              onMouseDown={(event) => event.preventDefault()}
              className="btn btn-primary max-md:h-12"
            >
              {status === "sending" ? "Sending" : "Send"}
            </button>
            <p className="type-small">
              <Pending>[placeholder: reply time]</Pending>
            </p>
          </div>

          {status === "failed" ? (
            <p data-contact-result role="alert" className="type-small text-negative">
              Could not send. <Pending>[placeholder: email]</Pending>
            </p>
          ) : null}
          {status === "limited" ? (
            <p data-contact-result role="alert" className="type-small text-negative">
              Too many messages from here. Try again in a few minutes.
            </p>
          ) : null}
        </form>
      )}
    </div>
  );
}
