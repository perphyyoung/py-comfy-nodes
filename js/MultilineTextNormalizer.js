import { app } from "../../scripts/app.js";
import { canonicalText } from "./canonicalText.js";

const MIN_TEXT_HEIGHT = 120; // 文本域默认高度
const WIDGET_MARGIN = 3; // 与其它节点一致的紧凑边距

// 就地规范化 widget 内容：不新增节点、不改输出链路
function normalizeInPlace(node, widget) {
    const textarea = widget.element;
    const before = typeof widget.value === "string" ? widget.value : "";
    const after = canonicalText(before);
    if (after === before) return;

    let scrollTop = 0;
    let selStart = null;
    let selEnd = null;
    if (textarea instanceof HTMLTextAreaElement) {
        scrollTop = textarea.scrollTop;
        selStart = textarea.selectionStart;
        selEnd = textarea.selectionEnd;
    }

    widget.value = after;

    // widget.value 的 setter 已同步 DOM；这里兜底并恢复滚动 / 光标位置
    if (textarea instanceof HTMLTextAreaElement) {
        textarea.value = after;
        textarea.scrollTop = scrollTop;
        if (selStart !== null) {
            const start = Math.min(selStart, after.length);
            const end = Math.min(selEnd ?? start, after.length);
            textarea.setSelectionRange(start, end);
        }
    }

    app.graph?.setDirtyCanvas(true, true);
    node.setDirtyCanvas?.(true, true);
}

app.registerExtension({
    name: "py-comfy-nodes.MultilineTextNormalizer",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== "MultilineTextNormalizer") return;

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const result = onNodeCreated?.apply(this, arguments);

            const textWidget = this.widgets?.find((widget) => widget.name === "text");
            if (!textWidget) return result;

            // 紧凑布局：减少 DOM widget 默认边距与兜底高度
            textWidget.options.margin = WIDGET_MARGIN;
            textWidget.options.getMinHeight = () => MIN_TEXT_HEIGHT;
            textWidget.computeSize = null;

            // 「规范化」按钮：点击后就地清理 textarea 中的多余空白
            if (!this.widgets.some((widget) => widget.name === "规范化")) {
                this.addWidget("button", "规范化", null, () => {
                    normalizeInPlace(this, textWidget);
                });
            }

            return result;
        };
    },
});
