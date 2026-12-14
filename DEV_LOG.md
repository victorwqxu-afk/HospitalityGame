# 《栖梧公馆：30天酒店求生》开发与上线日志 (DEV_LOG)

> 自主决策核心原则：**以「让酒店经营的核心循环更好玩、更直观」为第一原则。**  
> 本日志由全栈开发工程师兼游戏策划维护，按固定节奏持续迭代、强校验并最终发布 GitHub Pages 在线可玩版本。

---

## 基线审计（2026-12-14 17:02 UTC）

- **当前仓库状态**：仅存在 `Initial commit`（`README.md`、`LICENSE`），工作区包含完整可运行 MVP（蓝白轻奢界面、动画酒店主舞台、大白话规则文案、4 项酒店规模扩建：扩建客房/房间重装/开设西餐厅/开设分店）。
- **在线试玩适配情况**：`vite.config.ts` 已设置 `base: './'`，`src/platform/mockAdapter.ts` 已提供纯前端 `localStorage` 存档与 `MockAdModal` 广告模拟，无需任何后端即可运行。
- **待办重点路线**：
  - P0：夜审后新建客房渲染误标停售修复、损坏存档自愈、残余英文/黑话清零、防 `NaN` 守卫。
  - P1：每日员工排班策略（精简/标准/管家）、动态住客评价、扩建与保洁突发事件、8 项经营成就。
  - P2：新手 3 步速览弹窗、局内经营战报与里程碑抽屉、昼夜阶段天空变幻与点按查房气泡、收支对比彩条。
  - P3：极端边界与 1,500 局蒙特卡洛平衡验证、浏览器手机+桌面端双分辨率实机 QA。
  - 上线：`.github/workflows/deploy.yml` 自动化构建并部署 GitHub Pages，输出在线试玩链接。

---

## 第 1 轮（P0 · 17:04 UTC）：核心闭环稳定性、新房渲染修复与存档自愈
- **修改内容**：
  1. 修复夜审购买「加盖客房」后新增房间错误显示停售红条纹的 Bug：在 `HotelStage.tsx` 与 `stage.css` 中区分 `isNewlyBuilt` 状态，新增客房亮起浅蓝微脉冲动画并显示 `+N新房` 徽标。
  2. 在 `mockAdapter.ts` 新增并导出 `sanitizeSavedRun()`：拦截 `NaN`/非法 `day`/残缺 `schedule` 损坏存档；自动修复缺失 `currentEvent` 或 `lastAudit` 导致的阶段软锁，钳制决策边界。
  3. 在 `economy.ts` 为房间总数、口碑、回头客池、参考价、决策输入加入全面防 `NaN` 守卫，确保 `availableRooms = 0` 等极端情况仍正常结算。
  4. 清理最后 4 处残余术语/英文（`index.html` 元描述、`calendar.ts` 团单说明、`EventPhase.tsx` 天数徽标、`TitleScreen.tsx` 最佳战绩）。
- **验证结果**：`npm test` 7/7 通过（含 `sanitizeSavedRun` 与 0 可售房防 `NaN` 单测），`npm run build` 无错通过。
