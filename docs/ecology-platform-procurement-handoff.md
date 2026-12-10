# 生态服务正式化：统一销售与采购合同交接

状态：待领域后端负责人评审与实施。2026-12-10 复核。
本文件仅记录实际代码差异、目标业务规则和验收门槛，不声称生产功能已上线，不授权真实资金操作。

## 1. 已核验的代码基线

- 前端 [`main` f7040aa](https://github.com/zhonghaizhong/shuomi/commit/f7040aa184e6b180c485098c70c0f602009f8698)：[#73](https://github.com/zhonghaizhong/shuomi/pull/73) 的派单与履约考核仍在演示分支代码和[浏览器验收](https://github.com/zhonghaizhong/shuomi/blob/f7040aa184e6b180c485098c70c0f602009f8698/e2e/showcase-ecology-services.spec.ts#L392-L471)中；[#97](https://github.com/zhonghaizhong/shuomi/pull/97) 的六状态卡片是展示改动。两者均不证明正式后端已接通。GitHub Pages 只作为演示环境。
- 已合并的 [#74](https://github.com/zhonghaizhong/shuomi/pull/74) 收紧[正式 BFF 文件下载响应](https://github.com/zhonghaizhong/shuomi/blob/f7040aa184e6b180c485098c70c0f602009f8698/src/lib/server/ecoservices-proxy.ts)，不替代领域服务的跨组织授权、私有对象存储和正式验收。
- Go 领域后端的规范仓库为 `henryxu1008/shuomi-ai-commerce`；已核验 [`main` 664fa17](https://github.com/henryxu1008/shuomi-ai-commerce/commit/664fa17f8f14a45112e4eba2bc38705ac9584fd3)。当前连接仅有读取权限，无写权限。
- 该后端[原收款结算合同](https://github.com/henryxu1008/shuomi-ai-commerce/blob/664fa17f8f14a45112e4eba2bc38705ac9584fd3/docs/architecture/ecosystem-services.md)描述服务商刊登、成交报价、10% 佣金及微信渠道分账；[非支付运行合同](https://github.com/henryxu1008/shuomi-ai-commerce/blob/664fa17f8f14a45112e4eba2bc38705ac9584fd3/docs/architecture/ecoservices-qualification-runtime.md)限定资格、协议和申请文件范围。两份合同都不能作为新固定价格采购已上线的依据；未核验实际生产配置。

## 2. 待后端评审的采购规则

| 标准服务 | 销售价（分） | 采购价（分） |
| --- | ---: | ---: |
| 中国公司注册 | 50000 | 35000 |
| 美国公司注册 | 80000 | 35000 |
| 中国商标注册 | 60000 | 35000 |

表中金额与[当前演示价格验收](https://github.com/zhonghaizhong/shuomi/blob/f7040aa184e6b180c485098c70c0f602009f8698/e2e/showcase-ecology-services.spec.ts#L177-L192)一致，用作合同评审和测试基线，不是正式商户价格凭证。

销售方为硕米，客户与硕米沟通；供应商只承接平台采购，不自行刊登或报价，不接触客户直接联系方式。保留承接服务、订单管理、售后管理、结算管理四标签与原设计。原成交快照不可改写；后续配置价变更需新确认。历史真实交易遵循其原合同，不批量转换成新采购订单。

## 3. 领域负责人实施顺序

| 阶段 | 已定位的实际入口 | 拟实施/验收内容 |
| --- | --- | --- |
| 身份与资格 | 后端 internal/ecoservices/types.go、service.go、onboarding.go；现有 authidentity / workbenchcontext / authz | 复用组织角色授权；入驻与服务承接资格分离；资格绑定标准服务及供货价版本。暂停资格不影响已承接合法订单；不得用浏览器提交的组织 ID 授权。 |
| 标准销售/采购 | internal/ecoservices/request.go 的 TransitionRequest、types.go 的 Request/Quote/FinancialCommand/Repository；commercial/billing 与 ledger/money 现有 owner | 新采购合同与原佣金合同显式分离；仅核实原付款成功后创建唯一采购，成交快照固定销售价/采购价/合同版本。原支付回执幂等重放，不生成第二订单或第二资金事实源。 |
| 派单与履约 | internal/ecoservices/fulfillment.go 的 BuildFulfillmentAdmission / FulfillmentProof；request.go；后端领域 repository | 合格服务商邀请、指定、暂停/恢复、接单原子 CAS；一次承接；平台审核材料和交付后向客户发布。服务商不可凭采购 ID 查看其他采购、客户账户或销售价。 |
| 文件 | internal/ecoservices/files.go 的 FileService、FileRepository、PrivateObjectStore；现有 S3 私有对象/容量接口 | 使用唯一领域 owner 的私有文件凭证、不可变版本及真实关系授权；从申请/订单/交付版本核验读取权限。仅向承接方授权办理必要材料，平台审核后开放成果；撤权与审计，禁止公共 URL。#74 仅强化前端 BFF 下载响应，不能替代后端授权。 |
| 资金 | 原 ecosystem-services.md 及 billing/money owner | 先评审自营销售的收款商户、支付方式、退款责任、供应商应付及结算渠道合同；现有二级商户收款并按10%分账不能直接用于固定差价。真实支付、退款、提现、商户配置须另行核实授权。 |
| 履约考核 | 原采购邀请、接受/拒绝、交付及售后事件 | 分母来自真实邀请或已约定期限；按首次提交时间及约定标准计量；退款不等同供应商责任。首次审核通过率、首次提交耗时只取可核验样本；缺邀请事件或约定期限时，不计算接单率或按时交付率。 |

前端现有正式入口 `src/lib/server/ecoservices-proxy.ts`、`src/lib/api/ecoservices-routes.ts`、`src/lib/api/ecoservices.ts` 与 `src/components/workbench/ecoservices/` 均应在后端冻结新合约后适配；不得自行增加指向未实现 endpoint 的 allowlist，不得将 localStorage 当作跨企业授权或正式账务。旧政策协议与新采购协议需显式版本隔离，具体资金渠道与迁移策略由领域 owner 审查。

## 4. 必须取得的验收证据

- 至少两个独立供应商组织及独立客户组织，真实测试环境登录，平台管理员组织中立权限；未授权组织/成员/已撤权均被拒绝。
- 两个并发接单请求仅一个成功；重放相同请求返回原结果，异载荷幂等冲突；付款/采购并发与售后互斥验证。
- 文件跨组织越权拒绝、版本不可替换、无公共链接、暂停/撤权后访问拒绝，客户只获得平台审核通过的成果。
- 三款价格准确；全额/部分退款、未接单退款、已发生服务成本审核、已结算退款的真实测试账本相互对平，保留原成交快照。
- 模拟支付与真实渠道证据明确区分；不使用真实资金或个人证件进行回归。
- CI、实际独立运行环境、三端联动及对应部署均有可验证证据；不得仅以 Pages 成功宣称正式后端上线。

## 5. 待确认事项

需取得上述领域后端的授权开发分支或由其负责人实施；提供隔离的测试环境和已批准的新资金合同。无需在聊天中提供密钥、真实证件或生产凭据。正式上线前须由领域负责人确认新合同、验收记录和发布范围。
