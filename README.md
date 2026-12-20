# Daily Eng Trainer

ICRT News for Kids 雙語每日英文閱讀網站，公開版部署在 GitHub Pages：
https://steve76813-eng.github.io/daily-eng-trainer/

## 功能
- 文章列表（每頁 10 篇）與分頁
- 文章頁：段落中英對照（來源無中文時誠實標示）、逐句練習與朗讀、隱藏中文、語速/語音選擇
- ICRT 原音播放、單字例句、小測驗（可檢查答案）、較舊/較新導覽

## 資料來源
ICRT News Lunchbox（News for Kids 文字檔）：
https://www.icrt.com.tw/news_lunchbox.php?&mlevel1=7&mlevel2=96

文章資料在 `data/articles.json`，由 `scripts/fetch_icrt.py`（Python 標準函式庫）抓取與解析。
抓取器只接受完整文章（段落、逐句、單字例句、測驗、原音齊全），會補抓缺漏或不完整的平日文章，重跑不會重複寫入。

## 自動更新
GitHub Actions（`.github/workflows/update-and-deploy.yml`）在週一至週五台灣時間早上約 08:08
（00:08 UTC）抓取新文章、提交資料變更並部署 GitHub Pages；push 到 main 也會部署。
也可以在 Actions 頁面手動執行 workflow_dispatch。

## 本機預覽
```bash
python3 -m http.server 8000
# 開 http://localhost:8000/
python3 scripts/fetch_icrt.py --dates 2026-12-18   # 測試抓取單篇
```
