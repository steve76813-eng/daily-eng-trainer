const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let articles=[];
fetch("data/articles.json").then(r=>r.json()).then(d=>{
  articles=d.articles||d;
  const q=new URLSearchParams(location.search);
  if(location.pathname.endsWith("article.html")||q.get("d")) renderArticle(q.get("d"));
  else renderList(parseInt(q.get("p")||"1",10));
}).catch(e=>{$("#app").textContent="資料載入失敗："+e;});

function renderList(page){
  const per=10,pages=Math.max(1,Math.ceil(articles.length/per));
  page=Math.min(Math.max(1,page),pages);
  const items=articles.slice((page-1)*per,page*per).map(a=>
    `<a class="card" href="article.html?d=${a.date}"><div class="date">${a.date}</div>
     <h2>${esc(a.titleEn)}</h2><div class="zh">${esc(a.titleZh||"")}</div></a>`).join("");
  const pager=`<div class="pager">${page>1?`<a href="index.html?p=${page-1}">← 上一頁</a>`:""}
    <span>${page} / ${pages}</span>${page<pages?`<a href="index.html?p=${page+1}">下一頁 →</a>`:""}</div>`;
  $("#app").innerHTML=items+pager;
}

let speaking=false;
function speak(text,rate,voice){
  const u=new SpeechSynthesisUtterance(text);u.lang="en-US";u.rate=rate;
  if(voice)u.voice=voice;speechSynthesis.speak(u);
}
function renderArticle(date){
  const i=articles.findIndex(a=>a.date===date);
  if(i<0){$("#app").innerHTML=`<p>找不到這篇文章。</p><p><a href="index.html">回首頁</a></p>`;return;}
  const a=articles[i],prev=articles[i+1],next=articles[i-1];
  document.title=a.titleEn+" | News For Kids";
  const paras=a.paragraphs.map(p=>`<div class="para"><p>${esc(p.en)}</p>${
    p.zh?`<p class="zh">${esc(p.zh)}</p>`:`<p class="nozh">（本段 ICRT 逐字稿沒有中文翻譯）</p>`}</div>`).join("");
  const sents=a.sentences.map((s,n)=>`<p class="sent">${n+1}. <button data-say="${esc(s.en)}" title="朗讀">🔊</button> ${esc(s.en)}</p>`).join("");
  const vocab=a.vocab.map(v=>`<div class="vocab"><h3>${esc(v.term)} <span class="zh">${esc(v.zh||"")}</span></h3>${
    (v.examples||[]).map(e=>`<p class="ex">${esc(e.en)}<br><span class="zh">${esc(e.zh||"")}</span></p>`).join("")}</div>`).join("");
  const quiz=a.quiz.map((q,qi)=>`<div class="quiz"><p><b>${qi+1}. ${esc(q.question)}</b></p>${
    q.options.map(o=>`<label><input type="radio" name="q${qi}" value="${o.key}"> ${o.key}. ${esc(o.text)}</label>`).join("")}
    <p class="result" id="r${qi}"></p></div>`).join("");
  $("#app").innerHTML=`
   <div class="toolbar"><a class="btn" href="index.html">首頁</a>
    <button class="btn" id="playAll">播放全部</button><button class="btn" id="stop">停止</button>
    <button class="btn" id="toggleZh">隱藏中文</button>
    <label>語速 <select id="rate"><option>0.7</option><option selected>0.9</option><option>1</option><option>1.2</option></select></label>
    <label>語音 <select id="voice"></select></label></div>
   <div class="date">${a.date}</div><h2>${esc(a.titleEn)}</h2><p class="zh">${esc(a.titleZh||"")}</p>
   ${a.audioUrl?`<p>ICRT 原音：</p><audio controls preload="none" src="${esc(a.audioUrl)}"></audio>`:""}
   <h3>段落對照</h3>${paras}
   <h3>逐句練習</h3>${sents}
   <h3>單字</h3>${a.vocabIntro?`<p class="zh">${esc(a.vocabIntro)}</p>`:""}${vocab}
   ${a.vocabReview?`<p class="zh">${esc(a.vocabReview)}</p>`:""}
   <h3>小測驗</h3>${quiz}<button class="btn" id="check">檢查答案</button>
   <p>來源：<a href="${esc(a.lunchboxUrl||a.sourceUrl||"#")}">ICRT News Lunchbox</a></p>
   <div class="nav"><span>${prev?`<a href="article.html?d=${prev.date}">← 較舊：${esc(prev.titleEn)}</a>`:""}</span>
   <span>${next?`<a href="article.html?d=${next.date}">較新：${esc(next.titleEn)} →</a>`:""}</span></div>`;
  const voiceSel=$("#voice");
  const fillVoices=()=>{const vs=speechSynthesis.getVoices().filter(v=>v.lang.startsWith("en"));
    voiceSel.innerHTML=vs.map((v,n)=>`<option value="${n}">${esc(v.name)}</option>`).join("");voiceSel._vs=vs;};
  fillVoices();speechSynthesis.onvoiceschanged=fillVoices;
  const rate=()=>parseFloat($("#rate").value),voice=()=>voiceSel._vs?.[voiceSel.value];
  document.querySelectorAll("[data-say]").forEach(b=>b.onclick=()=>{speechSynthesis.cancel();speak(b.dataset.say,rate(),voice());});
  $("#playAll").onclick=()=>{speechSynthesis.cancel();a.sentences.forEach(s=>speak(s.en,rate(),voice()));};
  $("#stop").onclick=()=>speechSynthesis.cancel();
  $("#toggleZh").onclick=e=>{document.body.classList.toggle("hide-zh");
    e.target.textContent=document.body.classList.contains("hide-zh")?"顯示中文":"隱藏中文";};
  $("#check").onclick=()=>{a.quiz.forEach((q,qi)=>{
    const sel=document.querySelector(`input[name=q${qi}]:checked`),r=$("#r"+qi);
    if(!sel){r.textContent="還沒作答";r.className="result bad";}
    else if(sel.value===q.answerKey){r.textContent="答對了！";r.className="result ok";}
    else{r.textContent="答錯了，正確答案是 "+q.answerKey;r.className="result bad";}});};
}
