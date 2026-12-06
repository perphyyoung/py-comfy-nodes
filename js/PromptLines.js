import { app } from "../../scripts/app.js";

const MIN_VISIBLE_LINES = 1; // 最小显示行数
const WIDGET_MARGIN = 3; // 与 PromptList 一致的紧凑边距
const STYLE_ID = "py-prompt-lines-style";

// 按 textarea 实际样式计算可见行的内容高度（不含 DOM widget 的 margin）
function getOneLineHeight(textarea) {
    const styles = getComputedStyle(textarea);
    const fontSize = parseFloat(styles.fontSize) || 10;
    const lineHeight = parseFloat(styles.lineHeight) || fontSize * 1.4;
    const paddingY =
        (parseFloat(styles.paddingTop) || 0) + (parseFloat(styles.paddingBottom) || 0);
    return Math.ceil(lineHeight * MIN_VISIBLE_LINES + paddingY);
}

const STYLE = `
.py-lines {
    display: flex;
    align-items: stretch;
    width: 100%;
    height: 100%;
    overflow: hidden;
}
.py-lines__gutter {
    flex: 0 0 auto;
    overflow: hidden;
    padding: 2px 6px 2px 2px;
    text-align: right;
    white-space: pre;
    user-select: none;
    color: var(--descrip-text, #8a8a8a);
    font-family: var(--font-mono, monospace);
    font-size: var(--comfy-textarea-font-size, 10px);
    line-height: 1.4;
}
.py-lines__input {
    flex: 1 1 auto;
    min-width: 0;
    width: 100%;
    height: 100%;
    padding-left: 4px;
    white-space: pre;
    overflow: auto;
    line-height: 1.4;
}
`;

function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = STYLE;
    document.head.appendChild(style);
}

function setupLineNumbers(node, widget) {
    const textarea = widget.element;
    // 旧前端没有 DOM textarea，退化为普通输入框（无行号）
    if (!(textarea instanceof HTMLTextAreaElement)) return;

    injectStyle();

    const controller = new AbortController();
    const { signal } = controller;

    const wrapper = document.createElement("div");
    wrapper.className = "py-lines";

    const gutter = document.createElement("div");
    gutter.className = "py-lines__gutter";
    gutter.setAttribute("aria-hidden", "true");

    textarea.wrap = "off";
    textarea.classList.add("py-lines__input");

    wrapper.appendChild(gutter);
    wrapper.appendChild(textarea);
    widget.element = wrapper;

    // 最小高度 = 一行内容高度 + DOM widget 上下 margin
    widget.options.getMinHeight = () => getOneLineHeight(textarea) + WIDGET_MARGIN * 2;

    const indexWidget = node.widgets?.find((w) => w.name === "index");
    let lastLineCount = -1;

    const updateLineNumbers = (force = false) => {
        const count = textarea.value.split("\n").length;
        if (force || count !== lastLineCount) {
            lastLineCount = count;
            let numbers = "";
            for (let i = 1; i <= count; i++) {
                numbers += (i === 1 ? "" : "\n") + i;
            }
            gutter.textContent = numbers;
            // index 上限跟随行数
            if (indexWidget?.options) {
                indexWidget.options.max = Math.max(1, count);
            }
        }
        gutter.scrollTop = textarea.scrollTop;
    };

    textarea.addEventListener("input", () => updateLineNumbers(), { signal });
    textarea.addEventListener(
        "scroll",
        () => {
            gutter.scrollTop = textarea.scrollTop;
        },
        { signal, passive: true }
    );

    // 鼠标停在行号栏上时也能滚动文本
    gutter.addEventListener(
        "wheel",
        (event) => {
            if (event.deltaY === 0) return;
            textarea.scrollTop += event.deltaY;
            event.preventDefault();
        },
        { signal, passive: false }
    );

    // widget.value = ... 时同步刷新行号
    const originalSetValue = widget.options?.setValue;
    if (originalSetValue) {
        widget.options.setValue = function () {
            originalSetValue.apply(this, arguments);
            updateLineNumbers();
        };
    }

    const originalOnRemove = widget.onRemove;
    widget.onRemove = function () {
        controller.abort();
        originalOnRemove?.apply(this, arguments);
    };

    // 工作流加载完成后刷新一次
    const originalConfigure = node.configure;
    node.configure = function () {
        node._pyPromptLinesConfigured = true;
        const result = originalConfigure.apply(this, arguments);
        requestAnimationFrame(() => updateLineNumbers(true));
        return result;
    };

    updateLineNumbers(true);
    return textarea;
}

app.registerExtension({
    name: "py-comfy-nodes.PromptLines",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== "PromptLines") return;

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const result = onNodeCreated?.apply(this, arguments);

            const textWidget = this.widgets?.find((widget) => widget.name === "text");
            if (!textWidget) return result;

            // 紧凑布局：减少 DOM widget 默认边距与兜底高度
            textWidget.options.margin = WIDGET_MARGIN;
            textWidget.computeSize = null;

            const textarea = setupLineNumbers(this, textWidget);

            // 首次布局可能发生在挂载前，挂载后按真实字号修正高度
            if (textarea) {
                requestAnimationFrame(() => {
                    const neededHeight = this.computeSize()[1];
                    // 新建节点精确落到最小高度；加载的节点保留保存高度，只保证不裁切
                    if (!this._pyPromptLinesConfigured || this.size[1] < neededHeight) {
                        this.setSize([this.size[0], neededHeight]);
                    }
                });
            }

            return result;
        };
    },
});
