<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# 硕米交互原型开发约束

本仓库的主要交付物是可交互的产品原型（`pnpm build:pages`），用于验证 UI/UX、信息架构和业务闭环；不是正式生产系统的第二套实现。正式项目为 [shuomi-ai-commerce](https://github.com/henryxu1008/shuomi-ai-commerce)。现有 Next.js 服务端路径仍须保持兼容；不因原型整改擅自删除或迁移它们。

## 接单与变更边界
- 从当前 main 的明确 SHA 开独立分支；先查看活跃 PR 和关联 Issue，同一业务文件由一个 Writer 负责。禁止直接推 main、覆盖其他分支、扩大任务范围或自行合并。
- 先读现有模块、路由、数据读写和测试；复用已有组件、设计令牌、业务状态、资源引用及测试。不得为一个页面复制整套导航、弹窗、数据模型或执行引擎。
- 保持现有 UI、菜单、主题、响应式布局及交互行为；仅修改 Issue 明确要求改变的行为。不得为了重构重新设计页面。
- 按业务职责分离展示、状态转换和数据访问；巨型组件采用小步迁移，禁止一次性重写、机械按行数拆分或额外引入无必要的框架。
- Pages 路由和正式 Next.js 路由兼容层各有职责；导航状态以已有路由契约为准，避免新增独立路径事实源。

## 数据、任务及安全
- 演示数据、合成结果与真实执行严格区分；fixture 可有固定 ID，但通用业务分支不得按固定商品、批次、名称、模板、用户或测试样例决定结果。
- 优先复用现有业务记录和稳定 ID/版本；Chat、任务、项目、成果之间通过准确引用交接，不按名称、时间、数组顺序猜测，不另造同一事实的存储。
- 新增持久化必须复用所属模块的数据访问入口，明确企业/成员作用域、数据来源、写失败及刷新恢复语义。存量存储收敛需要迁移与回归证据；不可清空用户演示数据来掩盖问题。
- 任务完成不等于业务目标达成；失败/取消/部分成功/缺必要输入必须可见且能恢复。仅在必要信息、风险或授权边界处请求确认。
- 原型不得调用真实模型、真实店铺、付费或平台发布来模拟交付；不得编造成功回执、放宽现有授权/费用守卫、将凭据写入浏览器存储或提交仓库。

## 验收与交付
- 使用 [原型回归基线](docs/prototype-regression-baseline.md) 选择受影响测试，运行 Pages 构建、相关单测及浏览器交互测试；影响正式 Next.js 路径时补其相应验证。
- 测试应检验用户可观察结果、准确记录 ID、刷新/返回、异常和恢复；至少一个非默认 fixture 验证通用规则。不得删除、跳过、弱化断言或放宽 CI 以求通过。
- PR 写明基线 SHA、关联 Issue、变更范围、行为差异、测试命令与结果、未运行项及原因。无测试证据不得声称通过；未确认的能力明确标为模拟或未验证。
- 未完成评审/CI 前不得宣称可合并；保持小 PR，先提交审查，不自行发布 Pages 或合并 main。
