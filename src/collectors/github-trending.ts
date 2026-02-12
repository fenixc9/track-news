import type { Collector, CollectedItem } from "./types.ts";
import { fetchWithRetry } from "../utils/http.ts";
import { logger } from "../utils/logger.ts";
import * as cheerio from "cheerio";

const TRENDING_URL = "https://github.com/trending";
const AI_KEYWORDS_RE =
  /\b(ai|artificial.intelligence|machine.learning|deep.learning|llm|gpt|transformer|neural|diffusion|nlp|computer.vision|langchain|rag|agent|embedding)\b/i;

interface TrendingRepo {
  owner: string;
  repo: string;
  description: string;
  language: string;
  stars: number;
  todayStars: number;
}

export class GitHubTrendingCollector implements Collector {
  readonly name = "github";

  async collect(): Promise<CollectedItem[]> {
    logger.info("Collecting from GitHub Trending...");

    const response = await fetchWithRetry(TRENDING_URL, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        Accept: "text/html",
      },
    });

    if (!response.ok) {
      throw new Error(`GitHub Trending returned ${response.status}`);
    }

    const html = await response.text();
    const repos = this.parseHtml(html);

    // Filter for AI-related repos
    const aiRepos = repos.filter(
      (r) =>
        AI_KEYWORDS_RE.test(r.description) ||
        AI_KEYWORDS_RE.test(r.repo),
    );

    logger.info(
      `Found ${repos.length} trending repos, ${aiRepos.length} AI-related`,
    );

    return aiRepos.map((r) => ({
      source: this.name,
      sourceId: `${r.owner}/${r.repo}`,
      title: `${r.owner}/${r.repo}`,
      url: `https://github.com/${r.owner}/${r.repo}`,
      description: r.description,
      authors: [r.owner],
      extraData: {
        language: r.language,
        stars: r.stars,
        todayStars: r.todayStars,
      },
      publishedAt: null,
    }));
  }

  private parseHtml(html: string): TrendingRepo[] {
    const $ = cheerio.load(html);
    const repos: TrendingRepo[] = [];

    $("article.Box-row").each((_, el) => {
      const $el = $(el);
      const repoLink = $el.find("h2 a").attr("href")?.trim() ?? "";
      const parts = repoLink.split("/").filter(Boolean);
      if (parts.length < 2) return;

      const owner = parts[0]!;
      const repo = parts[1]!;
      const description = $el.find("p.col-9").text().trim();
      const language = $el.find("[itemprop='programmingLanguage']").text().trim();

      const starsText = $el
        .find("a[href$='/stargazers']")
        .first()
        .text()
        .trim()
        .replace(/,/g, "");
      const stars = parseInt(starsText, 10) || 0;

      const todayText = $el.find("span.float-sm-right, span.d-inline-block.float-sm-right").text().trim();
      const todayMatch = todayText.match(/([\d,]+)\s+stars?\s+today/i);
      const todayStars = todayMatch
        ? parseInt(todayMatch[1]!.replace(/,/g, ""), 10)
        : 0;

      repos.push({ owner, repo, description, language, stars, todayStars });
    });

    return repos;
  }
}
