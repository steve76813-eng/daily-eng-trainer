"use strict";
/* Daily Eng Trainer public site — layout matched to the original site.
   All speechSynthesis access is guarded: when TTS is unavailable the
   article still renders fully, with voice controls disabled. */

const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function getSynth() {
  try {
    if (typeof window !== "undefined" && "speechSynthesis" in window && window.speechSynthesis &&
        typeof window.SpeechSynthesisUtterance === "function") {
      return window.speechSynthesis;
    }
  } catch (e) { /* fall through */ }
  return null;
}

/* Irregular inflected forms -> lemma, for mapping a marked word in the
   text back to its vocabulary drawer entry. */
const IRREGULAR = {
  caught: "catch", fell: "fall", built: "build", took: "take", taught: "teach",
  bought: "buy", brought: "bring", thought: "think", found: "find", lost: "lose",
  paid: "pay", sold: "sell", told: "tell", kept: "keep", slept: "sleep",
  wore: "wear", won: "win", ran: "run", grew: "grow", drove: "drive",
  rode: "ride", wrote: "write", spoke: "speak", broke: "break", chose: "choose",
  went: "go", came: "come", saw: "see", gave: "give", made: "make",
  children: "child", people: "person", men: "man", women: "woman",
  feet: "foot", teeth: "tooth", mice: "mouse", geese: "goose",
  better: "good", best: "good", worse: "bad", worst: "bad",
  died: "die", dying: "die", lying: "lie", tying: "tie",
  burnt: "burn", learnt: "learn", leapt: "leap"
};

/* Map a matched surface form to its dictionary term (lemma). */
function lemmaFor(surface, terms) {
  const s = String(surface || "").toLowerCase();
  const byLower = {};
  (terms || []).forEach(t => { byLower[String(t).toLowerCase()] = t; });
  if (byLower[s]) return byLower[s];
  if (IRREGULAR[s] && byLower[IRREGULAR[s]]) return byLower[IRREGULAR[s]];
  const candidates = [];
  if (s.endsWith("ies") && s.length > 3) candidates.push(s.slice(0, -3) + "y");
  if (s.endsWith("ing") && s.length > 4) {
    const stem = s.slice(0, -3);
    candidates.push(stem, stem + "e");
    if (/(.)\1$/.test(stem)) candidates.push(stem.slice(0, -1));
  }
  if (s.endsWith("ed") && s.length > 3) {
    const stem = s.slice(0, -2);
    candidates.push(stem, stem + "e", s.slice(0, -1));
    if (/(.)\1$/.test(stem)) candidates.push(stem.slice(0, -1));
  }
  if (s.endsWith("es") && s.length > 3) candidates.push(s.slice(0, -2));
  if (s.endsWith("s") && s.length > 2) candidates.push(s.slice(0, -1));
  if (s.endsWith("d") && s.length > 2) candidates.push(s.slice(0, -1));
  for (const c of candidates) if (byLower[c]) return byLower[c];
  /* Multi-word terms: try stripping a suffix from the last word. */
  for (const t of terms || []) {
    const lt = String(t).toLowerCase();
    if (lt.includes(" ") && (s === lt + "s" || s === lt + "es" || s === lt + "ed")) return t;
  }
  return surface;
}

/* Mark vocabulary terms in an English sentence: blue + dotted underline,
   clickable to open the drawer at that word. */
function markVocab(en, terms) {
  const clean = [...new Set((terms || []).map(t => String(t || "").trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  if (!clean.length) return esc(en);
  const irregularForms = Object.keys(IRREGULAR)
    .filter(f => clean.some(t => t.toLowerCase() === IRREGULAR[f]));
  const pattern = clean.map(t => {
    const base = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return /^[A-Za-z][A-Za-z'-]*$/.test(t) ? base + "(?:s|es|ed|d|ing)?" : base;
  }).concat(irregularForms).join("|");
  const re = new RegExp("\\b(" + pattern + ")\\b", "gi");
  let out = "", last = 0, m;
  const text = String(en ?? "");
  while ((m = re.exec(text)) !== null) {
    out += esc(text.slice(last, m.index));
    const lemma = lemmaFor(m[0], clean);
    out += '<span class="vocab-mark" role="button" tabindex="0" data-term="' + esc(lemma) +
      '" title="查看單字 ' + esc(lemma) + '" aria-label="查看單字 ' + esc(lemma) + '">' +
      esc(m[0]) + "</span>";
    last = m.index + m[0].length;
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  out += esc(text.slice(last));
  return out;
}

/* Dialogue lines come from each vocabulary term's example exchange (A/B). */
function dialogueLines(a) {
  const lines = [];
  (a.vocab || []).filter(v => v.source !== "cefr").forEach(v => {
    (v.examples || []).forEach((e, i) => {
      lines.push({ en: e.en, zh: e.zh || "", speaker: i % 2 === 0 ? "A" : "B" });
    });
  });
  return lines;
}

function listHtml(articles, page) {
  const per = 10, pages = Math.max(1, Math.ceil(articles.length / per));
  page = Math.min(Math.max(1, page || 1), pages);
  const items = articles.slice((page - 1) * per, page * per).map(a =>
    `<a class="card" href="article.html?d=${esc(a.date)}">
       <div class="date">${esc(a.date)}</div>
       <h2>${esc(a.titleEn)}</h2>
       <div class="zh">${esc(a.titleZh || "")}</div>
     </a>`).join("");
  const prev = page > 1
    ? `<a href="index.html?p=${page - 1}">‹ 上一頁</a>`
    : `<span class="disabled">‹ 上一頁</span>`;
  const next = page < pages
    ? `<a href="index.html?p=${page + 1}">下一頁 ›</a>`
    : `<span class="disabled">下一頁 ›</span>`;
  return items + `<nav class="pager">${prev}<span>${page} / ${pages}</span>${next}</nav>`;
}

function sentenceRow(en, zh, terms, voiceTag) {
  return `<div class="sent">
    <button class="say" data-say="${esc(en)}"${voiceTag ? ` data-voice="${voiceTag}"` : ""} title="朗讀" aria-label="朗讀這一句">🔊</button>
    <div class="body">
      <div class="en">${markVocab(en, terms)}</div>
      ${zh ? `<div class="zh">${esc(zh)}</div>` : ""}
    </div>
    <label class="hide-one" title="隱藏這一句的中文"><input type="checkbox" class="hide-zh-one">隱藏</label>
  </div>`;
}

function articleHtml(a, prev, next) {
  const terms = (a.vocab || []).map(v => v.term);
  /* Story: sentence rows with sentence-level Chinese under each sentence. */
  let story = "";
  const paras = a.paragraphs || [];
  const sents = a.sentences || [];
  if (sents.length) {
    story = sents.map(s => sentenceRow(s.en, s.zh || "", terms, "")).join("");
  } else {
    story = paras.map(p => sentenceRow(p.en, p.zh || "", terms, "")).join("");
  }

  const dlg = dialogueLines(a);
  const dialogue = dlg.length
    ? `<h3 class="section-h">Dialogue 對話（A、B 兩個人輪流說）</h3>` +
      dlg.map(l => sentenceRow(l.en, l.zh, terms, l.speaker)).join("")
    : "";

  const quiz = (a.quiz || []).length
    ? `<h3 class="section-h">小測驗</h3>` + a.quiz.map((q, qi) =>
        `<div class="quiz"><p><b>${qi + 1}. ${esc(q.question)}</b></p>` +
        q.options.map(o =>
          `<label><input type="radio" name="q${qi}" value="${esc(o.key)}"> ${esc(o.key)}. ${esc(o.text)}</label>`).join("") +
        `<p class="result" id="r${qi}"></p></div>`).join("") +
      `<button class="check-btn" id="check">檢查答案</button>`
    : "";

  const nav = `<nav class="nav">
      ${prev ? `<a href="article.html?d=${esc(prev.date)}">‹ 較舊</a>` : `<span class="disabled">‹ 較舊</span>`}
      ${next ? `<a href="article.html?d=${esc(next.date)}">較新 ›</a>` : `<span class="disabled">較新 ›</span>`}
    </nav>`;

  return `
    <h2 class="art-title">${esc(a.titleEn)}
      <button class="say-title" data-say="${esc(a.titleEn)}" title="朗讀標題" aria-label="朗讀標題">🔊</button></h2>
    <p class="art-zh">${esc(a.titleZh || "")}</p>
    ${a.audioUrl ? `<div class="audio-box"><div class="audio-label">ICRT 原音</div>
      <audio controls preload="none" src="${esc(a.audioUrl)}"></audio></div>` : ""}
    ${story}
    ${dialogue}
    ${a.vocabIntro ? `<p class="vocab-intro">${esc(a.vocabIntro)}</p>` : ""}
    ${a.vocabReview ? `<p class="vocab-review">${esc(a.vocabReview)}</p>` : ""}
    ${quiz}
    <p class="source-line">來源：<a href="${esc(a.lunchboxUrl || a.sourceUrl || "#")}">ICRT News Lunchbox</a></p>
    ${nav}`;
}

function toolbarHtml(a) {
  return `<div class="toolbar-inner">
    <div class="brand"><b>News For Kids</b>　${esc(a.date)}</div>
    <div class="toolbar-row">
      <a class="tbtn" href="index.html">‹ 首頁</a>
      <button class="tbtn primary" id="playAll">▶ 播放全部</button>
      <button class="tbtn" id="stop">⏹ 停止</button>
      <label class="hide-zh-label"><input type="checkbox" id="hideZh">隱藏中文</label>
    </div>
    <div class="toolbar-row">
      <label class="ctl">語速
        <input type="range" id="rate" min="0.5" max="1.5" step="0.1" value="0.9">
        <span class="rate-val" id="rateVal">0.9</span></label>
      <label class="ctl">語音 <select id="voice"></select></label>
      <label class="ctl">對話 B <select id="voiceB"></select></label>
    </div>
  </div>`;
}

/* One vocabulary entry. zh is the sense used in this article; zh2 is a
   second common sense. Example sentences are intentionally not shown. */
function vocabEntryHtml(v) {
  if (!v) return "";
  const meanings = v.zh2
    ? `<p class="meaning"><span class="meaning-num">1</span>${esc(v.pos ? v.pos + " " : "")}${esc(v.zh)} <span class="in-article">本文意思</span></p>
       <p class="meaning meaning-2"><span class="meaning-num">2</span>${esc(v.zh2)}</p>`
    : (v.zh ? `<p class="meaning">${esc(v.pos ? v.pos + " " : "")}${esc(v.zh)}</p>` : "");
  return `
    <div class="vocab" data-term="${esc(String(v.term).toLowerCase())}">
      <h3>${esc(v.term)}
        ${v.phonetic ? `<span class="phonetic">${esc(v.phonetic)}</span>` : ""}
        <button class="say-word" data-say="${esc(v.term)}" title="朗讀單字" aria-label="朗讀單字">🔊</button>
        ${v.level ? `<span class="level">${esc(v.level)}</span>` : ""}
        ${v.source === "icrt" ? `<span class="level icrt">ICRT</span>` : ""}
      </h3>
      ${meanings}
    </div>`;
}

/* Non-modal bottom panel showing a single vocabulary entry. No backdrop:
   the article stays scrollable and clickable while the panel is open. */
function drawerHtml(a) {
  const n = (a.vocab || []).length;
  return `
    <button class="vocab-tab" id="vocabTab" aria-haspopup="dialog" aria-expanded="false" aria-controls="vocabDrawer">單字 ${n}</button>
    <aside class="drawer" id="vocabDrawer" role="dialog" aria-modal="false" aria-label="本篇單字" aria-hidden="true">
      <div class="drawer-head">
        <span class="drawer-title">本篇單字 <span class="drawer-count" id="vocabCount"></span></span>
        <span class="drawer-nav">
          <button class="drawer-navbtn" id="vocabPrev" aria-label="上一個單字">‹</button>
          <button class="drawer-navbtn" id="vocabNext" aria-label="下一個單字">›</button>
          <button class="drawer-close" id="drawerClose" aria-label="關閉單字表">✕</button>
        </span>
      </div>
      <div class="drawer-body" id="vocabBody"></div>
    </aside>`;
}

/* ---------------- Browser init (skipped under Node tests) ---------------- */
if (typeof document !== "undefined") {
  const $ = s => document.querySelector(s);
  let articles = [];

  fetch("data/articles.json")
    .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(d => {
      articles = d.articles || d;
      const q = new URLSearchParams(location.search);
      if (location.pathname.endsWith("article.html") || q.get("d")) renderArticle(q.get("d"));
      else $("#app").innerHTML = listHtml(articles, parseInt(q.get("p") || "1", 10));
    })
    .catch(e => { $("#app").textContent = "資料載入失敗：" + e.message; });

  function renderArticle(date) {
    const i = articles.findIndex(a => a.date === date);
    if (i < 0) {
      $("#app").innerHTML = `<p>找不到這篇文章。</p><p><a href="index.html">‹ 回首頁</a></p>`;
      return;
    }
    const a = articles[i], prev = articles[i + 1], next = articles[i - 1];
    document.title = a.titleEn + " | News For Kids";
    $("#toolbar").innerHTML = toolbarHtml(a);
    $("#app").innerHTML = articleHtml(a, prev, next);
    document.body.insertAdjacentHTML("beforeend", drawerHtml(a));
    initArticleControls(a);
  }

  function initArticleControls(a) {
    const synth = getSynth();
    const rateEl = $("#rate"), rateVal = $("#rateVal");
    const voiceSel = $("#voice"), voiceBSel = $("#voiceB");
    let voices = [];

    rateEl.addEventListener("input", () => { rateVal.textContent = Number(rateEl.value).toFixed(1); });
    $("#hideZh").addEventListener("change", e => {
      document.body.classList.toggle("hide-zh", e.target.checked);
    });
    document.querySelectorAll(".hide-zh-one").forEach(cb => {
      cb.addEventListener("change", () => {
        cb.closest(".sent").classList.toggle("zh-hidden", cb.checked);
      });
    });

    /* Vocabulary bottom panel: non-modal, single entry, no backdrop and
       no body scroll lock — the article stays fully interactive. */
    const drawer = $("#vocabDrawer");
    const vocabList = a.vocab || [];
    let vocabIndex = 0, vocabOpen = false;
    const renderVocab = flash => {
      const v = vocabList[vocabIndex];
      $("#vocabBody").innerHTML = vocabEntryHtml(v);
      $("#vocabCount").textContent = vocabList.length
        ? (vocabIndex + 1) + " / " + vocabList.length : "";
      const sayBtn = drawer.querySelector(".say-word");
      if (sayBtn && !synth) { sayBtn.disabled = true; sayBtn.title = "此瀏覽器不支援朗讀"; }
      if (flash) {
        const entry = drawer.querySelector(".vocab");
        if (entry) {
          entry.classList.remove("flash");
          void entry.offsetWidth;
          entry.classList.add("flash");
          setTimeout(() => entry.classList.remove("flash"), 1800);
        }
      }
      /* Reserve space at the page bottom so the panel never covers the
         last sentences or nav, without blocking interaction. */
      requestAnimationFrame(() => {
        if (vocabOpen) {
          document.documentElement.style.setProperty(
            "--vocab-panel-h", drawer.offsetHeight + "px");
        }
      });
    };
    const setDrawer = open => {
      vocabOpen = open;
      drawer.classList.toggle("open", open);
      drawer.setAttribute("aria-hidden", String(!open));
      $("#vocabTab").setAttribute("aria-expanded", String(open));
      document.body.classList.toggle("vocab-open", open);
      if (open) renderVocab(false);
    };
    const showVocab = index => {
      if (!vocabList.length) return;
      vocabIndex = ((index % vocabList.length) + vocabList.length) % vocabList.length;
      if (!vocabOpen) setDrawer(true);
      renderVocab(true);
    };
    $("#vocabTab").addEventListener("click", () => setDrawer(!vocabOpen));
    $("#drawerClose").addEventListener("click", () => setDrawer(false));
    $("#vocabPrev").addEventListener("click", () => showVocab(vocabIndex - 1));
    $("#vocabNext").addEventListener("click", () => showVocab(vocabIndex + 1));
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && vocabOpen) setDrawer(false);
    });

    /* Clicking a marked word opens the panel at that word; clicking
       another marked word while open just switches the entry. */
    const openDrawerTo = term => {
      const i = vocabList.findIndex(
        v => String(v.term).toLowerCase() === String(term || "").toLowerCase());
      showVocab(i >= 0 ? i : vocabIndex);
    };
    document.querySelectorAll(".vocab-mark").forEach(mark => {
      mark.addEventListener("click", () => openDrawerTo(mark.dataset.term));
      mark.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openDrawerTo(mark.dataset.term);
        }
      });
    });

    /* Quiz */
    const checkBtn = $("#check");
    if (checkBtn) checkBtn.addEventListener("click", () => {
      (a.quiz || []).forEach((q, qi) => {
        const sel = document.querySelector(`input[name=q${qi}]:checked`);
        const r = $("#r" + qi);
        if (!r) return;
        if (!sel) { r.textContent = "還沒作答"; r.className = "result bad"; }
        else if (sel.value === q.answerKey) { r.textContent = "答對了！"; r.className = "result ok"; }
        else { r.textContent = "答錯了，正確答案是 " + q.answerKey; r.className = "result bad"; }
      });
    });

    /* Speech — fully optional. Without it, disable voice controls only. */
    const sayButtons = document.querySelectorAll("[data-say]");
    if (!synth) {
      [$("#playAll"), $("#stop"), rateEl, voiceSel, voiceBSel].forEach(el => { if (el) el.disabled = true; });
      sayButtons.forEach(b => { b.disabled = true; b.title = "此瀏覽器不支援朗讀"; });
      voiceSel.innerHTML = `<option>不支援朗讀</option>`;
      voiceBSel.innerHTML = `<option>不支援朗讀</option>`;
      return;
    }

    const fillVoices = () => {
      try {
        voices = synth.getVoices().filter(v => v.lang && v.lang.toLowerCase().startsWith("en"));
      } catch (e) { voices = []; }
      const opts = voices.map((v, n) => `<option value="${n}">${esc(v.name)}</option>`).join("");
      const keepA = voiceSel.value, keepB = voiceBSel.value;
      voiceSel.innerHTML = opts;
      voiceBSel.innerHTML = opts;
      if (keepA !== "" && voices[keepA]) voiceSel.value = keepA;
      if (keepB !== "" && voices[keepB]) voiceBSel.value = keepB;
      else if (voices.length > 1) voiceBSel.value = "1";
    };
    fillVoices();
    try { synth.onvoiceschanged = fillVoices; } catch (e) { /* ignore */ }

    const rate = () => parseFloat(rateEl.value) || 0.9;
    const voiceFor = tag => voices[tag === "B" ? voiceBSel.value : voiceSel.value];
    const clearReading = () => document.querySelectorAll(".reading")
      .forEach(el => el.classList.remove("reading"));
    const markReading = row => {
      clearReading();
      if (!row) return;
      row.classList.add("reading");
      try { row.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) { /* ignore */ }
    };
    const speak = (text, tag, row) => {
      try {
        const u = new window.SpeechSynthesisUtterance(text);
        u.lang = "en-US";
        u.rate = rate();
        const v = voiceFor(tag);
        if (v) u.voice = v;
        u.onstart = () => markReading(row);
        u.onend = () => { if (row) row.classList.remove("reading"); };
        u.onerror = () => { if (row) row.classList.remove("reading"); };
        synth.speak(u);
      } catch (e) { /* TTS failure must not break the page */ }
    };

    sayButtons.forEach(b => b.addEventListener("click", () => {
      try { synth.cancel(); } catch (e) { /* ignore */ }
      const row = b.closest(".sent") || b.closest(".art-title");
      markReading(row);
      speak(b.dataset.say, b.dataset.voice, row);
    }));
    /* Panel entry is re-rendered on switch, so delegate its speaker. */
    drawer.addEventListener("click", e => {
      const b = e.target.closest(".say-word");
      if (!b || b.disabled) return;
      try { synth.cancel(); } catch (err) { /* ignore */ }
      speak(b.dataset.say, "A", null);
    });
    $("#playAll").addEventListener("click", () => {
      try { synth.cancel(); } catch (e) { /* ignore */ }
      const rows = document.querySelectorAll(".sent");
      speak(a.titleEn, "A", document.querySelector(".art-title"));
      (a.sentences || []).forEach((s, i) => speak(s.en, "A", rows[i]));
      dialogueLines(a).forEach((l, i) =>
        speak(l.en, l.speaker, rows[(a.sentences || []).length + i]));
    });
    $("#stop").addEventListener("click", () => {
      try { synth.cancel(); } catch (e) { /* ignore */ }
      clearReading();
    });
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { esc, getSynth, markVocab, lemmaFor, dialogueLines, listHtml, articleHtml, toolbarHtml, drawerHtml, vocabEntryHtml };
}
