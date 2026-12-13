# AGENTS.md

## 前端规范

### 多行文本输入（multiline DOM widget）

- 默认最小高度必须是「1 行」，禁止写死固定值。
- 按 textarea 实际的 `font-size`、`line-height`、上下 `padding` 计算单行高度，再叠加 DOM widget 的上下 `margin`；参考 `js/MultilineTextNormalizer.js` 的 `getOneLineHeight()`。

### 按钮 / 纯 UI 控件

- 一律用 `addDOMWidget` 承载，不要用 `addWidget("button")` 堆行。
- 必须同时设置 `getMinHeight` 和 `getMaxHeight`（两者相等），否则节点拉高时控件会被 `distributeSpace` 拉伸。
- 控件设置 `serialize: false`（同时 `widget.serialize = false`、`widget.options.serialize = false`），不得进入 prompt / widgets_values / 缓存签名。
- 按钮 `flex: 0 0 auto`，宽度由文本决定，禁止 `flex: 1`；按钮整体 `justify-content: center`。
- 按钮统一 `box-sizing: border-box` + `display: flex` 居中；固定高度要能容纳 `font-size` + 边框。
- 按钮外观参数集中在 `js/MultilineTextNormalizer.js` 顶部的 `UI` 对象（`actionRowHeight`、`actionMargin`、`buttonPaddingX`、`buttonFontSize` 等），不要在业务代码里散落魔法数；当前参考 `actionRowHeight = 22`、`actionMargin = 0`。
- 按钮行可以浮到输出槽行：宿主层 `getMinHeight` / `getMaxHeight` 设为 `actionMargin * 2`，按钮行绝对定位并用 `translateY` 对齐 `node.getOutputPos(0)`，右侧给输出标签留出空间（如 48px）；在 `onResize` / `onConfigure` 时重算偏移。
- 不要用左右大 padding 挤按钮；需要留白用 `gap` / `margin`。

### DOM widget 与节点缩放

- 原生 canvas 的右下角 resize 热区会被多行 textarea 的 DOM 浮层覆盖；即使底部没有按钮，也不能删除自定义缩放手柄。
- 多行文本节点必须保留一个透明的自定义 DOM 缩放手柄：
  - 约 16px，`cursor: nwse-resize`，`pointer-events: auto`；
  - 用 pointer capture + `canvas.ds.scale` 换算位移；
  - 用 `node.computeSize()` 限制最小宽高。
- 不需要视觉提示时，可以删除手柄的 `::after` 装饰，但必须保留手柄元素和拖动逻辑。
- 浮动按钮行的空白区域仍要穿透：`.dom-widget:has(.py-actions-row)` / `.py-actions-layer` 设 `pointer-events: none`，按钮和手柄单独设 `pointer-events: auto`；不支持 `:has` 时给挂载容器补 `py-actions-host` 类。
- 多行 textarea 的 `margin` 只有几像素，原生热区实际只露出一条很窄的边缘，不能依赖它。

### UI 状态持久化

- 纯 UI 状态（如预览文本）存 `node.properties`，不要塞进 widgets_values 或 prompt；参考 `js/TextPreview.js` 的 `lastPreviewText`。

## 工具约定

- 非用户明确要求，不得启动浏览器做验证或调试；优先通过阅读源码、静态检查完成。
