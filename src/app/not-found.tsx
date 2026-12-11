import type { Metadata } from "next";
import Link from "next/link";
import { StatusPage } from "@/components/StatusPage";
import { site } from "@/config/site";

export const metadata: Metadata = {
  title: "Page not found",
};

export default function NotFound() {
  return (
    <StatusPage
      title="Page not found"
      actions={
        <Link href="/" className="btn btn-primary max-md:h-12">
          Back to {site.domain}
        </Link>
      }
    >
      There is nothing at this address.
    </StatusPage>
  );
}
