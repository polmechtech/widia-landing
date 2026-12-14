import { headers } from "next/headers";
import type { AllegroProduct } from "@/lib/allegro";
import { texts, type SiteLocale } from "@/lib/locales";
import ProductCatalog from "@/components/ProductCatalog";
import LocalizedProductCatalog from "@/components/LocalizedProductCatalog";

const languages: Partial<Record<SiteLocale, string>> = { cs: "cs-CZ", sk: "sk-SK", hu: "hu-HU" };

export default async function CatalogLoader({ locale }: { locale?: SiteLocale }) {
  let products: AllegroProduct[] | null = null;
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const protocol = h.get("x-forwarded-proto") ?? "https";
    const language = locale ? languages[locale] : undefined;
    const query = language ? "?language=" + encodeURIComponent(language) : "";
    if (host) {
      const response = await fetch(protocol + "://" + host + "/api/allegro/offers" + query, { cache: "no-store" });
      if (response.ok) {
        const data = await response.json();
        if (Array.isArray(data)) products = data;
      }
    }
  } catch {}
  if (!products) return <section className="bg-white px-4 py-16 text-center text-zinc-600">{locale ? texts[locale].noProducts : "Nie udało się obecnie pobrać aktywnych ofert Allegro."}</section>;
  return locale ? <LocalizedProductCatalog products={products} locale={locale} /> : <ProductCatalog products={products} />;
}
