/** Display-only formatting for knowledge, skill and report readers.
 * Stored resource titles and section definitions remain untouched.
 */
export function cleanResourceHeading(heading: string): string {
  let label = heading.trim().replace(/^【\s*|\s*】$/g, "").trim();
  // Generated drafts and legacy reports may already carry their own chapter numbers.
  // Remove those only from the display label; the reader renders one consistent number.
  for (let index = 0; index < 2; index++) {
    const next = label
      .replace(/^(?:\d{1,2}\s*[.．、:：-]\s*|\d{1,2}\s+(?=\S)|[一二三四五六七八九十百]+\s*[、.．]\s*|第[一二三四五六七八九十百\d]+[章节部分]\s*[:：、.]?\s*)/, "")
      .trim();
    if (next === label || !next) break;
    label = next;
  }
  return label || "内容";
}

export function resourceSectionRole(kind: "knowledge" | "skill" | "report", heading: string): "summary" | "flow" | "source" | "body" {
  const text = cleanResourceHeading(heading);
  if (/来源|核验|证据|限制|风险|边界|约束|异常|注意|版本/.test(text)) return "source";
  if (/摘要|概览|目标|适用|范围|说明/.test(text)) return "summary";
  if (kind === "skill" && /输入|执行|处理|步骤|输出|验收|权限/.test(text)) return "flow";
  return "body";
}
