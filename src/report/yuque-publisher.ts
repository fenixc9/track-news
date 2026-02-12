import { config } from "../config.ts";
import { logger } from "../utils/logger.ts";
import { fetchWithRetry } from "../utils/http.ts";
import { getDb } from "../db/index.ts";

interface YuqueDocResponse {
  data: {
    id: number;
    slug: string;
    title: string;
    book_id: number;
    book: {
      namespace: string;
    };
  };
}

interface YuqueTocItem {
  title: string;
  slug: string;
  depth: number;
}

const headers = () => ({
  "Content-Type": "application/json",
  "X-Auth-Token": config.YUQUE_TOKEN,
  "User-Agent": "track-news",
});

async function getToc(): Promise<YuqueTocItem[]> {
  const url = `${config.YUQUE_API_URL}/repos/${config.YUQUE_NAMESPACE}/toc`;
  const res = await fetchWithRetry(url, { headers: headers() });
  if (!res.ok) return [];
  const json = (await res.json()) as { data: YuqueTocItem[] };
  return json.data ?? [];
}

function tocToMarkdown(items: YuqueTocItem[]): string {
  const baseDepth = items.length
    ? Math.min(...items.map((item) => item.depth))
    : 0;
  return items
    .map((item) => {
      const level = Math.max(0, item.depth - baseDepth);
      const indent = "  ".repeat(level);
      const safeTitle = item.title.replace(/\]/g, "\\]");
      return `${indent}- [${safeTitle}](${item.slug})`;
    })
    .join("\n");
}

async function appendToToc(slug: string, title: string): Promise<void> {
  const existing = await getToc();
  if (existing.some((item) => item.slug === slug)) {
    logger.info(`Yuque TOC already contains slug: ${slug}`);
    return;
  }

  // Yuque repositories may use either 0 or 1 as top-level depth.
  // Reuse the observed root depth to avoid invalid nesting.
  const rootDepth = existing.length
    ? Math.min(...existing.map((item) => item.depth))
    : 0;
  const newItem: YuqueTocItem = { title, slug, depth: rootDepth };
  const updated = [...existing, newItem];
  const tocMarkdown = tocToMarkdown(updated);

  const url = `${config.YUQUE_API_URL}/repos/${config.YUQUE_NAMESPACE}`;
  const res = await fetchWithRetry(url, {
    method: "PUT",
    headers: headers(),
    body: JSON.stringify({ toc: tocMarkdown }),
  });

  if (!res.ok) {
    const text = await res.text();
    logger.warn(`Failed to update Yuque TOC: ${res.status} ${text}`);
  } else {
    const verify = await getToc();
    if (verify.some((item) => item.slug === slug)) {
      logger.info("Yuque TOC updated");
    } else {
      logger.warn(`Yuque TOC update returned success but slug not found: ${slug}`);
    }
  }
}

export async function publishToYuque(
  markdown: string,
  reportDate: string,
): Promise<string | null> {
  if (!config.YUQUE_TOKEN || !config.YUQUE_NAMESPACE) {
    logger.warn("Yuque credentials not configured, skipping publish");
    return null;
  }

  const title = `AI 前沿日报 - ${reportDate}`;
  const slug = `ai-daily-${reportDate}`;
  const url = `${config.YUQUE_API_URL}/repos/${config.YUQUE_NAMESPACE}/docs`;

  try {
    // 1. Create document
    const response = await fetchWithRetry(url, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify({
        title,
        slug,
        format: "markdown",
        body: markdown,
        public: 1,
        // status=0 means published; status=1 is draft and may not show in TOC
        status: 0,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Yuque API returned ${response.status}: ${text}`);
    }

    const result = (await response.json()) as YuqueDocResponse;
    const doc = result.data;
    const namespace = doc.book?.namespace ?? config.YUQUE_NAMESPACE;
    const docUrl = `https://www.yuque.com/${namespace}/${doc.slug}`;

    logger.info(`Created Yuque doc: ${docUrl}`);

    // 2. Add to knowledge base TOC so it appears in the list
    await appendToToc(doc.slug, title);

    // 3. Update DB
    const db = getDb();
    db.prepare(
      `UPDATE daily_reports SET yuque_doc_url = $url WHERE report_date = $date`,
    ).run({ $url: docUrl, $date: reportDate });

    return docUrl;
  } catch (err) {
    logger.error("Failed to publish to Yuque:", err);
    return null;
  }
}
