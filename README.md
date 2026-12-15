# RevPAR Tycoon · 栖梧公馆 (HospitalityGame)

👉 **[桌面分栏版在线试玩（Desktop Edition）](https://victorwqxu-afk.github.io/HospitalityGame/)**  
📱 **[手机竖屏版在线试玩（Mobile Portrait Edition）](https://victorwqxu-afk.github.io/HospitalityGame/mobile.html)**  
> 两个版本共享同一套底层引擎、双 Store 状态（`useMetaStore` 持久化与 `useGameStore` 单局）及 `localStorage` 存档；页面右上角与开局向导支持一键 **💻 桌面版 ↔ 📱 手机竖屏版** 与 **中文 / EN 双语切换**。

整体视觉采用**蓝白轻奢现代配色**，支持 **TapTap H5 小游戏（IAA 激励视频变现）** 原生接入及纯前端 `MockAdModal` 模拟。

---

## 核心玩法与系统特性

- **4 套差异化精品酒店剧本 (`src/data/scenarios.ts`)**：
  - **老城翻新店 (`old_town`)**：30 间房标准基准线，先活过 D10/D20 账单再养私域会员反杀平台；
  - **CBD 商务旗舰店 (`cbd_flagship`)**：45 间高租高配商旅标杆，含企业挂账应收账款（Accounts Receivable）与峰电波动；
  - **海滨度假村 (`coastal_resort`)**：36 间海景房，周末翻倍暴利 vs. 高海风折旧与台风封停翼楼省电抉择；
  - **网红设计师民宿 (`viral_boutique`)**：20 间高溢价爆款房，口碑敏感度 `1.8x`，差评冲击极强。
- **4 种开局店长人设 (`src/data/personas.ts`)**：
  - **前四大审计师 (`auditor`)**：日固定成本 `-10%` + D10/D20 账单可免息延期 3 天，但初始口碑 `-0.2`；
  - **前 OTA 资深 BD (`ota_bd`)**：初始平台佣金 `-5%`（最低 `10%`）+ 1 次全网比价限流免死金牌，但会员转化 `0.5x`；
  - **初代网红博主 (`influencer`)**：开局自带 `+50` 会员、概率好事 `+20%`、回复好评 `+25%`，但设施每日损耗 `+30%`；
  - **硬核地产老炮 (`tycoon`)**：开局资金 `+¥30,000`，前 30 天强制禁用 OTA 平台，仅靠会员、散客与协议团求生。
- **Day 30 后无尽通胀模式 (`Endless Inflation Mode`)**：
  - 通关第 30 天即可点击「继续掌舵」无缝进入 Day 31；每 30 天进入新季度（`Q2`, `Q3`...），房东固定成本每季涨 `+18%`、刚性账单涨 `+15%`、街区竞品压低基础自然需求 `-0.04`，记录各剧本最高存活天数与最高净资产。
- **半透明事件弹窗 + 动态经营舞台**：
  - 事件抉择界面仅展示 `riskHint` 风险方向提示（不提前剧透加减数字），选完当场切换为「事件结果反馈页」显示实际财务/口碑徽章；
  - 决策台仅呈现**预计入住率**；夜审支持与住客评价互动回复、安排工程维护与规模扩建。
- **双端独立适配 (`index.html` + `mobile.html`)**：
  - `index.html`：面向桌面端的 `1280×720` 三步横向卡片流与双栏无外层滚动工作台；
  - `mobile.html`：面向移动端的单手竖屏版（全屏安全区适配、增大滑块/步进触控热区、底部拇指区吸底主按钮）。

---

## 本地开发与校验命令

```bash
# 安装依赖
npm install

# 启动本地开发服务器（桌面版 / 、竖屏版 /mobile.html）
npm run dev

# 类型检查
npx tsc --noEmit

# 运行引擎与双 Store 单元测试 (Vitest)
npm test

# 运行 4 剧本 × 4 人设全矩阵逻辑验证（Days 1–45）
npm run sim

# 构建双入口生产包 (输出到 dist/index.html 与 dist/mobile.html，base: './')
npm run build
```

---

## TapTap H5 小游戏打包与上线步骤

1. 执行 `npm run build` 生成 `dist/` 静态资源目录（已配置 `base: './'`，兼容多入口子路径托管）。
2. 移动端横竖屏推荐优先提交 `dist/mobile.html`（或将默认页指向竖屏布局），已通过 [taptapAdapter.ts](src/platform/taptapAdapter.ts) 封装 `window.tap.createRewardedVideoAd({ orientation: 'portrait' })` 与排行榜接口。
3. 上传至 TapTap 开发者中心小游戏控制台，先在真机扫测试码自测再提交审核。