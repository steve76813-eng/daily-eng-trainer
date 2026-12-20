#!/usr/bin/env python3
"""Fetch ICRT News for Kids transcripts from News Lunchbox and update data/articles.json.
Stdlib only. Rejects partial articles, backfills missing/incomplete recent weekdays, idempotent."""
import argparse, html, json, re, sys, urllib.request
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "articles.json"
CJK = re.compile(r"[\u4e00-\u9fff]")
URL = "https://www.icrt.com.tw/news_lunchbox.php?s_date={d}&e_date={d}&mlevel1=7&mlevel2=96"

def clean(s):
    return re.sub(r"\s+", " ", html.unescape(s)).strip()

def split_sentences(text):
    parts = re.split(r"(?<=[.!?…])\s+(?=[A-Z“\"'])", text)
    return [p.strip() for p in parts if p.strip()]

def is_complete(a):
    return bool(a and a.get("titleEn") and len(a.get("paragraphs") or []) >= 3
        and len(a.get("sentences") or []) >= 10
        and len([v for v in (a.get("vocab") or []) if v.get("source") != "cefr"]) >= 4
        and all(v.get("examples") for v in a["vocab"] if v.get("source") != "cefr")
        and len(a.get("quiz") or []) >= 3
        and all(q.get("answerKey") and len(q.get("options") or []) >= 3 for q in a["quiz"])
        and a.get("audioUrl") and "NK.mp3" in a["audioUrl"])

def parse_page(page, d):
    m = re.search(r"https://www\.icrt\.com\.tw/+en/ext/rss/LunchBox/(\d{8}NK\.mp3)", page)
    if not m:
        return None
    audio = "https://www.icrt.com.tw/en/ext/rss/LunchBox/" + m.group(1)
    i = page.find(m.group(1)); j = page.find('class="txts"', i)
    if j < 0:
        return None
    k = page.find('class="txts"', j + 10)
    seg = page[j:k if k > 0 else len(page)]
    seg = re.sub(r"(<br\s*/?>\s*){2,}", "\n\x00\n", seg)
    seg = re.sub(r"<br\s*/?>", "\n", seg)
    seg = re.sub(r"</p>|</div>", "\n\n", seg)
    seg = re.sub(r"<[^>]+>", "", seg)
    seg = html.unescape(seg).replace('class="txts">', "")
    lines = [l.strip() if l.strip() == "\x00" else clean(l) for l in seg.splitlines()]
    lines = [l for l in lines if l]
    lines = [l for l in lines if not (l and set(l) <= set("_- "))]
    # title: first non-empty line
    lines = lines[next((n for n, l in enumerate(lines) if l and l != "\x00"), 0):]
    if not lines:
        return None
    title, rest = lines[0], lines[1:]
    def find_line(name):
        return next((n for n, l in enumerate(rest) if l.lower() == name), -1)
    vi, qi = find_line("vocabulary"), find_line("quiz")
    if vi < 0 or qi < 0 or qi <= vi:
        return None
    # story blocks grouped by blank lines
    story_blocks, cur = [], []
    for l in rest[:vi]:
        if l == "\x00":
            if cur:
                story_blocks.append(" ".join(cur)); cur = []
        elif l:
            cur.append(l)
        elif cur:
            story_blocks.append(" ".join(cur)); cur = []
    if cur:
        story_blocks.append(" ".join(cur))
    paragraphs = []
    for b in story_blocks:
        # block may contain English lines followed by a Chinese summary;
        # story_blocks are joined strings, so split at first long Chinese run
        cm = re.search(r"[\u4e00-\u9fff]{8,}", b)
        if cm:
            # backtrack to start of Chinese sentence (after last space before run start region)
            start = b.rfind(" ", 0, cm.start())
            # find first CJK char
            first = CJK.search(b).start()
            en, zh = b[:first].strip(), b[first:].strip()
            if en:
                paragraphs.append({"en": en, "zh": zh or None})
            elif paragraphs:
                paragraphs[-1]["zh"] = zh
        else:
            paragraphs.append({"en": b, "zh": None})
    sentences = [{"en": s, "zh": None, "para": pi, "section": "story"}
                 for pi, p in enumerate(paragraphs) for s in split_sentences(p["en"])]
    vocab, intro, review, cur = [], None, None, None
    for b in [l for l in rest[vi + 1:qi] if l and l != "\x00"]:
        m2 = re.match(r"^(\d+)\.\s+(.+?)\s+([\u4e00-\u9fff].*)$", b)
        if m2 and not re.search(r"[.!?]\s", m2.group(2)):
            cur = {"term": m2.group(2).strip(), "zh": m2.group(3).strip(), "examples": []}
            vocab.append(cur); continue
        if cur is None:
            intro = b; continue
        rm = re.search(r"(今天學到哪些單字|這四個單字你記住了嗎|你有沒有玩過|你記住了嗎)", b)
        if rm and len(vocab) >= 4:
            review = b[rm.start():].strip(); b = b[:rm.start()].strip()
            if not b:
                continue
        if review and not re.match(r"^\d+\.", b):
            review += " " + b; continue
        cm = CJK.search(b)
        en, zh = (b[:cm.start()].strip(), b[cm.start():].strip()) if cm else (b, None)
        if en:
            cur["examples"].append({"en": en, "zh": zh})
        elif zh and cur["examples"]:
            prev = cur["examples"][-1]
            prev["zh"] = ((prev["zh"] or "") + zh).strip()
    quiz, answers, mode = [], {}, "q"
    for b in [l for l in rest[qi + 1:] if l and l != "\x00"]:
        if b.lower() == "answers":
            mode = "a"; continue
        if mode == "a":
            for num, key in re.findall(r"(\d+)\.\s*([abc])", b):
                answers[int(num)] = key
            continue
        mq = re.match(r"^(\d+)\.\s+(.+)$", b)
        mo = re.match(r"^([abc])\.\s+(.+)$", b)
        if mq and "?" in b:
            quiz.append({"question": mq.group(2).strip(), "options": [], "answerKey": None})
        elif mo and quiz:
            quiz[-1]["options"].append({"key": mo.group(1), "text": mo.group(2).strip()})
        elif quiz and not quiz[-1]["options"]:
            quiz[-1]["question"] += " " + b
    for n, q in enumerate(quiz, 1):
        q["answerKey"] = answers.get(n)
    art = {"date": d, "titleEn": clean(title), "titleZh": None, "audioUrl": audio,
           "lunchboxUrl": URL.format(d=d), "sourceUrl": URL.format(d=d),
           "paragraphs": paragraphs, "sentences": sentences,
           "vocabIntro": intro, "vocab": vocab, "vocabReview": review, "quiz": quiz}
    return art if is_complete(art) else None

def merge_preserved(old, art):
    """Preserve Muse translations and CEFR vocab when re-fetching an article."""
    if not old:
        for v in art.get("vocab", []):
            v.setdefault("source", "icrt")
        return art
    if old.get("titleZh") and not art.get("titleZh"):
        art["titleZh"] = old["titleZh"]
    # Sentence translations, matched by English text (queue for duplicates).
    zh_by_en = {}
    for s in old.get("sentences", []):
        if s.get("zh"):
            zh_by_en.setdefault(s["en"], []).append(s["zh"])
    for s in art.get("sentences", []):
        if not s.get("zh") and zh_by_en.get(s["en"]):
            s["zh"] = zh_by_en[s["en"]].pop(0)
    # Paragraph Chinese: keep old, else compose from sentence translations.
    old_para_zh = {p["en"]: p.get("zh") for p in old.get("paragraphs", []) if p.get("zh")}
    for pi, p in enumerate(art.get("paragraphs", [])):
        if not p.get("zh"):
            p["zh"] = old_para_zh.get(p["en"])
        if not p.get("zh"):
            parts = [s["zh"] for s in art.get("sentences", [])
                     if s.get("para") == pi and s.get("zh")]
            if parts:
                p["zh"] = "".join(parts)
    # Vocab: enrich ICRT terms from old data, preserve CEFR additions.
    old_vocab = {v["term"].lower(): v for v in old.get("vocab", [])}
    ex_zh = {}
    for v in old.get("vocab", []):
        for e in v.get("examples", []):
            if e.get("zh"):
                ex_zh.setdefault(e["en"], []).append(e["zh"])
    for v in art.get("vocab", []):
        v["source"] = "icrt"
        ov = old_vocab.get(v["term"].lower())
        if ov:
            for k in ("level", "phonetic", "pos"):
                if ov.get(k) and not v.get(k):
                    v[k] = ov[k]
            # Curated meanings win over the raw fetch: zh is the sense used
            # in the article, zh2 a second common sense (drawer display).
            for k in ("zh", "zh2"):
                if ov.get(k):
                    v[k] = ov[k]
        for e in v.get("examples", []):
            if not e.get("zh") and ex_zh.get(e["en"]):
                e["zh"] = ex_zh[e["en"]].pop(0)
    have = {v["term"].lower() for v in art.get("vocab", [])}
    for v in old.get("vocab", []):
        if v.get("source") == "cefr" and v["term"].lower() not in have:
            art["vocab"].append(v)
    return art

def fetch(d):
    req = urllib.request.Request(URL.format(d=d), headers={"User-Agent": "Mozilla/5.0 DailyEngTrainer"})
    with urllib.request.urlopen(req, timeout=30) as r:
        page = r.read().decode("utf-8", "replace")
    return parse_page(page, d)

def load():
    if DATA.exists():
        d = json.loads(DATA.read_text(encoding="utf-8"))
        return d.get("articles", []) if isinstance(d, dict) else d
    return []

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dates", help="comma-separated YYYY-MM-DD to fetch")
    ap.add_argument("--backfill-days", type=int, default=21)
    ap.add_argument("--today", help="override today YYYY-MM-DD (Asia/Taipei date)")
    args = ap.parse_args()
    articles = {a["date"]: a for a in load()}
    if args.dates:
        targets = [d.strip() for d in args.dates.split(",") if d.strip()]
    else:
        today = date.fromisoformat(args.today) if args.today else date.today()
        targets = []
        for n in range(args.backfill_days + 1):
            day = today - timedelta(days=n)
            if day.weekday() < 5:
                ds = day.isoformat()
                if not is_complete(articles.get(ds)):
                    targets.append(ds)
    changed = []
    for ds in sorted(targets):
        try:
            art = fetch(ds)
        except Exception as e:
            print(f"{ds}: fetch failed: {e}", file=sys.stderr); continue
        if not art:
            print(f"{ds}: no complete article (skipped)"); continue
        old = articles.get(ds)
        art = merge_preserved(old, art)
        if old != art:
            articles[ds] = art; changed.append(ds)
            print(f"{ds}: updated {art['titleEn']}")
        else:
            print(f"{ds}: unchanged")
    out = {"source": "ICRT News for Kids / News Lunchbox",
           "articles": sorted(articles.values(), key=lambda a: a["date"], reverse=True)}
    new_text = json.dumps(out, ensure_ascii=False, indent=1) + "\n"
    if not DATA.exists() or DATA.read_text(encoding="utf-8") != new_text:
        DATA.parent.mkdir(parents=True, exist_ok=True)
        DATA.write_text(new_text, encoding="utf-8")
        print(f"wrote {DATA} ({len(out['articles'])} articles, changed: {changed})")
    else:
        print(f"no changes ({len(out['articles'])} articles)")

if __name__ == "__main__":
    main()
