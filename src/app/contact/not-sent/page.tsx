import type { Metadata } from "next";
import Link from "next/link";
import { StatusPage } from "@/components/StatusPage";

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
      Your message did not go through. It needs a name, a valid email and a message. Use your browser&apos;s Back button to keep what you typed.
    </StatusPage>
  );
}
