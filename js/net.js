/* 究極大富豪 - Firebase（匿名ログイン + Realtime Database） */
(function () {
  const UD = (window.UD = window.UD || {});
  const ROOT = 'ultimate-daifugo/rooms';

  function findConfig() {
    if (window.FIREBASE_CONFIG) return window.FIREBASE_CONFIG;
    if (window.firebaseConfig) return window.firebaseConfig;
    try { if (typeof firebaseConfig !== 'undefined') return firebaseConfig; } catch (e) { /* noop */ }
    return null;
  }

  const Net = (UD.Net = {
    ready: false, uid: null, offset: 0, db: null, room: null, code: null, subs: [],
    async init() {
      if (this.ready) return true;
      if (!window.firebase) throw new Error('Firebase SDKを読み込めませんでした');
      if (!firebase.apps.length) {
        const cfg = findConfig();
        if (!cfg) throw new Error('firebase-config.js が見つかりません');
        firebase.initializeApp(cfg);
      }
      const cred = await firebase.auth().signInAnonymously();
      this.uid = cred.user.uid;
      this.db = firebase.database();
      this.db.ref('.info/serverTimeOffset').on('value', (s) => (this.offset = s.val() || 0));
      this.ready = true;
      return true;
    },
    now() { return Date.now() + (this.offset || 0); },
    ref(code) { return this.db.ref(`${ROOT}/${code}`); },

    async createRoom(name, rules) {
      let code;
      for (let i = 0; i < 20; i++) {
        code = String(Math.floor(10000 + Math.random() * 90000));
        const snap = await this.ref(code).child('status').once('value');
        if (!snap.exists()) break;
      }
      const ref = this.ref(code);
      await ref.set({
        host: this.uid, status: 'lobby', createdAt: firebase.database.ServerValue.TIMESTAMP,
        rulesJson: JSON.stringify(rules), cpus: null,
        members: { [this.uid]: { name, online: true, joinedAt: firebase.database.ServerValue.TIMESTAMP } },
      });
      ref.child('status').onDisconnect().set('closed');
      this.attach(code);
      return code;
    },
    async joinRoom(code, name) {
      const ref = this.ref(code);
      const snap = await ref.once('value');
      if (!snap.exists()) throw new Error('ルームが見つかりません');
      const v = snap.val();
      if (v.status === 'closed') throw new Error('このルームは閉じられています');
      const members = v.members || {};
      const inGame = v.status === 'playing';
      if (inGame) {
        const st = v.stateJson ? JSON.parse(v.stateJson) : null;
        if (!st || !st.players.some((p) => p.uid === this.uid)) throw new Error('ゲーム中のため参加できません');
      } else {
        const count = Object.values(members).filter((m) => m.online).length + Object.keys(v.cpus || {}).length;
        if (!members[this.uid] && count >= 6) throw new Error('満員です（最大6人）');
      }
      const mref = ref.child('members/' + this.uid);
      await mref.update({ name, online: true, joinedAt: members[this.uid] ? members[this.uid].joinedAt : firebase.database.ServerValue.TIMESTAMP });
      mref.onDisconnect().update({ online: false });
      this.attach(code);
      return v;
    },
    attach(code) {
      this.detach();
      this.code = code;
      this.room = this.ref(code);
    },
    on(path, cb, ev) {
      const r = path ? this.room.child(path) : this.room;
      const e = ev || 'value';
      r.on(e, cb);
      this.subs.push(() => r.off(e, cb));
    },
    detach() {
      this.subs.forEach((f) => f());
      this.subs = [];
      this.room = null;
      this.code = null;
    },
    async leave(isHost) {
      if (!this.room) return;
      const r = this.room;
      this.detach();
      try {
        if (isHost) { await r.child('status').onDisconnect().cancel(); await r.remove(); }
        else { await r.child('members/' + this.uid).onDisconnect().cancel(); await r.child('members/' + this.uid).remove(); }
      } catch (e) { console.warn(e); }
    },
    set(path, v) { return this.room && this.room.child(path).set(v); },
    update(v) { return this.room && this.room.update(v); },
    // ===== 短いルールコード（Firebaseに保存して5文字で呼び出す） =====
    async saveCode(kind, data) {
      await this.init();
      const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const hash = (str, seed) => {
        let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
        for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return 4294967296 * (2097151 & h2) + (h1 >>> 0);
      };
      for (let salt = 0; salt < 20; salt++) {
        let h = hash(kind + data, salt), code = '';
        for (let i = 0; i < 5; i++) { code += ALPH[h % 32]; h = Math.floor(h / 32); }
        const ref = this.db.ref('ultimate-daifugo/codes/' + code);
        const snap = await ref.once('value');
        if (!snap.exists()) { await ref.set({ k: kind, d: data, t: firebase.database.ServerValue.TIMESTAMP }); return code; }
        const v = snap.val();
        if (v && v.k === kind && v.d === data) return code;
      }
      throw new Error('コードを発行できませんでした');
    },
    async loadCode(code) {
      await this.init();
      const snap = await this.db.ref('ultimate-daifugo/codes/' + code.toUpperCase()).once('value');
      if (!snap.exists()) throw new Error('そのコードは見つかりません');
      return snap.val();
    },
    pushAction(a) { return this.room && this.room.child('actions').push({ uid: this.uid, j: JSON.stringify(a), t: firebase.database.ServerValue.TIMESTAMP }); },
  });
})();
