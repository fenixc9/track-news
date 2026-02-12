type LogLevel = "DEBUG" | "INFO" | "WARN" | "ERROR";

const LEVEL_ORDER: Record<LogLevel, number> = {
  DEBUG: 0,
  INFO: 1,
  WARN: 2,
  ERROR: 3,
};

const minLevel: LogLevel = (process.env.LOG_LEVEL as LogLevel) ?? "INFO";

function timestamp(): string {
  return new Date().toISOString();
}

function log(level: LogLevel, message: string, ...args: unknown[]): void {
  if (LEVEL_ORDER[level] < LEVEL_ORDER[minLevel]) return;
  const prefix = `[${timestamp()}] [${level}]`;
  switch (level) {
    case "ERROR":
      console.error(prefix, message, ...args);
      break;
    case "WARN":
      console.warn(prefix, message, ...args);
      break;
    default:
      console.log(prefix, message, ...args);
  }
}

export const logger = {
  debug: (msg: string, ...args: unknown[]) => log("DEBUG", msg, ...args),
  info: (msg: string, ...args: unknown[]) => log("INFO", msg, ...args),
  warn: (msg: string, ...args: unknown[]) => log("WARN", msg, ...args),
  error: (msg: string, ...args: unknown[]) => log("ERROR", msg, ...args),
};
