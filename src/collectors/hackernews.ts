import type { Collector, CollectedItem } from "./types.ts";
import { fetchWithRetry } from "../utils/http.ts";
import { logger } from "../utils/logger.ts";

const ALGOLIA_API = "https://hn.algolia.com/api/v1/search";
const AI_KEYWORDS = [
  "artificial intelligence",
  "machine learning",
  "LLM",
  "GPT",
  "Claude",
  "deep learning",
  "neural network",
  "transformer",
  "diffusion model",
  "AI agent",
];

interface HNHit {
  objectID: string;
  title: string;
  url: string | null;
  author: string;
  points: number;
  num_comments: number;
  created_at: string;
  story_text: string | null;
}

interface HNSearchResponse {
  hits: HNHit[];
  nbHits: number;
}

export class HackerNewsCollector implements Collector {
  readonly name = "hackernews";

  async collect(): Promise<CollectedItem[]> {
    logger.info("Collecting from Hacker News...");

    const since = Math.floor(Date.now() / 1000) - 24 * 60 * 60;
    const allItems = new Map<string, CollectedItem>();

    for (const keyword of AI_KEYWORDS) {
      const params = new URLSearchParams({
        query: keyword,
        tags: "story",
        numericFilters: `created_at_i>${since}`,
        hitsPerPage: "20",
      });

      try {
        const response = await fetchWithRetry(`${ALGOLIA_API}?${params}`);
        if (!response.ok) continue;

        const data = (await response.json()) as HNSearchResponse;

        for (const hit of data.hits) {
          if (allItems.has(hit.objectID)) continue;

          allItems.set(hit.objectID, {
            source: this.name,
            sourceId: hit.objectID,
            title: hit.title,
            url:
              hit.url ?? `https://news.ycombinator.com/item?id=${hit.objectID}`,
            description: hit.story_text ?? "",
            authors: [hit.author],
            extraData: {
              points: hit.points,
              numComments: hit.num_comments,
              hnUrl: `https://news.ycombinator.com/item?id=${hit.objectID}`,
            },
            publishedAt: hit.created_at,
          });
        }

        // small delay to avoid rate-limiting Algolia
        await Bun.sleep(200);
      } catch (err) {
        logger.warn(`HN search failed for keyword "${keyword}":`, err);
      }
    }

    const items = [...allItems.values()];
    logger.info(`Collected ${items.length} unique HN stories`);
    return items;
  }
}
