import { logger } from "./utils/logger.ts";
import { runPipeline } from "./pipeline.ts";
import { startScheduler } from "./scheduler.ts";

const args = process.argv.slice(2);

if (args.includes("--once")) {
  // Run pipeline once and exit
  await runPipeline();
  process.exit(0);
} else {
  // Start scheduler
  logger.info("track-news starting...");
  startScheduler();

  // Also run once immediately on start
  if (args.includes("--run-now")) {
    await runPipeline();
  }

  logger.info("Scheduler active. Press Ctrl+C to exit.");
}
