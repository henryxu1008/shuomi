import type { DemoCollectedProduct, DemoCollectionBatch } from "./showcase-collection-batches";

export type LocalProductRef = { batchId: string; productId: string };
export type LocalOutcomeKind = "title-drafts" | "image-plan" | "product-facts";
export type LocalProductOutcome = LocalProductRef & (
  | { status: "blocked"; reason: string }
  | { status: "ready"; sourceVersion: string; name: string; sku: string; price: string;
      titleDraft?: { original: string; suggested: string }; titleApproval?: LocalProductRef & { taskId: string; sourceVersion: string; value: string; acceptedAt: string }; imagePlan?: { references: string[]; skus: string[] };
      moq?: number; destinations?: string[] }
);
export type LocalTaskArtifact = { taskId: string; kind: LocalOutcomeKind; demo: true; items: LocalProductOutcome[] };
type LocalTask = { id: string; demoScenario?: string; projectOutput?: LocalOutcomeKind | "business-source"; selectedProducts?: LocalProductRef[]; localArtifact?: LocalTaskArtifact; resourceRefs?: {id:string;kind:string}[] };

export function localOutcomeKind(task: LocalTask): LocalOutcomeKind | undefined {
  if (task.projectOutput === "business-source") return;
  return task.projectOutput ?? ({
    "amazon-title": "title-drafts",
    "amazon-gallery": "image-plan",
    "source-backed-selection": "product-facts",
  } as const)[task.demoScenario as "amazon-title" | "amazon-gallery" | "source-backed-selection"];
}

export const localProductKey = (ref: LocalProductRef) => JSON.stringify([ref.batchId, ref.productId]);

export function localProductOptions(task: LocalTask, batches: readonly DemoCollectionBatch[]): (LocalProductRef & { batchName: string; productName: string; sku: string })[] {
  const amazon = task.demoScenario === "amazon-title" || task.demoScenario === "amazon-gallery";
  const allowed = new Set(task.resourceRefs?.filter(ref => ref.kind === "batch").map(ref => ref.id));
  return batches.filter(batch => (!amazon || batch.source === "Amazon") && (!allowed.size || allowed.has(batch.id))).flatMap(batch => batch.products.map(product => ({
    batchId: batch.id, productId: product.id, batchName: batch.name, productName: product.name, sku: product.sku,
  })));
}

function outcome(ref: LocalProductRef, kind: LocalOutcomeKind, batch: DemoCollectionBatch, product: DemoCollectedProduct): LocalProductOutcome {
  const sourceVersion = product.supplyVersion || batch.createdAt;
  const blocked = (reason: string): LocalProductOutcome => ({ ...ref, status: "blocked", reason });
  if (!sourceVersion?.trim() || !product.name?.trim() || !product.sku?.trim()) return blocked("原商品缺少名称、SKU 或可核对的资料版本。");
  const facts = { ...ref, status: "ready" as const, sourceVersion, name: product.name, sku: product.sku, price: product.price };
  if (kind === "title-drafts") {
    const suggested = product.name.trim().split(",").map(part => part.trim()).filter(Boolean).join(" - ").replace(/\s{2,}/g, " ");
    if (!suggested) return blocked("缺少可整理的原标题。");
    return { ...facts, titleDraft: { original: product.originalTitle || product.name, suggested } };
  }
  if (kind === "image-plan") {
    const references = [...new Set((product.images ?? []).filter(url => /^https:\/\//i.test(url)))];
    const skus = [...new Set((product.variantDetails ?? []).map(variant => variant.sku).filter(sku => sku?.trim()))];
    if (!references.length) return blocked("原商品未记录参考图；未用其他商品图片替代。");
    if ((product.variantCount ?? 0) > 1 && !skus.length) return blocked("原商品缺少准确的变体 SKU。");
    return { ...facts, imagePlan: { references, skus: skus.length ? skus : [product.sku] } };
  }
  if (!product.price?.trim() || product.price.includes("待")) return blocked("原商品报价缺失或仍待核实。");
  return { ...facts, moq: product.moq, destinations: product.shipToCountries };
}

export function buildLocalTaskArtifact(task: LocalTask, batches: readonly DemoCollectionBatch[]): LocalTaskArtifact | undefined {
  const kind = localOutcomeKind(task);
  if (!kind || !task.selectedProducts?.length) return;
  const refs = [...new Map(task.selectedProducts.map(ref => [localProductKey(ref), ref])).values()];
  const previous = task.localArtifact?.taskId === task.id && task.localArtifact.kind === kind && task.localArtifact.demo === true
    ? task.localArtifact.items : [];
  const completed = new Map(previous.filter(row => row.status === "ready" && (kind !== "title-drafts" || localTitleApproved(task.id,row))).map(row => [localProductKey(row), row]));
  const onlyAmazon = task.demoScenario === "amazon-title" || task.demoScenario === "amazon-gallery";
  const allowed = new Set(task.resourceRefs?.filter(ref => ref.kind === "batch").map(ref => ref.id));
  const items = refs.map(ref => {
    const old = completed.get(localProductKey(ref));
    if (old) return old;
    const matches = batches.filter(batch => batch.id === ref.batchId && (!onlyAmazon || batch.source === "Amazon") && (!allowed.size || allowed.has(batch.id)));
    const productMatches = matches.length === 1 ? matches[0].products.filter(product => product.id === ref.productId) : [];
    if (productMatches.length !== 1) return { ...ref, status: "blocked" as const, reason: "指定批次中的原商品不可读取，未使用其他商品替代。" };
    return outcome(ref, kind, matches[0], productMatches[0]);
  });
  return { taskId: task.id, kind, demo: true, items };
}

export function localTitleApproved(taskId: string, item: LocalProductOutcome): boolean {
  if (item.status !== "ready" || !item.titleDraft || !item.titleApproval) return false;
  const approval = item.titleApproval;
  return approval.taskId === taskId && approval.batchId === item.batchId && approval.productId === item.productId &&
    approval.sourceVersion === item.sourceVersion && approval.value === item.titleDraft.suggested && Boolean(approval.acceptedAt);
}

export function adoptLocalTitle(task: LocalTask, expected: LocalProductOutcome, batches: readonly DemoCollectionBatch[], at: string): LocalTaskArtifact | undefined {
  const artifact = task.localArtifact;
  if (!artifact || artifact.kind !== "title-drafts" || artifact.demo !== true || artifact.taskId !== task.id ||
      expected.status !== "ready" || !expected.titleDraft || !task.selectedProducts?.some(ref => localProductKey(ref) === localProductKey(expected))) return;
  const rows = artifact.items.filter(item => localProductKey(item) === localProductKey(expected));
  const row = rows.length === 1 ? rows[0] : undefined;
  if (!row || row.status !== "ready" || !row.titleDraft ||
      row.sourceVersion !== expected.sourceVersion || row.titleDraft.suggested !== expected.titleDraft.suggested ||
      row.titleDraft.original !== expected.titleDraft.original) return;
  if (localTitleApproved(task.id,row)) return artifact;
  const [source] = buildLocalTaskArtifact({ ...task, selectedProducts: [expected], localArtifact: undefined }, batches)?.items ?? [];
  if (!source || source.status !== "ready" || !source.titleDraft || source.sourceVersion !== row.sourceVersion ||
      source.titleDraft.original !== row.titleDraft.original || source.titleDraft.suggested !== row.titleDraft.suggested) return;
  return { ...artifact, items: artifact.items.map(item => item === row ? { ...row,
    titleApproval: { taskId: task.id, batchId: row.batchId, productId: row.productId, sourceVersion: row.sourceVersion,
      value: row.titleDraft!.suggested, acceptedAt: at },
  } : item) };
}
export function verifiedLocalTaskArtifact(task: { id: string; localArtifact?: LocalTaskArtifact; selectedProducts?: LocalProductRef[] }): LocalTaskArtifact | undefined {
  const artifact = task.localArtifact;
  if (!artifact || artifact.taskId !== task.id || artifact.demo !== true || !Array.isArray(artifact.items) || !artifact.items.length) return;
  const itemKeys = new Set(artifact.items.map(localProductKey));
  const selectedKeys = new Set(task.selectedProducts?.map(localProductKey));
  if (itemKeys.size !== artifact.items.length || !selectedKeys.size || itemKeys.size !== selectedKeys.size || [...selectedKeys].some(key => !itemKeys.has(key))) return;
  if (!artifact.items.every(item => item.status === "ready" && item.batchId && item.productId && item.sourceVersion && item.sku && item.name &&
      (artifact.kind === "title-drafts" ? Boolean(item.titleDraft?.original && item.titleDraft.suggested && localTitleApproved(task.id,item)) :
        artifact.kind === "image-plan" ? Boolean(item.imagePlan?.references.length && item.imagePlan.skus.length) :
        artifact.kind === "product-facts" && Boolean(item.price)))) return;
  return artifact;
}

export function localTaskArtifactSummary(artifact: LocalTaskArtifact) {
  const header = "本地演示成果："+({ "title-drafts": "标题建议与本地采用记录", "image-plan": "引用图片与 SKU 方案（未生成图片）", "product-facts": "已有商品资料（非实时行情）" } as const)[artifact.kind];
  return [header, ...artifact.items.map(item => item.status === "blocked"
    ? item.batchId + " / " + item.productId + "｜待处理：" + item.reason
    : item.name + "｜SKU " + item.sku + "｜" + item.batchId + " / " + item.productId + "｜版本 " + item.sourceVersion +
        (item.titleDraft ? "｜原：" + item.titleDraft.original + "｜草稿：" + item.titleDraft.suggested + (localTitleApproved(artifact.taskId,item) ? "｜原型已人工采用（不改商品目录）" : "｜尚待人工采用")
          : item.imagePlan ? "｜引用图片 " + item.imagePlan.references.length + " 张｜适用 SKU：" + item.imagePlan.skus.join("、")
            : "｜报价 " + item.price + "｜起订量 " + (item.moq ?? "待核实") + "｜配送 " + (item.destinations?.join("、") || "待核实"))),
    "未调用模型或平台，也未获得实际刊登回执。"].join("\n");
}