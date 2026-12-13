# AGENTS.md

## 前端约定

- 多行文本输入节点（multiline DOM widget）的默认最小高度必须是「1 行」，禁止写死固定高度。
  - 实现方式：按 textarea 实际的 `font-size`、`line-height`、上下 `padding` 动态计算单行高度，再叠加 DOM widget 的上下 `margin`。
  - 参考实现：`js/MultilineTextNormalizer.js` 中的 `getOneLineHeight()`。

## 工具约定

- 非用户明确要求，不得启动浏览器做验证或调试；优先通过阅读源码、静态检查完成。
