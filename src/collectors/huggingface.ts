import type { Collector, CollectedItem } from "./types.ts";
import { fetchWithRetry } from "../utils/http.ts";
import { logger } from "../utils/logger.ts";

const DAILY_PAPERS_URL = "https://huggingface.co/api/daily_papers";

interface HFPaper {
  id: string;
  title: string;
  paper: {
    id: string;
    authors: Array<{ name: string }>;
    summary: string;
    publishedAt: string;
  };
  publishedAt: string;
  upvotes: number;
}

export class HuggingFaceCollector implements Collector {
  readonly name = "huggingface";

  async collect(): Promise<CollectedItem[]> {
    logger.info("Collecting from HuggingFace Daily Papers...");

    const response = await fetchWithRetry(DAILY_PAPERS_URL);
    if (!response.ok) {
      throw new Error(`HuggingFace API returned ${response.status}`);
    }

    const papers = (await response.json()) as HFPaper[];
    logger.info(`Fetched ${papers.length} papers from HuggingFace`);

    return papers.map((p) => ({
      source: this.name,
      sourceId: p.paper.id,
      title: p.title,
      url: `https://huggingface.co/papers/${p.paper.id}`,
      description: p.paper.summary,
      authors: p.paper.authors.map((a) => a.name),
      extraData: { upvotes: p.upvotes },
      publishedAt: p.publishedAt,
    }));
  }
}
