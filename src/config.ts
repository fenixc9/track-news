import { z } from "zod";

const envSchema = z.object({
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  OPENAI_MODEL: z.string().default("gpt-4o-mini"),

  FEISHU_APP_ID: z.string().default(""),
  FEISHU_APP_SECRET: z.string().default(""),
  FEISHU_FOLDER_TOKEN: z.string().default(""),

  YUQUE_TOKEN: z.string().default(""),
  YUQUE_API_URL: z.string().default("https://www.yuque.com/api/v2"),
  YUQUE_NAMESPACE: z.string().default(""),

  CRON_SCHEDULE: z.string().default("0 8 * * *"),
  DB_PATH: z.string().default("./data.db"),
  COLLECT_TOP_K: z.coerce.number().int().min(1).max(100).default(10),
});

export type Config = z.infer<typeof envSchema>;

function loadConfig(): Config {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const formatted = result.error.issues
      .map((i) => `  ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Environment validation failed:\n${formatted}`);
  }
  return result.data;
}

export const config = loadConfig();
