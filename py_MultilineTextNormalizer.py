# -*- coding: utf-8 -*-
"""
多行文本规范化节点

节点自身持有一段多行文本，前端提供「规范化」按钮就地清理多余空白。
规范化规则与 paim 项目 similarity_service::canonical_text 对齐：
首尾空白删除、标点旁空白删除、其余连续空白折叠为单个空格（换行 / 空行也折叠）。
"""


class MultilineTextNormalizer:
    @classmethod
    def INPUT_TYPES(s):
        return {
            "required": {
                "text": ("STRING", {"multiline": True, "default": ""}),
            }
        }

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("text",)
    FUNCTION = "output_text"
    CATEGORY = "py-utils"
    DESCRIPTION = """
A multiline text box with a "Normalize" button that collapses redundant whitespace in place.
The node outputs the current text.
"""

    def output_text(self, text):
        return (text,)
