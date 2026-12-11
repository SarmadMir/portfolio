/** The contact form's rules, shared by the form (when a field loses focus and on Send) and the route handler. */

export interface ContactValues {
  name: string;
  email: string;
  message: string;
}

export type ContactErrors = Partial<Record<keyof ContactValues, string>>;

export const CONTACT_LIMITS = { name: 200, email: 320, message: 5000 } as const;

const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Each message says how to fix the field. An empty result means the values can be sent. */
export function validateContact(values: ContactValues): ContactErrors {
  const errors: ContactErrors = {};
  const name = values.name.trim();
  const email = values.email.trim();
  const message = values.message.trim();

  if (!name) errors.name = "Enter your name.";
  else if (name.length > CONTACT_LIMITS.name) errors.name = `Use a shorter name, up to ${CONTACT_LIMITS.name} characters.`;

  if (!ADDRESS.test(email) || email.length > CONTACT_LIMITS.email) errors.email = "Enter a full address, like name@domain.com.";

  if (!message) errors.message = "Enter a message.";
  else if (message.length > CONTACT_LIMITS.message) errors.message = `Use a shorter message, up to ${CONTACT_LIMITS.message} characters.`;

  return errors;
}
