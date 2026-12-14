# 语文刷题册 · 真题 + 间隔复习

**在线版：<https://calvin1-tech.github.io/yuwen-tiku/>**（手机可添加到主屏幕，断网可用）

一个**单文件**的高考语文刷题站：2010–2022 年全国卷真题 272 题 + 2027 期末专项 30 题 + 2024 新课标仿真卷 8 道大题（21 小问），全部带答案和解析。
双击 `index.html` 就能用，不联网也行；部署到 GitHub Pages 后，手机上可以「添加到主屏幕」当 App 用。

> 进度、笔记、作答都只存在你自己的浏览器里（localStorage），不上传、不登录。

---

## 有什么用

| 功能 | 说明 |
| --- | --- |
| **先写再对** | 每题有作答框，写完点「对答案」；作答自动保存，刷新不丢 |
| **SM-2 间隔复习** | 答完做三档自评（忘了 / 勉强 / 熟悉），按记忆曲线决定这题几天后回来找你。到期的题进「今日复习」 |
| **错题本 / 收藏** | 一键标记，单独筛选重刷 |
| **限时模考** | 按年份抽一整套，倒计时，交卷后统一对答案；没写答案会先拦一下 |
| **统计** | 已做进度、自评正确率、连续天数、15 周热力图、分题型掌握度 |
| **每题笔记** | 记自己的坑，题卡上直接显示 |
| **备份搬家** | 导出 / 导入 JSON，换电脑或换浏览器不丢进度 |
| **打印题卷** | 「打印题目」只出题干（手写用），「含答案」连解析一起打 |
| **手机 / 深色模式** | 响应式布局，跟随系统深浅色，可调字号 |
| **快捷键** | `/` 搜索 · `j` `k` 上下题 · `a` 对答案 · `s` 收藏 · `x` 错题 · `1` `2` `3` 三档自评 |

## 怎么用

**本地**：直接双击 `index.html`（推荐 Chrome / Edge / Safari）。

**手机上**：打开部署好的网址 → 分享菜单 → 「添加到主屏幕」。之后断网也能刷（Service Worker 缓存）。

**部署到 GitHub Pages**：

```bash
git init && git add -A && git commit -m "yuwen tiku"
git remote add origin git@github.com:<你的账号>/yuwen-tiku.git
git push -u origin main
# 仓库 Settings → Pages → Source: Deploy from a branch → main / (root) → Save
```

## 改题库 / 重新构建

```bash
cd yuwen-tiku
python3 src/build.py            # data.json + special_2027.json + app.css + app.js → index.html
python3 src/make_special.py     # 只在改「期末专项」题目时跑，生成 src/special_2027.json
python3 src/make_sim_2024.py    # 只在改「2024 仿真卷」题目时跑，生成 src/sim_2024.json
```

- `src/data.json` — 272 道真题。结构：`{types:[...], items:[[题型序号, 年份, 卷别, 分值, 材料, [小题...], 答案, 解析], ...]}`
- `src/special_2027.json` — 期末专项（默写 / 梦游天姥 / 促织 / 课外小说互文），由 `make_special.py` 生成
- `src/sim_2024.json` — 2024 新课标卷·仿真卷（非真题），由 `make_sim_2024.py` 生成
- `src/app.css` / `src/app.js` — 样式与逻辑；`src/index.template.html` — 外壳
- 文本内约定：`\x01 … \x02` 表示原卷画线句（渲染为下划线），`\x03` 表示材料与题目的分界

新增题型：往 `types` 末尾加一项，题目元组的第一位填它的下标即可。

## 数据来源与致谢

- 真题：**[GAOKAO-Bench](https://github.com/OpenLMLab/GAOKAO-Bench)**（Apache-2.0），经清洗、合并、按题型归类，补充了答案与解析。
- 期末专项 30 题：本仓库自编（默写、梦游天姥、促织、课外小说《空屋》互文），仅用于复习。
- 2024 仿真卷 8 道大题 / 21 小问（答案按小题编号给出）：**仿真题，不是真题**。文言文语料出自《宋史·苏轼传》、古诗为杜甫《旅夜书怀》，均为公有领域；现代文材料（《方言退场之后》《渡口》）、语用题与作文题为自编，用于熟悉 2023 年后新课标卷的题型结构。
- **关于 2023–2025 真题**：GitHub / HuggingFace 上的语文真题整理仓库（如 `Zaxaerith/GaokaoCHN`）均无开源许可证，不可并入；有许可证的同类项目只有数学（`deekur/gaokaomath`，CC-BY-4.0）与物理。所以本仓库不收录这三年真题，只用公版古籍与自编材料做仿真卷。
- 已知缺口：没有地方卷；作文只有材料题，没有范文。

## 许可

- 本仓库代码与自编题目：[Apache-2.0](LICENSE)
- 真题内容来自 GAOKAO-Bench，遵循其 Apache-2.0 许可，见 [NOTICE](NOTICE)

仅供个人学习使用。
