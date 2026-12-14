#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 data.json + special_2027.json + app.css + app.js 注入模板，输出单文件 index.html。

用法：
    python3 src/make_special.py    # 只在改动期末专项时跑
    python3 src/build.py           # 出 index.html（单文件，可双击打开，也可直接部署 Pages）
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def read(p):
    with open(p, encoding="utf-8") as fh:
        return fh.read()


def main():
    data = json.loads(read(os.path.join(HERE, "data.json")))
    sp_path = os.path.join(HERE, "special_2027.json")
    if os.path.exists(sp_path):
        sp = json.loads(read(sp_path))
        data["types"].append(sp["type"])
        data["items"].extend(sp["items"])

    css = read(os.path.join(HERE, "app.css"))
    js = read(os.path.join(HERE, "app.js"))
    tpl = read(os.path.join(HERE, "index.template.html"))

    payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    payload = payload.replace("</", "<\\/")          # 防止提前闭合 script
    assert "__DATA__" in tpl and "__CSS__" in tpl and "__JS__" in tpl

    # 顺序要紧：app.js 里出现了字面量 window.__DATA__，
    # 若先注入 JS 再替换 __DATA__，会把 1.2MB 题库塞进 JS 里两次。
    out = tpl.replace("__DATA__", payload)
    out = out.replace("__CSS__", css)
    out = out.replace("__JS__", js)
    for token in ("__DATA__", "__CSS__", "__JS__"):
        assert token not in out, token

    dst = os.path.join(ROOT, "index.html")
    with open(dst, "w", encoding="utf-8") as fh:
        fh.write(out)

    n = len(data["items"])
    print("wrote %s\n  %s bytes · %d 题 · %d 个题型"
          % (dst, format(os.path.getsize(dst), ","), n, len(data["types"])))


if __name__ == "__main__":
    main()
