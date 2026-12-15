# JobPilot 插件 UI/UX 专家评审

- 评审人：ux-reviewer（独立 UI/UX 评审；未修改任何产品文件）
- 日期：2026-12-15
- 对象：`dsh-jobpilot@1.0.0` 的 `client.js`（内联 CSS + 内联 DICT）、`locale/zh.json`、`locale/en.json`、`docs/preview.svg`
- 运行证据（均用 `read_image` 查看；截图左上角的 CUA 操作小窗按要求忽略，不评）：
  - S1 初始 pill：`C:\Users\Deng\.dsh\attachments\v1\objects\54\542ef4d10a51c2dec672bbfdfd38e92d421ac3aa7472305a6b68b84853311e6b`
  - S2 展开 panel：`C:\Users\Deng\.dsh\attachments\v1\objects\55\55b8d1311937c6da553f45e20959b4d7c65c96179359d74413257de7bf685824`
  - S3 点击「梳理求职需求」后：`C:\Users\Deng\.dsh\attachments\v1\objects\b5\b5cab53a2f6c1c13ddafb95a5780b29959fe79236d7b698d22c3b13bccef5fde`
- 辅助依据：宿主槽位源码（`_dsh_ref/dsh/node_modules/@deepseek-ai/dsh-client-ui-conversation`、`dsh-client-ui-chat`）的 `InputBar.tsx` / `InputBar.module.css` / `StatsPills.module.css` / `ConversationContent.tsx` / `ConversationMainPanel.tsx` / `contract/input.ts`。
- 局限：仅有暗色截图；未做屏幕阅读器与纯键盘实测（a11y 结论来自静态读码 + DOM 语义）；未核浅色主题对比度。

## 结论

三张暗色截图显示插件能工作：小药丸 → 三张入口卡 → 把提示词填进 composer，思路和「只填草稿、不自动发送」的信任设计是对的，颜色也基本用对了宿主 token。**当前最大的 UX 风险是入口与布局：新会话首屏根本没有入口；已有对话里打开面板又会把宿主统计挤到截断。** 其次是点入口会无提示覆盖已有草稿。共 8 条：高 3 / 中 4 / 低 1。

## 问题（按严重度排序，共 8 条）

### UX-01 · 高 · 「新会话」空态完全没有 JobPilot 入口，第一屏不可发现

**证据**：`client.js:138-140` 只注册了 `conversation.composer.dock`。宿主 `InputBar.tsx:602-605` 只在 `variant === 'composer' && input !== undefined && sessionId !== undefined` 时 `renderSlot('conversation.composer.dock', {})`；空白首屏由 `ConversationMainPanel.tsx:33-35` 判为 `hero`，`ConversationContent.tsx:172-188` 传 `variant: 'hero'`，因此不渲染该 slot。三张截图都是已有历史的对话，覆盖不到这个盲区。

**影响**：第一次打开 Harness、点「新会话」的用户看到的正是 hero 首屏——唯一可见入口不在；只能靠先知道「用 JobPilot 求职助手帮我找工作」这句暗号，或去读插件详情。这正是可发现性的主断点。`README.zh.md:18` 只写「输入框下方」，没说明仅活跃会话可见。

**建议（exact old → new）**：把同一组件也注册到 hero 能渲染的列表槽 `conversation.hero.options`（`ConversationContent.tsx:158` 在 `sessionId` 存在时渲染）或 `conversation.input.left`（`InputBar.tsx:538-540`，hero/composer 都渲染），并更新 README。

```js
// old（client.js:138-140）
ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
  name: 'conversation.composer.dock', id: 'jobpilot-launcher', order: 20, locale: NS,
}, JobPilotLauncher))

// new（再加一条；hero.options 只在有 sessionId 的空白会话出现）
ctx.slots.inject('conversation.hero.options', () => ctx.slots.register({
  name: 'conversation.hero.options', id: 'jobpilot-launcher-hero', order: 20, locale: NS,
}, JobPilotLauncher))
```

验收：点「新会话」进入空白首屏即可看见并打开 JobPilot。

---

### UX-02 · 高 · 面板是 dock 的文档流子项：一打开就截断宿主统计并撑起整行

**证据（S2 对比 S1）**：S1 的完整读数 `1轮 131步 · 188 tok/s`、`27.4M tok · 缓存命中 97%`，在 S2 变成 `1轮 136步 · 188 to…`、`29.2M tok · 缓存命中 9…`（右侧 `37%` 尚在）。根因：`client.js:114-128` 的 `.dsh-jobpilot-root` 和 `.dsh-jobpilot-panel` 是普通流内节点——540px × 约 250px 的 `inline-flex` 根成了 `conversation.composer.dock`（`display:flex; align-items:center; justify-content:center; gap:12px`，`InputBar.module.css:13-20`）的 flex 子项，挤压左右宿主读数；底栏整行也被撑高约 250px，对话布局随开合跳变。宿主 README 特别要求：向 `conversation.composer.*` 贡献的 fixed 浮层必须 portal 到 `document.body`（`dsh-client-ui-conversation/README.md:129`）。

**另**：关闭态 pill 的 CSS 高度 = 2px 上下 padding + 20px line-height + 2×1px border = **26px**，而宿主只为这行统计预留 `min-height: calc(22px + …)`（`InputBar.module.css:27-29`）——挂上插件后底栏固有高度会被撑大 4px。

**建议（exact old → new）**：让面板绝对定位、脱离 dock 流（root 加 `position:relative`；panel 加 `position:absolute; left:50%; bottom:calc(100% + 6px); transform:translateX(-50%); z-index:30; box-shadow:var(--dsw-elevation-soft)`），或 `createPortal(panel, document.body)` 后按 trigger 的 rect 锚定；不要直接留 `position:fixed`（宿主 composer 是 fixed 包含块）。pill 的 padding/border 改为宿主尺寸（见 UX-07 的同一替换）。

```css
/* old — client.js:51（完整一行） */
'.dsh-jobpilot-root{display:inline-flex;flex-direction:column;align-items:center;gap:6px;max-width:100%;min-width:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}',
/* new */
'.dsh-jobpilot-root{position:relative;display:inline-flex;flex-direction:column;align-items:center;gap:6px;max-width:100%;min-width:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}',

/* old — client.js:56（完整一行） */
'.dsh-jobpilot-panel{box-sizing:border-box;width:min(540px,calc(100vw - 48px));padding:14px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);text-align:left;color:var(--dsw-alias-label-primary)}',
/* new — 在原行 } 前追加这几条属性，其余不变 */
'.dsh-jobpilot-panel{box-sizing:border-box;width:min(540px,calc(100vw - 48px));padding:14px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);text-align:left;color:var(--dsw-alias-label-primary);position:absolute;left:50%;bottom:calc(100% + 6px);transform:translateX(-50%);z-index:30;box-shadow:var(--dsw-elevation-soft)}',
```

验收：S2 状态下底栏两段统计仍完整显示、行高与 S1 一致；面板仍完整可见。

---

### UX-03 · 高 · 点快捷入口会无提示覆盖已经输入的草稿，且不可撤销

**证据**：`client.js:101-105` 的 `fill()` 无条件 `actions.setDraft(t('action.' + key + '.prompt'))`。宿主契约写明 `setDraft`：*Replace the whole draft with plain text, removing inline reference chips*（`contract/input.ts:294-295`）；editor 的 `setDraft` 注释写明 replacement 会 merge 进 history、**不是独立 undo step**（`editor/runtime.ts:228-243`）。用户在 composer 里已经打了一半的字、甚至已经插了引用 chip，点一下药丸就无声消失，Ctrl+Z 也回不来。

**建议（exact old → new）**：非空草稿时追加而不是替换；空草稿才 setDraft。组件可拿到标准 props 的 `useInput`：

```js
// 在 JobPilotLauncher 顶部
const draft = props.useInput ? props.useInput((s) => s.draft) : ''

// old（client.js:101-105）
const fill = (key) => {
  actions.setDraft(t('action.' + key + '.prompt'))
  setOpen(false)
  setNotice(t('notice'))
}

// new
const fill = (key) => {
  const text = t('action.' + key + '.prompt')
  if (draft.trim() === '') actions.setDraft(text)
  else actions.insertText('\n\n' + text, actions.captureInsertion())
  setOpen(false)
  setNotice(t('notice'))
}
```

（若坚持替换，至少弹确认并告知不可撤销。）验收：先输入「我做了 5 年前端」再点「填写职业档案」，原文仍在。

---

### UX-04 · 中 · 入口看起来像一条宿主统计读数，且已写好的 tagline 从未被渲染

**证据（S1）**：pill 与 `1轮 131步 · 188 tok/s` / `27.4M tok · 缓存命中 97%` / `36%` 同一行、同一 13px、同一 `label-secondary`，夹在缓存命中与进度环之间；没有任何说明或 tooltip。`DICT` 里已有 `tagline: '把模糊的求职想法，变成可执行的投递计划'`（`client.js:14`），CSS 也有 `.dsh-jobpilot-tagline`（`client.js:55`），但 JSX（`client.js:114-129`）从未使用——是死文案。宿主统计 pill 是 borderless + transparent + `label-tertiary`（`StatsPills.module.css:13-28`），本插件是 1px 边框+填充底，显得是异类按钮却仍读作数字。

**建议（exact old → new）**：① 把已有 tagline 变成 trigger 的描述：加 `title: t('tagline')` + `aria-describedby` 的隐藏 span；② 若要「可发现」，移到 `conversation.input.left` 与「自动审查」同列用作动作，而不是统计 dock；若留在 dock，就照宿主 pill 的 1px 8px / 无边框 / `--dsw-radius-sm` 规格（`StatsPills.module.css:19-28`）。例：

```js
// old（client.js:116-120 的属性）
{ type: 'button', className: 'dsh-jobpilot-trigger',
  'aria-expanded': open, 'aria-controls': 'dsh-jobpilot-panel',
  onClick: () => setOpen(v => !v) }
// new
{ type: 'button', className: 'dsh-jobpilot-trigger', title: t('tagline'),
  'aria-describedby': 'dsh-jobpilot-tagline',
  'aria-expanded': open, 'aria-controls': 'dsh-jobpilot-panel',
  onClick: () => setOpen(v => !v) }
// 加上：h('span', { id: 'dsh-jobpilot-tagline', hidden: true }, t('tagline'))
```

---

### UX-05 · 中 · 键盘/读屏链路断：焦点不进入、不归还，dialog 语义与 aria-controls 对不上

**证据（静态）**：`client.js:78-130` 全组件没有任何 ref/focus 调用。① 打开面板后焦点仍在 trigger，读屏不一定会进入新内容；② 用户在面板里按 Esc 或点某张卡后，被聚焦的 `<button>` 被卸载，`document.activeElement` 掉到 `document.body`（Tab 要重新走一遍）；③ trigger 有 `aria-expanded`、`aria-controls: 'dsh-jobpilot-panel'`（118）但 panel 只在 `open` 时挂载（121）——关闭态 `aria-controls` 指向不存在的 id；也没有 `aria-haspopup`；④ `role="dialog"`（121）却既不把焦点移进去、也不处理关闭后焦点归还；`id` 还是硬编码，多处挂载会撞 id。

**建议（exact old → new）**：

```js
const panelId = React.useId()
const triggerRef = React.useRef(null)
const firstActionRef = React.useRef(null)

// old（client.js:116-120）
h('button', { type: 'button', className: 'dsh-jobpilot-trigger',
  'aria-expanded': open, 'aria-controls': 'dsh-jobpilot-panel',
  onClick: () => setOpen((v) => !v) }, ...)
// new
h('button', { type: 'button', ref: triggerRef, className: 'dsh-jobpilot-trigger',
  'aria-haspopup': 'dialog', 'aria-expanded': open,
  'aria-controls': open ? panelId : undefined,
  onClick: () => setOpen((v) => !v) }, ...)
// panel: id: panelId；open 的 effect 里 firstActionRef.current?.focus()
// Escape / 关闭按钮: setOpen(false) 后 triggerRef.current?.focus()
```
填充成功后若要回 composer，用宿主 `SessionInput.focus()`（`contract/input.ts:231-235`）；公开的 `inputActions` 目前没有 focus。验收：Open → Tab 三张卡 → Enter 填完 → 焦点在输入框；Esc → 焦点回 trigger。

---

### UX-06 · 中 · 成功提示一旦出现就永久残留、文案不指明动作，role=status 的挂载方式也不可靠

**证据（S3）**：`已填入输入框，可补充后发送。` 是 11px 的 `label-secondary`，挂在 pill 下方；`client.js:82` 的 `notice` state 只有 `setNotice(t('notice'))`（104）会写，**从不清**（只有组件卸载才消失）——用户发出消息、清空草稿或再次打开面板后这句「已填入」还在；文案也不知道填的是哪张卡。`client.js:129` 的 `role="status"` span 在 notice 为空时根本不渲染——新增一个 live region 节点，部分读屏不会播报（应先有常驻 live region，再改其文本）。

**建议（exact old → new）**：

```js
// 新增 effect
React.useEffect(() => {
  if (!notice) return undefined
  const id = setTimeout(() => setNotice(''), 4000)
  return () => clearTimeout(id)
}, [notice])

// old（client.js:129）
notice ? h('span', { className: 'dsh-jobpilot-notice', role: 'status' }, notice) : null
// new：常驻 live region
h('span', { className: 'dsh-jobpilot-notice', role: 'status', 'aria-live': 'polite' }, notice)
```
并在 DICT 的 zh/en 各加一条带动作名的文案：`notice.plan: '已把「梳理求职需求」模板填入输入框，可补充后发送。'`（`notice.profile` / `notice.status` 同理）。验收：4 秒后或再次打开面板后提示消失；S3 的提示能指明动作。

---

### UX-07 · 中 · 字号/行高/圆角大量硬编码，没接宿主字号偏好 token，多行中文只有 11px

**证据**：`client.js:51-68` 全用 px：root 13、标题 15、intro 12、**描述 11、脚注 11、notice 11**；radius 6/8/12/999；边框 1px。宿主对应统计行用 `font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px)` 和 `line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px))`（`StatsPills.module.css:9-10`），其 `pill` 是 1px 8px / borderless / `var(--dsw-radius-sm)`（19-28）；宿主大量边界是 0.5px hairline。用户在设置里调「字号」时插件文案不缩放（低视力/高 DPI 用户受影响），S2 的 11px 中文描述偏小。使用的 `--dsw-alias-*` 颜色 token 都真实存在（已对 `app.asar` 核过，7/7），`--dsh-content-font-size-secondary`、`--dsw-radius-panel` 等也存在。

**建议（exact old → new）**：

```css
/* old — 在 client.js:51 的字符串里定位这段并替换 */
font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)
/* new */
font-size:calc(var(--dsh-content-font-size-secondary,13px) - 1px);line-height:calc(20px + var(--dsh-content-font-delta-secondary,0px));color:var(--dsw-alias-label-secondary)
/* old — client.js:66 的 .dsh-jobpilot-action-desc 内 */
.dsh-jobpilot-action-desc{display:block;margin-top:2px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}
/* new */
.dsh-jobpilot-action-desc{display:block;margin-top:2px;font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary)}
/* 6px → var(--dsw-radius-sm)；8px → var(--dsw-radius-md)；12px → var(--dsw-radius-panel)；1px border → .5px */
```

---

### UX-08 · 低 · 可见文案夹实现术语；`docs/preview.svg` 画的是客户端并不存在的界面，预期不一致

**证据**：`client.js:16` 的 `intro` 里 `computer use` 是 Harness 内部功能名，面向普通求职者不可懂；`action.profile.desc`（21）的「期望」漏了「城市/薪资」。`docs/preview.svg:38-91` 画的是带分数环、岗位卡（带证据勾/警告）、底部确认条的完整仪表盘，而 `client.js` 只实现了一个药丸 + 3 张卡的小面板；把它当插件详情「示意图」（`locale/zh.json:4`）会让用户以为装了就有打分列表/确认台，点击后落空。

**建议（exact old → new）**：

- `client.js:16`: `intro: '先整理需求，再用 computer use 在浏览器里找工作。发送消息或投递前，会先得到你的确认。'` → `intro: '先整理求职需求，再用电脑操作浏览器帮你找工作。发送消息或投递前，会先得到你的确认。'`
- `client.js:21`: `'记录职业描述、技能、经验、期望与红线'` → `'记录职业描述、技能、经验、期望城市、薪资与红线'`
- preview：改成真实的 pill → 三卡 panel → 填入输入框 三步稿，或至少在图注写明「概念示意，实际入口为输入框下方小药丸」。

---

## 亮点（建议保留）

1. **「先确认再发送」的信任叙事从头到尾一致**：intro 的「发送消息或投递前，会先得到你的确认」、footer 的「只操作你看得见的页面；不绕过登录、验证码或平台风控」、以及快捷入口**只填草稿、不自动 submit**（`client.js:101-105` 只 `setDraft`，没有任何 `submit` 调用；`contract/input.ts` 的 `InputActions.submit` 没被用）。对求职这种高敏感操作，这是最有价值的 UX。
2. **三张入口卡就是完整的求职 JTBD 入口**：`梳理求职需求`（还模糊）→ `填写职业档案`（有简历）→ `查看求职进度`（回来看），每张都有 action 指向 + 一句收益描述，全是真 `<button type="button">`，没有装饰性链接，信息架构好。
3. **双语文案完整**：DICT zh/en 各 16 个 key，逐一相等、无空值（已脚本比对）；`locale/{zh,en}.json` 的标题、描述、用法、限制、免责声明齐全，`locale` 注册也正确（截图为中文，显示正常）。
4. **暗色主题 token 用得住**：可见颜色只用了 `--dsw-alias-label-primary/secondary`、`--dsw-alias-border-l1/l2`、`--dsw-alias-bg-layer-1`、`--dsw-alias-bg-base`、`--dsw-alias-brand-primary`（均存在，无自造 hex）；图标 `aria-hidden` + `currentColor`；面板 (35,35,36)/卡片 (21,21,23) 的层次清楚，文字对比足够。未发现自造硬编码颜色。
5. **a11y 起步不差**：`aria-expanded`、关闭按钮 `aria-label`、`role="dialog"`、`role="status"`、`aria-controls` 都有意识放了；Escape 和 pointerdown 外部关闭且 effect 有 cleanup（`client.js:85-97` 解绑 listener）；action 卡有 `:focus-visible` 边框；`@media (max-width:640px)` 会 1 列堆叠并隐藏 tagline。
6. **轻量零依赖、低侵入**：整屏只有一个 26px 高的药丸，不抢 composer 输入区；不自动弹窗、不装拦截器。就「宿主 composer 的原生感」而言比独立侧栏/浮层更轻。

## 已确认无问题（附）

- `client.js` 的 7 个 `--dsw-alias-*` token 及 `--dsh-content-font-size-secondary`、`--dsw-radius-*` 在 `app.asar` 中全都存在，不是拼错的变量名（对上）。
- DICT zh/en key 16/16 完全对称、无空串；可见文案全部走 `t()`，无硬编码中文散落 JSX。
- `React.useEffect` 的 keydown / pointerdown 有 cleanup；`fill()` 后会 `setOpen(false)`；空 `actions.setDraft` 时 `return null` 不会崩。
- 截图 S3：草稿确实写进 composer，光标到文本末尾（`runtime.ts:230-231`），`notice` 可见；`aria-controls`/`aria-expanded` 状态切换正常（除上面 UX-05 的细节）。
