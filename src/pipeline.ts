import { logger } from "./utils/logger.ts";
import { insertItem, getReport } from "./db/index.ts";
import { HuggingFaceCollector } from "./collectors/huggingface.ts";
import { ArxivCollector } from "./collectors/arxiv.ts";
import { HackerNewsCollector } from "./collectors/hackernews.ts";
import { GitHubTrendingCollector } from "./collectors/github-trending.ts";
import type { Collector, CollectedItem } from "./collectors/types.ts";
import { summarizeAll } from "./summarizer/index.ts";
import { generateDailyReport } from "./report/generator.ts";
import { publishToFeishu } from "./report/publisher.ts";
import { publishToYuque } from "./report/yuque-publisher.ts";
import { config } from "./config.ts";

const collectors: Collector[] = [
  new HuggingFaceCollector(),
  new ArxivCollector(),
  new HackerNewsCollector(),
  new GitHubTrendingCollector(),
];

function toNumber(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function toTimestamp(v: string | null): number {
  if (!v) return 0;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : 0;
}

function impactScore(item: CollectedItem): number {
  const points = toNumber(item.extraData.points);
  const comments = toNumber(item.extraData.numComments);
  const stars = toNumber(item.extraData.stars);
  const todayStars = toNumber(item.extraData.todayStars);
  const upvotes = toNumber(item.extraData.upvotes);
  const publishedTs = toTimestamp(item.publishedAt);

  switch (item.source) {
    case "hackernews":
      return points * 3 + comments;
    case "github":
      return todayStars * 10 + Math.sqrt(Math.max(0, stars));
    case "huggingface":
      return upvotes * 5;
    case "arxiv":
      // ArXiv has weak public engagement signals in this feed; keep newest first.
      return publishedTs;
    default:
      return publishedTs;
  }
}

function pickTopImpactItems(items: CollectedItem[], topK: number): CollectedItem[] {
  if (items.length <= topK) return items;

  return [...items]
    .sort((a, b) => {
      const byScore = impactScore(b) - impactScore(a);
      if (byScore !== 0) return byScore;

      const byTime = toTimestamp(b.publishedAt) - toTimestamp(a.publishedAt);
      if (byTime !== 0) return byTime;

      return a.sourceId.localeCompare(b.sourceId);
    })
    .slice(0, topK);
}

async function collectAll(): Promise<number> {
  let totalNew = 0;
  const perSourceTopK = config.COLLECT_TOP_K;

  for (const collector of collectors) {
    try {
      logger.info(`Running collector: ${collector.name}`);
      const items = await collector.collect();
      const selectedItems = pickTopImpactItems(items, perSourceTopK);
      let newCount = 0;

      for (const item of selectedItems) {
        const inserted = insertItem({
          source: item.source,
          source_id: item.sourceId,
          title: item.title,
          url: item.url,
          description: item.description,
          authors: item.authors,
          extra_data: item.extraData,
          published_at: item.publishedAt,
        });
        if (inserted) newCount++;
      }

      logger.info(
        `${collector.name}: ${newCount} new / ${selectedItems.length} selected / ${items.length} collected`,
      );
      totalNew += newCount;
    } catch (err) {
      logger.error(`Collector ${collector.name} failed:`, err);
    }
  }

  return totalNew;
}

export async function runPipeline(): Promise<void> {
  const startTime = Date.now();
  logger.info("=== Pipeline started ===");

  const today = new Date().toISOString().slice(0, 10);

  // Step 1: Collect
  const newItems = await collectAll();
  logger.info(`Collection done: ${newItems} new items`);

  // Step 2: Summarize (handles 0 items gracefully)
  await summarizeAll();

  // Step 3: Generate report (or reuse existing)
  const existing = getReport(today);
  const markdown = existing?.markdown_content ?? generateDailyReport();
  if (!markdown) {
    logger.warn("No report generated (no items with summaries)");
    return;
  }

  // Step 4: Publish only to platforms that haven't succeeded yet
  const publishers: Promise<string | null>[] = [];
  if (!existing?.feishu_doc_url) {
    publishers.push(publishToFeishu(markdown, today));
  } else {
    logger.info("Feishu already published, skipping");
  }
  if (!existing?.yuque_doc_url) {
    publishers.push(publishToYuque(markdown, today));
  } else {
    logger.info("Yuque already published, skipping");
  }
  await Promise.all(publishers);

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  logger.info(`=== Pipeline completed in ${elapsed}s ===`);
}
