export interface CollectedItem {
  source: string;
  sourceId: string;
  title: string;
  url: string;
  description: string;
  authors: string[];
  extraData: Record<string, unknown>;
  publishedAt: string | null;
}

export interface Collector {
  readonly name: string;
  collect(): Promise<CollectedItem[]>;
}
