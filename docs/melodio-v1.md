# Melodio-v1 Protocol: Music Source Discovery

Status: proposed
适用：remote-search custom adapter。本文件是客户端和兼容后端共同的接口契约，不代表客户端或后端已经实现源发现。

## Existing Compatibility Baseline

现有 search_stream 使用 `GET /api/v1/music/search_stream`、查询参数 `keyword`、`limit`、重复 `music_client`、`timeout`，以及 `X-Timestamp`、`X-Nonce`、`X-Signature`。源发现不得改变该接口。

## Endpoint

```http
GET /api/v1/music/sources
```

请求只允许发送到用户配置的 custom baseUrl，且继续遵守根 URL、HTTPS 默认、显式 LAN HTTP、无 credentials/query/fragment/path prefix 等客户端约束。请求必须带既有 HMAC 头。

## Signature Contract

签名输入与现有后端 verify_signature 一致：

```text
METHOD&PATH&sortedDecodedQuery&timestamp&nonce
```

- `METHOD` 使用大写 `GET`。
- `PATH` 为 `/api/v1/music/sources`，不带 baseUrl、fragment 或尾部附加路径。
- 本端点无业务 query；若将来增加 query，按现有重复键保留、解码后排序规则签名，不能直接拼接 URL 编码字符串。
- timestamp/nonce 通过 `X-Timestamp`/`X-Nonce` 传输并参与签名；服务端拒绝过期 timestamp 和重用 nonce。
- secret 是 custom 配置对应的 HMAC secret；official BuildConfig secret 绝不发送到 custom。

## Response Contract

HTTP 200 返回：

```json
{
  "sources": [
    {
      "sourceId": "Migu",
      "name": "MiguMusicClient",
      "icon": "arcticons:migu",
      "displayName": {
        "zh-CN": "咪咕音乐",
        "en-US": "Migu"
      }
    }
  ]
}
```

边界规则：

- sources 必须存在且为数组；合法空数组表示远程目录当前为空。
- 每条 sourceId、name、displayName.zh-CN、displayName.en-US 为非空纯文本；icon 可为空字符串。
- sourceId 在响应内必须唯一；name 也不得重复。
- name 必须是该后端 search_stream 已注册/可接受的客户端标识；返回条目不能动态注册新的执行器。
- 客户端必须验证 JSON、类型、长度、控制字符和重复键；不合法响应不能部分应用。
- 响应不得包含脚本、Python/JavaScript、任意请求模板、secret、cookies、headers 或未声明的执行能力。未知字段被忽略但不能赋予能力。

## Client Timing and Selection

- 客户端只在 custom 音乐源配置页点击“获取音乐源”或候选弹窗中的“重新获取”时请求。进入页面、搜索、模式切换和保存 custom 配置不请求。
- 成功响应只填充候选弹窗；勾选确认后，将新条目加入统一目录并启用。右下角“＋”使用同样的配置结构和增删改逻辑。
- 已添加的 sourceId 或 name 在候选弹窗中标记为“已添加”，不可重复加入。再次获取不会覆盖已有元数据和开关，也不会移除服务器不再返回的本地条目。
- 所有目录条目均可编辑、移除或单独开关；重命名保留原启用状态，取消弹窗不写入目录。
- 网络失败、HTTP 非 2xx、签名失败、超时、坏 JSON、坏字段和本地保存失败保留已有目录与开关。404 表示“后端不支持该端点”，不是成功空数组。
- 发现请求必须绑定目标 adapterId/baseUrl/secretRef 快照；目标变化后的迟到响应不得落盘。
- 关闭候选弹窗或离开页面后，迟到响应不再应用。

## Error and Security Contract

- 兼容后端应使用稳定的 HTTP 状态和可解析错误 code；现有后端旧错误格式可由客户端映射，不能要求客户端展示 detail 全文。
- 客户端 UI、日志和异常对象不得包含 secret、signature、完整响应体或完整 URL query。
- 不得自动尝试另一个主机、另一个模式或其他源；不得把 source discovery 响应当作代码执行。
- HTTPS 是默认；允许 HTTP 只由用户显式开启，不能通过全局 cleartext/TLS 校验关闭绕过。

## Versioning

- 添加可选字段保持旧客户端可忽略；改变 sourceId/name 语义、响应 envelope 或签名规则需要新协议版本。
- adapterId 必须为已注册 `melodio-v1`；未知 adapterId 明确拒绝，不能猜测协议。

## Backend Acceptance

- 正确 custom secret 返回合法目录；错误 secret、过期 timestamp、重用 nonce 被拒绝。
- 远程目录只返回后端实际注册的 name；手动源元数据不会自动改变后端支持列表。
- search_stream 对客户端提交的启用 name 仍按原协议工作；源发现不承诺搜索/媒体成功。
- 目录下线、空数组、坏条目和旧客户端行为都有测试。

## Out of Scope

后端写源目录、后台定时发现、多后端档案、任意第三方 API 自动识别、客户端动态适配器和自动回退。
