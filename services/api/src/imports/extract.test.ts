import { describe, expect, test } from "bun:test";
import { extractProduct, toMillimetres } from "./extract.ts";

const URL = "https://www.moebel.example/p/sofa-lund?ref=x";
const page = (head: string, body = "") => `<html><head>${head}</head><body>${body}</body></html>`;
const ld = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

describe("toMillimetres", () => {
  test("converts units and decimal commas", () => {
    expect(toMillimetres("228", "cm")).toBe(2280);
    expect(toMillimetres("84,5", "cm")).toBe(845);
    expect(toMillimetres("2.28", "m")).toBe(2280);
    expect(toMillimetres("1.200", "mm")).toBe(1200);
    expect(toMillimetres(95, "CMT")).toBe(950);
  });

  test("rejects implausible furniture sizes", () => {
    expect(toMillimetres("0", "cm")).toBeUndefined();
    expect(toMillimetres("5000", "cm")).toBeUndefined();
    expect(toMillimetres("12", "kg")).toBeUndefined();
  });
});

describe("extractProduct", () => {
  test("reads schema.org Product data with quantitative values", () => {
    const html = page(
      ld({
        "@context": "https://schema.org",
        "@type": "Product",
        name: "Sofa Lund, 3-Sitzer",
        sku: "LUND-3",
        image: ["/img/lund.jpg"],
        width: { "@type": "QuantitativeValue", value: 228, unitCode: "CMT" },
        depth: { "@type": "QuantitativeValue", value: 95, unitCode: "CMT" },
        height: { "@type": "QuantitativeValue", value: 84, unitText: "cm" },
      }),
    );
    expect(extractProduct(html, URL)).toEqual({
      category: "seating",
      source: { type: "shop", shop: "moebel.example", url: URL, productId: "LUND-3" },
      name: "Sofa Lund, 3-Sitzer",
      dimensions: { width: 2280, depth: 950, height: 840 },
      image: "https://www.moebel.example/img/lund.jpg",
      dimensionsFrom: "product-data",
    });
  });

  test("reads German additionalProperty entries inside an @graph", () => {
    const html = page(
      ld({
        "@graph": [
          { "@type": "BreadcrumbList" },
          {
            "@type": ["Product"],
            name: "Kommode Ida",
            additionalProperty: [
              { "@type": "PropertyValue", name: "Breite", value: "120 cm" },
              { "@type": "PropertyValue", name: "Tiefe", value: 45, unitCode: "CMT" },
              { "@type": "PropertyValue", name: "Höhe", value: "0,8 m" },
              { "@type": "PropertyValue", name: "Farbe", value: "Eiche" },
            ],
          },
        ],
      }),
    );
    const product = extractProduct(html, URL);
    expect(product.dimensions).toEqual({ width: 1200, depth: 450, height: 800 });
    expect(product.dimensionsFrom).toBe("product-data");
  });

  test("falls back to labelled text and Open Graph tags", () => {
    const html = page(
      `<meta property="og:title" content="Esstisch Mara &amp; Bank"><meta property="og:image" content="https://cdn.moebel.example/mara.jpg">`,
      `<h1>Esstisch Mara</h1><dl><dt>Maße (B x T x H)</dt><dd>160 x 90 x 75 cm</dd></dl>`,
    );
    const product = extractProduct(html, URL);
    expect(product.name).toBe("Esstisch Mara & Bank");
    expect(product.image).toBe("https://cdn.moebel.example/mara.jpg");
    expect(product.dimensions).toEqual({ width: 1600, depth: 900, height: 750 });
    expect(product.dimensionsFrom).toBe("labelled-text");
  });

  test("reads numbers before their labels and single labelled values", () => {
    const html = page(
      "<title>Regal Bo</title>",
      "<p>Abmessungen: 80 x 30 x 200 cm (B x T x H)</p>",
    );
    expect(extractProduct(html, URL).dimensions).toEqual({ width: 800, depth: 300, height: 2000 });

    const singles = page(
      "<title>Sessel Vik</title>",
      "<ul><li>Breite: 80 cm</li><li>Tiefe: ca. 85 cm</li><li>Höhe 1,0 m</li></ul>",
    );
    expect(extractProduct(singles, URL).dimensions).toEqual({
      width: 800,
      depth: 850,
      height: 1000,
    });
  });

  test("orders letters as labelled, e.g. B x H x T", () => {
    const html = page("<title>Schrank</title>", "<p>B x H x T: 200 x 220 x 60 cm</p>");
    expect(extractProduct(html, URL).dimensions).toEqual({ width: 2000, depth: 600, height: 2200 });
  });

  test("flags an unlabelled triple as an assumed order", () => {
    const html = page("<title>Couchtisch</title>", "<p>Größe 110 × 60 × 45 cm, Eiche massiv</p>");
    const product = extractProduct(html, URL);
    expect(product.dimensions).toEqual({ width: 1100, depth: 600, height: 450 });
    expect(product.dimensionsFrom).toBe("assumed-order");
  });

  test("combines partial product data with labelled text", () => {
    const html = page(
      ld({ "@type": "Product", name: "Bett Sora", width: "165 cm", depth: "210 cm" }),
      "<p>Höhe: 45 cm</p>",
    );
    expect(extractProduct(html, URL).dimensions).toEqual({ width: 1650, depth: 2100, height: 450 });
  });

  test("ignores scripts, malformed JSON-LD and pages without dimensions", () => {
    const html = page(
      `<script type="application/ld+json">{not json</script><script>var size = "1 x 2 x 3 cm"</script><title>Lampe</title>`,
      "<p>Schöne Lampe.</p>",
    );
    const product = extractProduct(html, URL);
    expect(product.name).toBe("Lampe");
    expect(product.dimensions).toEqual({});
    expect(product.dimensionsFrom).toBeUndefined();
  });

  test("guesses the category from the shop's breadcrumbs before the name", () => {
    const html = page(
      ld([
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Wohnzimmer" },
            { "@type": "ListItem", position: 2, item: { name: "Regale" } },
          ],
        },
        { "@type": "Product", name: "Billy" },
      ]),
    );
    expect(extractProduct(html, URL).category).toBe("storage");
    expect(extractProduct(page("<title>Sessel Vik</title>"), URL).category).toBe("seating");
  });
});
