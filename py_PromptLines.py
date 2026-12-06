# -*- coding: utf-8 -*-
"""
带行号的提示行节点

单个多行文本框，每行左侧显示只读行号，按 index 选择其中一行输出。
"""


class PromptLines:
    @classmethod
    def INPUT_TYPES(s):
        return {
            "required": {
                "text": ("STRING", {"multiline": True, "default": ""}),
                "index": ("INT", {"default": 1, "min": 1, "max": 9999, "step": 1, "slider": True}),
            }
        }

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("selected_line",)
    FUNCTION = "select_line"
    CATEGORY = "py-utils"
    DESCRIPTION = """
A single multiline text box with read-only line numbers on the left.
Selects one line by index (1-based).
"""

    def select_line(self, text, index):
        lines = text.split("\n")
        if 1 <= index <= len(lines):
            return (lines[index - 1],)
        return ("",)
