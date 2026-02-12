import { Cron } from "croner";
import { config } from "./config.ts";
import { logger } from "./utils/logger.ts";
import { runPipeline } from "./pipeline.ts";

export function startScheduler(): Cron {
  logger.info(`Starting scheduler with cron: ${config.CRON_SCHEDULE}`);

  const job = new Cron(config.CRON_SCHEDULE, { timezone: "Asia/Shanghai" }, async () => {
    logger.info("Scheduled job triggered");
    try {
      await runPipeline();
    } catch (err) {
      logger.error("Scheduled pipeline failed:", err);
    }
  });

  logger.info(`Next run: ${job.nextRun()?.toISOString()}`);
  return job;
}
