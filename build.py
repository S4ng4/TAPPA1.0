#!/usr/bin/env python3
"""TAPPA demo build — assembles the single-file index.html from:
   src/template.html, src/styles.css, src/router.js, src/app.js,
   data/museum_graph.json (venue graph), and data/stops.json (line content).
   Run: python3 build.py
"""
import json
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).parent
MAX_BYTES = 61440  # Hard 60 KB ceiling (AGENTS.md Rule 2)

_NO_REGEX_AFTER = {"id", ")", "]", "'", '"', "`", "rx", "inc"}
_KW_EXPR = {
    "return", "typeof", "in", "of", "instanceof", "case", "throw",
    "new", "else", "delete", "void", "do", "yield", "await",
}
_CTRL_PAREN = {"if", "while", "for", "with"}
_NO_NL_DROP_AFTER = {"return", "throw", "break", "continue", "yield", "++", "--"}
_NL_DROP_AFTER_SINGLE = set("{([,;:=?&|+-")
_NL_DROP_BEFORE = set("}])")


def _is_id_char(c: str) -> bool:
    return c.isalnum() or c in "_$"


def compact_css(css: str) -> str:
    """Strip CSS comments and redundant whitespace while preserving quoted strings."""
    strings = []

    def stash(m):
        strings.append(m.group(0))
        return f"\x00S{len(strings) - 1}\x00"

    css = re.sub(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'', stash, css)
    css = re.sub(r"/\*[\s\S]*?\*/", "", css)
    css = re.sub(r"\s+", " ", css)
    css = re.sub(r"\s*([{};,>~])\s*", r"\1", css)
    css = re.sub(r":\s+", ":", css)
    css = re.sub(r";}", "}", css)
    css = re.sub(r"\x00S(\d+)\x00", lambda m: strings[int(m.group(1))], css)
    return css.strip()


def compact_html(html: str) -> str:
    """Trim line whitespace and inter-tag whitespace in the HTML shell."""
    html = "\n".join(line.strip() for line in html.splitlines() if line.strip())
    html = re.sub(r">\s+<", "><", html)
    return html.strip()


def _compact_segment(js: str, i: int, stop_on_rbrace: bool = False):
    """Tokenizer-aware JS compactor; recursively handles template ${...} blocks."""
    out = []
    n = len(js)
    last_tok = ""
    paren_stack = []
    brace_depth = 1 if stop_on_rbrace else 0

    def prev_non_space():
        for tok in reversed(out):
            if tok and tok not in (" ", "\n", "\t"):
                return tok
        return ""

    def emit_sep(has_nl: bool):
        if i >= n:
            return
        nxt = js[i]
        nxt2 = js[i : i + 2]
        if stop_on_rbrace and brace_depth == 1 and nxt == "}":
            return
        prv = prev_non_space()
        if not prv:
            return
        if has_nl:
            can_drop = (
                prv not in _NO_NL_DROP_AFTER
                and nxt2 not in ("++", "--")
                and (
                    (len(prv) == 1 and prv in _NL_DROP_AFTER_SINGLE)
                    or nxt in _NL_DROP_BEFORE
                )
            )
            if not can_drop:
                if out and out[-1] != "\n":
                    out.append("\n")
                return
        if _is_id_char(prv[-1]) and _is_id_char(nxt):
            out.append(" ")
        elif prv[-1] in "+-" and nxt == prv[-1]:
            out.append(" ")
        elif prv == "/" and nxt == "/":
            out.append(" ")
        elif prv == "return" and nxt not in ";})":
            out.append(" ")

    while i < n:
        ch = js[i]
        # String literal
        if ch in ("'", '"'):
            quote = ch
            buf = [ch]
            i += 1
            while i < n:
                c = js[i]
                buf.append(c)
                if c == "\\" and i + 1 < n:
                    i += 1
                    buf.append(js[i])
                elif c == quote:
                    i += 1
                    break
                i += 1
            out.append("".join(buf))
            last_tok = quote
            continue
        # Template literal (recursively compacts ${...} via _compact_segment)
        if ch == "`":
            buf = ["`"]
            i += 1
            while i < n:
                c = js[i]
                if c == "\\" and i + 1 < n:
                    buf.append(c)
                    buf.append(js[i + 1])
                    i += 2
                elif c == "$" and i + 1 < n and js[i + 1] == "{":
                    buf.append("${")
                    expr, i = _compact_segment(js, i + 2, stop_on_rbrace=True)
                    buf.append(expr)
                    buf.append("}")
                elif c == "`":
                    buf.append("`")
                    i += 1
                    break
                else:
                    buf.append(c)
                    i += 1
            out.append("".join(buf))
            last_tok = "`"
            continue
        # Block comment (treat as separator if surrounded by adjacent tokens)
        if ch == "/" and i + 1 < n and js[i + 1] == "*":
            end = js.find("*/", i + 2)
            chunk = js[i + 2 : n if end == -1 else end]
            has_nl = "\n" in chunk
            i = n if end == -1 else end + 2
            while i < n and js[i].isspace():
                if js[i] == "\n":
                    has_nl = True
                i += 1
            emit_sep(has_nl)
            continue
        # Line comment (consume up to newline; let newline be handled next)
        if ch == "/" and i + 1 < n and js[i + 1] == "/":
            end = js.find("\n", i + 2)
            i = n if end == -1 else end
            continue
        # Regex literal
        if ch == "/" and last_tok not in _NO_REGEX_AFTER:
            buf = [ch]
            i += 1
            in_cls = False
            while i < n:
                c = js[i]
                buf.append(c)
                if c == "\\" and i + 1 < n:
                    i += 1
                    buf.append(js[i])
                elif c == "[":
                    in_cls = True
                elif c == "]":
                    in_cls = False
                elif c == "/" and not in_cls:
                    i += 1
                    while i < n and js[i].isalpha():
                        buf.append(js[i])
                        i += 1
                    break
                i += 1
            out.append("".join(buf))
            last_tok = "rx"
            continue
        # Whitespace
        if ch.isspace():
            has_nl = False
            while i < n and js[i].isspace():
                if js[i] == "\n":
                    has_nl = True
                i += 1
            emit_sep(has_nl)
            continue
        # Increment / decrement operators (distinct token for ASI & division)
        if (ch == "+" or ch == "-") and i + 1 < n and js[i + 1] == ch:
            tok = ch + ch
            out.append(tok)
            last_tok = "inc"
            i += 2
            continue
        # Braces (track ${...} depth when inside template expression)
        if ch == "{":
            if stop_on_rbrace:
                brace_depth += 1
            out.append(ch)
            last_tok = ch
            i += 1
            continue
        if ch == "}":
            if stop_on_rbrace:
                brace_depth -= 1
                if brace_depth == 0:
                    return "".join(out), i + 1
            if (
                len(out) >= 2
                and out[-1] == ";"
                and out[-2] not in (")", "else", "do", ";", "{", ":")
            ):
                out.pop()
            out.append(ch)
            last_tok = ch
            i += 1
            continue
        # Parentheses (track if/while/for/with condition parens for regex recognition)
        if ch == "(":
            paren_stack.append(last_tok == "ctrl")
            out.append(ch)
            last_tok = ch
            i += 1
            continue
        if ch == ")":
            is_ctrl = paren_stack.pop() if paren_stack else False
            out.append(ch)
            last_tok = "ctrl_)" if is_ctrl else ")"
            i += 1
            continue
        # Identifier / number
        if _is_id_char(ch):
            start = i
            while i < n and _is_id_char(js[i]):
                i += 1
            tok = js[start:i]
            out.append(tok)
            if tok in _CTRL_PAREN:
                last_tok = "ctrl"
            elif tok in _KW_EXPR:
                last_tok = "kw"
            else:
                last_tok = "id"
            continue
        out.append(ch)
        last_tok = ch
        i += 1

    return "".join(out), i


def compact_js(js: str) -> str:
    """Safe tokenizer-aware JS whitespace/comment compactor."""
    return _compact_segment(js, 0, stop_on_rbrace=False)[0].strip()


def validate_inline_scripts(html: str) -> bool:
    """Validate all inline <script> blocks with node when available."""
    node = shutil.which("node")
    if not node:
        return True
    scripts = re.findall(r"<script>([\s\S]*?)</script>", html)
    for idx, src in enumerate(scripts):
        proc = subprocess.run(
            [node, "--check"],
            input=src,
            text=True,
            capture_output=True,
        )
        if proc.returncode != 0:
            print(
                f"ERROR: inline <script> #{idx} failed node --check:\n{proc.stderr}",
                file=sys.stderr,
            )
            return False
    return True


def build() -> int:
    graph = json.loads((ROOT / "data/museum_graph.json").read_text(encoding="utf-8"))
    stops = json.loads((ROOT / "data/stops.json").read_text(encoding="utf-8"))["stops"]
    template = compact_html((ROOT / "src/template.html").read_text(encoding="utf-8"))
    styles_css = compact_css((ROOT / "src/styles.css").read_text(encoding="utf-8"))
    router_js = compact_js((ROOT / "src/router.js").read_text(encoding="utf-8"))
    app_js = compact_js((ROOT / "src/app.js").read_text(encoding="utf-8"))

    via_code = {"stairs": "s", "elevator": "e"}
    type_code = {"entrance": "n", "poi": "p", "area": "a", "elevator": "v", "hall": "h", "junction": "j", "gallery": "g", "store": "s", "cafe": "c"}
    pal = []
    def p_col(c):
        if c not in pal:
            pal.append(c)
        return pal.index(c)

    node_idx = {n["id"]: idx for idx, n in enumerate(graph["nodes"])}

    packed_graph = [
        {
            k: v for k, v in graph.get("meta", {}).items()
            if k in ("venue", "address", "calibrated")
        },
        [
            [n["id"], n["name"], type_code.get(n["type"], n["type"]), n["floor"], n["x"], n["y"]]
            + ([n["gallery"]] if "gallery" in n else [])
            for n in graph["nodes"]
        ],
        [
            [node_idx[e["a"]], node_idx[e["b"]], e["m"]]
            + (
                [0 if e.get("step_free") is False else 1, via_code.get(e.get("via"), e.get("via", ""))]
                if (e.get("step_free") is False or e.get("via"))
                else []
            )
            for e in graph["edges"]
        ],
        graph["lines"],
        [node_idx[d] for d in graph["destinations"]],
        [
            [z["f"], z["n"], z["d"], p_col(z["c"]), z["b"][0], z["b"][1], z["b"][2], z["b"][3], node_idx[z["node"]]]
            + ([z["r"][0], z["r"][1]] if "r" in z else ([0, 0] if "e" in z else []))
            + ([z["e"]] if "e" in z else [])
            for z in graph.get("zones3d", [])
        ],
        pal,
    ]
    packed_stops = [
        [s["stop"], s["node"], s["gallery"], s["floor_label"], s["area"], s["title"], s["artist"], s["year"], s["story"]]
        for s in stops
    ]
    graph_json = json.dumps(packed_graph, ensure_ascii=False, separators=(",", ":"))
    stops_json = json.dumps(packed_stops, ensure_ascii=False, separators=(",", ":"))

    html = (
        template
        .replace("__STYLES_CSS__", styles_css)
        .replace("__ROUTER_JS__", router_js)
        .replace("__GRAPH_JSON__", graph_json)
        .replace("__STOPS_JSON__", stops_json)
        .replace("__APP_JS__", app_js)
    )

    if not validate_inline_scripts(html):
        return 1

    out_path = ROOT / "index.html"
    encoded = html.encode("utf-8")
    size = len(encoded)
    if size > MAX_BYTES:
        print(
            f"ERROR: index.html is {size} bytes ({size / 1024:.2f} KB), "
            f"exceeding the 60 KB ({MAX_BYTES} bytes) budget!",
            file=sys.stderr,
        )
        return 1

    out_path.write_bytes(encoded)
    print(
        f"index.html written: {size} bytes ({size / 1024:.2f} KB / 60.00 KB budget) — "
        f"{len(stops)} stops, graph with {len(graph['nodes'])} nodes / {len(graph['edges'])} edges"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(build())
