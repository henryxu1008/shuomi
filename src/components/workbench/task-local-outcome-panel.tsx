import type { DemoCollectionBatch } from "./showcase-collection-batches";
import {
  canAdvanceSavedLocalArtifact, localOutcomeKind, localProductKey, localProductOptions, localTaskArtifactSummary, localTitleApproved,
  verifiedLocalTaskArtifact, type LocalTaskArtifact, type LocalProductRef, type LocalOutcomeKind, type LocalProductOutcome,
} from "./task-local-outcome";

type Props = {
  task: { id: string; state: string; sourceKind?:string;sourceId?:string;businessPath?:string;executionSteps?:readonly {title:string;state:string;sourceRequired?:boolean;sourceKind?:string;sourceId?:string;sourceStoreId?:string}[]; demoScenario?: string; projectOutput?: LocalOutcomeKind | "business-source"; previousOutputTaskId?: string; selectedProducts?: LocalProductRef[]; localArtifact?: LocalTaskArtifact; resourceRefs?: {id:string;kind:string}[] };
  batches: readonly DemoCollectionBatch[];
  blocked?: string;
  inheritedProducts?: LocalProductRef[];
  onSelect: (ref: LocalProductRef, checked: boolean) => void;
  onExecute: () => void;
  onAdopt: (item: LocalProductOutcome) => void;
};

export function TaskLocalOutcomePanel({ task, batches, blocked, inheritedProducts, onSelect, onExecute, onAdopt }: Props) {
  if (!localOutcomeKind(task)) return null;
  const artifact = task.localArtifact?.taskId === task.id && task.localArtifact.demo === true ? task.localArtifact : undefined;
  const completed = verifiedLocalTaskArtifact(task);
  const ready = artifact?.items.some(item => item.status === "ready") ?? false;
  const selected = new Set((task.selectedProducts ?? inheritedProducts ?? []).map(localProductKey));
  const options = localProductOptions(task, batches);
  const optionKeys = new Set(options.map(localProductKey));
  const missingDependency = task.previousOutputTaskId && !inheritedProducts?.length;
  const mutable = !blocked && !missingDependency && task.state !== "completed";
  return <section aria-label="本地商品成果">
    <h4>本地商品成果</h4>
    {!task.previousOutputTaskId ? <fieldset disabled={!mutable || ready} aria-label="选择本次商品">
      <legend>选择本次商品</legend>
      {options.length ? options.map(option => <label key={localProductKey(option)} style={{display:"block"}}>
        <input type="checkbox" checked={selected.has(localProductKey(option))} onChange={event => onSelect(option,event.currentTarget.checked)} />{" "}
        {option.productName} · {option.sku} · {option.batchName}
      </label>) : <p>没有可明确选择的原批次商品。</p>}
      {task.selectedProducts?.filter(ref => !optionKeys.has(localProductKey(ref))).map(ref => <label key={localProductKey(ref)} style={{display:"block"}}>
        <input type="checkbox" checked onChange={() => onSelect(ref,false)} />{" "}
        原资料不可读取 · {ref.batchId} / {ref.productId}
      </label>)}
    </fieldset> : null}
    {missingDependency ? <p role="status">尚无可复用的前序商品成果，不能跳步或改用其他商品。</p> : null}
    {task.previousOutputTaskId && inheritedProducts?.length ? <p>继续处理前序成果中的 {inheritedProducts.length} 款原商品。</p> : null}
    {ready && !completed ? <p>已成功的商品与原版本保持不变。补齐原资料后只复查未完成项。</p> : null}
    {artifact ? <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{localTaskArtifactSummary(artifact)}</pre> : null}
    {mutable && artifact?.kind === "title-drafts" ? artifact.items.map(item => item.status === "ready" && item.titleDraft && !localTitleApproved(task.id,item) ?
      <button key={localProductKey(item)} type="button" onClick={() => onAdopt(item)}>采用本地标题建议 · {item.sku}</button>
      : null) : null}
    {blocked ? <p role="status">{blocked}</p> : null}
    {mutable && !completed ? <button type="button" disabled={!selected.size} onClick={onExecute}>
      {artifact ? "仅复查未完成商品" : "核对并生成本地成果"}
    </button> : null}
    {mutable && completed && canAdvanceSavedLocalArtifact(task) ? <button type="button" onClick={onExecute}>核对下一项本地步骤</button> : null}
    {mutable && completed && !canAdvanceSavedLocalArtifact(task) ? <p role="status">原成果已保存；其他计划步骤仍需相应的业务证据。</p> : null}
    <p>操作只读取当前演示资料，不调用模型、不修改平台，也不生成实际刊登回执。</p>
  </section>;
}