import { ImportRequest } from "@zuhause/core";
import { Hono } from "hono";
import { z } from "zod";
import { extractProduct } from "./extract.ts";
import { PageFetchError } from "./fetch-page.ts";

export type PageFetcher = (url: string) => Promise<string>;

export function importRoutes(fetchPage: PageFetcher) {
  return new Hono().post("/", async (c) => {
    const body = ImportRequest.safeParse(await c.req.json().catch(() => undefined));
    if (!body.success) return c.json({ error: z.treeifyError(body.error) }, 400);
    try {
      const html = await fetchPage(body.data.url);
      return c.json(extractProduct(html, body.data.url));
    } catch (error) {
      if (error instanceof PageFetchError) return c.json({ error: error.reason }, 422);
      throw error;
    }
  });
}
