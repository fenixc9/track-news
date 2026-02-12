import { getTodayItemsWithSummaries, getReport, insertReport } from "../db/index.ts";
import type { ItemWithSummary } from "../db/index.ts";
import { logger } from "../utils/logger.ts";
import { mkdirSync, writeFileSync } from "fs";
import { join } from "path";

function groupBySource(items: ItemWithSummary[]): Map<string, ItemWithSummary[]> {
  const groups = new Map<string, ItemWithSummary[]>();
  for (const item of items) {
    const list = groups.get(item.source) ?? [];
    list.push(item);
    groups.set(item.source, list);
  }
  return groups;
}

function formatPaperItem(item: ItemWithSummary): string {
  const authors = JSON.parse(item.authors) as string[];
  const authorStr = authors.length > 3
    ? `${authors.slice(0, 3).join(", ")} 等`
    : authors.join(", ");

  const extra = JSON.parse(item.extra_data) as Record<string, unknown>;
  const meta: string[] = [];
  if (extra.upvotes) meta.push(`${extra.upvotes} upvotes`);

  const lines = [`### [${item.title}](${item.url})`];
  if (authorStr) lines.push(`**作者**: ${authorStr}`);
  if (meta.length > 0) lines.push(meta.join(" | "));
  lines.push("", item.summary_zh, "");
  return lines.join("\n");
}

function formatProjectItem(item: ItemWithSummary): string {
  const extra = JSON.parse(item.extra_data) as Record<string, unknown>;
  const meta: string[] = [];
  if (extra.language) meta.push(`${extra.language}`);
  if (extra.stars) meta.push(`${extra.stars} stars`);
  if (extra.todayStars) meta.push(`今日 +${extra.todayStars}`);
  if (extra.points) meta.push(`${extra.points} points`);
  if (extra.numComments) meta.push(`${extra.numComments} 评论`);

  const lines = [`### [${item.title}](${item.url})`];
  if (meta.length > 0) lines.push(meta.join(" | "));
  lines.push("", item.summary_zh, "");
  return lines.join("\n");
}

export function generateDailyReport(date?: string): string | null {
  const items = getTodayItemsWithSummaries(date);
  if (items.length === 0) {
    logger.warn("No items with summaries found for today");
    return null;
  }

  const today = date ?? new Date().toISOString().slice(0, 10);
  const groups = groupBySource(items);

  const sections: string[] = [];
  sections.push(`# AI 前沿日报 - ${today}\n`);
  sections.push(`> 共收录 ${items.length} 条资讯\n`);

  // Papers section (HuggingFace + ArXiv merged)
  const papers = [
    ...(groups.get("huggingface") ?? []),
    ...(groups.get("arxiv") ?? []),
  ];
  if (papers.length > 0) {
    sections.push(`## 📄 论文精选\n`);
    // Deduplicate by title similarity
    const seen = new Set<string>();
    for (const p of papers) {
      const key = p.title.toLowerCase().replace(/\s+/g, " ").trim();
      if (seen.has(key)) continue;
      seen.add(key);
      sections.push(formatPaperItem(p));
    }
  }

  // GitHub section
  const ghItems = groups.get("github") ?? [];
  if (ghItems.length > 0) {
    sections.push(`## 🔥 GitHub 热门 AI 项目\n`);
    for (const item of ghItems) {
      sections.push(formatProjectItem(item));
    }
  }

  // HN section
  const hnItems = groups.get("hackernews") ?? [];
  if (hnItems.length > 0) {
    sections.push(`## 💬 Hacker News AI 热议\n`);
    for (const item of hnItems) {
      sections.push(formatProjectItem(item));
    }
  }

  sections.push(`---\n*由 track-news 自动生成于 ${new Date().toISOString()}*\n`);

  const markdown = sections.join("\n");

  // Save to output dir
  const outputDir = join(process.cwd(), "output");
  mkdirSync(outputDir, { recursive: true });
  const filePath = join(outputDir, `${today}.md`);
  writeFileSync(filePath, markdown, "utf-8");
  logger.info(`Report saved to ${filePath}`);

  // Save to DB, preserving existing publish URLs
  const existing = getReport(today);
  insertReport({
    report_date: today,
    markdown_content: markdown,
    feishu_doc_url: existing?.feishu_doc_url,
    yuque_doc_url: existing?.yuque_doc_url,
    item_count: items.length,
  });

  return markdown;
}
