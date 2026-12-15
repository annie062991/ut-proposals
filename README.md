# UT 後台功能提案 畫面

TexasVIP Club 後台（v1.4.0）四項功能提案的可操作畫面原型：

1. 獎池提撥自動計算 — `main.html`
2. 桌號連動電視與工作臺總控 — `tables.html`
3. 選手頁依桌分區與拆桌提示 — `players.html`
4. 賞金賽、技術獎池與保證獎池 — `bounty.html`、`payout.html`

純靜態網站，推到 `main` 後 Vercel 會自動重新部署。`dc.js` 負責把各頁的畫面範本渲染出來（React 18，從 cdnjs 載入）。

畫面中的選手名稱、人次與金額皆為示意資料。
