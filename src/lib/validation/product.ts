import { z } from "zod";
import { parseMillimes } from "@/lib/money";

const money = z.string().transform((s, ctx) => {
  const m = parseMillimes(s);
  if (m === null) {
    ctx.addIssue({ code: "custom", message: "invalid_price" });
    return z.NEVER;
  }
  return m;
});

const optionalMoney = z.string().transform((s, ctx) => {
  if (s.trim() === "") return null;
  const m = parseMillimes(s);
  if (m === null) {
    ctx.addIssue({ code: "custom", message: "invalid_price" });
    return z.NEVER;
  }
  return m;
});

export const TVA_RATES = [0, 7, 13, 19] as const; // confirm current rates with an accountant

export const productInputSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "invalid_slug"),
  categoryId: z.string().uuid().nullable(),
  status: z.enum(["draft", "active", "archived"]),
  tvaRate: z.number().refine((n) => (TVA_RATES as readonly number[]).includes(n), "invalid_tva"),
  name: z.record(z.string(), z.string().trim().max(200)),
  description: z.record(z.string(), z.string().trim().max(5000)),
  specs: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(80),
        value: z.string().trim().min(1).max(200),
      }),
    )
    .max(30)
    .optional()
    .default([]),
  unitLabel: z.string().trim().max(24).nullable().optional(),
  weightGrams: z.number().int().min(0).max(500_000).nullable().optional(),
  expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().or(z.literal("")),
  seoTitle: z.record(z.string(), z.string().trim().max(160)).optional().default({}),
  seoDescription: z.record(z.string(), z.string().trim().max(320)).optional().default({}),
  ogImage: z.string().url().max(500).nullable().optional().or(z.literal("")),
  images: z.array(z.string().url().max(500)).max(10),
  variants: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        label: z.string().trim().max(80),
        color: z.string().trim().max(30).optional().nullable(),
        imageIndex: z.number().int().min(0).max(50).optional().nullable(),
        sku: z.string().trim().max(64),
        price: money,
        compareAt: optionalMoney,
        stock: z.number().int().min(0).max(1_000_000),
      }),
    )
    .min(1)
    .max(100),
});

export type ProductInput = z.input<typeof productInputSchema>;
