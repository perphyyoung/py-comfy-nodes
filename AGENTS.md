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
- 按钮统一 `box-sizing: border-box` + `display: flex` 居中；固定高度要能容纳 `font-size` + 边框，参考 `ACTION_ROW_HEIGHT = 18`、`ACTION_MARGIN = 1`（整行 20px）。
- 不要用左右大 padding 挤按钮；需要留白用 `gap` / `margin`。

### DOM widget 与节点缩放

- DOM widget 会盖住 canvas 右下角的 resize 热区，纯 UI 控件行必须让空白区域穿透：
  - `.dom-widget:has(.py-actions-row)` 与 `.py-actions-row` 设 `pointer-events: none`；
  - 按钮、缩放手柄单独设 `pointer-events: auto`；
  - 不支持 `:has` 时，给挂载容器补 `py-actions-host` 类并设 `pointer-events: none`。
- 需要更大拖拽区域时，在右下角放自定义 DOM 手柄（约 16px 宽，`cursor: nwse-resize`），用 pointer capture + `canvas.ds.scale` 换算位移，并用 `node.computeSize()` 限制最小宽高；不要依赖 canvas 自带的 15px 热区。

### UI 状态持久化

- 纯 UI 状态（如预览文本）存 `node.properties`，不要塞进 widgets_values 或 prompt；参考 `js/TextPreview.js` 的 `lastPreviewText`。

## 工具约定

- 非用户明确要求，不得启动浏览器做验证或调试；优先通过阅读源码、静态检查完成。
