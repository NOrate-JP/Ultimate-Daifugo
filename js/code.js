/* 究極大富豪 - ルールコード（数字＋英大文字、オフラインで使える圧縮コード）
   ・通常ルール：初期設定からの変更だけを詰める（短い）／変更が多いときは全項目を固定31文字で
   ・自作ルール：1個あたり約7〜9文字（名前は含めない）
   ※ ルール項目は今後も末尾に追加していけば、古いコードの「変更だけ」形式は読み続けられる */
(function () {
  const UD = window.UD;
  const ALPH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const B36 = 36n;
  const FIXED_LEN = 31;
  const toStr = (n) => { if (n === 0n) return '0'; let t = ''; while (n > 0n) { t = ALPH[Number(n % B36)] + t; n /= B36; } return t; };
  const toNum = (str) => {
    let n = 0n;
    for (const ch of str) { const v = ALPH.indexOf(ch); if (v < 0) throw new Error('使えない文字が入っています'); n = n * B36 + BigInt(v); }
    return n;
  };
  // 混合基数：digits = [[値, 基数], ...]（先頭が最下位）
  const pack = (digits) => { let n = 0n; for (let i = digits.length - 1; i >= 0; i--) n = n * BigInt(digits[i][1]) + BigInt(digits[i][0]); return n; };
  class Reader {
    constructor(n) { this.n = n; }
    take(radix) { const r = BigInt(radix); const v = Number(this.n % r); this.n /= r; return v; }
  }
  const clean = (code) => String(code || '').toUpperCase().replace(/[\s\-_]/g, '');
  const defIndex = (d, v) => (d.type === 'bool' ? (v ? 1 : 0) : Math.max(0, d.options.findIndex((o) => o[0] === v)));
  const radixOf = (d) => (d.type === 'bool' ? 2 : d.options.length);

  // ===== 通常ルール =====
  function encodeRules(r) {
    const defs = UD.RULE_DEFS, def = UD.defaultRules();
    const changed = defs.map((d, i) => ({ d, i })).filter(({ d }) => r[d.id] !== def[d.id]);
    // 変更だけ形式：[種別0, 件数, (項目番号, 値)...]
    const dg = [[0, 2], [changed.length, defs.length + 1]];
    changed.forEach(({ d, i }) => {
      dg.push([i, defs.length]);
      if (d.type === 'select') {
        const others = d.options.filter((o) => o[0] !== def[d.id]);
        dg.push([Math.max(0, others.findIndex((o) => o[0] === r[d.id])), others.length]);
      }
    });
    const diff = toStr(pack(dg));
    if (diff.length < FIXED_LEN) return diff;
    // 全項目形式（固定31文字）
    const all = [[0, 2]].concat(defs.map((d) => [defIndex(d, r[d.id]), radixOf(d)]));
    return toStr(pack(all)).padStart(FIXED_LEN, '0');
  }
  function decodeRules(code) {
    code = clean(code);
    if (!code) throw new Error('コードが空です');
    const rd = new Reader(toNum(code));
    if (rd.take(2) !== 0) throw new Error('それは自作ルールコードです');
    const defs = UD.RULE_DEFS, out = UD.defaultRules();
    if (code.length === FIXED_LEN) {
      defs.forEach((d) => { const v = rd.take(radixOf(d)); out[d.id] = d.type === 'bool' ? v === 1 : d.options[v][0]; });
    } else {
      const k = rd.take(defs.length + 1);
      for (let j = 0; j < k; j++) {
        const d = defs[rd.take(defs.length)];
        if (d.type === 'bool') out[d.id] = !out[d.id];
        else { const others = d.options.filter((o) => o[0] !== out[d.id]); out[d.id] = others[rd.take(others.length)][0]; }
      }
    }
    if (rd.n !== 0n) throw new Error('コードが正しくありません');
    return out;
  }

  // ===== 自作ルール =====
  const mask = (list, all) => all.reduce((a, x, i) => a + (list.includes(x) ? 1 << i : 0), 0);
  const unmask = (m, all) => all.filter((x, i) => m & (1 << i));
  const RANKS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const SUITS = ['S', 'H', 'D', 'C'];
  const idx = (list, v) => Math.max(0, list.findIndex((x) => x[0] === v));
  // v1（旧版）のタイミング・効果の一覧。旧コードも読めるように残しておく
  const NEW_EFFECTS = ['clearLock', 'resetRev', 'takeField', 'discardRandom', 'stealRandom', 'giveWeakest', 'swapRandom', 'shuffleHands', 'rankBomb', 'noPass', 'frozen', 'noEffect'];
  const TABLES = {
    v2: { timings: () => UD.CUSTOM_TIMINGS, effs: (kind) => UD.CUSTOM_EFFECTS.filter((e) => e.kind === kind) },
    v1: { timings: () => UD.CUSTOM_TIMINGS.slice(0, 5), effs: (kind) => UD.CUSTOM_EFFECTS.filter((e) => e.kind === kind && !NEW_EFFECTS.includes(e.id)) },
  };
  function customDigits(c) {
    const dg = [];
    const kind = UD.timingKind(c.timing);
    const effs = TABLES.v2.effs(kind);
    const E = UD.customEffect(c.effect);
    dg.push([c.enabled ? 1 : 0, 2], [mask(c.ranks, RANKS), 8192], [mask(c.suits, SUITS), 16], [c.joker ? 1 : 0, 2]);
    dg.push([idx(UD.CUSTOM_TIMINGS, c.timing), UD.CUSTOM_TIMINGS.length], [Math.max(0, effs.findIndex((e) => e.id === c.effect)), effs.length]);
    dg.push([idx(UD.CUSTOM_MELD, c.meld), UD.CUSTOM_MELD.length]);
    if (kind !== 'always') dg.push([idx(UD.CUSTOM_COUNT, c.count), UD.CUSTOM_COUNT.length], [idx(UD.CUSTOM_WHEN, c.when), UD.CUSTOM_WHEN.length]);
    if (E.target) dg.push([idx(UD.CUSTOM_TARGETS, c.target), UD.CUSTOM_TARGETS.length]);
    if (E.num) dg.push([c.n - E.num[0], E.num[1] - E.num[0] + 1]);
    if (c.effect === 'restrict') {
      dg.push([idx(UD.CUSTOM_RESTRICT, c.rmode), UD.CUSTOM_RESTRICT.length]);
      if (c.rmode === 'suits') dg.push([mask(c.rsuits, SUITS), 16]);
      if (c.rmode === 'ranks') dg.push([mask(c.rranks, RANKS), 8192]);
    }
    return dg;
  }
  function encodeCustom(list) {
    list = UD.normalizeCustom(list).slice(0, 40);
    let dg = [[1, 2], [list.length, 41]];
    list.forEach((c) => (dg = dg.concat(customDigits(c))));
    dg.push([23, 36]); // 新形式の目印（最上位）
    return toStr(pack(dg));
  }
  function decodeCustom(code) {
    code = clean(code);
    if (!code) throw new Error('コードが空です');
    try { return decodeCustomWith(code, TABLES.v2, 23n); } catch (e) { if (e.message === 'それはルールコードです') throw e; }
    return decodeCustomWith(code, TABLES.v1, 0n);
  }
  function decodeCustomWith(code, TB, tail) {
    const rd = new Reader(toNum(code));
    if (rd.take(2) !== 1) throw new Error('それはルールコードです');
    const k = rd.take(41);
    const out = [];
    for (let j = 0; j < k; j++) {
      const c = UD.newCustom();
      c.enabled = rd.take(2) === 1;
      c.ranks = unmask(rd.take(8192), RANKS);
      c.suits = unmask(rd.take(16), SUITS);
      c.joker = rd.take(2) === 1;
      const tms = TB.timings();
      c.timing = tms[rd.take(tms.length)][0];
      const kind = UD.timingKind(c.timing);
      const effs = TB.effs(kind);
      c.effect = effs[rd.take(effs.length)].id;
      const E = UD.customEffect(c.effect);
      c.meld = UD.CUSTOM_MELD[rd.take(UD.CUSTOM_MELD.length)][0];
      if (kind !== 'always') { c.count = UD.CUSTOM_COUNT[rd.take(UD.CUSTOM_COUNT.length)][0]; c.when = UD.CUSTOM_WHEN[rd.take(UD.CUSTOM_WHEN.length)][0]; }
      if (E.target) c.target = UD.CUSTOM_TARGETS[rd.take(UD.CUSTOM_TARGETS.length)][0];
      if (E.num) c.n = rd.take(E.num[1] - E.num[0] + 1) + E.num[0];
      if (c.effect === 'restrict') {
        c.rmode = UD.CUSTOM_RESTRICT[rd.take(UD.CUSTOM_RESTRICT.length)][0];
        if (c.rmode === 'suits') c.rsuits = unmask(rd.take(16), SUITS);
        if (c.rmode === 'ranks') c.rranks = unmask(rd.take(8192), RANKS);
      }
      c.name = E.name;
      out.push(c);
    }
    if (rd.n !== tail) throw new Error('コードが正しくありません');
    return UD.normalizeCustom(out);
  }
  UD.Code = { encodeRules, decodeRules, encodeCustom, decodeCustom };
})();
