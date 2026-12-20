# Daily Eng Trainer

ICRT News for Kids 雙語每日英文閱讀網站，公開版部署在 GitHub Pages：
https://steve76813-eng.github.io/daily-eng-trainer/

## 功能
- 文章列表（每頁 10 篇）與分頁
- 文章頁：逐句中英對照、逐句朗讀（播放時畫面跟隨目前句子）、全域與逐句隱藏中文、語速/語音選擇
- ICRT 原音播放、右側單字庫（ICRT 單字＋全文 A2 以上單字，附 CEFR 等級與音標；點文章中藍色底線的單字會打開單字庫並捲到該單字；多義字列兩個中文意思，本文意思排第一；單字庫不顯示例句）、小測驗、較舊/較新導覽

## 資料來源
ICRT News Lunchbox（News for Kids 文字檔）：
https://www.icrt.com.tw/news_lunchbox.php?&mlevel1=7&mlevel2=96

文章資料在 `data/articles.json`，由 `scripts/fetch_icrt.py`（Python 標準函式庫）抓取與解析。
抓取器只接受完整文章（段落、逐句、單字例句、測驗、原音齊全），會補抓缺漏或不完整的平日文章，重跑不會重複寫入。
中文翻譯由 Muse 協助翻譯（逐句中文、段落中文與對話例句中文）；單字庫中標示 ICRT 的是原節目單字，
其餘為 Muse 從全文挑選的 CEFR A2 以上單字。重新抓取時，抓取器會保留既有的中文翻譯與 A2 以上單字，不會覆蓋掉。
新抓到的文章一開始可能還沒有逐句中文與 A2 單字，由 Muse 同步排程在後續執行時補上。

## 自動更新
Muse 排程在週一至週五台灣時間早上約 08:23 抓取 ICRT 新文章，
有變更時把 `data/articles.json` 同步到此 repo，GitHub Pages 隨即重新部署。
也可以在 Actions 頁面手動執行 workflow_dispatch。

## 本機預覽
```bash
python3 -m http.server 8000
# 開 http://localhost:8000/
python3 scripts/fetch_icrt.py --dates 2026-12-18   # 測試抓取單篇
```
