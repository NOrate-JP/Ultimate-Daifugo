/* 究極大富豪 - カード・役・強さ・出せるかの判定 */
(function () {
  const UD = (window.UD = window.UD || {});
  const SUITS = ['S', 'H', 'D', 'C'];
  const SUIT_CH = { S: '♠', H: '♥', D: '♦', C: '♣', X: '★' };
  const RL = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: 'JOKER' };
  const SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3, X: 4 };

  const C = (UD.Cards = {});
  C.SUITS = SUITS;
  C.SUIT_CH = SUIT_CH;
  C.label = (r) => RL[r] || String(r);
  C.isRed = (s) => s === 'H' || s === 'D';
  C.isBlack = (s) => s === 'S' || s === 'C';
  C.colorOf = (s) => (C.isRed(s) ? 'R' : 'B');
  C.cardLabel = (id) => { const c = C.card(id); return c.joker ? 'JOKER' : SUIT_CH[c.s] + C.label(c.r); };
  C.faceNum = (id) => { const c = C.card(id); if (c.joker) return 0; if (c.r === 14) return 1; if (c.r === 15) return 2; return c.r; };

  C.makeDeck = function (jokers) {
    const d = [];
    SUITS.forEach((s) => { for (let r = 3; r <= 15; r++) d.push(s + r); });
    for (let i = 1; i <= jokers; i++) d.push('JK' + i);
    return d;
  };
  const cache = {};
  C.card = function (id) {
    if (cache[id]) return cache[id];
    const c = id.startsWith('JK') ? { id, joker: true, s: 'X', r: 16 } : { id, joker: false, s: id[0], r: parseInt(id.slice(1), 10) };
    return (cache[id] = c);
  };

  // ===== 強さ =====
  C.customFlip = (s) => !!(s && s.customFx && s.customFx.filter((e) => e.type === 'tempRev').length % 2);
  C.flip = (s) => (!!(s && s.revolution) !== !!(s && s.elevenBack)) !== C.customFlip(s);
  // 自作ルールのカード条件
  C.cardMatch = function (id, c) {
    const x = C.card(id);
    const any = !c.ranks.length && !c.suits.length;
    if (x.joker) return c.joker || any;
    if (any) return !c.joker;
    return (!c.ranks.length || c.ranks.includes(x.r)) && (!c.suits.length || c.suits.includes(x.s));
  };
  C.customMeldOk = (c, m) => c.meld === 'any' || (c.meld === 'single' && m.type === 'group' && m.n === 1) || (c.meld === 'multi' && m.type === 'group' && m.n >= 2) || (c.meld === 'seq' && C.isRun(m));
  C.baseVal = function (r, s) {
    if (s && s.religion) { if (r === 14) return 1; if (r === 15) return 2; if (r === 13) return 12; if (r === 12) return 13; }
    return r;
  };
  // 数字の強さ（大きいほど強い）
  C.rankVal = function (r, s) {
    if (r >= 16) return 99;
    if (s && s.absRank === r) return 50;
    const v = C.baseVal(r, s);
    return C.flip(s) ? 20 - v : v;
  };
  C.jokerVal = function (s, R) {
    if (s && s.arthur) return C.flip(s) ? 20 - 10.5 : 10.5;
    if (R && R.jokerRevWeak && s && s.revolution) return -5;
    return 99;
  };
  C.cardVal = (id, s, R) => (C.card(id).joker ? C.jokerVal(s, R) : C.rankVal(C.card(id).r, s));
  C.order = (s) => [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].sort((a, b) => C.rankVal(a, s) - C.rankVal(b, s));
  C.stepRank = function (r, s, d) {
    const o = C.order(s);
    const i = o.indexOf(r);
    return i < 0 ? undefined : o[i + d];
  };
  C.meldVal = function (m, s, R) {
    if (m.allJoker) return m.n === 1 ? C.jokerVal(s, R) : 99;
    if (R && R.custom && R.custom.length && m.type === 'group') {
      for (const c of R.custom) {
        if (!c.enabled || c.timing !== 'always' || (c.effect !== 'strongest' && c.effect !== 'weakest') || !C.customMeldOk(c, m)) continue;
        if (m.cards.every((id) => C.card(id).joker || C.cardMatch(id, c))) return c.effect === 'strongest' ? 55 : -10;
      }
    }
    if (m.type === 'group' && m.rank === 7 && m.suits.length) {
      const f = C.flip(s);
      if (R.blackSeven && f && m.suits.every(C.isBlack)) return 60;
      if (R.redSeven && !f && m.suits.every(C.isRed)) return 60;
    }
    return C.rankVal(m.rank, s);
  };
  C.sortHand = function (ids, s, R) {
    ids.sort((a, b) => C.cardVal(a, s, R || {}) - C.cardVal(b, s, R || {}) || SUIT_ORDER[C.card(a).s] - SUIT_ORDER[C.card(b).s]);
    return ids;
  };

  // ===== 役の生成 =====
  C.makeGroup = function (ids, R) {
    const cs = ids.map(C.card);
    const nat = cs.filter((c) => !c.joker);
    let rank;
    if (!nat.length) rank = 16;
    else if (nat.every((c) => c.r === nat[0].r)) rank = nat[0].r;
    else if (R && R.jeanne && nat.every((c) => c.r === 12 || c.r === 13)) {
      const q = nat.filter((c) => c.r === 12).length, k = nat.length - q;
      if (q >= 1 && k <= q) rank = 12; else return null;
    } else return null;
    return { type: 'group', n: ids.length, rank, high: rank, cards: ids.slice(), suits: nat.map((c) => c.s),
      jokers: ids.length - nat.length, allJoker: !nat.length, posRanks: Array(ids.length).fill(rank) };
  };
  // ranks: 各位置の数字の並び
  C.makeRun = function (ids, ranks, type, d) {
    const cs = ids.map(C.card);
    const nat = cs.filter((c) => !c.joker);
    const jok = cs.filter((c) => c.joker).map((c) => c.id);
    const ordered = ranks.map((r) => { const f = nat.find((c) => c.r === r); return f ? f.id : jok.shift(); });
    return { type, n: ids.length, rank: ranks[0], high: ranks[ranks.length - 1], cards: ordered, d: d || 1,
      suits: type === 'emperor' ? nat.map((c) => c.s) : [nat[0].s], jokers: ids.length - nat.length, allJoker: false, posRanks: ranks.slice(),
      wrap: ranks.some((r, i) => i > 0 && r < ranks[i - 1]) };
  };
  const runRanks = (start, n, wrap) => {
    const out = [];
    for (let k = 0; k < n; k++) {
      const r = start + k;
      if (r > 15) { if (!wrap) return null; out.push(r - 13); } else out.push(r);
    }
    return out;
  };

  C.parseMeld = function (ids, R) {
    const res = [];
    const n = ids.length;
    if (!n) return res;
    const cs = ids.map(C.card);
    const nat = cs.filter((c) => !c.joker);
    const g = C.makeGroup(ids, R);
    if (g) res.push(g);
    if (!nat.length || n > 13) return res;
    const rs = nat.map((c) => c.r);
    const distinct = new Set(rs).size === rs.length;
    if (!distinct) return res;
    const sameSuit = nat.every((c) => c.s === nat[0].s);
    // 階段（トンネル含む）
    if (R.sequence && n >= R.sequence && sameSuit) {
      for (let st = 3; st <= 15; st++) {
        const rr = runRanks(st, n, R.tunnel);
        if (rr && rs.every((r) => rr.includes(r))) res.push(C.makeRun(ids, rr, 'seq'));
      }
    }
    // エンペラー
    if (R.emperor && n === 4 && new Set(nat.map((c) => c.s)).size === nat.length && !(nat.length > 1 && sameSuit)) {
      for (let st = 3; st <= 12; st++) {
        const rr = runRanks(st, 4, false);
        if (rs.every((r) => rr.includes(r))) res.push(C.makeRun(ids, rr, 'emperor'));
      }
    }
    // 等差数列（ジョーカーなし）
    if (R.arithmetic && n >= 3 && nat.length === n && sameSuit) {
      const sr = rs.slice().sort((a, b) => a - b);
      const d = sr[1] - sr[0];
      if (d >= 2 && sr.every((r, i) => i === 0 || r - sr[i - 1] === d)) res.push(C.makeRun(ids, sr, 'arith', d));
    }
    return res;
  };

  function combos(arr, k) {
    const out = [];
    const rec = (i, cur) => {
      if (cur.length === k) { out.push(cur.slice()); return; }
      for (let j = i; j < arr.length; j++) { cur.push(arr[j]); rec(j + 1, cur); cur.pop(); }
    };
    rec(0, []);
    return out;
  }
  C.combos = combos;

  // 手札から作れる全ての役
  C.genAll = function (hand, R) {
    const cs = hand.map(C.card);
    const jok = cs.filter((c) => c.joker).map((c) => c.id);
    const byRank = {};
    cs.forEach((c) => { if (!c.joker) (byRank[c.r] = byRank[c.r] || []).push(c.id); });
    const out = [];
    const seen = new Set();
    const add = (m) => {
      if (!m) return;
      const k = m.type + ':' + m.rank + ':' + m.cards.slice().sort().join(',');
      if (!seen.has(k)) { seen.add(k); out.push(m); }
    };
    const useJ = R.jokerRole !== 'strong' ? jok : [];
    Object.keys(byRank).forEach((r) => {
      let arr = byRank[r];
      if (R.jeanne && +r === 12 && byRank[13]) arr = arr.concat(byRank[13]);
      for (let size = 1; size <= arr.length + useJ.length; size++) {
        for (let nc = Math.max(1, size - useJ.length); nc <= Math.min(size, arr.length); nc++) {
          combos(arr, nc).forEach((cb) => add(C.makeGroup(cb.concat(useJ.slice(0, size - nc)), R)));
        }
      }
    });
    for (let size = 1; size <= jok.length; size++) add(C.makeGroup(jok.slice(0, size), R));
    if (R.sequence) {
      SUITS.forEach((s) => {
        const map = {};
        cs.forEach((c) => { if (c.s === s) map[c.r] = c.id; });
        if (!Object.keys(map).length) return;
        for (let st = 3; st <= 15; st++) {
          for (let len = R.sequence; len <= 13; len++) {
            const rr = runRanks(st, len, R.tunnel);
            if (!rr) break;
            let need = 0;
            const ids = [];
            for (const r of rr) {
              if (map[r]) ids.push(map[r]);
              else { if (need >= useJ.length) { need = 99; break; } ids.push(useJ[need]); need++; }
            }
            if (need > useJ.length) break;
            if (need === len) continue;
            add(C.makeRun(ids, rr, 'seq'));
          }
        }
      });
    }
    if (R.emperor) {
      for (let st = 3; st <= 12; st++) {
        const rec = (i, used, ids, jUsed) => {
          if (i === 4) { if (jUsed < 4) add(C.makeRun(ids, [st, st + 1, st + 2, st + 3], 'emperor')); return; }
          const r = st + i;
          cs.forEach((c) => { if (!c.joker && c.r === r && !used.includes(c.s)) rec(i + 1, used.concat(c.s), ids.concat(c.id), jUsed); });
          if (jUsed < useJ.length) rec(i + 1, used, ids.concat(useJ[jUsed]), jUsed + 1);
        };
        rec(0, [], [], 0);
      }
    }
    if (R.arithmetic) {
      SUITS.forEach((s) => {
        const rs = cs.filter((c) => !c.joker && c.s === s).map((c) => c.r).sort((a, b) => a - b);
        for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
          const d = rs[j] - rs[i];
          if (d < 2) continue;
          const run = [rs[i], rs[j]];
          let nx = rs[j] + d;
          while (rs.includes(nx)) {
            run.push(nx);
            add(C.makeRun(run.map((r) => s + r), run.slice(), 'arith', d));
            nx += d;
          }
        }
      });
    }
    return out;
  };

  C.isRun = (m) => m && (m.type === 'seq' || m.type === 'emperor' || m.type === 'arith');
  C.specialCut = function (m, R) {
    if (!m || m.type !== 'group' || m.jokers) return null;
    if (R.sandstorm && m.n === 3 && m.rank === 3) return 'sandstorm';
    if (R.ambulance && m.n === 2 && m.rank === 9) return 'ambulance';
    if (R.rokurokubi && m.n === 2 && m.rank === 6) return 'rokurokubi';
    return null;
  };
  C.isTaepodong = (m, R) => R.taepodong && m.type === 'group' && m.n === 6 && m.jokers === 2 && !m.allJoker;

  function subMulti(sub, sup) {
    const a = sup.slice();
    for (const x of sub) { const i = a.indexOf(x); if (i < 0) return false; a.splice(i, 1); }
    return true;
  }
  C.subMulti = subMulti;

  function lockOk(m, s) {
    const L = s.lock || {};
    if (L.suits && !subMulti(m.suits, L.suits)) return false;
    if (L.colors && !subMulti(m.suits.map(C.colorOf), L.colors)) return false;
    if (L.partial && !m.suits.includes(L.partial) && !m.jokers) return false;
    if (L.parity != null && !m.allJoker && m.type === 'group' && (C.faceNum(m.cards.find((id) => !C.card(id).joker)) % 2) !== L.parity) return false;
    return true;
  }

  // 出し方の種類を判定（出せないなら null）
  C.classify = function (m, s, R) {
    if (!m) return null;
    if (m.type === 'seq' && !R.sequence) return null;
    if (m.type === 'emperor' && !R.emperor) return null;
    if (m.type === 'arith' && !R.arithmetic) return null;
    if (R.jokerRole === 'strong' && m.jokers && !m.allJoker) return null;
    const F = s.field;
    if (!F) return 'lead';
    if (C.isTaepodong(m, R)) return 'taepodong';
    const L = s.lock || {};
    if (L.guerrilla) return m.type === 'group' && !m.allJoker && m.rank === L.guerrilla && m.n > F.n ? 'guerrilla' : null;
    if (R.spade3 && F.type === 'group' && F.n === 1 && F.allJoker && m.type === 'group' && m.n === 1 && m.cards[0] === 'S3') return 'spade3';
    if (R.jokerReturn && F.allJoker && F.n === 1 && m.allJoker && m.n === 1) return 'jokerReturn';
    if (C.specialCut(m, R) && F.type === 'group' && F.n === m.n) return 'special';
    const flip = C.flip(s);
    const single = (x) => x.type === 'group' && x.n === 1 && !x.allJoker;
    if (R.assassin && single(m) && single(F) && ((!flip && m.rank === 3 && F.rank === 15) || (flip && m.rank === 15 && F.rank === 3))) return 'assassin';
    if (m.type === 'emperor') {
      if ((F.type === 'seq' && F.n === 4) || (F.type === 'emperor' && C.rankVal(m.rank, s) > C.rankVal(F.rank, s))) return 'normal';
      return null;
    }
    if (F.type === 'emperor') return null;
    if (F.type === 'group' && m.type === 'group' && !F.allJoker && !m.allJoker && m.rank === F.rank) {
      if (R.oikaku && F.n === 2 && m.n === 2) return 'oikaku';
      if (R.guerrilla && m.n > F.n) return 'guerrilla';
      if (R.catapult) return 'catapult';
    }
    if ((R.downNumber || R.shitagiri) && single(m) && single(F) && !m.jokers && m.suits[0] === F.suits[0] && C.stepRank(F.rank, s, -1) === m.rank) {
      return R.shitagiri ? 'shitagiri' : 'down';
    }
    if (m.type !== F.type || m.n !== F.n) return null;
    if (m.type === 'arith' && m.d !== F.d) return null;
    if (F.allJoker) return null;
    if (!lockOk(m, s)) return null;
    if (m.allJoker) return 'normal';
    if (L.num && m.type === 'group') return C.stepRank(F.rank, s, 1) === m.rank ? 'normal' : null;
    // 革命返しを「革命前の強さ」で判定
    if (R.revReturn === 'before' && s.revField && m.type === 'group' && m.n >= 4) {
      const pre = Object.assign({}, s, { revolution: !s.revolution });
      return C.meldVal(m, pre, R) > C.meldVal(F, pre, R) ? 'normal' : null;
    }
    if (C.isRun(m) && !R.seqStack) return C.rankVal(m.rank, s) > C.rankVal(F.high, s) && C.rankVal(m.high, s) > C.rankVal(F.high, s) ? 'normal' : null;
    return C.meldVal(m, s, R) > C.meldVal(F, s, R) ? 'normal' : null;
  };
  C.canPlay = (m, s, R) => !!C.classify(m, s, R);

  function matchSuits(Ps, Pj, Cs, Cj) {
    if (!Ps.length || !Cs.length) return null;
    if (!Pj && subMulti(Cs, Ps)) return Ps.slice();
    if (!Cj && subMulti(Ps, Cs)) return Cs.slice();
    return null;
  }
  // しばりの更新（直前の場 P に m を出した）
  C.nextLock = function (P, m, s, R) {
    const L = Object.assign({}, s.lock || {});
    const st = Object.assign({}, s.streak || {});
    if (!P || P.type !== m.type || m.type === 'emperor' || P.allJoker || m.allJoker) { s.streak = {}; return L; }
    const need = (R.shibariTurns || 2) - 1;
    const suitM = matchSuits(P.suits, P.jokers, m.suits, m.jokers);
    const colM = matchSuits(P.suits.map(C.colorOf), P.jokers, m.suits.map(C.colorOf), m.jokers);
    const numM = m.type === 'group' && C.stepRank(P.rank, s, 1) === m.rank;
    st.suit = suitM ? (st.suit || 0) + 1 : 0;
    st.color = colM ? (st.color || 0) + 1 : 0;
    st.num = numM ? (st.num || 0) + 1 : 0;
    if (R.shibari && !L.suits && suitM && st.suit >= need) L.suits = suitM;
    if (R.colorShibari && !L.colors && !L.suits && colM && st.color >= need) L.colors = colM;
    if (R.numShibari && !L.num && numM && st.num >= need) L.num = true;
    if (R.gekiShibari && suitM && numM && st.suit >= need && st.num >= need) { L.suits = suitM; L.num = true; L.geki = true; }
    if (R.kataShibari && !L.suits && !L.partial && m.suits.length > 1) {
      const common = m.suits.find((x) => P.suits.includes(x));
      if (common) L.partial = common;
    }
    s.streak = st;
    return L;
  };

  // 禁止上がり（s は効果適用後）
  C.forbiddenReason = function (m, s, R) {
    if (!m) return null;
    const strongest = s.revolution ? 3 : 15;
    const effRanks = { 5: R.fiveSkip || R.redFive || R.fiveCut, 7: R.sevenPass || R.sevenAttach || R.sevenCut, 9: R.nineReverse || R.nineReturn || R.nineBet,
      10: R.tenDiscard || R.tenSkip, 11: R.elevenBack, 12: R.queenBomber || R.qLove || R.qReverse || R.qCut, 13: R.kReverse || R.reKing || R.kingPastor,
      14: R.aTax || R.nextAce, 4: R.fourCut, 8: R.eightCut, 6: R.sixBack || R.sixCut, 15: R.twoBack || R.tyrant };
    for (const cr of R.custom || []) {
      if (cr.enabled && cr.timing === 'always' && cr.effect === 'noFinish' && C.customMeldOk(cr, m) && m.cards.some((id) => C.cardMatch(id, cr))) return cr.name || '自作ルール';
    }
    for (const id of m.cards) {
      const c = C.card(id);
      if (c.joker) { if (R.finJoker) return 'ジョーカー'; continue; }
      if (R.finTwo && c.r === strongest) return C.label(strongest);
      if (R.finEight && R.eightCut && c.r === 8 && (m.type === 'group' || R.eightSeq)) return '8';
      if (R.finSpade3 && R.spade3 && id === 'S3' && m.n === 1) return '♠3';
      if (R.finEleven && c.r === 11) return 'J';
      if (R.finSpecial && effRanks[c.r]) return C.label(c.r) + '（効果）';
    }
    return null;
  };

  C.meldName = function (m) {
    if (!m) return '';
    if (m.type === 'emperor') return 'エンペラー';
    if (m.type === 'seq') return `${SUIT_CH[m.suits[0]]}${C.label(m.rank)}〜${C.label(m.high)} 階段`;
    if (m.type === 'arith') return `${SUIT_CH[m.suits[0]]}${m.posRanks.map(C.label).join('-')} 等差`;
    if (m.allJoker) return m.n === 1 ? 'ジョーカー' : `ジョーカー×${m.n}`;
    const NM = { 1: '', 2: 'ペア', 3: 'スリーカード', 4: 'フォーカード' };
    const nm = m.n in NM ? NM[m.n] : m.n + '枚出し';
    return `${C.label(m.rank)} ${nm}`.trim();
  };
})();
