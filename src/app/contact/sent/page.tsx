import type { Metadata } from "next";
import Link from "next/link";
import { StatusPage } from "@/components/StatusPage";

export const metadata: Metadata = {
  title: "Sent",
  robots: { index: false },
};

/** Where a form post without script lands when the message went (or the honeypot pretended it did). */
export default function Sent() {
  return (
    <StatusPage
      title="Sent"
      actions={
        <Link href="/#contact" className="btn btn-primary max-md:h-12">
          Back to contact
        </Link>
      }
    >
      Your message is on its way.
    </StatusPage>
  );
}
