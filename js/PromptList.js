import { app } from "../../scripts/app.js";

// 每行总高度（含上下边距）：默认 DOM widget 最小高度是 50
const ROW_HEIGHT = 34;
// DOM widget 四周留白：默认 10，是行间大空隙的主要来源
const ROW_MARGIN = 3;
// 行号竖槽宽度，行号画在 textarea 内部的左侧
const GUTTER_WIDTH = 18;

// 把行号渲染到 textarea 左侧，不占用垂直空间
function applyRowNumber(widget, index) {
    const element = widget.element;
    if (!(element instanceof HTMLTextAreaElement)) return;

    const label = String(index + 1);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14"><text x="7" y="10" font-family="Arial" font-size="10" fill="#9aa0a6" text-anchor="middle">${label}</text></svg>`;
    element.style.backgroundImage = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
    element.style.backgroundRepeat = "no-repeat";
    element.style.backgroundOrigin = "border-box";
    element.style.backgroundPosition = "2px 2px";
    element.style.paddingLeft = `${GUTTER_WIDTH + 2}px`;
}

app.registerExtension({
    name: "py-comfy-nodes.PromptList",
    async beforeRegisterNodeDef(nodeType, nodeData, app) {
        if (nodeData.name === "PromptList") {
            const onNodeCreated = nodeType.prototype.onNodeCreated;
            nodeType.prototype.onNodeCreated = function () {
                const result = onNodeCreated?.apply(this, arguments);
                
                // 找到 string_count widget
                const stringCountWidget = this.widgets.find(w => w.name === "string_count");
                
                // 找到所有 string widgets
                const maxStrings = 10;
                const stringWidgets = [];
                for (let i = 1; i <= maxStrings; i++) {
                    const widget = this.widgets.find(w => w.name === `string_${i}`);
                    if (widget) {
                        stringWidgets.push(widget);
                    }
                }
                
                // 压缩行高：DOM widget 的尺寸由 margin + computeLayoutSize 决定
                stringWidgets.forEach((widget, index) => {
                    // 行间留白（默认 10）
                    widget.options.margin = ROW_MARGIN;
                    // 新前端 DOM widget：行高走 computeLayoutSize
                    widget.options.getMinHeight = () => ROW_HEIGHT;

                    if (widget.element) {
                        // 避免走旧的 computeSize 分支，交给 computeLayoutSize
                        widget.computeSize = null;
                    } else {
                        // 旧前端 canvas textarea：行高走 computeSize
                        widget.computeSize = () => [0, ROW_HEIGHT];
                    }

                    // 行号放进 textarea 左侧竖槽，不占用垂直空间
                    applyRowNumber(widget, index);
                });

                // 更新 string widgets 的可见性
                let configuredFromWorkflow = false;
                const updateStringWidgetsVisibility = () => {
                    const count = stringCountWidget ? stringCountWidget.value : 3;
                    stringWidgets.forEach((widget, index) => {
                        const shouldShow = index < count;
                        widget.type = shouldShow ? "customtext" : "hidden";
                        if (widget.element) {
                            // DOM widget: type=hidden 时 computeLayoutSize 返回 0
                            widget.computeSize = null;
                        } else {
                            // 旧前端：显示用固定行高，隐藏返回 -4 抵消 +4 间距
                            widget.computeSize = shouldShow ? () => [0, ROW_HEIGHT] : () => [0, -4];
                        }
                    });
                    // 只重绘画布，不改变节点尺寸
                    app.graph.setDirtyCanvas(true);
                };

                // 节点创建时按全部 10 行算过高度，隐藏多余行后需要收紧到实际高度
                const fitNodeHeight = () => {
                    if (!this.graph) return;
                    const neededHeight = this.computeSize()[1];
                    if (this.size[1] > neededHeight) {
                        this.setSize([this.size[0], neededHeight]);
                    }
                };
                
                // 从节点配置中读取 string_count 值
                const configure = this.configure;
                this.configure = function(info) {
                    configuredFromWorkflow = true;
                    configure.apply(this, arguments);
                    // 在配置完成后，根据保存的 string_count 更新可见性
                    if (stringCountWidget && info && info.widgets_values) {
                        const stringCountIndex = this.widgets.findIndex(w => w.name === "string_count");
                        if (stringCountIndex !== -1 && info.widgets_values[stringCountIndex] !== undefined) {
                            stringCountWidget.value = info.widgets_values[stringCountIndex];
                        }
                    }
                    updateStringWidgetsVisibility();
                };
                
                // 初始化可见性
                updateStringWidgetsVisibility();

                // 新建节点：等本次创建流程结束后再收紧高度
                setTimeout(() => {
                    if (!configuredFromWorkflow) fitNodeHeight();
                }, 0);
                
                // 在底部添加更新 UI 按钮
                this.addWidget("button", "Update UI", null, () => {
                    updateStringWidgetsVisibility();
                    fitNodeHeight();
                });
                
                return result;
            };
        }
    }
});