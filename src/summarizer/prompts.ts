export const PAPER_SUMMARY_PROMPT = `你是一位 AI 研究领域的专业编辑。请将以下论文信息总结为中文摘要（150-200字）。

要求：
1. 说明研究问题/动机
2. 概述核心方法
3. 总结主要结果或贡献
4. 语言简洁准确，适合技术读者

标题: {title}
作者: {authors}
原文摘要:
{description}

请直接输出中文摘要，不要加任何前缀。`;

export const NEWS_SUMMARY_PROMPT = `你是一位科技资讯编辑。请将以下项目/新闻总结为中文简介（100-150字）。

要求：
1. 说明这是什么（项目/工具/新闻）
2. 核心功能或亮点
3. 对开发者或行业的意义
4. 语言简洁，适合技术读者

标题: {title}
描述:
{description}

请直接输出中文简介，不要加任何前缀。`;

export function fillPrompt(
  template: string,
  vars: Record<string, string>,
): string {
  let result = template;
  for (const [key, value] of Object.entries(vars)) {
    result = result.replaceAll(`{${key}}`, value);
  }
  return result;
}
