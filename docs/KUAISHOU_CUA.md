# 快手招聘 · 动图同款 Computer Use 实操记录

![快手招聘社招详情页实测截图](kuaishou-live.png)

> 本页截图由本机 `cua_run_code` 在 Windows Chrome 中实际操作后取得（2026-12-15）。页面是公开职位详情。

## 动图里是什么

用户给的动图显示：Chrome 打开 **快手招聘**（zhaopin.kuaishou.cn）的「社会招聘」职位详情页，右下角是 DeepSeek Harness 会话窗口。页面主内容是一份运营岗 JD：

- **标题**：内容运营（健身）-【主站】
- **职位类别**：运营类　**职位性质**：全职　**工作年限**：1-3年　**工作地点**：北京　**更新时间**：2026.09.28
- **职位描述** + **任职要求** 两段正文
- 页面底部：复选框「我已阅读并同意隐私政策」 + 按钮「投递简历」；右上角「注册/登录」

动图要表达的能力：JobPilot 不只是给建议，而是真的用 Harness 的 **computer use（`cua_run_code`）** 打开/滚动真实浏览器、读懂当前 JD、填入自己的求职分析流程，并且在用户确认后操作投递控件。

## 本机实测步骤（已成功读到同一页面）

1. `cua.getCapabilities()` → `platform: windows`, `sessionLocked:false`, `permissions.accessibility:true, screenRecording:true`, `systemInput:true`, `keyboard:['window']`。
2. `cua.listApps()` → 找到运行中的 `Chrome`；`cua.getApp('Chrome')` → `getWindows()` → 窗口 `393634`（2560×1528）。
3. 在 Chrome 窗口上 `pressKey('t',['ctrl'])` 开新标签 → `pressKey('l',['ctrl'])` → `typeText(url)` → `pressKey('Enter')` → 等 4 秒。
4. 实际打开的 URL：
   `https://zhaopin.kuaishou.cn/recruit/official/#/official/social/job-info/32081`
   窗口标题变为「社会招聘-职位详情 - Google Chrome」，截图（见上）显示与动图同一个岗位页面。
5. **关键发现**：此机 Chrome 的 `win.getAccessibilityTree()` 只有 ~4.8KB 浏览器 chrome（TabItem 等），**不包含网页正文**。所以读 JD 要用 `win.getScreenshot()` 的视觉内容，或者 `pressKey('a',['ctrl'])` → `pressKey('c',['ctrl'])` → 用 `pwsh` 的 `Get-Clipboard -Raw` 读整页文本。
6. 把截图/剪贴板文字交给 `jobpilot_site action=parse text=... url=...` → 得到可直接 `jobpilot_match action=ingest` 的 job：
   `{source:'kuaishou', title:'内容运营（健身）-【主站】', company:'快手', city:'北京', jobType:'全职', experienceText:'1-3年', education:'本科', tags:['运营类','全职'], description:'…', postedAt:'2026.09.28'}`。
7. 测试结束按 tab 的 Close 按钮关掉临时页，恢复原 Chrome 标签。**没有勾选隐私政策，也没有点「投递简历」**——这是用户本人确认后才能做的外部动作。

## 插件为此新增的东西

| 位置 | 内容 |
| --- | --- |
| `lib/sites.js` → `SITE_PROFILES.kuaishou` | 实测的 host、入口、URL 形态、详情字段标签、底部控件、登录提示、注意事项 |
| `lib/sites.js` → `parseKuaishouDetail(text,url)` | 将页面可见文字解析为 jobpilot job；缺字段放 `missing`，不编造薪资 |
| `lib/sites.js` → `kuaishouCuaRecipe(url)` | 可运行的 `cua_run_code` 模板（capabilities→listApps→getApp/getWindows→新标签→地址栏→getScreenshot→确认） |
| `index.js` → `jobpilot_site` | 第 6 个工具：`list` / `get` / `match` / `recipe` / `parse` |
| `lib/handbook.js` → `kuaishou` 章节 | `jobpilot_guide section=kuaishou`；`jobpilot` 技能默认全文也含这章 |
| `docs/kuaishou-live.png` | 本机实测截图 |

## 投递边界（必须保留）

- 页面底部「我已阅读并同意隐私政策」是法律同意动作：只能在用户**明确确认**后由用户本人同意并点击；必须先 `jobpilot_track action=request_approval`，把岗位 + 简历 + 复选框含义展示给用户，再 `confirm_approval(userQuote)`，操作后 `record_sent(evidence)`。
- 页面右上角显示「注册/登录」时是未登录态：停止，请用户在这个 Chrome 里自己登录（短信/扫码/验证码由用户完成），完成后再说继续；不要绕过。
- 该页面没有写薪资，`salaryText` 必须为空，不允许编造。
- 不批量刷投递；不调用未公开接口/爬虫；只操作当前可见页面。
