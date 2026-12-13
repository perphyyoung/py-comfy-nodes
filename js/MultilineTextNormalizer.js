import { app } from "../../scripts/app.js";
import { canonicalText } from "./canonicalText.js";

const MIN_VISIBLE_LINES = 1; // 默认最小显示行数
const WIDGET_MARGIN = 3; // 与其它节点一致的紧凑边距
const ACTION_WIDGET_NAME = "actions"; // 按钮行控件名
const ACTION_ROW_HEIGHT = 18; // 固定高度：容纳 12px 文字 + 边框
const ACTION_MARGIN = 1;
const RESIZE_HANDLE_WIDTH = 16; // 右下角缩放手柄宽度
const ACTION_STYLE_ID = "py-multiline-actions-style";

// 按钮行不拦截鼠标：空白区域（含右下角 resize 热区）直接落到 canvas，只有按钮本身可点
function injectActionStyles() {
    if (document.getElementById(ACTION_STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = ACTION_STYLE_ID;
    style.textContent = `
.dom-widget:has(.py-actions-row),
.py-actions-host {
    pointer-events: none !important;
}
.py-actions-row {
    box-sizing: border-box;
    padding: 0;
    pointer-events: none;
}
.py-actions-row button {
    position: relative;
    pointer-events: auto;
}
.py-action-check {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
    display: none;
    align-items: center;
    justify-content: center;
    color: #7bd88f;
    font-weight: 600;
}
.py-actions-row button.is-checked .py-action-label {
    visibility: hidden;
}
.py-actions-row button.is-checked .py-action-check {
    display: flex;
}
.py-actions-resize {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: ${RESIZE_HANDLE_WIDTH}px;
    cursor: nwse-resize;
    pointer-events: auto;
    touch-action: none;
}
.py-actions-resize::after {
    content: "";
    position: absolute;
    right: 5px;
    bottom: 2px;
    width: 7px;
    height: 7px;
    border-right: 1px solid var(--border-color, #666);
    border-bottom: 1px solid var(--border-color, #666);
    opacity: 0.5;
}
`;
    document.head.appendChild(style);
}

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
    button.title = title;

    const labelElement = document.createElement("span");
    labelElement.className = "py-action-label";
    labelElement.textContent = label;

    const checkElement = document.createElement("span");
    checkElement.className = "py-action-check";
    checkElement.textContent = "✓";

    button.appendChild(labelElement);
    button.appendChild(checkElement);

    button.style.flex = "0 0 auto"; // 宽度只由文本决定，不随节点变宽
    button.style.minWidth = "0";
    button.style.boxSizing = "border-box";
    button.style.height = "100%";
    button.style.display = "flex";
    button.style.alignItems = "center";
    button.style.justifyContent = "center";
    button.style.lineHeight = "1";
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

// 点击后短暂显示对号，不改按钮文字与宽度
function flashCheck(button) {
    button.classList.add("is-checked");
    clearTimeout(button._checkTimer);
    button._checkTimer = setTimeout(() => {
        button.classList.remove("is-checked");
    }, 900);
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

// 用剪贴板内容整体替换文本，等价于全选 + Ctrl+V
async function pasteIntoTextarea(node, widget) {
    if (!navigator.clipboard?.readText) return false;

    try {
        const text = await navigator.clipboard.readText();
        if (typeof text !== "string") return false;

        widget.value = text;

        const textarea = widget.element;
        if (textarea instanceof HTMLTextAreaElement) {
            textarea.value = text;
            textarea.focus({ preventScroll: true });
            textarea.setSelectionRange(text.length, text.length);
        }

        app.graph?.setDirtyCanvas(true, true);
        node.setDirtyCanvas?.(true, true);
        return true;
    } catch (error) {
        return false;
    }
}

// 右下角空白区作为缩放手柄：直接改节点宽高，不依赖 canvas 的 15px 热区
function attachResizeHandle(node, row) {
    const handle = document.createElement("div");
    handle.className = "py-actions-resize";
    handle.title = "拖动调整节点大小";

    handle.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();

        const scale = app.canvas?.ds?.scale || 1;
        const startX = event.clientX;
        const startY = event.clientY;
        const [startWidth, startHeight] = node.size;
        const [minWidth, minHeight] = node.computeSize();
        const previousCursor = document.body.style.cursor;
        document.body.style.cursor = "nwse-resize";
        handle.setPointerCapture?.(event.pointerId);

        const onMove = (moveEvent) => {
            moveEvent.preventDefault();
            moveEvent.stopPropagation();
            const dx = (moveEvent.clientX - startX) / scale;
            const dy = (moveEvent.clientY - startY) / scale;
            node.setSize([
                Math.max(minWidth, startWidth + dx),
                Math.max(minHeight, startHeight + dy),
            ]);
            app.graph?.setDirtyCanvas(true, true);
        };

        const finish = (upEvent) => {
            upEvent.preventDefault?.();
            upEvent.stopPropagation?.();
            document.body.style.cursor = previousCursor;
            handle.removeEventListener("pointermove", onMove);
            handle.removeEventListener("pointerup", finish);
            handle.removeEventListener("pointercancel", finish);
            handle.releasePointerCapture?.(upEvent.pointerId);
        };

        handle.addEventListener("pointermove", onMove);
        handle.addEventListener("pointerup", finish);
        handle.addEventListener("pointercancel", finish);
    });

    row.appendChild(handle);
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
                injectActionStyles();

                const row = document.createElement("div");
                row.classList.add("py-actions-row");
                row.style.position = "relative";
                row.style.display = "flex";
                row.style.alignItems = "stretch";
                row.style.justifyContent = "center";
                row.style.gap = "6px";
                row.style.width = "100%";
                row.style.height = "100%";

                const pasteButton = createActionButton(
                    "粘贴",
                    "用剪贴板内容替换文本",
                    async () => {
                        const ok = await pasteIntoTextarea(this, textWidget);
                        if (ok) flashCheck(pasteButton);
                    }
                );

                const normalizeButton = createActionButton(
                    "规范化",
                    "清理多余空白",
                    () => {
                        normalizeInPlace(this, textWidget);
                        flashCheck(normalizeButton);
                    }
                );

                const copyButton = createActionButton(
                    "复制",
                    "复制当前文本",
                    async () => {
                        const text =
                            typeof textWidget.value === "string" ? textWidget.value : "";
                        const ok = await copyToClipboard(text);
                        if (ok) flashCheck(copyButton);
                    }
                );

                row.appendChild(pasteButton);
                row.appendChild(normalizeButton);
                row.appendChild(copyButton);
                attachResizeHandle(this, row);

                const actionWidget = this.addDOMWidget(ACTION_WIDGET_NAME, "customtext", row, {
                    serialize: false,
                    getValue: () => "",
                    setValue: () => {},
                    getMinHeight: () => ACTION_ROW_HEIGHT + ACTION_MARGIN * 2,
                    getMaxHeight: () => ACTION_ROW_HEIGHT + ACTION_MARGIN * 2,
                });
                actionWidget.serialize = false;
                actionWidget.options.serialize = false;
                actionWidget.options.margin = ACTION_MARGIN;
                actionWidget.computeSize = null;

                // 兼容不支持 :has 的内核：给挂载容器补一个类
                requestAnimationFrame(() => {
                    row.parentElement?.classList.add("py-actions-host");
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
