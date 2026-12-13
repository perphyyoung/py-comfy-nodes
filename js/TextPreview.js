import { app } from "../../scripts/app.js";

const MIN_VISIBLE_LINES = 1; // 默认最小显示行数
const WIDGET_MARGIN = 3; // 与其它节点一致的紧凑边距
const PREVIEW_NAME = "preview";
const PROPERTY_KEY = "lastPreviewText";

// 按 textarea 实际样式计算可见行的内容高度（不含 DOM widget 的 margin）
function getOneLineHeight(textarea) {
    const styles = getComputedStyle(textarea);
    const fontSize = parseFloat(styles.fontSize) || 10;
    const lineHeight = parseFloat(styles.lineHeight) || fontSize * 1.4;
    const paddingY =
        (parseFloat(styles.paddingTop) || 0) + (parseFloat(styles.paddingBottom) || 0);
    return Math.ceil(lineHeight * MIN_VISIBLE_LINES + paddingY);
}

// 写入预览：同时持久化到 node.properties，刷新工作流后能恢复
function setPreview(node, widget, text) {
    const value = typeof text === "string" ? text : "";
    widget.value = value;
    node.properties ??= {};
    node.properties[PROPERTY_KEY] = value;
}

function extractPreviewText(raw) {
    if (Array.isArray(raw)) {
        return raw.filter((part) => part != null).join("\n\n");
    }
    return raw == null ? "" : String(raw);
}

// 按执行 id 找当前图里的 TextPreview 节点
function findPreviewNode(id) {
    const graph = app.graph;
    if (!graph) return null;
    const nodes = graph._nodes ?? graph.nodes ?? [];
    return (
        nodes.find((node) => String(node.id) === String(id)) ??
        graph.getNodeById?.(id) ??
        null
    );
}

let executedHookInstalled = false;

// 前端在"按节点执行"时可能丢掉第一条 executed 事件（onExecuted / nodeOutputs 都不更新），
// 这里直接监听原始事件，保证预览一定刷新。
function installExecutedHook() {
    if (executedHookInstalled || !app.api?.addEventListener) return;
    executedHookInstalled = true;

    app.api.addEventListener("executed", ({ detail }) => {
        const id = detail?.display_node ?? detail?.node;
        if (id == null) return;

        const node = findPreviewNode(id);
        const widget =
            node?._textPreviewWidget ??
            node?.widgets?.find(
                (item) => item.name === PREVIEW_NAME && item.serialize === false
            );
        if (!widget) return;

        setPreview(node, widget, extractPreviewText(detail?.output?.text));
        app.graph?.setDirtyCanvas(true, true);
    });
}

app.registerExtension({
    name: "py-comfy-nodes.TextPreview",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== "TextPreview") return;

        installExecutedHook();

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const result = onNodeCreated?.apply(this, arguments);

            installExecutedHook();

            const element = document.createElement("textarea");
            element.className = "comfy-multiline-input";
            element.readOnly = true;
            element.spellcheck = false;
            element.style.opacity = "0.6";
            element.placeholder = "Preview";

            let value = "";
            const widget = this.addDOMWidget(PREVIEW_NAME, "customtext", element, {
                // 预览内容只存 properties，不进入 prompt / widgets_values
                serialize: false,
                getValue: () => value,
                setValue: (next) => {
                    value = typeof next === "string" ? next : "";
                    element.value = value;
                },
                getMinHeight: () =>
                    getOneLineHeight(element) + WIDGET_MARGIN * 2,
            });
            widget.serialize = false;
            widget.options.serialize = false;
            widget.options.margin = WIDGET_MARGIN;
            widget.computeSize = null;
            this._textPreviewWidget = widget;

            // 加载工作流时先恢复上次预览
            const last = this.properties?.[PROPERTY_KEY];
            if (typeof last === "string") {
                setPreview(this, widget, last);
            }

            // 新的 DOM 控件挂载后按真实字号收紧到 1 行
            requestAnimationFrame(() => {
                const neededHeight = this.computeSize()[1];
                // 新建节点精确落到 1 行；加载的节点保留保存高度，只保证不裁切
                if (!this._textPreviewConfigured || this.size[1] < neededHeight) {
                    this.setSize([this.size[0], neededHeight]);
                }
            });

            return result;
        };

        // 执行完成（含缓存重发）时更新预览；前端没触发 onExecuted 时由原始 executed 监听兜底
        const onExecuted = nodeType.prototype.onExecuted;
        nodeType.prototype.onExecuted = function (message) {
            onExecuted?.apply(this, arguments);
            const widget = this._textPreviewWidget;
            if (!widget) return;

            setPreview(this, widget, extractPreviewText(message?.text));
            app.graph?.setDirtyCanvas(true, true);
        };

        // 工作流加载完成后再恢复一次（properties 此时已就绪）
        const onConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            this._textPreviewConfigured = true;
            onConfigure?.apply(this, arguments);
            const widget = this._textPreviewWidget;
            const last = this.properties?.[PROPERTY_KEY];
            if (widget && typeof last === "string") {
                setPreview(this, widget, last);
            }
        };
    },
});
