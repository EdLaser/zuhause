import { z } from "zod";

const Env = z.object({
  DATABASE_URL: z.url().default("postgres://zuhause:zuhause@localhost:5433/zuhause"),
  PORT: z.coerce.number().int().positive().default(3000),
  /** Where people open the web app. Sign-in only accepts requests from there. */
  WEB_URL: z
    .url()
    .default("http://localhost:3001")
    // "https://zuhause.example/" would not match the origin browsers send.
    .transform((url) => new URL(url).origin),
  /** Signs session cookies. Any long random text, e.g. from `openssl rand -base64 32`. */
  AUTH_SECRET: z
    .string()
    .min(32)
    .default(() => {
      if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set.");
      return "only-for-local-development-never-in-production";
    }),
  /**
   * Floor plan images go to an S3-compatible bucket when S3_BUCKET is set (credentials and
   * endpoint from S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_ENDPOINT, S3_REGION), otherwise
   * to IMAGE_DIR on disk, which suits local development.
   */
  S3_BUCKET: z.string().min(1).optional(),
  S3_ENDPOINT: z.url().optional(),
  S3_REGION: z.string().min(1).optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  IMAGE_DIR: z
    .string()
    .min(1)
    .default(new URL("../.data/images", import.meta.url).pathname),
});

// Docker Compose passes variables that were left out as empty text.
export const env = Env.parse(
  Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== "")),
);
