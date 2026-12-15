import { notFound } from "next/navigation";

// Any unmatched URL under a locale renders the localized [locale]/not-found page.
export default function CatchAll() {
  notFound();
}
