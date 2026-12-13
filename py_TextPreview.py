# -*- coding: utf-8 -*-
"""
文本预览节点

把输入字符串原样透传并在节点上显示。
HAS_INTERMEDIATE_OUTPUT 让节点作为中间节点被缓存时，ComfyUI 在本次执行结束时
重新发送缓存的 ui.text，避免预览停留在旧值。
"""


class TextPreview:
    @classmethod
    def INPUT_TYPES(s):
        return {
            "required": {
                "text": ("STRING", {"forceInput": True}),
            }
        }

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("text",)
    FUNCTION = "preview"
    OUTPUT_NODE = True
    HAS_INTERMEDIATE_OUTPUT = True
    CATEGORY = "py-utils"
    DESCRIPTION = """
Passes the input text through and displays it on the node.
Connect it inline (source -> TextPreview -> downstream) so it stays inside the
execution graph when only a single downstream output node is executed.
"""

    def preview(self, text):
        return {"ui": {"text": [text]}, "result": (text,)}
