import * as lark from "@larksuiteoapi/node-sdk";
import { config } from "../config.ts";
import { logger } from "../utils/logger.ts";
import { getDb } from "../db/index.ts";

let _client: lark.Client | null = null;

function getClient(): lark.Client {
  if (!_client) {
    _client = new lark.Client({
      appId: config.FEISHU_APP_ID,
      appSecret: config.FEISHU_APP_SECRET,
      appType: lark.AppType.SelfBuild,
    });
  }
  return _client;
}

function markdownToFeishuBlocks(markdown: string): object[] {
  const lines = markdown.split("\n");
  const blocks: object[] = [];

  for (const line of lines) {
    if (!line.trim()) continue;

    if (line.startsWith("# ")) {
      blocks.push({
        block_type: 3, // heading1
        heading1: {
          elements: [{ text_run: { content: line.slice(2).trim() } }],
        },
      });
    } else if (line.startsWith("## ")) {
      blocks.push({
        block_type: 4, // heading2
        heading2: {
          elements: [{ text_run: { content: line.slice(3).trim() } }],
        },
      });
    } else if (line.startsWith("### ")) {
      // Extract link from markdown heading if present
      const linkMatch = line.match(/###\s*\[(.+?)\]\((.+?)\)/);
      if (linkMatch) {
        blocks.push({
          block_type: 5, // heading3
          heading3: {
            elements: [
              {
                text_run: {
                  content: linkMatch[1],
                  text_element_style: {
                    link: { url: encodeURI(linkMatch[2]!) },
                  },
                },
              },
            ],
          },
        });
      } else {
        blocks.push({
          block_type: 5,
          heading3: {
            elements: [{ text_run: { content: line.slice(4).trim() } }],
          },
        });
      }
    } else if (line.startsWith("> ")) {
      blocks.push({
        block_type: 14, // callout
        callout: {
          elements: [{ text_run: { content: line.slice(2).trim() } }],
        },
      });
    } else if (line.startsWith("---")) {
      blocks.push({ block_type: 22 }); // divider
    } else {
      blocks.push({
        block_type: 2, // text
        text: {
          elements: [{ text_run: { content: line.trim() } }],
        },
      });
    }
  }

  return blocks;
}

export async function publishToFeishu(
  markdown: string,
  reportDate: string,
): Promise<string | null> {
  if (!config.FEISHU_APP_ID || !config.FEISHU_APP_SECRET) {
    logger.warn("Feishu credentials not configured, skipping publish");
    return null;
  }

  const client = getClient();
  const title = `AI 前沿日报 - ${reportDate}`;

  try {
    // 1. Create document
    const createRes = await client.docx.document.create({
      data: { title, folder_token: config.FEISHU_FOLDER_TOKEN || undefined },
    });

    const docId = createRes.data?.document?.document_id;
    if (!docId) {
      throw new Error("Failed to create Feishu document: no document_id");
    }

    logger.info(`Created Feishu document: ${docId}`);

    // 2. Get the root block ID
    const docInfo = await client.docx.document.get({
      path: { document_id: docId },
    });

    const rootBlockId =
      docInfo.data?.document?.document_id ?? docId;

    // 3. Convert markdown to blocks and write content
    const blocks = markdownToFeishuBlocks(markdown);

    // Batch create blocks (API allows up to 50 per call)
    const batchSize = 50;
    for (let i = 0; i < blocks.length; i += batchSize) {
      const batch = blocks.slice(i, i + batchSize);
      await client.docx.documentBlockChildren.create({
        path: { document_id: docId, block_id: rootBlockId },
        data: {
          children: batch as any,
        },
      });
    }

    const docUrl = `https://feishu.cn/docx/${docId}`;
    logger.info(`Published report to Feishu: ${docUrl}`);

    // Update DB with Feishu URL
    const db = getDb();
    db.prepare(
      `UPDATE daily_reports SET feishu_doc_url = $url WHERE report_date = $date`,
    ).run({ $url: docUrl, $date: reportDate });

    return docUrl;
  } catch (err) {
    logger.error("Failed to publish to Feishu:", err);
    return null;
  }
}
