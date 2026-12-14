import type { Locale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import MapList from "@/components/MapList";

export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale as Locale);
  return <MapList />;
}
