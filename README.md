# 究極大富豪 ULTIMATE DAIFUGO

大富豪のローカルルール132種をすべてON/OFFして遊べる大富豪。2〜6人、CPU対戦／オンライン対戦（Firebase匿名ログイン）。

## セットアップ
1. このフォルダに、いつもの `firebase-config.js` を置く（納品物には含めていません）
   - `const firebaseConfig = {...}` / `window.firebaseConfig = {...}` / `window.FIREBASE_CONFIG = {...}` のどれでも動きます
2. Firebaseコンソールで **Authentication → 匿名** と **Realtime Database** を有効化
3. Realtime Database のルールに以下を追加（既存ゲームのルールと並べて書けます）

```json
{
  "rules": {
    "ultimate-daifugo": {
      "rooms": {
        "$code": { ".read": "auth != null", ".write": "auth != null" }
      }
    }
  }
}
```

データはすべて `ultimate-daifugo/rooms/` の下に保存するので、他のゲームと同じFirebaseプロジェクトで共存できます。

4. GitHubにpushして GitHub Pages を有効化

※「CPUと対戦」はFirebaseなし（ローカルでindex.htmlを開くだけ）でも遊べます。

## 構成
- `js/rules.js` … ルール定義・プリセット（ルールを増やすときはここに1行追加）
- `js/cards.js` … 役の判定・強さ比較・しばり・効果
- `js/engine.js` … ゲーム進行（ホストのブラウザで動作）
- `js/ai.js` … CPU思考
- `js/net.js` … Firebase通信
- `js/ui.js` … 画面・演出
- `js/audio.js` … 効果音（WebAudio合成、音声ファイル不要）

## オンラインの仕組み
ホストのブラウザがゲームを進行し、状態をFirebaseに書き込みます。
参加者の操作はFirebase経由でホストに送られます。
ゲーム中に参加者が切断すると、その席はCPUが代打ちし、同じブラウザで同じ番号のルームに再参加すると復帰します。
ホストが退出するとルームは閉じられます。
