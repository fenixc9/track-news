import type { Collector, CollectedItem } from "./types.ts";
import { fetchWithRetry } from "../utils/http.ts";
import { logger } from "../utils/logger.ts";
import { XMLParser } from "fast-xml-parser";

const ARXIV_API = "https://export.arxiv.org/api/query";
const CATEGORIES = "cat:cs.AI+OR+cat:cs.CL+OR+cat:cs.LG";
const MAX_RESULTS = 50;

interface ArxivEntry {
  id: string;
  title: string;
  summary: string;
  published: string;
  updated: string;
  author: { name: string } | Array<{ name: string }>;
  link: Array<{ "@_href": string; "@_type"?: string }>;
}

export class ArxivCollector implements Collector {
  readonly name = "arxiv";

  async collect(): Promise<CollectedItem[]> {
    logger.info("Collecting from ArXiv...");

    const url = `${ARXIV_API}?search_query=${CATEGORIES}&sortBy=submittedDate&sortOrder=descending&max_results=${MAX_RESULTS}`;

    const response = await fetchWithRetry(url, { timeout: 60_000 });
    if (!response.ok) {
      throw new Error(`ArXiv API returned ${response.status}`);
    }

    const xml = await response.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      isArray: (name) => name === "entry" || name === "author" || name === "link",
    });

    const parsed = parser.parse(xml) as {
      feed: { entry?: ArxivEntry[] };
    };

    const entries = parsed.feed.entry ?? [];
    logger.info(`Fetched ${entries.length} papers from ArXiv`);

    return entries.map((entry) => {
      const arxivId = extractArxivId(entry.id);
      const authors = normalizeArray(entry.author).map((a) => a.name);
      const links = normalizeArray(entry.link);
      const pdfLink = links.find((l) => l["@_type"] === "application/pdf");
      const absUrl = `https://arxiv.org/abs/${arxivId}`;

      return {
        source: this.name,
        sourceId: arxivId,
        title: entry.title.replace(/\s+/g, " ").trim(),
        url: pdfLink?.["@_href"] ?? absUrl,
        description: entry.summary.replace(/\s+/g, " ").trim(),
        authors,
        extraData: { absUrl, updated: entry.updated },
        publishedAt: entry.published,
      };
    });
  }
}

function extractArxivId(fullId: string): string {
  // fullId looks like "http://arxiv.org/abs/2401.12345v1"
  const match = fullId.match(/(\d{4}\.\d{4,5})(v\d+)?$/);
  return match?.[1] ?? fullId;
}

function normalizeArray<T>(val: T | T[]): T[] {
  return Array.isArray(val) ? val : [val];
}
