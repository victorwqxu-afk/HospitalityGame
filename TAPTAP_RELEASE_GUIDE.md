# TapTap H5 小游戏发布与前置备案指南 · 《RevPAR Tycoon · 栖梧公馆》

本指南严格依据 **TapTap 小游戏官方文档（H5 引擎 & IAA 变现通道）** 整理，明确区分项目工程内已自动就绪的能力与需使用你的 TapTap 开发者账号完成的后台操作。

---

## 一、工程侧已就绪的 H5 合规能力

1. **单入口多端自适应（Android / iOS / PC）**
   - 根目录 [`index.html`](index.html) 已通过 [`src/App.tsx`](src/App.tsx) 自动识别屏幕尺寸与横竖屏切换桌面双栏 / 手机竖屏布局，并保留完整 `base: './'` 相对路径构建。
   - 在 TapTap 宿主环境内（`typeof tap !== 'undefined'`）会自动隐藏 Web 版切换链接，并依据 `tap.getMenuButtonBoundingClientRect()`（或默认安全高度）动态避让右上角宿主胶囊按钮。
2. **官方 SDK 接入边界（[`src/platform/taptapAdapter.ts`](src/platform/taptapAdapter.ts)）**
   - **登录态（审核必检 §5.2.4）**：开局静默执行 `tap.checkSession` → 失效时触发 `tap.login`（`res.code` 预留服务端 `code2Session`，前端零密钥）。
   - **激励视频广告（唯一开放的 H5 变现能力）**：调用 `tap.createRewardedVideoAd({ orientation })`，**不传 `adUnitId`**，按视口自动切换 `'portrait' | 'landscape'`，严格校验 `res.isEnded === true` 发奖，兼容 iOS 字符串与 Android/PC 数字 `errCode/errno`（含 `1004` 无填充、`2004/2005` 频控）。
   - **排行榜**：`submitScores` / `openLeaderboard` 已使用官方 `callback: { onSuccess, onFailure }` 签名，通过公开环境变量 `VITE_TAPTAP_LEADERBOARD_ID` 配置。
   - **评价引导**：Day 30 首次通关高光时刻按单会话 1 次调用 `tap.requestReview`（非强制、不诱导好评），兼容 iOS `code + detail` 与 Android/PC `errno`。
   - **无 IAP 入口**：H5 暂未开放虚拟支付，游戏内未包含任何内购按钮。

---

## 二、一键生成 TapTap H5 提审包

```bash
# 1. （若已在后台创建排行榜）配置公开排行榜 ID
cp .env.example .env.local
# 在 .env.local 中填写 VITE_TAPTAP_LEADERBOARD_ID=你的排行榜ID

# 2. 构建并打包纯净 H5 压缩包（仅含根 index.html 与相对路径 assets/）
npm run pack:taptap
# 产物位置：release/revpar-tycoon-taptap-h5-v0.1.0.zip（约 200 KB）
```

---

## 三、开发者后台操作六步清单（需开发者本人登录操作）

### 1. 环境准备与登录 CLI
```bash
npm install -g @taptap/cli
taptap-cli auth login
```

### 2. 创建 H5 小游戏草稿并开通服务
- 登录 **TapTap 开发者中心** → 创建 **小游戏（H5）** 草稿，记下分配的 `<appId>`。
- 进入 **商店 → 小游戏广告** 开通激励视频权限并完善财务结算信息（0% 平台分成，满 ¥100 每月 28 日结算；H5 无需创建广告位 ID）。
- 可选：进入 **游戏服务 → 游戏排行** 创建总榜（如 `revpar_30d_score`），把该 ID 写入 `.env.local` 的 `VITE_TAPTAP_LEADERBOARD_ID` 后重新运行 `npm run pack:taptap`。

### 3. 上传 H5 压缩包并查验自测入口
```bash
# 先用 --dry-run 预检上传参数
taptap-cli package upload --app-id <appId> --file release/revpar-tycoon-taptap-h5-v0.1.0.zip --version 0.1.0 --dry-run

# 确认无误后正式上传开发版
taptap-cli package upload --app-id <appId> --file release/revpar-tycoon-taptap-h5-v0.1.0.zip --version 0.1.0

# 查看解析状态与真机扫码 / PC 开发版自测入口
taptap-cli package status --app-id <appId>
```

### 4. 真机 + PC 端自测验收（至少跑通 3 局）
- 使用 TapTap 手机端扫码 + PC 客户端开发入口运行 **3 局完整流程**（含：新手 30 天通关、激励视频触发与中途退出、破产复活、Q2 无尽通胀模式换季与节点大考、竖屏与横屏切换无白屏无卡死、胶囊无遮挡）。

### 5. 提交小游戏前置备案（中国大陆上线必过，总周期约 20 个工作日）
- 入口：**开发者中心 → 商店 → 小游戏管理 → 小游戏资质**
- 准备材料：企业/个人实名认证、已上传的当前 H5 包体、计算机软件著作权信息、游戏说明文档（可直接使用下方《游戏简介模版》）、主体负责人身份核验。
- 注意：**提交后务必留意工信部政务平台核验短信，并在 24 小时内完成短信核验**。

### 6. 完善商店物料、开启测试计划并提审发布
- 补全游戏图标、宣传图、实机截图与简介（严禁使用夸张/虚假收益诱导或绝对化用语，遵守运营规范 §3.6 / §3.7）。
- 开启小规模玩家测试计划（验证激励视频填充与留存），最后确认无误后提交审核与发布。

---

## 四、商店简介 & 前置备案游戏说明模版（可直接复用）

> **游戏名称**：RevPAR Tycoon · 栖梧公馆（城市精品酒店求生）  
> **核心玩法**：这是一款以城市精品酒店经营为核心的轻量化模拟策略 H5 小游戏。玩家接手一家 30 间房起步的城市酒店，需要在 30 天周期内关注天气与客流波动，动态调整每日房间价格与渠道配额（平台渠道、自有会员、企业团单），妥善应对旺季超售、差评维权、设施折旧等经营突发事件，并通过房间扩建、品质翻新、西餐厅开设与会员经营稳健提升口碑与单房收益。通关 30 天后可进入“无尽通胀模式”，挑战季度宏观经济风向、年度经营策略卡构筑与行业节点大考。  
> **变现说明**：纯免费游玩 + 合规激励视频广告（用于紧急经营救援、市场行情雷达与资金纾困），不包含任何付费内购或现金返现诱导内容。

---

## 五、官方参考文档链接

- 协作入口与规范：<https://developer.taptap.cn/docs/skill.md> ｜ <https://developer.taptap.cn/agents.md>
- H5 引擎适配：<https://developer.taptap.cn/minigameapidoc/dev/engine/h5-adaptation/>
- 跨端能力支持矩阵：<https://developer.taptap.cn/minigameapidoc/dev/engine/capability-matrix/>
- 登录态管理：<https://developer.taptap.cn/minigameapidoc/dev/tutorial/open-capabilities/login-management/>
- 广告变现（激励视频）与 IAA 变现：<https://developer.taptap.cn/minigameapidoc/dev/tutorial/open-capabilities/ad/ad/> ｜ <https://developer.taptap.cn/minigameapidoc/quick-start/monetization/IAA-game/>
- 排行榜与评价引导：<https://developer.taptap.cn/minigameapidoc/dev/tutorial/open-capabilities/leaderboard-tutorial/> ｜ <https://developer.taptap.cn/minigameapidoc/dev/tutorial/open-capabilities/review-guide/>
- CLI 包体上传与生态调试：<https://developer.taptap.cn/minigameapidoc/dev/engine/cli-guide/package-upload/> ｜ <https://developer.taptap.cn/minigameapidoc/dev/engine/cli-guide/game-service-cli/>
- 小游戏前置备案与审核规范：<https://developer.taptap.cn/minigameapidoc/quick-start/guide/pre-filing/> ｜ <https://developer.taptap.cn/minigameapidoc/tap-operation/operation-standards/review-standards/>
