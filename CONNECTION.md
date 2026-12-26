# Sentry connection checklist

## Internal access

1. Verify the workspace host and paired client support the Sentry adapter and service group negotiation. Confirm the component identity and the organization's policy before connecting. Use a separate Sentry Cloud test organization and project with synthetic events for validation.
2. A Manager or Admin can create a dedicated [internal integration](https://docs.sentry.io/api/guides/create-auth-token/) in the organization's Custom Integrations settings. Select only Issues & Events read. Check the [permission mapping](https://docs.sentry.io/api/permissions/) for `event:read`. Leave all write, admin, project release and discovery permissions disabled. Aides uses the local label `event.read`. A token's text cannot prove its granted scopes. Check the settings directly.
3. Use Aides account settings to connect the numeric organization ID and the corresponding internal integration token. The host stores the credential. Never include it in a resource, query, component, screenshot or conversation. Select only native display and the required reads in the intended Area. Use a separate account connection for another organization. Verify numeric IDs when organization names match.
4. Enter one approved resource per line. IDs are positive decimal strings up to 20 digits without leading zeros. The environment is case sensitive and accepts up to 64 ASCII letters, digits, underscores or hyphens. The reserved value `None` is unavailable. Use at most 512 bytes for the entire resource.

| Example | Scope |
| --- | --- |
| `12/34/production` | Organization 12, project 34, production |
| `12/34/production/team/web` | Also map matching commits to the GitHub repository team/web |
| `12/34/production/team/web/space/my-app/dpl_test/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa` | Additionally map this exact SHA to a deployment in the Vercel team space and project my-app |

For GitHub, append the owner and repository. For Vercel, also append the team and project slugs in lowercase, a deployment ID beginning with `dpl_` and the full lowercase 40-hex commit SHA. Use only a mapping you have verified in the service. Remove outdated mappings before granting replacements. Never enter a URL. An event release must contain a full commit SHA to offer a commit link. A deployment link also requires an exact SHA match. Verify the target before confirming each link. Browser access is independent and may fail. If it does, check the mapped project, commit and your browser account. No Sentry credential is sent to GitHub or Vercel.

## Test and recovery

- With authorization, use an [instrumented test project](https://docs.sentry.io/platforms/javascript/guides/react/) to generate synthetic errors. Check the same version in two projects, a repeated issue, a regression, a missing release and an inaccessible deployment. Verify that the selected environment and project stay in scope. Never submit real secrets or personal data. Test redaction of mock headers, messages, query strings, variables and embedded instructions only in local fixtures.
- The host [lists issues](https://docs.sentry.io/api/events/list-an-organizations-issues/) with project, environment, UTC start and end, unresolved error status and `shortIdLookup=0`. First-release examples include `1.2.3`, `app@1.2.3+5` and a full lowercase SHA. Custom tags may be omitted. Leave the filter blank if unsupported. On partial results, shorten the window. A repeated cursor or issue stops the scan. Retry from the first page after checking the connection.
- Before opening [issue details](https://docs.sentry.io/api/events/retrieve-an-issue/), the host checks membership again. Compare the first release and [latest event](https://docs.sentry.io/api/events/retrieve-an-issue-event/) with the original. Missing fields can reflect retention, unsupported versions or absent stack data. An association is a lead to investigate. Timing alone cannot identify a cause.
- Check both clients with the same approved test connection. Deny one request, revoke the connection during another and verify old results cannot reopen a link. For an expired or rejected grant, reconnect the same organization and explicitly confirm the remaining resource and operations. Do not broaden access on retry.
- Remove the binding to disable Area access. Disconnect the workspace account and revoke the integration token with the Sentry administrator to end provider access. Check other authorized uses before revocation. Remove test data under the organization's retention policy. No local issue database or credentials travel in the ZIP.

This package has no [public integration](https://docs.sentry.io/integrations/integration-platform/public-integration/) registration. Public sign-in needs separate approval, a trusted exchange bound to the installation and organization, managed secret storage, and independent validation of the OAuth lifecycle. Keep that path closed until reviewed. The internal token is for the organization's own integration only.

## 简体中文核对清单

1. 先核对主机和配对端的能力、组件身份及组织许可。实测使用独立的 Sentry Cloud 测试组织、项目和合成事件。由组织 Manager 或 Admin 在 Custom Integrations 中创建专用内部集成，只授予 Issues & Events 读取权 `event:read`，对应 Aides 的 `event.read`。不要开启发布、资源发现、写入或管理权限。需在 Sentry 核实实际授权，令牌文本不能证明权限范围。
2. 在 Aides 账户设置中填写组织数字 ID 和内部集成令牌。主机保管凭据，勿将其写入资源、筛选框、截图或聊天。在目标领域只允许原生展示和所需读取操作。不同组织分别连接，同名时逐一核对数字 ID。
3. 资源每行一个，格式为 `组织ID/项目ID/环境`，如 `12/34/production`。两个 ID 均为最多 20 位、不含前导零的正整数。环境区分大小写，最多 64 个英文字母、数字、下划线或连字符，不能用 `None`。整行不超过 512 字节。
4. 如需查看提交，追加 `/GitHub所有者/仓库`。如需查看部署，再追加 `/Vercel团队短名/项目短名/部署ID/提交SHA`。短名使用小写，部署 ID 以 `dpl_` 开头，示例见上表。只填明确核对过的映射，不能填网址。先移除旧映射再授权新映射。事件版本需含 40 位小写十六进制 SHA，且与映射完全一致才能显示部署链接。每次打开前都要确认，浏览器权限独立，无法访问时核查项目、提交及登录身份。Sentry 凭据不转交其他站点。
5. 获准后在测试项目触发合成异常，核对跨项目同名版本、重复与回归问题、缺失版本和不可见部署。主机按组织、项目、环境和 UTC 时段读取未解决错误，关闭短 ID 直达。可用 `1.2.3`、`app@1.2.3+5` 或完整小写 SHA 筛选首次版本，不支持的标签可留空。部分结果先缩短时段，重复游标或问题会中止读取，请核查后从第一页重试。详情会重新核实归属。事件过期、版本不受支持或缺少栈帧时可能不显示部分字段。关联只能提供线索，时间相近不能证明根因。敏感字段和恶意指令仅用本地虚构样本验证。
6. 在主机与配对端分别测试拒绝、读取中撤权及旧链接失效。重连原组织后再次检查资源和已关闭操作。移除领域绑定、断开工作区账户，并由管理员在 Sentry 另行吊销令牌。吊销前确认对其他授权用途的影响，并按组织政策清理测试数据。安装包不携带事件数据库或凭据。

公开集成尚未登记。须另行审批，完成绑定安装与组织的受信交换、安全保管机密并验证 OAuth 全流程。内部集成令牌只用于组织自身的内部集成。
