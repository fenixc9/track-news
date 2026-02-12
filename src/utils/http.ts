import { logger } from "./logger.ts";

interface FetchOptions extends RequestInit {
  timeout?: number;
  retries?: number;
  retryDelay?: number;
}

export async function fetchWithRetry(
  url: string,
  options: FetchOptions = {},
): Promise<Response> {
  const {
    timeout = 30_000,
    retries = 3,
    retryDelay = 1_000,
    ...fetchInit
  } = options;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);

      const response = await fetch(url, {
        ...fetchInit,
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok && attempt < retries) {
        logger.warn(
          `HTTP ${response.status} for ${url}, attempt ${attempt}/${retries}`,
        );
        await Bun.sleep(retryDelay * attempt);
        continue;
      }

      return response;
    } catch (error) {
      if (attempt === retries) throw error;
      logger.warn(
        `Fetch error for ${url}, attempt ${attempt}/${retries}:`,
        error,
      );
      await Bun.sleep(retryDelay * attempt);
    }
  }

  throw new Error(`Failed to fetch ${url} after ${retries} attempts`);
}
