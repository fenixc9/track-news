import { Database } from "bun:sqlite";
import { config } from "../config.ts";
import { logger } from "../utils/logger.ts";
import {
  CREATE_TABLES_SQL,
  type CollectedItemRow,
  type SummaryRow,
  type DailyReportRow,
} from "./schema.ts";

let _db: Database | null = null;

export function getDb(): Database {
  if (!_db) {
    _db = new Database(config.DB_PATH, { create: true });
    _db.exec("PRAGMA journal_mode = WAL;");
    _db.exec("PRAGMA foreign_keys = ON;");
    _db.exec(CREATE_TABLES_SQL);
    logger.info(`Database initialized at ${config.DB_PATH}`);
  }
  return _db;
}

export function closeDb(): void {
  if (_db) {
    _db.close();
    _db = null;
  }
}

// ─── Collected Items ────────────────────────────────────────

export interface InsertItemParams {
  source: string;
  source_id: string;
  title: string;
  url: string;
  description?: string;
  authors?: string[];
  extra_data?: Record<string, unknown>;
  published_at?: string | null;
}

/**
 * Insert a collected item. Returns true if inserted, false if duplicate.
 */
export function insertItem(params: InsertItemParams): boolean {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO collected_items
      (source, source_id, title, url, description, authors, extra_data, published_at)
    VALUES
      ($source, $source_id, $title, $url, $description, $authors, $extra_data, $published_at)
  `);

  const result = stmt.run({
    $source: params.source,
    $source_id: params.source_id,
    $title: params.title,
    $url: params.url,
    $description: params.description ?? "",
    $authors: JSON.stringify(params.authors ?? []),
    $extra_data: JSON.stringify(params.extra_data ?? {}),
    $published_at: params.published_at ?? null,
  });

  return result.changes > 0;
}

/**
 * Get today's collected items, optionally filtered by source.
 */
export function getTodayItems(source?: string): CollectedItemRow[] {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  if (source) {
    return db
      .prepare(
        `SELECT * FROM collected_items
         WHERE date(collected_at) = $today AND source = $source
         ORDER BY id`,
      )
      .all({ $today: today, $source: source }) as CollectedItemRow[];
  }

  return db
    .prepare(
      `SELECT * FROM collected_items
       WHERE date(collected_at) = $today
       ORDER BY id`,
    )
    .all({ $today: today }) as CollectedItemRow[];
}

/**
 * Get items that have no summary yet, from today.
 */
export function getUnsummarizedItems(): CollectedItemRow[] {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);

  return db
    .prepare(
      `SELECT ci.* FROM collected_items ci
       LEFT JOIN summaries s ON s.item_id = ci.id
       WHERE date(ci.collected_at) = $today AND s.id IS NULL
       ORDER BY ci.id`,
    )
    .all({ $today: today }) as CollectedItemRow[];
}

// ─── Summaries ──────────────────────────────────────────────

export interface InsertSummaryParams {
  item_id: number;
  summary_zh: string;
  model_used: string;
  tokens_used?: number;
}

export function insertSummary(params: InsertSummaryParams): void {
  const db = getDb();
  db.prepare(
    `INSERT OR REPLACE INTO summaries (item_id, summary_zh, model_used, tokens_used)
     VALUES ($item_id, $summary_zh, $model_used, $tokens_used)`,
  ).run({
    $item_id: params.item_id,
    $summary_zh: params.summary_zh,
    $model_used: params.model_used,
    $tokens_used: params.tokens_used ?? 0,
  });
}

export interface ItemWithSummary extends CollectedItemRow {
  summary_zh: string;
  model_used: string;
}

export function getTodayItemsWithSummaries(date?: string): ItemWithSummary[] {
  const db = getDb();
  const target = date ?? new Date().toISOString().slice(0, 10);

  return db
    .prepare(
      `SELECT ci.*, s.summary_zh, s.model_used
       FROM collected_items ci
       JOIN summaries s ON s.item_id = ci.id
       WHERE date(ci.collected_at) = $today
       ORDER BY ci.source, ci.id`,
    )
    .all({ $today: target }) as ItemWithSummary[];
}

// ─── Daily Reports ──────────────────────────────────────────

export interface InsertReportParams {
  report_date: string;
  markdown_content: string;
  feishu_doc_url?: string | null;
  yuque_doc_url?: string | null;
  item_count: number;
}

export function insertReport(params: InsertReportParams): void {
  const db = getDb();
  db.prepare(
    `INSERT OR REPLACE INTO daily_reports
      (report_date, markdown_content, feishu_doc_url, yuque_doc_url, item_count)
     VALUES ($report_date, $markdown_content, $feishu_doc_url, $yuque_doc_url, $item_count)`,
  ).run({
    $report_date: params.report_date,
    $markdown_content: params.markdown_content,
    $feishu_doc_url: params.feishu_doc_url ?? null,
    $yuque_doc_url: params.yuque_doc_url ?? null,
    $item_count: params.item_count,
  });
}

export function getReport(date: string): DailyReportRow | null {
  const db = getDb();
  return (
    (db
      .prepare(`SELECT * FROM daily_reports WHERE report_date = $date`)
      .get({ $date: date }) as DailyReportRow | null) ?? null
  );
}
