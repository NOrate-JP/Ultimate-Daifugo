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
  // 世代ごとに項目の並びと選択肢の数を固定して、古いコードも読めるようにする
  //  g1：最初の版（全項目）／g2：ローグライク設定を追加し、CPUの速さ・秒読み・持ち時間を外した版／g3：今の版
  //  変更だけ形式：最上位の目印で区別（g1=なし、g2=23、g3=29,17の2桁）
  //  全項目形式（31文字）：g1の最大値 → g2の最大値 → g3 の順に数の範囲で区別
  const NOCODE = ['cpuSpeed', 'turnTime', 'timeBank'];
  const G2_NEW = ['rogueScope', 'rogueLoser'];
  const G3_NEW = ['datsuzeiPenalty', 'daikakumeiA', 'fiveSkipCount', 'elevenFirstOnly'];
  const G4_NEW = ['tableau2p'];
  const OLD_OPTS = { seatChange: 3 }; // g1・g2 での選択肢の数（選択肢は末尾に追加しているので番号はそのまま）
  const GENS = {
    g1: { defs: () => UD.RULE_DEFS.filter((d) => !G2_NEW.includes(d.id) && !G3_NEW.includes(d.id) && !G4_NEW.includes(d.id)), old: true, mark: 0n },
    g2: { defs: () => UD.RULE_DEFS.filter((d) => !NOCODE.includes(d.id) && !G3_NEW.includes(d.id) && !G4_NEW.includes(d.id)), old: true, mark: 23n },
    g3: { defs: () => UD.RULE_DEFS.filter((d) => !NOCODE.includes(d.id) && !G4_NEW.includes(d.id)), old: false, mark: 641n, m: [29, 17], excl: false }, // 29 + 36×17（2桁の目印）
    g4: { defs: () => UD.RULE_DEFS.filter((d) => !NOCODE.includes(d.id)), old: false, mark: 427n, m: [31, 11], excl: true }, // 31 + 36×11
  };
  const optsOf = (d, g) => (d.type === 'bool' ? null : g.old && OLD_OPTS[d.id] ? d.options.slice(0, OLD_OPTS[d.id]) : d.options);
  const radixG = (d, g) => (d.type === 'bool' ? 2 : optsOf(d, g).length);
  const maxOf = (g) => g.defs().reduce((a, d) => a * BigInt(radixG(d, g)), 2n);
  // g3：意味が親の設定に従属する項目はまとめて1つの値にする（親がOFFなら子は初期値）
  const FOLD = [['fiveSkip', 'fiveSkipCount'], ['elevenBack', 'elevenFirstOnly'], ['datsuzei', 'datsuzeiPenalty'], ['rogue', 'rogueScope', 'rogueLoser'],
    ['scoring', 'targetScore'], ['exchange', 'exchangeOrder', 'jokerExempt']];
  const vals = (d) => (d.type === 'bool' ? [false, true] : d.options.map((o) => o[0]));
  // g4：併用できないペアも1つの値にまとめる（両方ONはありえないので3通り）
  function units(g) {
    const defs = g.defs(), dm = {}, def = UD.defaultRules();
    defs.forEach((d) => (dm[d.id] = d));
    const EX = g.excl ? UD.EXCLUSIVE : [];
    const folded = new Set(FOLD.flat().concat(EX.flat()));
    const U = [];
    defs.forEach((d) => {
      const ex = EX.find((x) => x[0] === d.id);
      if (ex) { U.push({ ids: ex, combos: [[false, false], [true, false], [false, true]] }); return; }
      const f = FOLD.find((x) => x[0] === d.id);
      if (f) {
        const subs = f.slice(1).map((id) => dm[id]);
        const combos = [];
        vals(d).forEach((v) => {
          if (!UD.isRuleOn(d, v)) { combos.push([v].concat(subs.map((x) => def[x.id]))); return; }
          let acc = [[v]];
          subs.forEach((x) => { const nx = []; acc.forEach((c) => vals(x).forEach((w) => nx.push(c.concat([w])))); acc = nx; });
          combos.push(...acc);
        });
        U.push({ ids: f, combos });
      } else if (!folded.has(d.id)) U.push({ ids: [d.id], combos: vals(d).map((v) => [v]) });
    });
    return U;
  }
  const comboIdx = (u, r) => {
    const d0 = UD.RULE_DEFS.find((d) => d.id === u.ids[0]);
    const isEx = UD.EXCLUSIVE.some((x) => x[0] === u.ids[0] && x[1] === u.ids[1]) && u.combos.length === 3 && u.combos[2][1] === true;
    const want = isEx ? [!!r[u.ids[0]], !r[u.ids[0]] && !!r[u.ids[1]]] : u.ids.map((id, i) => (i > 0 && !UD.isRuleOn(d0, r[u.ids[0]]) ? UD.defaultRules()[id] : r[id]));
    return Math.max(0, u.combos.findIndex((c) => c.every((v, i) => v === want[i])));
  };
  const maxU = (g) => units(g).reduce((a, u) => a * BigInt(u.combos.length), 2n);
  function encodeRules(r) {
    const g = GENS.g4, U = units(g), def = UD.defaultRules();
    const changed = U.map((u, i) => ({ u, i, v: comboIdx(u, r), d0: comboIdx(u, def) })).filter((x) => x.v !== x.d0);
    // 変更だけ形式：[種別0, 件数, (項目番号, 値)..., 目印]
    const dg = [[0, 2], [changed.length, U.length + 1]];
    changed.forEach(({ u, i, v, d0 }) => {
      dg.push([i, U.length]);
      dg.push([v > d0 ? v - 1 : v, u.combos.length - 1]);
    });
    dg.push([g.m[0], 36], [g.m[1], 36]);
    const diff = toStr(pack(dg));
    if (diff.length < FIXED_LEN) return diff;
    // 全項目形式（固定31文字）
    const all = [[0, 2]].concat(U.map((u) => [comboIdx(u, r), u.combos.length]));
    return toStr(pack(all) + maxOf(GENS.g1) + maxOf(GENS.g2) + maxU(GENS.g3)).padStart(FIXED_LEN, '0');
  }
  function readU(n, full, g) {
    const U = units(g), rd = new Reader(n), out = UD.defaultRules(), def = UD.defaultRules();
    if (rd.take(2) !== 0) throw new Error('それは自作ルールコードです');
    const put = (u, ci) => { const c = u.combos[ci]; if (!c) throw new Error('コードが正しくありません'); u.ids.forEach((id, i) => (out[id] = c[i])); };
    if (full) U.forEach((u) => put(u, rd.take(u.combos.length)));
    else {
      const k = rd.take(U.length + 1);
      for (let j = 0; j < k; j++) {
        const u = U[rd.take(U.length)];
        if (!u) throw new Error('コードが正しくありません');
        const d0 = comboIdx(u, def), x = rd.take(u.combos.length - 1);
        put(u, x >= d0 ? x + 1 : x);
      }
    }
    if (rd.n !== (full ? 0n : g.mark)) throw new Error('コードが正しくありません');
    return out;
  }
  function readDiff(n, g) {
    const defs = g.defs(), rd = new Reader(n), out = UD.defaultRules();
    if (rd.take(2) !== 0) throw new Error('それは自作ルールコードです');
    const k = rd.take(defs.length + 1);
    for (let j = 0; j < k; j++) {
      const d = defs[rd.take(defs.length)];
      if (d.type === 'bool') out[d.id] = !out[d.id];
      else { const others = optsOf(d, g).filter((o) => o[0] !== out[d.id]); out[d.id] = others[rd.take(others.length)][0]; }
    }
    if (rd.n !== g.mark) throw new Error('コードが正しくありません');
    return out;
  }
  function readAll(n, g) {
    const rd = new Reader(n), out = UD.defaultRules();
    if (rd.take(2) !== 0) throw new Error('それは自作ルールコードです');
    g.defs().forEach((d) => { const v = rd.take(radixG(d, g)); out[d.id] = d.type === 'bool' ? v === 1 : optsOf(d, g)[v][0]; });
    if (rd.n !== 0n) throw new Error('コードが正しくありません');
    return out;
  }
  function decodeRules(code) {
    code = clean(code);
    if (!code) throw new Error('コードが空です');
    const n = toNum(code);
    if (n % 2n === 1n) throw new Error('それは自作ルールコードです');
    let out;
    if (code.length === FIXED_LEN) {
      const m1 = maxOf(GENS.g1), m2 = maxOf(GENS.g2);
      if (n < m1) out = readAll(n, GENS.g1);
      else if (n < m1 + m2) out = readAll(n - m1, GENS.g2);
      else if (n < m1 + m2 + maxU(GENS.g3)) out = readU(n - m1 - m2, true, GENS.g3);
      else out = readU(n - m1 - m2 - maxU(GENS.g3), true, GENS.g4);
    } else {
      let err;
      for (const g of [GENS.g4, GENS.g3]) { if (out) break; try { out = readU(n, false, g); } catch (e) { err = e; } }
      if (!out) for (const g of [GENS.g2, GENS.g1]) { try { out = readDiff(n, g); break; } catch (e) { err = e; } }
      if (!out) throw err;
    }
    NOCODE.forEach((id) => delete out[id]); // 遊ぶ環境の設定は今の設定のまま
    return out;
  }
  const CAP = () => ({ g4bits: Math.log2(Number(maxU(GENS.g4))), freeBits: Math.log2(Number(36n ** 31n - maxOf(GENS.g1) - maxOf(GENS.g2) - maxU(GENS.g3))) });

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
  UD.Code = { encodeRules, decodeRules, encodeCustom, decodeCustom, NOCODE, CAP };
})();
