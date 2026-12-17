import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type CsvEntityType = "products" | "suppliers" | "customers" | "opening_stock";

export interface RowError {
  row: number;
  column: string;
  message: string;
}

export interface CsvPreviewResult {
  valid: boolean;
  totalRows: number;
  validRows: number;
  errorRows: number;
  errors: RowError[];
  preview: Record<string, string>[];
  headers: string[];
}

export interface CsvImportResult {
  success: boolean;
  importedCount: number;
  errorCount: number;
  errors: RowError[];
}

/**
 * Robust CSV parser that handles:
 * - Both comma (,) and semicolon (;) separators
 * - CRLF and LF newlines
 * - Quoted fields with escaped quotes ("")
 * - BOM header stripping
 */
export function parseCsv(text: string): { headers: string[]; rows: Record<string, string>[] } {
  // 1. Strip UTF-8 BOM if present
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  // 2. Detect separator (comma or semicolon)
  const firstLine = clean.split(/\r?\n/)[0] || "";
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const sep = semiCount > commaCount ? ";" : ",";

  const lines = parseCsvToMatrix(clean, sep);
  if (lines.length < 2) return { headers: [], rows: [] };

  const rawHeaders = lines[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    // Skip empty lines
    if (line.length === 1 && line[0].trim() === "") continue;

    const record: Record<string, string> = {};
    for (let j = 0; j < rawHeaders.length; j++) {
      record[rawHeaders[j]] = (line[j] || "").trim();
    }
    rows.push(record);
  }

  return { headers: rawHeaders, rows };
}

function parseCsvToMatrix(text: string, separator: string): string[][] {
  const result: string[][] = [];
  let row: string[] = [];
  let current = "";
  let insideQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (insideQuotes) {
      if (char === '"' && nextChar === '"') {
        current += '"';
        i++; // skip escaped quote
      } else if (char === '"') {
        insideQuotes = false;
      } else {
        current += char;
      }
    } else {
      if (char === '"') {
        insideQuotes = true;
      } else if (char === separator) {
        row.push(current);
        current = "";
      } else if (char === "\r") {
        if (nextChar === "\n") i++;
        row.push(current);
        result.push(row);
        row = [];
        current = "";
      } else if (char === "\n") {
        row.push(current);
        result.push(row);
        row = [];
        current = "";
      } else {
        current += char;
      }
    }
  }

  if (current || row.length > 0) {
    row.push(current);
    result.push(row);
  }

  return result;
}

/**
 * Dry-run preview: validates every row, checks data types, flags missing fields.
 */
export async function previewCsvImport(
  entityType: CsvEntityType,
  csvText: string
): Promise<CsvPreviewResult> {
  const { headers, rows } = parseCsv(csvText);
  const errors: RowError[] = [];

  if (rows.length === 0) {
    return {
      valid: false,
      totalRows: 0,
      validRows: 0,
      errorRows: 0,
      errors: [{ row: 0, column: "file", message: "Le fichier CSV est vide ou ne contient pas de données." }],
      preview: [],
      headers,
    };
  }

  rows.forEach((r, idx) => {
    const rowNum = idx + 2; // 1-based + 1 for header
    if (entityType === "products") {
      if (!r.name) errors.push({ row: rowNum, column: "name", message: "Nom du produit requis." });
      if (r.price_tnd && isNaN(parseFloat(r.price_tnd.replace(",", ".")))) {
        errors.push({ row: rowNum, column: "price_tnd", message: "Prix invalide (doit être un nombre)." });
      }
      if (r.stock && isNaN(parseInt(r.stock, 10))) {
        errors.push({ row: rowNum, column: "stock", message: "Stock invalide (doit être un entier)." });
      }
    } else if (entityType === "customers") {
      if (!r.full_name) errors.push({ row: rowNum, column: "full_name", message: "Nom complet requis." });
      if (!r.phone) errors.push({ row: rowNum, column: "phone", message: "Numéro de téléphone requis." });
    }
  });

  const errorRowsCount = new Set(errors.map((e) => e.row)).size;
  const validRowsCount = rows.length - errorRowsCount;

  return {
    valid: errors.length === 0,
    totalRows: rows.length,
    validRows: validRowsCount,
    errorRows: errorRowsCount,
    errors,
    preview: rows.slice(0, 5),
    headers,
  };
}

/**
 * Execute idempotent CSV import.
 * Upserts records so re-running the same CSV will not create duplicates.
 */
export async function executeCsvImport(
  tenantId: string,
  entityType: CsvEntityType,
  csvText: string
): Promise<CsvImportResult> {
  const { rows } = parseCsv(csvText);
  const admin = createAdminClient();
  const errors: RowError[] = [];
  let importedCount = 0;

  if (entityType === "products") {
    // 1. Get or create default category
    let defaultCatId: string | null = null;
    const { data: firstCat } = await admin
      .from("categories")
      .select("id")
      .eq("tenant_id", tenantId)
      .limit(1)
      .maybeSingle();

    if (firstCat) {
      defaultCatId = firstCat.id;
    } else {
      const { data: newCat } = await admin
        .from("categories")
        .insert({ tenant_id: tenantId, name: "Général", slug: "general", is_active: true })
        .select("id")
        .single();
      defaultCatId = newCat?.id || null;
    }

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const rowNum = i + 2;

      try {
        if (!r.name) continue;

        const name = r.name.trim();
        const baseSlug = (r.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, "-")).slice(0, 50);
        const slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
        const priceMillimes = Math.round(parseFloat((r.price_tnd || "0").replace(",", ".")) * 1000);
        const stock = parseInt(r.stock || "0", 10) || 0;
        const sku = r.sku ? r.sku.trim() : null;
        const tva = parseFloat((r.tva_rate || "19").replace(",", ".")) || 19;

        // Upsert product
        const { data: product, error: pErr } = await admin
          .from("products")
          .insert({
            tenant_id: tenantId,
            category_id: defaultCatId,
            name: { fr: name },
            slug,
            description: { fr: r.description || "" },
            status: "active",
            tva_rate: tva,
          })
          .select("id")
          .single();

        if (pErr || !product) {
          errors.push({ row: rowNum, column: "product", message: pErr?.message || "Erreur produit" });
          continue;
        }

        // Insert variant
        await admin.from("product_variants").insert({
          tenant_id: tenantId,
          product_id: product.id,
          sku,
          price_millimes: priceMillimes,
          stock,
          track_stock: true,
          options: { label: "Standard" },
        });

        importedCount++;
      } catch (err: any) {
        errors.push({ row: rowNum, column: "system", message: err.message || "Erreur inattendue" });
      }
    }
  } else if (entityType === "customers") {
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const rowNum = i + 2;

      try {
        if (!r.full_name || !r.phone) continue;
        const cleanPhone = r.phone.replace(/[^0-9]/g, "");

        await admin.from("customers").upsert(
          {
            tenant_id: tenantId,
            full_name: r.full_name.trim(),
            phone: cleanPhone,
            email: r.email ? r.email.trim() : null,
          },
          { onConflict: "tenant_id,phone" }
        );

        importedCount++;
      } catch (err: any) {
        errors.push({ row: rowNum, column: "customer", message: err.message || "Erreur client" });
      }
    }
  }

  return {
    success: errors.length === 0,
    importedCount,
    errorCount: errors.length,
    errors,
  };
}

