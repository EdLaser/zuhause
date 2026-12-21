import { z } from "zod";

const Env = z.object({
  DATABASE_URL: z.url().default("postgres://zuhause:zuhause@localhost:5433/zuhause"),
  PORT: z.coerce.number().int().positive().default(3000),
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

export const env = Env.parse(process.env);
