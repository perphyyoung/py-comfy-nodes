// 与 Rust similarity_service::canonical_text 对齐的文本规范化。
// - 空白：Unicode White_Space（不能用 JS \s，它会多认 BOM 等字符）
// - 标点：全部 ASCII 标点 + Unicode P* 类别
// 规则：首尾空白删除；标点旁空白整段删除；其余连续空白折叠为单个空格。

const ASCII_PUNCT = new Set("!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~");
const WHITESPACE_RE = /^\p{White_Space}$/u;
const PUNCT_RE = /^\p{P}$/u;

function isPunctMark(ch) {
    return ASCII_PUNCT.has(ch) || PUNCT_RE.test(ch);
}

export function canonicalText(text) {
    const chars = Array.from(text ?? "");
    const out = [];
    let i = 0;
    while (i < chars.length) {
        const ch = chars[i];
        if (WHITESPACE_RE.test(ch)) {
            // 吞掉整段连续空白，再按左右邻居决定折叠还是删除
            while (i < chars.length && WHITESPACE_RE.test(chars[i])) {
                i += 1;
            }
            const leftPunct = out.length > 0 && isPunctMark(out[out.length - 1]);
            const rightPunct = i < chars.length && isPunctMark(chars[i]);
            if (out.length > 0 && !leftPunct && i < chars.length && !rightPunct) {
                out.push(" ");
            }
        } else {
            out.push(ch);
            i += 1;
        }
    }
    return out.join("");
}
