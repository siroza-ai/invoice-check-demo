# 請求書の読み取り（デモ）

請求書・領収書の画像を AI が読み取り、プログラムが検算し、人が確かめた書類だけを CSV に出すデモです。

**デモ：https://invoice-check-demo.pages.dev**
サンプル1〜3は誰でも操作できます。ご自分の画像を AI で読み取るときは合言葉が必要です（ご希望の方にお送りします）。

## AI に任せきりにしない仕組み

1. **読み取り**：AI（Google の Gemini）が、発行元・登録番号・請求書番号・日付・金額・明細を読み取ります
2. **位置の表示**：読み取った場所を、元の画像の上に枠で示します（PDF は位置を表示しません）
3. **プログラムの検算**：明細の合計・税率ごとの消費税・合計・登録番号の形式（T＋13桁）・日付の前後をプログラムで確かめ、「合っています」「要確認」「まちがい」を出します
4. **人の確認**：まちがいが残る書類や、「確認した」が付いていない要確認の項目がある書類は、確定できません
5. **CSV**：確定した書類だけを、請求書一覧または明細の CSV（Excel で開きやすい UTF-8 BOM 付き）にします

会計ソフトへの自動登録や、画像・読み取り結果の保存はしません。

## 作り

| 場所 | 中身 |
| --- | --- |
| `public/` | 画面（HTML・CSS・JavaScript）とサンプル3枚 |
| `functions/api/extract.js` | Cloudflare Pages Functions の読み取り API |
| `lib/extract-core.js` | 読み取り API の中身（入力の確認・合言葉・回数の制限・Gemini への送信・結果の整え方）。手元のサーバーと共通 |
| `server.js` | 手元で動かすためのサーバー |
| `tests/` | テスト（`npm test`） |

外部の npm パッケージは使っていません。API キーはサーバーの環境変数だけに置き、画面には出しません。

## 手元で動かす

Node.js 20 以上を用意します。

```sh
cp .env.example .env
# .env に GOOGLE_API_KEY などを設定（キーがなくてもサンプル1〜3は動きます）
npm start
```

ブラウザーで `http://localhost:3000` を開きます。

## Cloudflare Pages で公開する

```sh
wrangler pages project create invoice-check-demo --production-branch main
wrangler pages secret put GOOGLE_API_KEY --project-name invoice-check-demo
wrangler pages secret put DEMO_PASSCODE --project-name invoice-check-demo
wrangler pages secret put ALLOWED_ORIGIN --project-name invoice-check-demo
wrangler pages deploy --project-name invoice-check-demo --branch main
```

秘密の値（キー・合言葉）は、コマンドを実行したときに入力します。リポジトリには書きません。モデル名と回数の制限（1分3回・1日100回）は `wrangler.toml` の `[vars]` で変えられます。回数の制限は実行環境の中の数え方で、厳密な不正防止ではありません。

## 守ること

- 架空のデータだけを使ってください。実在の請求書・個人情報・機密情報は入力しないでください
- 読み取りに使う画像は Google の AI に送られます。無料枠では、送った内容がサービスの改善に使われることがあります
- 登録番号は形式だけを確かめ、実在するかは確かめません。帳簿に入れる前に原本と照らしてください

## 作者

SIROZA
