#!/usr/bin/env python3
"""Remove CSS declarations that can never apply: the same selector, in the same @media context, redeclares the
same property later in the file (later wins at equal specificity). Rule order is untouched, so the cascade between
different selectors stays exactly as before. `!important` declarations and @font-face/@keyframes are left alone.

  python3 tools/css_dedupe.py styles.css            → writes the file, prints what was removed
  python3 tools/css_dedupe.py styles.css --dry-run  → prints only
"""
import re, sys


def tokenize(css):
    """Split into a flat list of (context, selector, body) and raw at-rule blocks, keeping order."""
    out, i, n = [], 0, len(css)
    def skip_comment(j):
        return css.index("*/", j + 2) + 2
    def block_end(j):  # j at '{'; returns index after matching '}'
        depth = 0
        while j < n:
            if css.startswith("/*", j):
                j = skip_comment(j); continue
            c = css[j]
            if c == "{": depth += 1
            elif c == "}":
                depth -= 1
                if depth == 0: return j + 1
            j += 1
        raise ValueError("unbalanced braces")
    def parse(segment_start, segment_end, context):
        j = segment_start
        while j < segment_end:
            if css[j].isspace():
                out.append(("raw", css[j])); j += 1; continue
            if css.startswith("/*", j):
                k = skip_comment(j); out.append(("raw", css[j:k])); j = k; continue
            brace = css.index("{", j)
            head = css[j:brace].strip()
            end = block_end(brace)
            if head.startswith("@media"):
                out.append(("raw", css[j:brace + 1]))
                parse(brace + 1, end - 1, context + (re.sub(r"\s+", " ", head),))
                out.append(("raw", "}"))
            elif head.startswith("@"):
                out.append(("raw", css[j:end]))
            else:
                out.append(("rule", context, head, css[brace + 1:end - 1]))
            j = end
    parse(0, n, ())
    return out


def declarations(body):
    parts, depth, cur = [], 0, ""
    for ch in body:
        if ch == "(": depth += 1
        if ch == ")": depth -= 1
        if ch == ";" and depth == 0:
            parts.append(cur); cur = ""
        else:
            cur += ch
    if cur.strip(): parts.append(cur)
    out = []
    for p in parts:
        if not p.strip(): continue
        if ":" not in p: out.append((None, p.strip())); continue
        prop = p.split(":", 1)[0].strip().lower()
        out.append((prop, p.strip()))
    return out


def dedupe(css):
    items = tokenize(css)
    key = lambda ctx, sel: (ctx, re.sub(r"\s+", " ", sel))
    last_seen = {}  # (ctx, selector, prop) -> index of the item that sets it last
    for idx, it in enumerate(items):
        if it[0] != "rule": continue
        for prop, text in declarations(it[3]):
            if prop and "!important" not in text:
                last_seen[(*key(it[1], it[2]), prop)] = idx
    removed, pieces = [], []
    for idx, it in enumerate(items):
        if it[0] == "raw":
            pieces.append(it[1]); continue
        _, ctx, sel, body = it
        kept = []
        for prop, text in declarations(body):
            if prop and "!important" not in text and last_seen.get((*key(ctx, sel), prop)) != idx:
                removed.append(f"{' '.join(ctx)} {sel} {{ {text} }}".strip()); continue
            kept.append(text)
        if kept:
            multiline = "\n" in body
            inner = (";\n  ".join(kept) + ";") if multiline else ("; ".join(kept) + ";")
            pieces.append(f"{sel} {{\n  {inner}\n}}" if multiline else f"{sel} {{ {inner} }}")
        else:
            removed.append(f"(empty rule) {sel}")
    text = "".join(pieces)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text, removed


if __name__ == "__main__":
    path = sys.argv[1]
    src = open(path, encoding="utf-8").read()
    new, removed = dedupe(src)
    print(f"{len(removed)} declarations removed; {len(src)} → {len(new)} bytes")
    if "--dry-run" not in sys.argv:
        open(path, "w", encoding="utf-8").write(new)
