#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 data.json + 扩展题库（special_2027.json / sim_2024.json）+ app.css + app.js 注入模板，输出单文件 index.html。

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
    # 扩展题库：每份文件自带 type 与 items，items 里的题型序号必须等于当前 types 长度
    for name in ("special_2027.json", "sim_2024.json", "sim_2025.json"):
        path = os.path.join(HERE, name)
        if not os.path.exists(path):
            continue
        extra = json.loads(read(path))
        idx = len(data["types"])
        for it in extra["items"]:
            assert it[0] == idx, "%s 的题型序号 %s 与 types 长度 %s 不符" % (name, it[0], idx)
        data["types"].append(extra["type"])
        data["items"].extend(extra["items"])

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
