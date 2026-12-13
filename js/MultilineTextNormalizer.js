import { app } from "../../scripts/app.js";
import { canonicalText } from "./canonicalText.js";

const MIN_VISIBLE_LINES = 1; // 默认最小显示行数
const WIDGET_MARGIN = 3; // 与其它节点一致的紧凑边距

// 按 textarea 实际样式计算可见行的内容高度（不含 DOM widget 的 margin）
function getOneLineHeight(textarea) {
    const styles = getComputedStyle(textarea);
    const fontSize = parseFloat(styles.fontSize) || 10;
    const lineHeight = parseFloat(styles.lineHeight) || fontSize * 1.4;
    const paddingY =
        (parseFloat(styles.paddingTop) || 0) + (parseFloat(styles.paddingBottom) || 0);
    return Math.ceil(lineHeight * MIN_VISIBLE_LINES + paddingY);
}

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

            // 紧凑布局：默认最小高度按 1 行计算，字号变化时自动跟随
            textWidget.options.margin = WIDGET_MARGIN;
            textWidget.options.getMinHeight = () =>
                textWidget.element instanceof HTMLTextAreaElement
                    ? getOneLineHeight(textWidget.element) + WIDGET_MARGIN * 2
                    : 50;
            textWidget.computeSize = null;

            // 「规范化」按钮：点击后就地清理 textarea 中的多余空白
            if (!this.widgets.some((widget) => widget.name === "规范化")) {
                this.addWidget("button", "规范化", null, () => {
                    normalizeInPlace(this, textWidget);
                });
            }

            // 首次布局可能发生在挂载前，挂载后按真实字号修正高度
            let configuredFromWorkflow = false;
            const originalConfigure = this.configure;
            this.configure = function () {
                configuredFromWorkflow = true;
                return originalConfigure.apply(this, arguments);
            };
            requestAnimationFrame(() => {
                const neededHeight = this.computeSize()[1];
                // 新建节点精确落到 1 行；加载的节点保留保存高度，只保证不裁切
                if (!configuredFromWorkflow || this.size[1] < neededHeight) {
                    this.setSize([this.size[0], neededHeight]);
                }
            });

            return result;
        };
    },
});
