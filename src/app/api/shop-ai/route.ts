import { NextRequest, NextResponse } from "next/server";
import { getTenant } from "@/lib/tenant";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatMillimes } from "@/lib/money";

type ProductSummary = {
  id: string;
  name: string;
  slug: string;
  image: string | null;
  minPrice: number;
  inStock: boolean;
};

export async function POST(req: NextRequest) {
  try {
    const { message, locale = "fr" } = await req.json();
    if (!message || typeof message !== "string") {
      return NextResponse.json({ error: "Message requis." }, { status: 400 });
    }

    const tenant = await getTenant();
    if (!tenant) {
      return NextResponse.json({ error: "Boutique introuvable." }, { status: 404 });
    }

    const admin = createAdminClient();

    // Fetch active products, promotions, and regional shipping zones in parallel
    const [{ data: rawProducts }, { data: promotions }, { data: zones }] = await Promise.all([
      admin
        .from("products")
        .select("id, name, slug, images, product_variants(price_millimes, stock, track_stock)")
        .eq("tenant_id", tenant.id)
        .eq("status", "active"),
      admin
        .from("promotions")
        .select("code, type, value")
        .eq("tenant_id", tenant.id)
        .eq("is_active", true),
      admin
        .from("shipping_zones")
        .select("name, name_ar, fee_millimes, free_shipping_over_millimes, estimated_delivery")
        .eq("tenant_id", tenant.id)
        .eq("is_active", true)
        .order("position", { ascending: true }),
    ]);

    const products: ProductSummary[] = (rawProducts ?? []).map((p: any) => {
      const pName =
        typeof p.name === "object" && p.name
          ? p.name[locale] || p.name[tenant.default_locale] || Object.values(p.name)[0]
          : String(p.name);
      const variants = p.product_variants ?? [];
      const minPrice = variants.length > 0 ? Math.min(...variants.map((v: any) => v.price_millimes)) : 0;
      const inStock = variants.some((v: any) => !v.track_stock || v.stock > 0);
      return {
        id: p.id,
        name: String(pName),
        slug: p.slug,
        image: p.images?.[0] ?? null,
        minPrice,
        inStock,
      };
    });

    const activePromos = (promotions ?? [])
      .map((pr: any) =>
        pr.type === "percent"
          ? `${pr.code} (-${pr.value}%)`
          : `${pr.code} (-${formatMillimes(pr.value, locale, tenant.currency)})`
      )
      .join(", ");

    // Compute live shipping summary from shipping_zones
    const activeZones = zones ?? [];
    const minFee = activeZones.length > 0 ? Math.min(...activeZones.map((z: any) => z.fee_millimes)) : 7000;
    const maxFee = activeZones.length > 0 ? Math.max(...activeZones.map((z: any) => z.fee_millimes)) : 9500;
    const freeOver =
      activeZones.find((z: any) => z.free_shipping_over_millimes != null)?.free_shipping_over_millimes ?? 100000;
    const freeOverLabel = formatMillimes(freeOver, locale, tenant.currency);
    const feeRangeLabel =
      minFee === maxFee
        ? formatMillimes(minFee, locale, tenant.currency)
        : `entre ${formatMillimes(minFee, locale, tenant.currency)} et ${formatMillimes(maxFee, locale, tenant.currency)}`;

    const geminiKey = process.env.GEMINI_API_KEY;

    if (geminiKey) {
      const systemInstruction = `Tu es l'assistant de vente et conseiller styliste haut de gamme de la boutique "${tenant.name}" en Tunisie.
Ton rôle est d'accueillir les clients avec raffinement, de leur recommander les produits parfaits de notre catalogue, et de répondre à toutes leurs questions.

Catalogue actuel de la boutique:
${products.map((p) => `- ${p.name} (${formatMillimes(p.minPrice, "fr", tenant.currency)}) : lien /products/${p.slug} - ${p.inStock ? "En stock" : "Épuisé"}`).join("\n")}

Avantages clients et règles:
- Remise membre: Tout client connecté bénéficie automatiquement de -5% sur toutes ses commandes!
- Livraison: Gratuite dès ${freeOverLabel} d'achat, sinon ${feeRangeLabel} selon le gouvernorat en Tunisie.
- Paiement: Espèces à la livraison (COD) ou paiement en ligne sécurisé.
- Codes promo actifs: ${activePromos || "Aucun pour le moment"}.
- Pour commander: Cliquer sur le produit, l'ajouter au panier puis valider sur /checkout.

Réponds de manière chaleureuse, élégante, concise (2-4 phrases max), en français (ou arabe si le client écrit en arabe). Mentionne les noms exacts des produits et leurs prix.`;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: `${systemInstruction}\n\nClient: ${message}` }] }],
            generationConfig: { temperature: 0.7, maxOutputTokens: 300 },
          }),
        }
      );

      if (response.ok) {
        const json = await response.json();
        const replyText = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (replyText) {
          const matched = products.filter(
            (p) =>
              message.toLowerCase().includes(p.name.toLowerCase().split(" ")[0]) ||
              replyText.toLowerCase().includes(p.name.toLowerCase())
          );
          return NextResponse.json({ reply: replyText, products: matched.slice(0, 2) });
        }
      }
    }

    // Built-in intelligent conversational advisor engine (guaranteed zero downtime)
    const lower = message.toLowerCase();
    let reply = "";
    let matchedProducts: ProductSummary[] = [];

    if (lower.includes("nouveaut") || lower.includes("collection") || lower.includes("tous") || lower.includes("voir")) {
      reply = `Découvrez notre sélection exclusive du moment chez ${tenant.name} ! Voici les pièces phares actuellement disponibles en stock :`;
      matchedProducts = products.filter((p) => p.inStock).slice(0, 3);
    } else if (lower.includes("robe") || lower.includes("soir") || lower.includes("femme")) {
      const robe = products.find((p) => p.slug.includes("robe") || p.name.toLowerCase().includes("robe"));
      if (robe) {
        reply = `Nous avons notre magnifique "${robe.name}" disponible au tarif de ${formatMillimes(robe.minPrice, locale, tenant.currency)}. Elle est parfaite pour vos réceptions et soirées élégantes.`;
        matchedProducts = [robe];
      } else {
        reply = `Voici notre sélection élégante pour femme actuellement disponible dans notre catalogue :`;
        matchedProducts = products.slice(0, 2);
      }
    } else if (lower.includes("chemise") || lower.includes("sweat") || lower.includes("homme") || lower.includes("jeans")) {
      matchedProducts = products.filter((p) =>
        lower.split(" ").some((w) => w.length > 3 && p.name.toLowerCase().includes(w))
      );
      if (matchedProducts.length === 0) {
        matchedProducts = products.filter(
          (p) => p.name.toLowerCase().includes("chemise") || p.name.toLowerCase().includes("sweat")
        );
      }
      reply = `Voici nos pièces d'exception actuellement disponibles pour un style soigné et contemporain :`;
    } else if (
      lower.includes("remise") ||
      lower.includes("promo") ||
      lower.includes("5%") ||
      lower.includes("membre") ||
      lower.includes("réduction")
    ) {
      reply = `En tant que membre connecté sur ${tenant.name}, vous profitez immédiatement de 5% de remise sur chaque commande ! ${activePromos ? `Codes promo actifs : ${activePromos}.` : ""}`;
    } else if (
      lower.includes("livraison") ||
      lower.includes("délai") ||
      lower.includes("combien") ||
      lower.includes("frais")
    ) {
      const zoneSummary = activeZones
        .slice(0, 4)
        .map((z: any) => `${z.name}: ${formatMillimes(z.fee_millimes, locale, tenant.currency)} (${z.estimated_delivery})`)
        .join(" · ");
      reply = `Nous livrons partout en Tunisie (${zoneSummary || feeRangeLabel}). La livraison est offerte dès ${freeOverLabel} d'achat, et vous pouvez payer à la livraison ou en ligne !`;
    } else if (lower.includes("commander") || lower.includes("acheter") || lower.includes("payer")) {
      reply = `Pour commander, choisissez vos articles préférés, ajoutez-les au panier, puis validez sur /checkout (paiement à la livraison ou en ligne sécurisé). Connectez-vous pour profiter de -5% de remise membre !`;
      matchedProducts = products.slice(0, 2);
    } else {
      const matching = products.filter((p) =>
        lower.split(" ").some((word) => word.length > 3 && p.name.toLowerCase().includes(word))
      );
      if (matching.length > 0) {
        matchedProducts = matching.slice(0, 2);
        reply = `J'ai trouvé exactement ce qu'il vous faut dans notre boutique :`;
      } else {
        matchedProducts = products.slice(0, 2);
        reply = `Bonjour ! Je suis l'assistant styliste de ${tenant.name}. Comment puis-je vous accompagner aujourd'hui ? Voici quelques-uns de nos articles phares :`;
      }
    }

    return NextResponse.json({
      reply,
      products: matchedProducts,
    });
  } catch (err: any) {
    console.error("Shop AI error:", err);
    return NextResponse.json(
      { reply: "Je suis à votre écoute ! Que recherchez-vous aujourd'hui dans notre collection ?" },
      { status: 200 }
    );
  }
}
