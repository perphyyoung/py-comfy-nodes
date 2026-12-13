import { app } from "../../scripts/app.js";
import { canonicalText } from "./canonicalText.js";

const MIN_VISIBLE_LINES = 1; // 默认最小显示行数
const WIDGET_MARGIN = 3; // 与其它节点一致的紧凑边距
const ACTION_WIDGET_NAME = "actions"; // 按钮行控件名
const ACTION_ROW_HEIGHT = 26; // 按钮行高度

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

// 创建与节点风格一致的半宽按钮
function createActionButton(label, title, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.title = title;
    button.style.flex = "1 1 0";
    button.style.minWidth = "0";
    button.style.height = "100%";
    button.style.padding = "0 8px";
    button.style.border = "1px solid var(--border-color, #444)";
    button.style.borderRadius = "6px";
    button.style.background = "var(--comfy-input-bg, #222)";
    button.style.color = "var(--input-text, #ddd)";
    button.style.fontFamily = "inherit";
    button.style.fontSize = "12px";
    button.style.cursor = "pointer";
    button.style.overflow = "hidden";
    button.style.textOverflow = "ellipsis";
    button.style.whiteSpace = "nowrap";
    button.addEventListener("pointerdown", (event) => event.stopPropagation());
    button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        onClick();
    });
    return button;
}

// 复制到剪贴板：优先 Clipboard API，失败时回退到 execCommand
async function copyToClipboard(text) {
    if (!text) return false;
    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch (error) {
        // 继续走回退方案
    }

    try {
        const helper = document.createElement("textarea");
        helper.value = text;
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        const ok = document.execCommand("copy");
        helper.remove();
        return ok;
    } catch (error) {
        return false;
    }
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

            // 按钮行：规范化 + 复制，同一行左右排布节省高度
            if (!this.widgets.some((widget) => widget.name === ACTION_WIDGET_NAME)) {
                const row = document.createElement("div");
                row.style.display = "flex";
                row.style.alignItems = "stretch";
                row.style.gap = "6px";
                row.style.width = "100%";
                row.style.height = "100%";

                const normalizeButton = createActionButton(
                    "规范化",
                    "清理多余空白",
                    () => normalizeInPlace(this, textWidget)
                );

                const copyButton = createActionButton(
                    "复制",
                    "复制当前文本",
                    async () => {
                        const text =
                            typeof textWidget.value === "string" ? textWidget.value : "";
                        const ok = await copyToClipboard(text);
                        if (!ok) return;

                        const original = copyButton.textContent;
                        copyButton.textContent = "已复制";
                        copyButton.disabled = true;
                        setTimeout(() => {
                            copyButton.textContent = original;
                            copyButton.disabled = false;
                        }, 1000);
                    }
                );

                row.appendChild(normalizeButton);
                row.appendChild(copyButton);

                const actionWidget = this.addDOMWidget(ACTION_WIDGET_NAME, "customtext", row, {
                    serialize: false,
                    getValue: () => "",
                    setValue: () => {},
                    getMinHeight: () => ACTION_ROW_HEIGHT + WIDGET_MARGIN * 2,
                });
                actionWidget.serialize = false;
                actionWidget.options.serialize = false;
                actionWidget.options.margin = WIDGET_MARGIN;
                actionWidget.computeSize = null;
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
