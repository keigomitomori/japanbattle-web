# 都道府県バトルロワイヤル

47都道府県が隣の市区町村を奪い合い、最後に残る1つを決める陣取りシミュレーターです。自動で眺めるモードと、自分の県を選び、都道府県クイズに答えて領土を広げるモードがあります。

対戦の進め方は2つあり、どちらのモードでも選べます。

- 全国いっせい: 47都道府県がいっせいに戦います
- 地方別決戦: 地方の中で勝者を決めてから、勝者どうしで全国決戦をします。北海道は1道だけで相手がいないため、「北海道・東北」を1つの地方として、7つの地方で戦います

どの県も、もともとの自分の土地は取られにくくなっています。守りは開始直後がいちばん固く、対戦が進むと弱くなります。

https://japanbattle.com

## 手元で動かす

```bash
python3 -m http.server 8347
```

ビルドは不要です。http://localhost:8347 を開きます。

## ファイル

- `sim.js` 対戦の計算（画面に依存しません）
- `quiz*.js` クイズの問題と出題（`quiz-plus.js` は `tools/build-quiz.mjs` で作ります）。学年（4年・5年・6年）と難しさ（ふつう・むずかしい・最難関）で出す問題が変わります
- `kaku.js` 手書きの漢字の採点（形だけを見ます。書き順は見ません）。`kaku-data.js` はお手本の線（`tools/build-kaku.mjs` で作ります）
- `app.js` / `style.css` / `sound.js` 画面と音
- `map-data.js` 地図
- `tools/` 地図と問題を作る道具、検査

```bash
node tools/check.mjs
node tools/check-quiz.mjs
node tools/check-kaku.mjs
node tools/check-yomi.mjs   # ふりがな（Mac だけ）
```

## 出典

- 地図:「国土数値情報（行政区域データ）」（国土交通省、令和6年1月1日時点、CC BY 4.0）を加工して作成
- 統計: 農林水産省、気象庁、国土地理院、総務省統計局の公表値を加工
- 漢字のお手本の線: KanjiVG（© Ulrich Apel、CC BY-SA 3.0）を加工。`kaku-data.js` も同じ条件（CC BY-SA 3.0）です
- フォント: Reggae One、M PLUS 1p（SIL Open Font License 1.1）
