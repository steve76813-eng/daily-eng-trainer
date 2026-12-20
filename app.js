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

/* Mark vocabulary terms in an English sentence: blue + dotted underline. */
function markVocab(en, terms) {
  const clean = [...new Set((terms || []).map(t => String(t || "").trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  if (!clean.length) return esc(en);
  const pattern = clean.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  const re = new RegExp("\\b(" + pattern + ")\\b", "gi");
  let out = "", last = 0, m;
  const text = String(en ?? "");
  while ((m = re.exec(text)) !== null) {
    out += esc(text.slice(last, m.index));
    out += '<span class="vocab-mark">' + esc(m[0]) + "</span>";
    last = m.index + m[0].length;
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  out += esc(text.slice(last));
  return out;
}

/* Dialogue lines come from each vocabulary term's example exchange (A/B). */
function dialogueLines(a) {
  const lines = [];
  (a.vocab || []).forEach(v => {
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
    <label class="hide-one" title="隱藏英文，聽朗讀練習"><input type="checkbox" class="hide-en">隱藏</label>
  </div>`;
}

function articleHtml(a, prev, next) {
  const terms = (a.vocab || []).map(v => v.term);
  /* Story: sentence rows grouped by paragraph. The fetched data carries
     Chinese at paragraph level (repeated on each sentence), so the
     paragraph translation is shown once, under its sentences. */
  let story = "";
  const paras = a.paragraphs || [];
  const sents = a.sentences || [];
  if (sents.length) {
    let curPara = null;
    const flushParaZh = p => {
      if (p === null || p === undefined) return;
      const para = paras[p];
      if (para && para.zh) story += `<p class="para-zh">${esc(para.zh)}</p>`;
      else if (para) story += `<p class="para-zh nozh">（本段 ICRT 逐字稿沒有中文翻譯）</p>`;
    };
    sents.forEach(s => {
      if (curPara !== null && s.para !== curPara) flushParaZh(curPara);
      curPara = s.para;
      story += sentenceRow(s.en, "", terms, "");
    });
    flushParaZh(curPara);
  } else {
    story = paras.map(p =>
      sentenceRow(p.en, "", terms, "") +
      (p.zh ? `<p class="para-zh">${esc(p.zh)}</p>`
            : `<p class="para-zh nozh">（本段 ICRT 逐字稿沒有中文翻譯）</p>`)).join("");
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

function drawerHtml(a) {
  const items = (a.vocab || []).map(v => `
    <div class="vocab">
      <h3>${esc(v.term)}
        ${v.phonetic ? `<span class="phonetic">${esc(v.phonetic)}</span>` : ""}
        <button class="say-word" data-say="${esc(v.term)}" title="朗讀單字" aria-label="朗讀單字">🔊</button>
        ${v.level ? `<span class="level">${esc(v.level)}</span>` : ""}
      </h3>
      ${v.zh ? `<p class="meaning">${esc(v.pos ? v.pos + " " : "")}${esc(v.zh)}</p>` : ""}
      ${(v.examples || []).map(e =>
        `<p class="ex">${esc(e.en)}${e.zh ? `<br><span class="zh">${esc(e.zh)}</span>` : ""}</p>`).join("")}
    </div>`).join("");
  return `
    <button class="vocab-tab" id="vocabTab" aria-haspopup="true">單字 ${(a.vocab || []).length}</button>
    <div class="drawer-backdrop" id="drawerBackdrop"></div>
    <aside class="drawer" id="vocabDrawer" aria-label="本篇單字">
      <div class="drawer-head"><span>本篇單字</span>
        <button class="drawer-close" id="drawerClose" aria-label="關閉單字表">✕</button></div>
      <div class="drawer-body">${items}</div>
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
    document.querySelectorAll(".hide-en").forEach(cb => {
      cb.addEventListener("change", () => {
        const en = cb.closest(".sent").querySelector(".en");
        if (en) en.style.visibility = cb.checked ? "hidden" : "";
      });
    });

    /* Vocabulary drawer */
    const drawer = $("#vocabDrawer"), backdrop = $("#drawerBackdrop");
    const setDrawer = open => {
      drawer.classList.toggle("open", open);
      backdrop.classList.toggle("open", open);
    };
    $("#vocabTab").addEventListener("click", () => setDrawer(true));
    $("#drawerClose").addEventListener("click", () => setDrawer(false));
    backdrop.addEventListener("click", () => setDrawer(false));
    document.addEventListener("keydown", e => { if (e.key === "Escape") setDrawer(false); });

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
    const speak = (text, tag) => {
      try {
        const u = new window.SpeechSynthesisUtterance(text);
        u.lang = "en-US";
        u.rate = rate();
        const v = voiceFor(tag);
        if (v) u.voice = v;
        synth.speak(u);
      } catch (e) { /* TTS failure must not break the page */ }
    };

    sayButtons.forEach(b => b.addEventListener("click", () => {
      try { synth.cancel(); } catch (e) { /* ignore */ }
      speak(b.dataset.say, b.dataset.voice);
    }));
    $("#playAll").addEventListener("click", () => {
      try { synth.cancel(); } catch (e) { /* ignore */ }
      speak(a.titleEn, "A");
      (a.sentences || []).forEach(s => speak(s.en, "A"));
      dialogueLines(a).forEach(l => speak(l.en, l.speaker));
    });
    $("#stop").addEventListener("click", () => {
      try { synth.cancel(); } catch (e) { /* ignore */ }
    });
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { esc, getSynth, markVocab, dialogueLines, listHtml, articleHtml, toolbarHtml, drawerHtml };
}
