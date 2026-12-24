import type { Metadata } from "next";
import Link from "next/link";
import { StatusPage } from "@/components/StatusPage";
import { CONTACT_LIMITS } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Not sent",
  robots: { index: false },
};

/** Where a form post without script lands when the message did not go. */
export default function NotSent() {
  return (
    <StatusPage
      title="Not sent"
      actions={
        <Link href="/#contact" className="btn btn-primary max-md:h-12">
          Back to contact
        </Link>
      }
    >
      Your message did not go through. It needs a name, a valid email and a message of up to {CONTACT_LIMITS.message.toLocaleString("en")} characters; if all
      three were there, try again in a few minutes.
      Your browser&apos;s Back button keeps what you typed.
    </StatusPage>
  );
}
