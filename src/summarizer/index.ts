import OpenAI from "openai";
import { config } from "../config.ts";
import { logger } from "../utils/logger.ts";
import {
  getUnsummarizedItems,
  insertSummary,
} from "../db/index.ts";
import type { CollectedItemRow } from "../db/schema.ts";
import {
  PAPER_SUMMARY_PROMPT,
  NEWS_SUMMARY_PROMPT,
  fillPrompt,
} from "./prompts.ts";

const PAPER_SOURCES = new Set(["huggingface", "arxiv"]);
const DELAY_MS = 200;

let _client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!_client) {
    _client = new OpenAI({
      apiKey: config.OPENAI_API_KEY,
      baseURL: config.OPENAI_BASE_URL,
    });
  }
  return _client;
}

async function summarizeItem(item: CollectedItemRow): Promise<string> {
  const isPaper = PAPER_SOURCES.has(item.source);
  const template = isPaper ? PAPER_SUMMARY_PROMPT : NEWS_SUMMARY_PROMPT;
  const authors = JSON.parse(item.authors) as string[];

  const prompt = fillPrompt(template, {
    title: item.title,
    authors: authors.join(", "),
    description: item.description,
  });

  const client = getClient();
  const completion = await client.chat.completions.create({
    model: config.OPENAI_MODEL,
    messages: [{ role: "user", content: prompt }],
    temperature: 0.3,
    max_tokens: 500,
  });

  const summary = completion.choices[0]?.message.content?.trim() ?? "";
  const tokensUsed = completion.usage?.total_tokens ?? 0;

  insertSummary({
    item_id: item.id,
    summary_zh: summary,
    model_used: config.OPENAI_MODEL,
    tokens_used: tokensUsed,
  });

  return summary;
}

export async function summarizeAll(): Promise<number> {
  const items = getUnsummarizedItems();
  if (items.length === 0) {
    logger.info("No items to summarize");
    return 0;
  }

  logger.info(`Summarizing ${items.length} items...`);
  let success = 0;

  for (const item of items) {
    try {
      await summarizeItem(item);
      success++;
      logger.info(`[${success}/${items.length}] Summarized: ${item.title}`);
      await Bun.sleep(DELAY_MS);
    } catch (err) {
      logger.error(`Failed to summarize item ${item.id} "${item.title}":`, err);
    }
  }

  logger.info(`Summarization complete: ${success}/${items.length} succeeded`);
  return success;
}
