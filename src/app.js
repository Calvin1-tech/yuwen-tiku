/* 语文刷题册 v2 — 复习排程 / 错题本 / 统计 / 模考
   数据：GAOKAO-Bench（Apache-2.0）+ 期末专项自编题 */
(() => {
'use strict';

/* ───────────────────────── 数据 ───────────────────────── */
const DATA = window.DATA_YW;
const TYPES = DATA.types;
const ITEMS = DATA.items.map((a, i) => ({
  id: i,
  type: a[0],
  year: String(a[1] == null ? '' : a[1]),
  paper: a[2] || '',
  score: a[3] == null ? '' : String(a[3]),
  material: a[4] || '',
  asks: a[5] || [],
  answer: a[6] || '',
  analysis: a[7] || ''
}));
const BY_ID = new Map(ITEMS.map(q => [q.id, q]));

/* ───────────────────────── 存储 ───────────────────────── */
const STORE = 'yuwen.v2';
const DEFAULT_STATE = () => ({
  prefs: { view: 'all', type: -1, year: '', q: '', fs: 15, theme: 'auto', sort: 'year', mode: 'cards' },
  mem: {},        // id -> {ef, iv, reps, due, last}
  flags: {},      // id -> {seen, done, wrong, star, note}
  drafts: {},     // id -> 作答文本
  days: {},       // 'YYYY-MM-DD' -> 当天首次揭答案的题数
  seenToday: {},  // id -> dateKey（防止同题重复计数）
  typeStats: {}   // typeIdx -> {done, right, wrong}
});
function load() {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return DEFAULT_STATE();
    const o = JSON.parse(raw);
    const s = DEFAULT_STATE();
    Object.assign(s.prefs, o.prefs || {});
    s.mem = o.mem || {}; s.flags = o.flags || {}; s.drafts = o.drafts || {};
    s.days = o.days || {}; s.seenToday = o.seenToday || {}; s.typeStats = o.typeStats || {};
    return s;
  } catch (e) { return DEFAULT_STATE(); }
}
let S = load();
let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORE, JSON.stringify(S)); }
    catch (e) { toast('本地存储写满了，请先导出备份'); }
  }, 180);
}
function flag(id) { return S.flags[id] || (S.flags[id] = {}); }
function tstat(t) { return S.typeStats[t] || (S.typeStats[t] = { done: 0, right: 0, wrong: 0 }); }

/* ───────────────────────── 时间 ───────────────────────── */
const DAY = 86400000;
const pad = n => String(n).padStart(2, '0');
function dayKey(d = new Date()) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function fmtDue(ts) {
  const d = new Date(ts); const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - today) / DAY);
  if (diff <= 0) return '今天';
  if (diff === 1) return '明天';
  if (diff < 30) return diff + ' 天后';
  return Math.round(diff / 30) + ' 个月后';
}
const dueIds = () => ITEMS.filter(q => S.mem[q.id] && S.mem[q.id].due <= Date.now()).map(q => q.id);

/* ───────────────────────── 工具 ───────────────────────── */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
/* 原卷标记：\x01…\x02 画线句，\x03 分界 */
function rich(s) {
  return esc(s)
    .replace(/\x01/g, '<u>').replace(/\x02/g, '</u>')
    .replace(/\x04/g, '<u class="wavy">').replace(/\x05/g, '</u>')
    .replace(/\x03/g, '<span class="sep"></span>');
}
/* 题干自带的「1.」「3A.」编号与徽章重复，去掉 */
function stripNo(t) {
  return String(t)
    .replace(/^\s*\d{1,2}\s*[A-DＡ-Ｄ]\s*[.．]\s*/, '')
    .replace(/^\s*\d{1,2}\s*[.．、]\s*/, '');
}
/* 解析开头的「【解析】」「解析摘要：」去掉 */
function stripAna(t) {
  return String(t).replace(/^\s*(【解析】|解析摘要[:：]?|【答案】)\s*/, '');
}
let toastTimer = 0;
function toast(msg) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
  el.textContent = msg;
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
}

/* ───────────────────────── 页签 / 下拉 ───────────────────────── */
function buildTabs() {
  const tabs = $('#tabs');
  tabs.innerHTML = '';
  const mk = (label, val, n) => {
    const b = document.createElement('button');
    b.className = 'tab'; b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(S.prefs.type === val));
    b.innerHTML = esc(label) + (n != null ? ' <span class="n">' + n + '</span>' : '');
    b.onclick = () => { S.prefs.type = val; save(); buildTabs(); render(); };
    return b;
  };
  tabs.appendChild(mk('全部', -1, null));
  TYPES.forEach((t, i) => tabs.appendChild(mk(t.short || t.name, i, ITEMS.filter(q => q.type === i).length)));
}

function buildYears() {
  const sel = $('#year');
  const years = Array.from(new Set(ITEMS.map(q => q.year).filter(Boolean)));
  const special = years.filter(y => !/^\d{4}$/.test(y));
  const nums = years.filter(y => /^\d{4}$/.test(y)).sort((a, b) => b - a);
  sel.innerHTML = '<option value="">全部年份</option>' +
    special.map(y => '<option value="' + esc(y) + '">' + esc(y) + '</option>').join('') +
    nums.map(y => '<option value="' + y + '">' + y + ' 年</option>').join('');
  sel.value = S.prefs.year;
}

/* ───────────────────────── 过滤 ───────────────────────── */
function matchView(q) {
  const f = S.flags[q.id] || {};
  switch (S.prefs.view) {
    case 'undone': return !f.seen && !f.done;
    case 'wrong': return !!f.wrong;
    case 'star': return !!f.star;
    case 'due': return !!(S.mem[q.id] && S.mem[q.id].due <= Date.now());
    default: return true;
  }
}
function filtered() {
  const kw = S.prefs.q.trim().toLowerCase();
  return ITEMS.filter(q => {
    if (S.prefs.type >= 0 && q.type !== S.prefs.type) return false;
    if (S.prefs.year && q.year !== S.prefs.year) return false;
    if (!matchView(q)) return false;
    if (kw) {
      const hay = (q.material + '\n' + q.asks.join('\n') + '\n' + q.answer + '\n' + q.analysis).toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
}

/* ───────────────────────── 卡片 ───────────────────────── */
function cardHTML(q, opts) {
  const f = S.flags[q.id] || {};
  const mem = S.mem[q.id];
  const t = TYPES[q.type] || { name: '其他', short: '其他' };
  const longMat = (q.material || '').length > 520;
  const marks = [
    f.done ? '<span class="mk done">已做</span>' : '',
    f.wrong ? '<span class="mk wrong">错题</span>' : '',
    mem && mem.due <= Date.now() ? '<span class="mk due">待复习</span>' : '',
    f.star ? '<span class="mk star">★</span>' : ''
  ].join('');
  const asks = q.asks.length
    ? '<div class="asks">' + q.asks.map((a, i) =>
        '<div class="ask"><span class="no">' + (i + 1) + '</span><div class="tx">' + rich(stripNo(a)) + '</div></div>').join('') + '</div>'
    : '';
  const ansInner = (q.answer || q.analysis)
    ? (q.answer ? '<h4>参考答案</h4><div class="ans">' + rich(q.answer) + '</div>' : '') +
      (q.analysis ? '<div class="ana"><b style="color:var(--ans-line)">解析 </b>' + rich(stripAna(q.analysis)) + '</div>' : '')
    : '<div class="ans" style="color:var(--text-3)">题库中这道题没有附带答案</div>';
  const draft = S.drafts[q.id] || '';
  const exam = opts && opts.exam;

  return '<article class="q" data-id="' + q.id + '" tabindex="-1">' +
    '<div class="qhead">' +
      '<span class="tag t">' + esc(t.short || t.name) + '</span>' +
      '<span class="meta">' + esc([q.year, q.paper, q.score ? q.score + ' 分' : ''].filter(Boolean).join(' · ')) + '</span>' +
      '<span class="marks">' + marks + '</span>' +
    '</div>' +
    (q.material ? '<div class="material' + (longMat ? ' clip' : '') + '">' + rich(q.material) + '</div>' +
      (longMat ? '<button class="mat-toggle" type="button">展开全文 ▾</button>' : '') : '') +
    asks +
    '<div class="work">' +
      '<textarea class="draft" rows="2" placeholder="先自己写答案，再对答案（自动保存）"></textarea>' +
      (exam ? '' :
      '<div class="actions">' +
        '<button class="btn primary reveal" type="button">' + (f.seen ? '再看答案' : '对答案') + '</button>' +
        '<button class="btn star' + (f.star ? ' on' : '') + '" type="button">' + (f.star ? '★ 已收藏' : '☆ 收藏') + '</button>' +
        '<button class="btn danger wrong' + (f.wrong ? ' on' : '') + '" type="button">' + (f.wrong ? '✗ 在错题本' : '✗ 记入错题') + '</button>' +
        '<button class="btn note" type="button">✎ 笔记</button>' +
        '<span class="grades"><span class="lbl">自评</span>' +
          '<button class="grade g0" type="button" data-g="0">忘了</button>' +
          '<button class="grade g1" type="button" data-g="1">勉强</button>' +
          '<button class="grade g2" type="button" data-g="2">熟悉</button>' +
        '</span>' +
      '</div>') +
      (f.note ? '<div class="note-box">' + esc(f.note) + '</div>' : '') +
      '<div class="answer"' + (f.seen ? '' : ' hidden') + '>' + ansInner + '</div>' +
    '</div>' +
  '</article>';
}

/* ───────────────────────── 卷面（试卷排版）───────────── */
const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四'];
function paperHTML(list) {
  const t = S.prefs.type >= 0 ? TYPES[S.prefs.type] : null;
  const subTotal = list.reduce((n, q) => n + (q.asks.length || 1), 0);
  const sum = list.reduce((n, q) => n + (parseFloat(q.score) || 0), 0);
  const years = [...new Set(list.map(q => q.year).filter(Boolean))];
  const onlyType = t && list.length && list.every(q => q.type === S.prefs.type);
  const title = (years.length === 1 ? years[0] + ' 年 ' : '') +
    (onlyType ? String(t.name).replace(/^\d{4}\s*/, '') : '语文试卷');
  const head = '<div class="ps-head">' +
    '<h2>' + esc(title) + '</h2>' +
    '<div class="ps-sub">共 ' + subTotal + ' 小题' + (sum ? ' · 满分 ' + sum + ' 分' : '') + '</div>' +
    '<div class="ps-fields"><span>姓名<i></i></span><span>班级<i></i></span><span>得分<i></i></span></div>' +
    '</div>';

  /* 按题型分节，保持出现顺序 */
  const secs = [];
  const idx = new Map();
  list.forEach(q => {
    if (!idx.has(q.type)) { idx.set(q.type, secs.length); secs.push({ type: q.type, items: [] }); }
    secs[idx.get(q.type)].items.push(q);
  });

  let n = 1;
  const body = secs.map((sec, si) => {
    const tt = TYPES[sec.type] || { name: '其他' };
    const secScore = sec.items.reduce((a, q) => a + (parseFloat(q.score) || 0), 0);
    const secQs = sec.items.reduce((a, q) => a + (q.asks.length || 1), 0);
    let h = '<section class="ps-sec">';
    if (secs.length > 1) {
      h += '<h3 class="ps-sec-h"><span>' + CN_NUM[si] + '、' + esc(tt.name) + '</span>' +
        '<span class="ps-sec-score">（本题共 ' + secQs + ' 小题，' + secScore + ' 分）</span></h3>';
    }
    h += sec.items.map(q => {
      const f = S.flags[q.id] || {};
      const from = n;
      const cnt = q.asks.length || 1;
      const longMat = false;                     /* 卷面一律显示全文 */
      const scoreTxt = q.score ? '<span class="p-score">（本题 ' + cnt + ' 小题，' + esc(q.score) + ' 分）</span>' : '';
      let it = '<article class="q paper-q" data-id="' + q.id + '" tabindex="-1">';
      if (q.material) {
        it += '<div class="p-instr">' + (cnt > 1
          ? '阅读下面的文字，完成 ' + from + '～' + (from + cnt - 1) + ' 题。'
          : '阅读下面的材料，完成第 ' + from + ' 题。') + scoreTxt + '</div>';
        it += '<div class="material"><p>' + rich(q.material).replace(/<br\s*\/?>\s*<br\s*\/?>/gi, '</p><p>') + '</p></div>';
      }
      it += '<div class="p-asks">' + (q.asks.length ? q.asks.map(a =>
        '<div class="p-q"><span class="pnum">' + (n++) + '．</span><div class="ptx">' + rich(stripNo(a)) + '</div></div>').join('')
        : '<div class="p-q"><span class="pnum">' + (n++) + '．</span><div class="ptx">（本题无题干）</div></div>') + '</div>';
      it += '<div class="p-foot"><button class="btn link reveal" type="button">' + (f.seen ? '收起答案' : '对答案') + '</button>' +
        (cnt > 1 ? '' : '') + '</div>';
      const ansInner = (q.answer || q.analysis)
        ? (q.answer ? '<h4>参考答案</h4><div class="ans">' + rich(q.answer) + '</div>' : '') +
          (q.analysis ? '<div class="ana"><b style="color:var(--ans-line)">解析 </b>' + rich(stripAna(q.analysis)) + '</div>' : '')
        : '<div class="ans" style="color:var(--text-3)">题库中这道题没有附带答案</div>';
      it += '<div class="answer"' + (f.seen ? '' : ' hidden') + '>' + ansInner +
        '<div class="actions">' +
          '<button class="btn star' + (f.star ? ' on' : '') + '" type="button">' + (f.star ? '★ 已收藏' : '☆ 收藏') + '</button>' +
          '<button class="btn danger wrong' + (f.wrong ? ' on' : '') + '" type="button">' + (f.wrong ? '✗ 在错题本' : '✗ 记入错题') + '</button>' +
          '<button class="btn note" type="button">✎ 笔记</button>' +
          '<span class="grades"><span class="lbl">自评</span>' +
            '<button class="grade g0" type="button" data-g="0">忘了</button>' +
            '<button class="grade g1" type="button" data-g="1">勉强</button>' +
            '<button class="grade g2" type="button" data-g="2">熟悉</button>' +
          '</span>' +
        '</div></div>';
      it += '</article>';
      return it;
    }).join('');
    return h + '</section>';
  }).join('');

  return head + body + '<div class="ps-end">— 卷 终 —</div>';
}

/* ───────────────────────── 渲染 ───────────────────────── */
let visible = [];
function showList() {
  $('#board').style.display = 'none';
  $('#list').style.display = '';
  $('#filterbar').style.display = '';
  $('#summary').style.display = '';
  $('#tools').style.display = '';
}
function render() {
  showList();
  const list = $('#list');
  list.classList.toggle('paper', S.prefs.mode === 'paper');
  visible = filtered();
  $('#summary').innerHTML = summaryHTML();
  syncChips();

  if (S.prefs.mode === 'paper') {
    list.innerHTML = visible.length ? paperHTML(visible) : '<div class="empty">' + emptyText() + '</div>';
    return;
  }

  if (!visible.length) {
    list.innerHTML = '<div class="empty">' + emptyText() + '</div>';
    return;
  }

  let html = '';
  if (S.prefs.view === 'due') {
    html = '<h2 class="yearhead">今天该复习 · ' + visible.length + ' 题</h2>';
    html += visible.map(q => cardHTML(q)).join('');
  } else {
    const groups = new Map();
    visible.forEach(q => { const k = q.year || '其他'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q); });
    const keys = Array.from(groups.keys()).sort((a, b) => {
      const na = /^\d{4}$/.test(a), nb = /^\d{4}$/.test(b);
      if (na && nb) return b.localeCompare(a);
      if (na) return -1; if (nb) return 1;
      return a.localeCompare(b);
    });
    keys.forEach(k => {
      html += '<h2 class="yearhead">' + esc(k) + ' · ' + groups.get(k).length + ' 题</h2>';
      html += groups.get(k).map(q => cardHTML(q)).join('');
    });
  }
  list.innerHTML = html;
  /* 回填作答文本（不用转义进 HTML） */
  visible.forEach(q => {
    const ta = $('article.q[data-id="' + q.id + '"] .draft');
    if (ta && S.drafts[q.id]) { ta.value = S.drafts[q.id]; ta.classList.add('filled'); }
  });
}

function summaryHTML() {
  const total = ITEMS.length;
  const done = ITEMS.filter(q => S.flags[q.id] && (S.flags[q.id].done || S.flags[q.id].seen)).length;
  const due = dueIds().length;
  const today = S.days[dayKey()] || 0;
  const dueCue = due > 0 ? ' <button id="go-due" style="border:0;background:var(--accent-weak);color:var(--accent);border-radius:999px;padding:2px 9px;font-size:.76rem;font-weight:600;cursor:pointer">该复习了 →</button>' : '';
  return '<span><b>' + total + '</b> 题</span><span>已做 <b>' + done + '</b></span>' +
    '<span>今日到期 <b>' + due + '</b></span><span>今天刷了 <b>' + today + '</b></span>' + dueCue;
}

function syncChips() {
  const map = { undone: '只看没做过', wrong: '错题本', star: '收藏', due: '今日复习' };
  Object.keys(map).forEach(k => {
    const b = $('#chip-' + k);
    if (!b) return;
    b.setAttribute('aria-pressed', String(S.prefs.view === k));
    let n = '';
    if (k === 'wrong') n = ITEMS.filter(q => S.flags[q.id] && S.flags[q.id].wrong).length;
    if (k === 'star') n = ITEMS.filter(q => S.flags[q.id] && S.flags[q.id].star).length;
    if (k === 'due') n = dueIds().length;
    b.innerHTML = esc(map[k]) + (n ? ' <span class="n">' + n + '</span>' : '');
  });
  const all = $('#chip-all');
  all.setAttribute('aria-pressed', String(S.prefs.view === 'all'));
}

function emptyText() {
  switch (S.prefs.view) {
    case 'due': return '今天没有到期的题 🎉<br>去「全部」里继续刷，积累卡片。';
    case 'wrong': return '错题本还是空的。<br>做错的题点一下「✗ 记入错题」就会出现在这里。';
    case 'star': return '还没有收藏的题。<br>值得反复看的题点「☆ 收藏」。';
    case 'undone': return '这个范围的题都做过了。<br>换题型或年份看看。';
    default: return '没有匹配的题。<br>试试换关键词或清空筛选。';
  }
}

/* ───────────────────────── 交互 ───────────────────────── */
function touchDay(id) {
  const k = dayKey();
  if (S.seenToday[id] === k) return;
  S.seenToday[id] = k;
  S.days[k] = (S.days[k] || 0) + 1;
}

function reveal(card) {
  const id = +card.dataset.id;
  const ans = card.querySelector('.answer');
  if (!ans) return;
  const f = flag(id);
  const wasSeen = !!f.seen;
  const paperMode = card.classList.contains('paper-q');
  if (paperMode && !ans.hidden) {                    /* 卷面里再点一次 = 收起 */
    ans.hidden = true;
    const b = card.querySelector('.reveal');
    if (b) b.textContent = '对答案';
    return;
  }
  f.seen = 1;
  if (!wasSeen) touchDay(id);
  ans.hidden = false;
  ans.style.animation = 'none';
  void ans.offsetWidth;
  ans.style.animation = '';
  const btn = card.querySelector('.reveal');
  if (btn) btn.textContent = '再看答案';
  save(); refreshMarks(card); renderSummaryOnly();
}

function refreshMarks(card) {
  const q = BY_ID.get(+card.dataset.id); if (!q) return;
  const f = S.flags[q.id] || {};
  const mem = S.mem[q.id];
  const marks = [
    f.done ? '<span class="mk done">已做</span>' : '',
    f.wrong ? '<span class="mk wrong">错题</span>' : '',
    mem && mem.due <= Date.now() ? '<span class="mk due">待复习</span>' : '',
    f.star ? '<span class="mk star">★</span>' : ''
  ].join('');
  const m = card.querySelector('.marks'); if (m) m.innerHTML = marks;
  const sb = card.querySelector('.star');
  if (sb) { sb.classList.toggle('on', !!f.star); sb.textContent = f.star ? '★ 已收藏' : '☆ 收藏'; }
  const wb = card.querySelector('.wrong');
  if (wb) { wb.classList.toggle('on', !!f.wrong); wb.textContent = f.wrong ? '✗ 在错题本' : '✗ 记入错题'; }
}
function renderSummaryOnly() {
  const s = $('#summary'); if (s) s.innerHTML = summaryHTML();
  syncChips();
}

/* SM-2 简化版：三档自评 → 下次到期时间 */
function review(id, g) {
  const st = S.mem[id] || { ef: 2.5, iv: 0, reps: 0 };
  const q = g === 0 ? 2 : g === 1 ? 3 : 5;
  if (q < 3) { st.reps = 0; st.iv = 1; }
  else {
    if (st.reps === 0) st.iv = 1;
    else if (st.reps === 1) st.iv = 6;
    else st.iv = Math.round(Math.max(1, st.iv) * (st.ef || 2.5));
    st.reps++;
  }
  st.ef = Math.min(3, Math.max(1.3, (st.ef || 2.5) + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))));
  st.last = Date.now();
  st.due = Date.now() + st.iv * DAY;
  S.mem[id] = st;

  const f = flag(id);
  f.done = 1; f.seen = 1;
  if (g === 0) f.wrong = 1;
  const q0 = BY_ID.get(id);
  if (q0) {
    const ts = tstat(q0.type);
    ts.done++;
    if (g >= 1) ts.right++; else ts.wrong++;
  }
  touchDay(id);
  save();
  return st;
}

function attachListEvents() {
  const list = $('#list');
  list.addEventListener('click', ev => {
    const card = ev.target.closest('article.q');
    if (!card) return;
    const id = +card.dataset.id;

    if (ev.target.closest('.mat-toggle')) {
      const mat = card.querySelector('.material');
      const on = mat.classList.toggle('clip');
      ev.target.textContent = on ? '展开全文 ▾' : '收起 ▴';
      return;
    }
    if (ev.target.closest('.reveal')) { reveal(card); return; }
    if (ev.target.closest('.star')) { const f = flag(id); f.star = f.star ? 0 : 1; save(); refreshMarks(card); syncChips(); return; }
    if (ev.target.closest('.wrong')) { const f = flag(id); f.wrong = f.wrong ? 0 : 1; save(); refreshMarks(card); syncChips(); if (S.prefs.view === 'wrong') render(); return; }
    if (ev.target.closest('.note')) { openNote(id); return; }
    const g = ev.target.closest('.grade');
    if (g) {
      const gv = +g.dataset.g;
      const st = review(id, gv);
      card.querySelectorAll('.grade').forEach(b => b.classList.toggle('sel', +b.dataset.g === gv));
      refreshMarks(card);
      renderSummaryOnly();
      toast(gv === 0 ? '没记住 · ' + fmtDue(st.due) + '再来' : gv === 1 ? '有点悬 · ' + fmtDue(st.due) + '再见' : '记住了 · ' + fmtDue(st.due) + '再见');
      if (S.prefs.view === 'due') {
        card.style.transition = 'opacity .25s, transform .25s';
        card.style.opacity = '0'; card.style.transform = 'translateX(24px)';
        setTimeout(() => { const rest = dueIds().length; if (!rest) render(); else card.remove(); }, 240);
      }
      return;
    }
  });

  list.addEventListener('input', ev => {
    if (!ev.target.classList.contains('draft')) return;
    const card = ev.target.closest('article.q');
    const id = +card.dataset.id;
    const v = ev.target.value;
    if (v.trim()) { S.drafts[id] = v; ev.target.classList.add('filled'); }
    else { delete S.drafts[id]; ev.target.classList.remove('filled'); }
    save();
  });

  /* 点击卡片 = 聚焦 */
  list.addEventListener('focusin', ev => {
    const card = ev.target.closest('article.q');
    if (card) setFocus(+card.dataset.id, false);
  });
}

/* ───────────────────────── 键盘 ───────────────────────── */
let focusId = null;
function setFocus(id, scroll = true) {
  focusId = id;
  $$('article.q').forEach(c => c.classList.toggle('focus', +c.dataset.id === id));
  if (scroll) {
    const el = $('article.q[data-id="' + id + '"]');
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}
function moveFocus(delta) {
  if (!visible.length) return;
  let i = visible.findIndex(q => q.id === focusId);
  if (i < 0) i = -1;
  i = Math.min(visible.length - 1, Math.max(0, i + delta));
  setFocus(visible[i].id);
}
function attachKeys() {
  document.addEventListener('keydown', ev => {
    const tag = (ev.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      if (ev.key === 'Escape') ev.target.blur();
      return;
    }
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.key === '/') { ev.preventDefault(); $('#q').focus(); return; }
    if (!visible.length) return;
    if (ev.key === 'j') { ev.preventDefault(); moveFocus(1); }
    else if (ev.key === 'k') { ev.preventDefault(); moveFocus(-1); }
    else if (ev.key === 'a' || ev.key === 'Enter') {
      if (!focusId) return;
      const card = $('article.q[data-id="' + focusId + '"]');
      if (card) { ev.preventDefault(); reveal(card); }
    } else if (ev.key === 's') {
      if (!focusId) return;
      const card = $('article.q[data-id="' + focusId + '"]');
      if (card) { ev.preventDefault(); card.querySelector('.star')?.click(); }
    } else if (ev.key === 'x') {
      if (!focusId) return;
      const card = $('article.q[data-id="' + focusId + '"]');
      if (card) { ev.preventDefault(); card.querySelector('.wrong')?.click(); }
    } else if (ev.key === '1' || ev.key === '2' || ev.key === '3') {
      if (!focusId) return;
      const card = $('article.q[data-id="' + focusId + '"]');
      const g = card && card.querySelector('.grade[data-g="' + (+ev.key - 1) + '"]');
      if (g) { ev.preventDefault(); g.click(); }
    }
  });
}

/* ───────────────────────── 笔记弹层 ───────────────────────── */
function openNote(id) {
  const f = flag(id);
  const q = BY_ID.get(id);
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' +
    '<h3>笔记 · ' + esc((TYPES[q.type] || {}).short || '') + ' ' + esc(q.year) + '</h3>' +
    '<p class="hint">记下这道题的坑、自己的话、下次要注意的点。只存在这台设备上。</p>' +
    '<textarea>' + esc(f.note || '') + '</textarea>' +
    '<div class="foot"><button class="btn" data-x="cancel">取消</button>' +
    '<button class="btn danger" data-x="clear">清空</button>' +
    '<button class="btn primary" data-x="save">保存</button></div></div>';
  document.body.appendChild(scrim);
  const ta = scrim.querySelector('textarea');
  ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  const close = () => scrim.remove();
  scrim.addEventListener('click', ev => {
    if (ev.target === scrim) return close();
    const b = ev.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'cancel') close();
    if (b.dataset.x === 'clear') { delete f.note; save(); close(); render(); toast('笔记已清空'); }
    if (b.dataset.x === 'save') {
      const v = ta.value.trim();
      if (v) f.note = v; else delete f.note;
      save(); close(); render(); toast(v ? '笔记已保存' : '空笔记不保存');
    }
  });
  document.addEventListener('keydown', function onEsc(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onEsc); }
  });
}

/* ───────────────────────── 统计面板 ───────────────────────── */
function statsHTML() {
  const total = ITEMS.length;
  const done = ITEMS.filter(q => S.flags[q.id] && (S.flags[q.id].done || S.flags[q.id].seen)).length;
  const wrong = ITEMS.filter(q => S.flags[q.id] && S.flags[q.id].wrong).length;
  const star = ITEMS.filter(q => S.flags[q.id] && S.flags[q.id].star).length;
  let right = 0, tries = 0;
  Object.values(S.typeStats).forEach(t => { right += t.right; tries += t.right + t.wrong; });
  const acc = tries ? Math.round(right / tries * 100) : 0;
  const today = S.days[dayKey()] || 0;

  /* 连续天数 */
  let streak = 0;
  for (let i = 0; i < 400; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    if ((S.days[dayKey(d)] || 0) > 0) streak++;
    else if (i > 0) break;
  }

  /* 热力图：最近 15 周 */
  const weeks = 15;
  const end = new Date(); end.setHours(0, 0, 0, 0);
  const start = new Date(end.getTime() - (weeks * 7 - 1) * DAY);
  const shift = (start.getDay() + 6) % 7; // 周一为 0
  start.setDate(start.getDate() - shift);
  let cells = '';
  for (let w = 0; w < weeks + 1; w++) {
    let col = '<div class="col">';
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start.getTime() + (w * 7 + d) * DAY);
      const n = S.days[dayKey(dt)] || 0;
      const lv = n === 0 ? 0 : n < 4 ? 1 : n < 8 ? 2 : n < 15 ? 3 : 4;
      const fut = dt > end;
      col += '<i' + (fut ? ' style="opacity:.25"' : '') + (lv ? ' data-l="' + lv + '"' : '') +
        ' title="' + dayKey(dt) + ' · ' + n + ' 题"></i>';
    }
    cells += col + '</div>';
  }

  const rows = TYPES.map((t, i) => {
    const all = ITEMS.filter(q => q.type === i);
    const d = all.filter(q => S.flags[q.id] && (S.flags[q.id].done || S.flags[q.id].seen)).length;
    const ts = S.typeStats[i] || { right: 0, wrong: 0 };
    const tr = ts.right + ts.wrong;
    const acc2 = tr ? Math.round(ts.right / tr * 100) : null;
    const pct = all.length ? Math.round(d / all.length * 100) : 0;
    return '<tr><td>' + esc(t.short || t.name) + '</td><td>' + d + '/' + all.length + '</td>' +
      '<td><div class="bar-wrap"><i style="width:' + pct + '%"></i></div></td>' +
      '<td>' + (acc2 == null ? '—' : acc2 + '%') + '</td></tr>';
  }).join('');

  return '<div class="panel"><h3>进度总览</h3>' +
    '<div class="kpis">' +
      '<div class="kpi"><b>' + done + '</b><span>已做 / ' + total + '</span></div>' +
      '<div class="kpi"><b>' + acc + '%</b><span>自评正确率</span></div>' +
      '<div class="kpi"><b>' + today + '</b><span>今天刷了</span></div>' +
      '<div class="kpi"><b>' + streak + '</b><span>连续天数</span></div>' +
      '<div class="kpi"><b>' + wrong + '</b><span>错题本</span></div>' +
      '<div class="kpi"><b>' + star + '</b><span>收藏</span></div>' +
    '</div></div>' +
    '<div class="panel"><h3>刷题热力图 · 最近 15 周</h3><div class="heat">' + cells + '</div>' +
      '<div class="heat-legend">少 <i style="width:12px;height:12px;border-radius:3px;background:var(--surface-3)"></i>' +
      '<i style="width:12px;height:12px;border-radius:3px;background:rgba(10,132,255,.25)"></i>' +
      '<i style="width:12px;height:12px;border-radius:3px;background:rgba(10,132,255,.45)"></i>' +
      '<i style="width:12px;height:12px;border-radius:3px;background:rgba(10,132,255,.7)"></i>' +
      '<i style="width:12px;height:12px;border-radius:3px;background:rgba(10,132,255,1)"></i> 多</div></div>' +
    '<div class="panel"><h3>分题型掌握度</h3><table class="tbl"><thead><tr>' +
      '<th>题型</th><th>已做</th><th>进度</th><th>正确率</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<div class="panel"><h3>怎么用</h3><p class="hint" style="margin:0">' +
      '先自己写答案 → 对答案 → 三档自评（忘了 / 勉强 / 熟悉）。自评决定这道题下次什么时候回来找你：' +
      '「忘了」明天就回来，「熟悉」隔 6 天、之后 15 天、40 天左右。到期的题进「今日复习」。' +
      '<br>快捷键：/ 搜索 · j k 上下题 · a 对答案 · s 收藏 · x 错题 · 1 2 3 三档自评。</p></div>';
}

function renderStats() {
  $('#board').innerHTML = statsHTML();
  $('#board').style.display = '';
  $('#list').style.display = 'none';
  $('#filterbar').style.display = 'none';
  $('#summary').style.display = 'none';
}
function hideStats() { showList(); }

/* ───────────────────────── 模考 ───────────────────────── */
let exam = null; // {ids, idx, end, timer}
function openExamSetup() {
  const years = Array.from(new Set(ITEMS.map(q => q.year).filter(y => /^\d{4}$/.test(y)))).sort((a, b) => b - a);
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' +
    '<h3>限时模考</h3><p class="hint">按年份抽一整套题，倒计时内不许看答案，交卷后统一对答案。</p>' +
    '<div class="row"><span>年份</span><select id="ex-year">' +
      years.map(y => '<option value="' + y + '">' + y + ' 年</option>').join('') + '</select></div>' +
    '<div class="row"><span>时长</span><select id="ex-min">' +
      '<option value="90">90 分钟（期末同款）</option><option value="120">120 分钟</option>' +
      '<option value="150">150 分钟（高考）</option><option value="45">45 分钟（半卷）</option></select></div>' +
    '<div class="row"><span>范围</span><span class="sub" id="ex-count"></span></div>' +
    '<div class="foot"><button class="btn" data-x="cancel">取消</button>' +
    '<button class="btn primary" data-x="go">开始</button></div></div>';
  document.body.appendChild(scrim);
  const upd = () => {
    const y = scrim.querySelector('#ex-year').value;
    scrim.querySelector('#ex-count').textContent = ITEMS.filter(q => q.year === y).length + ' 题';
  };
  scrim.querySelector('#ex-year').onchange = upd; upd();
  scrim.addEventListener('click', ev => {
    if (ev.target === scrim) return scrim.remove();
    const b = ev.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'cancel') return scrim.remove();
    const y = scrim.querySelector('#ex-year').value;
    const mins = +scrim.querySelector('#ex-min').value;
    scrim.remove();
    startExam(ITEMS.filter(q => q.year === y).map(q => q.id), mins);
  });
}

function startExam(ids, mins) {
  exam = { ids: ids, idx: 0, end: Date.now() + mins * 60000, mins: mins };
  $('#exam-bar').classList.add('on');
  renderExam();
  clearInterval(window.__exTimer);
  window.__exTimer = setInterval(tickExam, 1000);
  tickExam();
  toast('开考，' + mins + ' 分钟');
}
function tickExam() {
  if (!exam) return;
  const left = exam.end - Date.now();
  const clock = $('#ex-clock');
  if (!clock) return;
  const neg = left < 0;
  const s = Math.max(0, Math.floor(Math.abs(left) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
  clock.textContent = (neg ? '-' : '') + (h ? h + ':' : '') + pad(m) + ':' + pad(sec);
  clock.classList.toggle('urgent', left < 5 * 60000);
  if (neg) { clearInterval(window.__exTimer); submitExam(true); }
}
function renderExam() {
  hideStatsForExam();
  const q = BY_ID.get(exam.ids[exam.idx]);
  $('#list').innerHTML = cardHTML(q, { exam: true }) +
    '<div class="actions" style="justify-content:space-between;margin:18px 0">' +
      '<button class="btn" id="ex-prev"' + (exam.idx === 0 ? ' disabled style="opacity:.4"' : '') + '>← 上一题</button>' +
      '<span class="meta">第 ' + (exam.idx + 1) + ' / ' + exam.ids.length + ' 题</span>' +
      '<button class="btn primary" id="ex-next">' + (exam.idx === exam.ids.length - 1 ? '交卷' : '下一题 →') + '</button>' +
    '</div>';
  const ta = $('#list .draft');
  if (ta && S.drafts[q.id]) { ta.value = S.drafts[q.id]; ta.classList.add('filled'); }
  $('#ex-pos').textContent = (exam.idx + 1) + ' / ' + exam.ids.length;
  $('#ex-prev').onclick = () => { if (exam.idx > 0) { exam.idx--; renderExam(); } };
  $('#ex-next').onclick = () => {
    if (exam.idx === exam.ids.length - 1) submitExam(false);
    else { exam.idx++; renderExam(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  };
}
function hideStatsForExam() {
  $('#board').style.display = 'none';
  $('#list').style.display = '';
  $('#filterbar').style.display = 'none';
  $('#summary').style.display = 'none';
}
function submitExam(auto) {
  const answered = exam.ids.filter(id => (S.drafts[id] || '').trim()).length;
  const total = exam.ids.length;
  if (!auto && answered < total && !confirm('还有 ' + (total - answered) + ' 题没写答案（' + answered + '/' + total + '），仍然交卷？')) return;
  const used = Math.round((exam.mins * 60000 - Math.max(0, exam.end - Date.now())) / 60000);
  clearInterval(window.__exTimer);
  /* 交卷 = 全部标记已看答案，进入逐题自评 */
  exam.ids.forEach(id => { const f = flag(id); f.seen = 1; f.done = 1; touchDay(id); });
  save();
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  const rate = Math.round(answered / total * 100);
  scrim.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' +
    '<h3>交卷</h3><p class="hint">作答率 ' + rate + '%（' + answered + '/' + total + '）· 用时约 ' + used + ' 分钟</p>' +
    '<p class="hint">接下来逐题对答案、三档自评，系统会按记忆曲线把错题排回来。</p>' +
    '<div class="foot"><button class="btn primary" data-x="ok">看答案并自评</button></div></div>';
  document.body.appendChild(scrim);
  scrim.querySelector('[data-x]').onclick = () => {
    scrim.remove(); endExam();
  };
}
function endExam() {
  exam = null;
  clearInterval(window.__exTimer);
  $('#exam-bar').classList.remove('on');
  showList();
  S.prefs.view = 'undone';
  render();
  window.scrollTo({ top: 0 });
}

/* ───────────────────────── 设置 / 导入导出 / 打印 ───────────────────────── */
function openSettings() {
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' +
    '<h3>设置</h3><p class="hint">进度、笔记、作答都存在这台设备的浏览器里；换设备用「导出备份」搬过去。</p>' +
    '<div class="row"><span>主题</span><span class="seg" id="seg-theme">' +
      '<button data-v="auto" aria-pressed="' + (S.prefs.theme === 'auto') + '">跟随系统</button>' +
      '<button data-v="light" aria-pressed="' + (S.prefs.theme === 'light') + '">浅色</button>' +
      '<button data-v="dark" aria-pressed="' + (S.prefs.theme === 'dark') + '">深色</button></span></div>' +
    '<div class="row"><span>字号</span><span class="seg" id="seg-fs">' +
      '<button data-v="14" aria-pressed="' + (S.prefs.fs === 14) + '">小</button>' +
      '<button data-v="15" aria-pressed="' + (S.prefs.fs === 15) + '">标准</button>' +
      '<button data-v="17" aria-pressed="' + (S.prefs.fs === 17) + '">大</button></span></div>' +
    '<div class="row"><span>打印题卷<span class="sub" style="display:block">只出题目，适合打印出来手写</span></span>' +
      '<span><button class="btn" data-x="print-q">打印题目</button> <button class="btn" data-x="print-a">含答案</button></span></div>' +
    '<div class="row"><span>备份<span class="sub" style="display:block">导出 JSON，换设备导入</span></span>' +
      '<span><button class="btn" data-x="export">导出</button> <button class="btn" data-x="import">导入</button></span></div>' +
    '<div class="row"><span>清空进度<span class="sub" style="display:block">笔记、错题、复习排程全部删除</span></span>' +
      '<button class="btn danger" data-x="reset">清空</button></div>' +
    '<div class="row"><span>关于</span><span class="sub" style="text-align:right">题库 2010–2022 全国卷来自 GAOKAO-Bench（Apache-2.0）<br>期末专项为自编题</span></div>' +
    '<div class="foot"><button class="btn primary" data-x="close">完成</button></div></div>';
  document.body.appendChild(scrim);

  const applyTheme = v => {
    S.prefs.theme = v; save();
    document.documentElement.dataset.theme = v === 'auto' ? '' : v;
    if (v === 'auto') document.documentElement.removeAttribute('data-theme');
  };
  scrim.querySelector('#seg-theme').onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    applyTheme(b.dataset.v);
    scrim.querySelectorAll('#seg-theme button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  };
  scrim.querySelector('#seg-fs').onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    S.prefs.fs = +b.dataset.v; save();
    document.documentElement.style.setProperty('--fs', S.prefs.fs + 'px');
    scrim.querySelectorAll('#seg-fs button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  };
  scrim.addEventListener('click', ev => {
    if (ev.target === scrim) return scrim.remove();
    const b = ev.target.closest('[data-x]'); if (!b) return;
    const x = b.dataset.x;
    if (x === 'close') scrim.remove();
    if (x === 'print-q') { document.body.classList.add('hide-answers'); scrim.remove(); doPrint(); }
    if (x === 'print-a') { document.body.classList.remove('hide-answers'); scrim.remove(); doPrint(); }
    if (x === 'export') exportJSON();
    if (x === 'import') importJSON();
    if (x === 'reset') {
      if (!confirm('确定清空全部进度、笔记和复习排程？这个操作不能撤销。')) return;
      S = DEFAULT_STATE(); localStorage.removeItem(STORE); scrim.remove();
      document.documentElement.style.setProperty('--fs', S.prefs.fs + 'px');
      buildTabs(); render(); toast('已清空');
    }
  });
}
function doPrint() {
  if (S.prefs.view === 'due' || S.prefs.view === 'wrong') {
    toast('正在打印当前筛选结果');
  }
  setTimeout(() => window.print(), 120);
}
function exportJSON() {
  const blob = new Blob([JSON.stringify({ v: 2, savedAt: new Date().toISOString(), state: S }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = '语文刷题备份-' + dayKey() + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('已导出备份文件');
}
function importJSON() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = () => {
    const file = inp.files && inp.files[0]; if (!file) return;
    const fr = new FileReader();
    fr.onload = () => {
      try {
        const o = JSON.parse(fr.result);
        const st = o.state || o;
        if (!st || typeof st !== 'object' || !st.prefs) throw new Error('格式不对');
        S = Object.assign(DEFAULT_STATE(), st);
        save(); buildTabs(); render(); toast('已导入备份');
      } catch (e) { alert('导入失败：不是本应用的备份文件'); }
    };
    fr.readAsText(file);
  };
  inp.click();
}

/* ───────────────────────── 启动 ───────────────────────── */
function init() {
  document.documentElement.style.setProperty('--fs', S.prefs.fs + 'px');
  if (S.prefs.theme && S.prefs.theme !== 'auto') document.documentElement.dataset.theme = S.prefs.theme;

  buildTabs(); buildYears();
  const ySel = $('#year');
  ySel.onchange = () => { S.prefs.year = ySel.value; save(); render(); };
  const qIn = $('#q');
  qIn.value = S.prefs.q;
  let t = 0;
  qIn.oninput = () => { clearTimeout(t); t = setTimeout(() => { S.prefs.q = qIn.value; save(); render(); }, 160); };

  $('#chip-all').onclick = () => { S.prefs.view = 'all'; save(); render(); };
  ['undone', 'wrong', 'star', 'due'].forEach(k => {
    const el = $('#chip-' + k);
    if (el) el.onclick = () => { S.prefs.view = S.prefs.view === k ? 'all' : k; save(); render(); };
  });
  $('#tab-stats').onclick = () => { hideStats(); renderStats(); };
  $('#tab-practice').onclick = () => { hideStats(); S.prefs.mode = 'cards'; save(); render(); };
  $('#tab-paper').onclick = () => { hideStats(); S.prefs.mode = 'paper'; save(); render(); };
  $('#tab-exam').onclick = () => { hideStats(); openExamSetup(); };
  $('#btn-settings').onclick = openSettings;

  $('#exam-bar').addEventListener('click', ev => {
    const b = ev.target.closest('[data-x]'); if (!b) return;
    if (b.dataset.x === 'submit') submitExam(false);
    if (b.dataset.x === 'quit') { if (confirm('退出模考？本卷不计入统计。')) { clearInterval(window.__exTimer); exam = null; $('#exam-bar').classList.remove('on'); render(); } }
  });

  attachListEvents();
  attachKeys();
  document.addEventListener('click', ev => {
    if (ev.target.closest('#go-due')) { S.prefs.view = 'due'; save(); render(); }
  });
  render();

  /* PWA */
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

document.addEventListener('DOMContentLoaded', init);
})();
