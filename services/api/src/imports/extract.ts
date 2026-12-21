import { guessCategory, type Dimensions, type ImportedProduct } from "@zuhause/core";

type Dim = keyof Dimensions;
type Found = Partial<Dimensions>;

const UNIT_MM: Record<string, number> = { mm: 1, cm: 10, m: 1000, mmt: 1, cmt: 10, mtr: 1000 };

/** "84,5" or "1.200" (with mm) → number. */
function parseNumber(raw: string, unit: string): number {
  // A dot followed by exactly three digits in millimetres is a thousands separator.
  const normalised =
    unit === "mm" && /^\d{1,3}\.\d{3}$/.test(raw) ? raw.replace(".", "") : raw.replace(",", ".");
  return Number.parseFloat(normalised);
}

/** Converts a value and unit to integer millimetres; undefined if either is unusable. */
export function toMillimetres(value: string | number, unit: string): number | undefined {
  const factor = UNIT_MM[unit.trim().toLowerCase()];
  const n =
    typeof value === "number" ? value : parseNumber(value.trim(), unit.trim().toLowerCase());
  if (!factor || !Number.isFinite(n) || n <= 0) return undefined;
  const mm = Math.round(n * factor);
  // Furniture between 1 cm and 10 m; anything else is a misread.
  return mm >= 10 && mm <= 10_000 ? mm : undefined;
}

const LENGTH = String.raw`(\d+(?:[.,]\d+)?)\s*(mm|cm|m)\b`;

/** Reads "228 cm", "2,28 m" or "228" with a separate unit. */
function lengthFrom(value: unknown, unit?: unknown): number | undefined {
  if (typeof value === "number" && typeof unit === "string") return toMillimetres(value, unit);
  if (typeof value !== "string") return undefined;
  const m = value.match(new RegExp(LENGTH, "i"));
  if (m) return toMillimetres(m[1]!, m[2]!);
  return typeof unit === "string" ? toMillimetres(value, unit) : undefined;
}

const LABELS: Array<[RegExp, Dim]> = [
  [/^(breite|width|w|b)$/i, "width"],
  [/^(tiefe|depth|d|t)$/i, "depth"],
  [/^(höhe|hoehe|height|h)$/i, "height"],
];
const dimFor = (label: string) => LABELS.find(([re]) => re.test(label.trim()))?.[1];

// --- JSON-LD product data -----------------------------------------------------------------

type Json = Record<string, unknown>;

function jsonLdNodes(html: string): Json[] {
  const nodes: Json[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (value && typeof value === "object") {
      const node = value as Json;
      nodes.push(node);
      if (node["@graph"]) visit(node["@graph"]);
    }
  };
  for (const m of html.matchAll(
    /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      visit(JSON.parse(m[1]!.trim()));
    } catch {
      // Malformed JSON-LD is common; skip it.
    }
  }
  return nodes;
}

const isProduct = (node: Json) => {
  const type = node["@type"];
  const types = Array.isArray(type) ? type : [type];
  return types.some((t) => t === "Product" || t === "ProductGroup" || t === "IndividualProduct");
};

function quantity(value: unknown): number | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const q = value as Json;
    return lengthFrom(q.value, q.unitCode ?? q.unitText);
  }
  return lengthFrom(value);
}

function productDimensions(node: Json): Found {
  const found: Found = {};
  for (const dim of ["width", "depth", "height"] as const) {
    const mm = quantity(node[dim]);
    if (mm) found[dim] = mm;
  }
  const props = node.additionalProperty;
  for (const prop of Array.isArray(props) ? props : props ? [props] : []) {
    if (!prop || typeof prop !== "object") continue;
    const p = prop as Json;
    const dim = typeof p.name === "string" ? dimFor(p.name) : undefined;
    const mm = dim && lengthFrom(p.value, p.unitCode ?? p.unitText);
    if (dim && mm && !found[dim]) found[dim] = mm;
    // "Maße: 228 x 95 x 84 cm (B x T x H)" published as one property.
    if (!dim && typeof p.value === "string")
      Object.assign(found, { ...labelledTriple(p.value), ...found });
  }
  return found;
}

const imageOf = (value: unknown): string | undefined => {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return imageOf(value[0]);
  if (value && typeof value === "object")
    return imageOf((value as Json).url ?? (value as Json).contentUrl);
  return undefined;
};

// --- page text ------------------------------------------------------------------------------

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  times: "×",
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  szlig: "ß",
};
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, code: string) =>
    code[0] === "#"
      ? String.fromCodePoint(
          Number.parseInt(code.slice(code[1] === "x" ? 2 : 1), code[1] === "x" ? 16 : 10),
        )
      : (ENTITIES[code] ?? all),
  );

function pageText(html: string): string {
  return decode(
    html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " "),
  ).replace(/\s+/g, " ");
}

const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const X = String.raw`\s*[x×*]\s*`;

/** "228 x 95 x 84 cm (B x T x H)", "B/T/H: 228/95/84 cm", "W x D x H: 228 x 95 x 84 cm". */
function labelledTriple(text: string): Found | undefined {
  const label = String.raw`([BTHWDL])\s*[x×/]\s*([BTHWDL])\s*[x×/]\s*([BTHWDL])`;
  const sep = String.raw`\s*(?:cm|mm|m)?\s*[x×*/]\s*`;
  const nums = String.raw`${NUM}${sep}${NUM}${sep}${NUM}\s*(mm|cm|m)\b`;
  const patterns = [
    new RegExp(String.raw`\(?${label}\)?\s*(?:in\s*cm)?\s*[:=]?\s*(?:ca\.\s*)?${nums}`, "i"),
    new RegExp(String.raw`${nums}\s*\(?\s*${label}\s*\)?`, "i"),
  ];
  for (const [i, re] of patterns.entries()) {
    const m = text.match(re);
    if (!m) continue;
    const letters = i === 0 ? m.slice(1, 4) : m.slice(5, 8);
    const values = i === 0 ? m.slice(4, 7) : m.slice(1, 4);
    const unit = i === 0 ? m[7]! : m[4]!;
    const found: Found = {};
    letters.forEach((letter, k) => {
      const dim = dimFor(letter === "L" ? "B" : letter);
      const mm = toMillimetres(values[k]!, unit);
      if (dim && mm) found[dim] = mm;
    });
    if (Object.keys(found).length === 3) return found;
  }
  return undefined;
}

/** "Breite: 228 cm", "Höhe ca. 84 cm", "Depth 95 cm". */
function labelledSingles(text: string): Found {
  const found: Found = {};
  for (const m of text.matchAll(
    new RegExp(
      String.raw`\b(Breite|Tiefe|Höhe|Hoehe|Width|Depth|Height)\b\s*(?:\(cm\))?\s*[:=]?\s*(?:ca\.\s*)?${NUM}\s*(mm|cm|m)\b`,
      "gi",
    ),
  )) {
    const dim = dimFor(m[1]!);
    const mm = toMillimetres(m[2]!, m[3]!);
    if (dim && mm && !found[dim]) found[dim] = mm;
  }
  return found;
}

/** An unlabelled "228 x 95 x 84 cm": read as width × depth × height, flagged for checking. */
function unlabelledTriple(text: string): Found | undefined {
  const m = text.match(new RegExp(String.raw`${NUM}${X}${NUM}${X}${NUM}\s*(mm|cm|m)\b`, "i"));
  if (!m) return undefined;
  const [width, depth, height] = [m[1]!, m[2]!, m[3]!].map((v) => toMillimetres(v, m[4]!));
  return width && depth && height ? { width, depth, height } : undefined;
}

// --- meta tags ------------------------------------------------------------------------------

function meta(html: string, names: string[]): string | undefined {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    if (key && names.includes(key)) {
      const content = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i)?.[1];
      if (content?.trim()) return decode(content.trim());
    }
  }
  return undefined;
}

/** The shop's own category words: Product.category and breadcrumb trail names. */
function shopCategory(nodes: Json[], product: Json | undefined): string | undefined {
  const words: string[] = [];
  const add = (v: unknown) => {
    if (typeof v === "string") words.push(v);
    else if (Array.isArray(v)) v.forEach(add);
    else if (v && typeof v === "object") add((v as Json).name);
  };
  add(product?.category);
  for (const node of nodes)
    if (node["@type"] === "BreadcrumbList" && Array.isArray(node.itemListElement))
      for (const item of node.itemListElement as Json[])
        add(item?.name ?? (item?.item as Json)?.name);
  return words.length ? words.join(" > ") : undefined;
}

const complete = (f: Found | undefined) => !!f && !!f.width && !!f.depth && !!f.height;

/** Reads a shop's product page: name, image and as many dimensions as the page states. */
export function extractProduct(html: string, pageUrl: string): ImportedProduct {
  const url = new URL(pageUrl);
  const nodes = jsonLdNodes(html);
  const product = nodes.find(isProduct);

  const name =
    (typeof product?.name === "string" && product.name.trim()) ||
    meta(html, ["og:title", "twitter:title"]) ||
    decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim() ||
    undefined;

  const rawImage = imageOf(product?.image) ?? meta(html, ["og:image", "twitter:image"]);
  let image: string | undefined;
  try {
    image = rawImage ? new URL(rawImage, url).toString() : undefined;
    if (image && !/^https?:/.test(image)) image = undefined;
  } catch {
    image = undefined;
  }

  const productId = [product?.sku, product?.gtin13, product?.gtin, product?.productID, product?.mpn]
    .find((v) => typeof v === "string" || typeof v === "number")
    ?.toString();

  let dimensions: Found = product ? productDimensions(product) : {};
  let dimensionsFrom: ImportedProduct["dimensionsFrom"] = Object.keys(dimensions).length
    ? "product-data"
    : undefined;
  if (!complete(dimensions)) {
    const text = pageText(html);
    const labelled = { ...labelledSingles(text), ...labelledTriple(text) };
    const merged = { ...labelled, ...dimensions };
    if (Object.keys(merged).length > Object.keys(dimensions).length) {
      dimensionsFrom = Object.keys(dimensions).length ? dimensionsFrom : "labelled-text";
      dimensions = merged;
    }
    if (!Object.keys(dimensions).length) {
      const assumed = unlabelledTriple(text);
      if (assumed) {
        dimensions = assumed;
        dimensionsFrom = "assumed-order";
      }
    }
  }

  const category = guessCategory(shopCategory(nodes, product), name);

  return {
    category,
    source: {
      type: "shop",
      shop: url.hostname.replace(/^www\./, ""),
      url: url.toString(),
      ...(productId ? { productId } : {}),
    },
    ...(name ? { name: name.slice(0, 200) } : {}),
    dimensions,
    ...(image ? { image } : {}),
    ...(dimensionsFrom ? { dimensionsFrom } : {}),
  };
}
