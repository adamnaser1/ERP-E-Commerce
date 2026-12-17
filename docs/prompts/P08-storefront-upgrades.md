# Prompt P08: Storefront upgrades

> Paste everything below the line into the agent. Keep `AGENTS.md` loaded.

---

Read `AGENTS.md` and the current code first. Then work on **Storefront upgrades**.

**Step 1 (now):** reply ONLY with a short plan, the schema or migration you propose, the files you will touch, the risks, and your questions. Do not edit anything yet. Wait for my OK.

**Step 2 (after my OK):** implement in small commits, run `npx tsc --noEmit`, `npx eslint src`, `npx next build` and the SQL tests, then finish with the report format from `AGENTS.md`.

## Goal

A better shopping experience and growth tools.

## What to build

- **Real variant options** (size, color, material) replacing the free-text label: option groups, admin UI, swatches, and a reversible migration of existing data.
- **Search** with `pg_trgm` and `unaccent` for French and Arabic, typo tolerance, suggestions.
- **Delivery zones:** fee per governorate, estimated delivery time, free-shipping rules, optional courier integrations (verify each Tunisian courier's API first).
- Image pipeline: responsive sizes (free CDN or Supabase transformations if free) and a cleanup job for orphaned uploads.
- SEO: canonical and hreflang, breadcrumbs, Open Graph images, category structured data, related products, recently viewed.
- WhatsApp order button, Instagram link, optional Meta Pixel with a consent banner (off by default).
- PWA (installable, offline cart view). Performance budget: Lighthouse mobile 90+, 3D never blocks first paint. Accessibility: WCAG 2.2 AA in all three languages.

## Rules specific to this step

- `quote_order` and `place_order` must keep identical results after any pricing or shipping change (parity tests).
- Variant migration must be reversible and tested.

## Acceptance criteria

- Lighthouse and axe reports attached.
- Arabic layout reviewed screen by screen.
- Existing orders and carts keep working after the variant migration.

## Questions to ask me before you start

- Which couriers do your clients use?
- Which shop type comes first (clothes, cosmetics...)?

