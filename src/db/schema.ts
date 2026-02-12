export const CREATE_TABLES_SQL = `
  CREATE TABLE IF NOT EXISTS collected_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    source_id TEXT NOT NULL,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    authors TEXT NOT NULL DEFAULT '[]',
    extra_data TEXT NOT NULL DEFAULT '{}',
    collected_at TEXT NOT NULL DEFAULT (datetime('now')),
    published_at TEXT,
    UNIQUE(source, source_id)
  );

  CREATE TABLE IF NOT EXISTS summaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER NOT NULL UNIQUE,
    summary_zh TEXT NOT NULL,
    model_used TEXT NOT NULL,
    tokens_used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (item_id) REFERENCES collected_items(id)
  );

  CREATE TABLE IF NOT EXISTS daily_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_date TEXT NOT NULL UNIQUE,
    markdown_content TEXT NOT NULL,
    feishu_doc_url TEXT,
    yuque_doc_url TEXT,
    item_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_collected_items_source ON collected_items(source);
  CREATE INDEX IF NOT EXISTS idx_collected_items_collected_at ON collected_items(collected_at);
  CREATE INDEX IF NOT EXISTS idx_summaries_item_id ON summaries(item_id);
`;

export interface CollectedItemRow {
  id: number;
  source: string;
  source_id: string;
  title: string;
  url: string;
  description: string;
  authors: string;
  extra_data: string;
  collected_at: string;
  published_at: string | null;
}

export interface SummaryRow {
  id: number;
  item_id: number;
  summary_zh: string;
  model_used: string;
  tokens_used: number;
  created_at: string;
}

export interface DailyReportRow {
  id: number;
  report_date: string;
  markdown_content: string;
  feishu_doc_url: string | null;
  yuque_doc_url: string | null;
  item_count: number;
  created_at: string;
}
