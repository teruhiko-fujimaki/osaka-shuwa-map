# 大阪府内 聴覚障害者対応施設マップ

バージョン: 2.4

## 概要

大阪府内の施設における「聴覚障害者への配慮・対応状況（手話、筆談、聴覚ループ等）」を地図上で可視化し、当事者やその支援者が安心して利用できる施設を検索できるアプリケーションです。

## 機能

- 地図上での施設検索・表示
- バリアフリー条件によるフィルタリング（手話、筆談、聴覚ループ、FAX、メール/Web問い合わせ）
- お気に入り・レビュー機能
- 指文字フォント切り替え機能
- キーワード検索（施設名、住所）

## セットアップ

### 1. 依存関係のインストール

```bash
npm install
```

### 2. Google Maps APIキーの設定

1. `js/config.js` を開く
2. `YOUR_API_KEY_HERE` を実際のGoogle Maps APIキーに置き換える

```javascript
const GOOGLE_MAPS_API_KEY = 'あなたのAPIキー';
```

**注意**: Google Maps PlatformでAPIキーを取得し、Maps JavaScript APIを有効化してください。
- [Google Maps Platform](https://developers.google.com/maps/documentation/javascript/get-api-key)

### 3. データの準備

1. メインデータ（公共施設一覧CSV）を `data/kokyoshisetsuichiran_2021.csv` に配置
2. サブデータ（支援情報CSV）を `data/support_info.csv` に配置

**注意**: サンプルデータが既に含まれています。実際のデータに置き換えてください。

### 4. データ変換（ETL）

```bash
npm run build
```

これにより `data/facilities.geojson` が生成されます。

### 5. 開発サーバーの起動

```bash
npm start
```

ブラウザで `http://localhost:8080` を開いてください。

## Firebase Hostingへのデプロイ

1. Firebase CLI をインストールし、ログイン
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
2. FirebaseプロジェクトIDを `.firebaserc` の `YOUR_FIREBASE_PROJECT_ID` に設定
3. 初回のみ（必要に応じて）ホスティング設定を確認
   ```bash
   firebase init hosting
   ```
   - publicディレクトリ: `.` を指定
   - SPA設定: `Yes`（既に `firebase.json` でリライト済み）
4. データを更新する場合は再度 GeoJSON を生成
   ```bash
   npm run build
   ```
5. デプロイ
   ```bash
   firebase deploy --only hosting
   ```

デプロイ後、Firebase Hosting のURLまたは独自ドメインでアプリが公開されます。

## Firebaseで編集可能にする方法（オプション）

このアプリはローカルの `data/facilities.geojson` を既定で読み込みますが、Firebase（Firestore）を使ってリアルタイムで編集・公開することができます。以下は手順です。

1. Firebase プロジェクトを作成し、Firestore を有効化します。
2. `js/firebase-config.js` を作成し、プロジェクトの Web アプリのコンフィグを `FIREBASE_CONFIG` に貼り付け、`ENABLE_FIREBASE = true` に変更します。
3. Firebase Authentication（Email/Password）を有効化し、管理者ユーザーを作成しておきます。
4. Firestore のコレクション `facilities` に施設ドキュメントを追加します。適切なドキュメント構造の例は以下です。

```json
{
   "name": "施設名",
   "address": "所在地",
   "phone": "電話番号",
   "lat": 34.6937,
   "lon": 135.5023,
   "support": {
      "has_sign_language": true,
      "has_written_comm": false
   },
   "note": "備考"
}
```

5. Firebaseコンソールから Firestore ルールを適切に設定します（例: 編集は管理者のみ許可）。
6. アプリのヘッダーにある「管理者ログイン」ボタンでログインし、「編集モード」をオンにすると、ポップアップ画面から施設を編集・削除できます。

注意: この編集機能は追加の認証と Cloud Firestore セキュリティルールが必要です。運用環境では必ずルールで書き込みを制御してください。

### Firestore セキュリティルール（例）

以下は、読み取りは公開、書き込みはカスタムクレーム `admin` を持つ認証済みユーザーのみに許可する例です。実際の運用ポリシーに合わせて調整してください。

```js
rules_version = '2';
service cloud.firestore {
   match /databases/{database}/documents {
      match /facilities/{docId} {
         allow read: if true;
         allow write: if request.auth != null && request.auth.token.admin == true;
      }
   }
}
```

カスタムクレームの設定は次のように Admin SDK を使って設定できます（例）:

```js
admin.auth().setCustomUserClaims(uid, { admin: true });
```

この設定により、管理者のみがアプリからの書き込みを行えるようになります。


## GitHubへの公開（オプション）

1. GitHub に新しいリポジトリを作成します（例: `osaka-shuwa-map`）。
2. リポジトリのルートで git を初期化していない場合は、以下を実行してコミットを作成し、push します:

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin git@github.com:YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

3. 公開方法の選択:
   - Firebase Hosting にデプロイ: README の手順通り `firebase deploy --only hosting` を実行します（おすすめ）。
   - GitHub Pages: `index.html` をリポジトリのルートに置き、Settings → Pages で `main` ブランチの `/(root)` を選択して公開できます。ただし、Firebaseの機能（Firestore読み書きなど）を使う場合は Firebase Hosting の方が運用しやすいです。

## 補足: データ同期のやり方

ローカルCSVを編集して新しいGeoJSONを生成する場合は、`npm run build` を実行して `data/facilities.geojson` を更新し、Firebase を使う場合は `scripts/etl.js` の結果を Firestore に書き込むスクリプトを追加します（運用では Cloud Functions などで自動化できます）。


## 使用方法

1. **ログイン**: 任意のユーザー名を入力（または空白のまま）して「地図を表示」をクリック
2. **検索**: サイドバーの検索ボックスで施設名・住所を検索
3. **フィルタ**: バリアフリー条件（手話、筆談、聴覚ループなど）で絞り込み
4. **地図操作**: 
   - マーカーをクリックして施設詳細を表示
   - リストから施設を選択して地図上で確認
5. **お気に入り**: 施設詳細ポップアップからお気に入りに追加
6. **レビュー**: 施設に評価とコメントを投稿
7. **指文字フォント**: ヘッダーのトグルスイッチで指文字表示に切り替え

## データ形式

### メインデータ（CSV）の必須カラム

- 施設名称
- 所在地
- 緯度（または住所からジオコーディング）
- 経度（または住所からジオコーディング）
- 電話番号

### サブデータ（CSV）の必須カラム

- 施設名称（またはID）
- 手話対応フラグ（true/false）
- 筆談対応フラグ（true/false）
- 聴覚ループフラグ（true/false）
- FAX番号
- Email

## 技術スタック

- HTML5, CSS3, JavaScript (ES6+)
- OpenLayers（地図ライブラリ）
- Node.js（データ変換スクリプト）

## ライセンス

MIT

