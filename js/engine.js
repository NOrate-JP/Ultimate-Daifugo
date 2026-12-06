/* 究極大富豪 - ゲームエンジン（ホスト側で動作） */
(function () {
  const UD = (window.UD = window.UD || {});
  const C = UD.Cards;

  UD.rankNames = function (n, R) {
    if (n === 6) return R && R.rankNames6 === 'super' ? ['超富豪', '大富豪', '富豪', '貧民', '大貧民', '超貧民'] : ['大富豪', '富豪', '平民', '平民', '貧民', '大貧民'];
    return { 2: ['富豪', '貧民'], 3: ['富豪', '平民', '貧民'], 4: ['大富豪', '富豪', '貧民', '大貧民'], 5: ['大富豪', '富豪', '平民', '貧民', '大貧民'] }[n];
  };
  // 0点になる順位（貧民。6人戦は4位）
  UD.zeroIndex = (n) => ({ 2: 1, 3: 2, 4: 2, 5: 3, 6: 3 }[n]);
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const NORMAL = {};
  const numChoice = (purpose, seat, title, desc, lo, hi) => {
    const options = [];
    for (let v = lo; v <= hi; v++) options.push({ v, label: String(v) });
    return { kind: 'choice', purpose, seat, title, desc, options, num: [lo, hi] };
  };
  const strongestOf = (ids, k, exemptJoker) => {
    let pool = ids.slice();
    if (exemptJoker) { const nj = pool.filter((id) => !C.card(id).joker); if (nj.length >= k) pool = nj; }
    return pool.sort((a, b) => C.cardVal(b, NORMAL, {}) - C.cardVal(a, NORMAL, {})).slice(0, k);
  };

  // ===== 共有ロジック（ホスト・クライアント・CPUで使う） =====
  const L = (UD.Logic = {});
  L.posOf = (s, seat) => s.seatOrder.indexOf(seat);
  L.nextSeat = (s, seat, d) => s.seatOrder[(((L.posOf(s, seat) + d) % s.n) + s.n) % s.n];
  L.nextActive = function (s, seat, d) {
    d = d || s.dir || 1;
    let c = seat;
    for (let i = 0; i < s.n; i++) { c = L.nextSeat(s, c, d); if (!s.players[c].done) return c; }
    return -1;
  };
  // そのプレイヤーに適用されるルール（個別適用モード対応）
  L.rulesFor = function (s, seat) {
    const R = s.rules;
    if (seat == null || seat < 0 || !s.players[seat]) return R;
    const indiv = R.ruleScope === 'individual';
    const picks = s.picks && s.picks[seat];
    const all = s.picksAll || [];
    if (!indiv && !(picks && picks.length) && !all.length) return R;
    const o = Object.assign({}, R);
    if (indiv) {
      const key = s.players[seat].key;
      UD.INDIV_IDS.forEach((id) => { o[id] = !!(R.indiv && R.indiv[id] && R.indiv[id][key]); });
    }
    if (picks) picks.forEach((id) => (o[id] = true)); // ローグライクで獲得したルール（自分だけ）
    all.forEach((id) => (o[id] = true)); // ローグライクで全員に適用されたルール
    return o;
  };
  // ローグライクで提示するルール（自分に不利なだけの禁止上がり系などは除く）
  const ROGUE_EXCLUDE = ['finJoker', 'finTwo', 'finEight', 'finSpade3', 'finEleven', 'finSpecial', 'jokerRevWeak', 'eightSeq'];
  L.roguePool = (s, seat, skip) => {
    const R = L.rulesFor(s, seat);
    const self = (s.rules.rogueScope || 'choose') === 'self';
    return UD.INDIV_IDS.filter((id) => !(self && ROGUE_EXCLUDE.includes(id)) && !R[id] && !(skip || []).includes(id));
  };
  L.ROGUE_BAD = ROGUE_EXCLUDE;
  L.rogueNeed = (s, rg, i) => (rg.need && rg.need[i]) || 1;
  L.rogueDone = (s, rg, i) => ((rg.chosen && rg.chosen[i]) || []).length >= L.rogueNeed(s, rg, i);
  // 献上：自分で選ぶが「最強のn枚」でなければならない（同じ強さのカードはどれを選んでもよい）
  const tval = (id) => C.cardVal(id, NORMAL, {});
  L.tributeOK = function (hand, ids, R) {
    const desc = (a, b) => b - a;
    let pool = hand, pick = ids;
    if (R.jokerExempt) { pool = hand.filter((id) => !C.card(id).joker); pick = ids.filter((id) => !C.card(id).joker); }
    const top = pool.map(tval).sort(desc).slice(0, pick.length);
    const got = pick.map(tval).sort(desc);
    return top.length === got.length && top.every((v, i) => v === got[i]);
  };
  L.tributeEligible = function (hand, k, R) {
    const pool = R.jokerExempt ? hand.filter((id) => !C.card(id).joker) : hand;
    const vals = pool.map(tval).sort((a, b) => b - a);
    const th = vals[Math.min(k, vals.length) - 1];
    return hand.filter((id) => (R.jokerExempt && C.card(id).joker) || tval(id) >= th);
  };
  L.canAct = (s, seat) => s.phase === 'play' && !s.pending && s.turn === seat && !s.players[seat].done;
  L.canPlayNow = (s, seat) => L.canAct(s, seat) && s.yoyuuSeat !== seat;
  L.allMoves = function (s, seat) {
    const R = L.rulesFor(s, seat);
    let ms = C.genAll(s.players[seat].hand, R).filter((m) => C.classify(m, s, R));
    if (s.mustCard) ms = ms.filter((m) => m.cards.includes(s.mustCard));
    return ms;
  };
  L.legalMoves = function (s, seat) {
    if (!L.canPlayNow(s, seat)) return [];
    if (s.field && s.luckyField) return []; // ラッキーセブンの場は全員カードを出せない
    const ms = L.allMoves(s, seat);
    const rs = ms.filter((m) => L.customOk(m, s, seat));
    return rs.length || s.field ? rs : ms;
  };
  // 自作ルール「出せるカードを制限」
  L.restrictOk = function (m, e) {
    const nat = m.cards.map(C.card).filter((c) => !c.joker);
    switch (e.rmode) {
      case 'sameSuit': case 'suits': return nat.every((c) => e.rsuits.includes(c.s));
      case 'sameColor': return nat.every((c) => e.rcolors.includes(C.colorOf(c.s)));
      case 'ranks': return nat.every((c) => e.rranks.includes(c.r));
      case 'odd': return nat.every((c) => C.faceNum(c.id) % 2 === 1);
      case 'even': return nat.every((c) => C.faceNum(c.id) % 2 === 0);
      case 'single': return m.n === 1;
    }
    return true;
  };
  L.customOk = (m, s, seat) => (s.customFx || []).every((e) => e.type !== 'restrict' || !e.targets.includes(seat) || L.restrictOk(m, e));
  // 出したカードで発動する自作ルール
  L.customTrig = function (s, m, seat, R) {
    return (R.custom || []).filter((c) => {
      if (!c.enabled || c.timing === 'always') return false;
      if (c.when === 'lead' && s.field) return false;
      if (c.when === 'follow' && !s.field) return false;
      if (!C.customMeldOk(c, m)) return false;
      const k = m.cards.filter((id) => C.cardMatch(id, c)).length;
      return c.count === 0 ? k > 0 && k === m.cards.length : k >= c.count;
    });
  };
  L.canPass = function (s, seat) {
    if (!L.canAct(s, seat)) return false;
    if ((s.customFx || []).some((e) => e.type === 'noPass' && e.targets.includes(seat)) && L.legalMoves(s, seat).length) return false;
    if (s.field) return true;
    if (s.yoyuuSeat === seat) return true;
    return !!s.rules.leaderPass && !s.mustPlay;
  };
  // 2人戦の場札ルール
  L.tableau = (s) => s.n === 2 && !!s.rules.tableau2p;
  L.hidden = (p) => (p && p.table ? p.table.reduce((a, c) => a + c.length, 0) : 0); // 裏向きの場札の枚数
  L.fronts = (p) => (p && p.fronts ? p.fronts.filter((id) => id && p.hand.includes(id)) : []); // 表向きの場札（手札と同じに出せる）
  L.left = (p) => p.hand.length + L.hidden(p); // 残りの総枚数
  L.sum = (ids) => ids.reduce((a, id) => a + C.faceNum(id), 0);
  // どかん：場の全カードの合計と手札の合計が同じ人（今の手番に近い順）
  L.dokanWinners = function (s, from) {
    const tot = L.sum(s.fieldAll);
    const out = [];
    let c = from;
    for (let i = 0; i < s.n; i++) {
      const p = s.players[c];
      if (!p.done && p.hand.length && L.rulesFor(s, c).dokan && L.sum(p.hand) === tot) out.push(c);
      c = s.seatOrder[(s.seatOrder.indexOf(c) + (s.dir || 1) + s.n) % s.n];
    }
    return out;
  };
  L.canDokan = () => false; // どかんは自動判定（下の L.dokanWinners）
  L.canDokanOld = (s, seat) => !!(L.rulesFor(s, seat).dokan && L.canAct(s, seat) && s.field && s.fieldAll.length && s.players[seat].hand.length && L.sum(s.fieldAll) === L.sum(s.players[seat].hand));
  L.canRelief = (s, seat) => !!(L.rulesFor(s, seat).relief && L.canAct(s, seat) && s.prevOrder && s.prevOrder[s.n - 1] === seat && !s.reliefUsed[seat] && s.field && s.fieldAll.length);

  // 出した役の効果（状態は変更しない）
  L.computeFx = function (s, m, kind, seat, R) {
    const fx = {};
    const prevF = s.field;
    const effOn = !m.allJoker && (!C.isRun(m) || R.effectSeq) && (m.type !== 'group' || m.n === 1 || R.effectGroup);
    const cnt = (r) => (effOn ? m.posRanks.filter((x) => x === r).length : 0);
    const isN = (r, n) => m.type === 'group' && !m.allJoker && m.rank === r && m.n === n;
    const mergedN = kind === 'catapult' && prevF ? prevF.n + m.n : m.n;
    if (!s.revLocked) {
      let rev = null;
      const aces = m.cards.filter((id) => { const c = C.card(id); return !c.joker && c.r === 14; }).length;
      if (R.daikakumei && !prevF && isN(15, 4) && !m.jokers) { rev = 'daikakumei'; fx.win = 'daikakumei'; }
      else if (R.daikakumeiA && !prevF && m.type === 'group' && !m.allJoker && R.revolution && m.n >= R.revolution && aces >= 3 && (R.jokerInRev || !m.jokers)) { rev = 'daikakumei'; fx.win = 'daikakumei'; }
      else if (C.isTaepodong(m, R)) { rev = 'taepodong'; fx.win = 'taepodong'; }
      else if (R.omen && isN(6, 3)) { rev = 'omen'; fx.revLock = true; }
      else if (R.shukyo && isN(13, 4)) fx.religion = true;
      else if (R.zettaiRev && m.type === 'group' && !m.allJoker && m.rank >= 3 && m.rank <= 6 && m.n === m.rank) fx.abs = m.rank;
      else if (kind === 'oikaku') rev = 'oikaku';
      else if (kind === 'catapult' && R.yuugou && R.revolution && mergedN >= R.revolution) { rev = 'yuugou'; fx.yuugou = true; }
      else if (m.type === 'group' && !m.allJoker && R.revolution && m.n >= R.revolution && (R.jokerInRev || !m.jokers) && !(R.revReturn === 'none' && s.revField)) rev = 'revolution';
      else if (R.coup && isN(9, 3)) rev = 'coup';
      else if (R.nanasan && isN(7, 3)) rev = 'nanasan';
      else if (R.jokerPairRev && m.allJoker && m.n === 2) rev = 'jokerRev';
      else if (C.isRun(m) && R.seqRevolution && m.n >= R.seqRevolution) rev = 'seqrev';
      if (rev) { fx.rev = rev; if (R.superRev && m.n >= R.superRev && !s.revCount) fx.revLock = true; }
    }
    if (R.luckySeven && isN(7, 3)) { fx.win = 'lucky'; fx.lucky = true; }
    if (kind === 'spade3') fx.cut = 'spade3';
    else if (kind === 'special') fx.cut = C.specialCut(m, R);
    else if (C.specialCut(m, R) && C.specialCut(m, R) !== 'sandstorm') fx.cut = C.specialCut(m, R); // 救急車・ろくろ首（出せる場でのみ）
    else if (kind === 'assassin') fx.cut = 'assassin';
    else if (kind === 'shitagiri') fx.cut = 'shitagiri';
    else if (kind === 'oikaku') fx.cut = 'oikaku';
    else if (m.type === 'emperor') fx.cut = 'emperor';
    if (!fx.cut) {
      const notQuad = !(m.type === 'group' && m.n >= 4);
      if (R.eightCut && cnt(8) && (m.type === 'group' || R.eightSeq)) fx.cut = R.strongEight && isN(8, 3) ? 'strongEight' : 'eight';
      else if (fx.rev && R.revNagashi && m.posRanks.includes(8)) fx.cut = 'revNagashi';
      else if (R.igen && C.isRun(m) && [11, 12, 13].every((r) => m.posRanks.includes(r))) fx.cut = 'igen';
      else if (R.fourCut && cnt(4)) fx.cut = 'four';
      else if (R.qCut && cnt(12)) fx.cut = 'qcut';
      else if (s.revolution && notQuad && R.fiveCut && cnt(5)) fx.cut = 'five';
      else if (s.revolution && notQuad && R.sixCut && cnt(6)) fx.cut = 'six';
      else if (s.revolution && notQuad && R.sevenCut && cnt(7)) fx.cut = 'seven';
    }
    if (R.elevenBack && cnt(11) && !(R.elevenFirstOnly && s.elevenUsed)) { fx.eleven = true; if (R.strong11 && isN(11, 3)) fx.strong11 = true; }
    if (R.twoBack && cnt(15)) fx.twoBack = true;
    if (R.sixBack && cnt(6) && s.elevenBack) fx.sixBack = true;
    let skip = 0;
    if (R.fiveSkip && cnt(5)) skip += R.fiveSkipCount ? cnt(5) : 1;
    if (R.tenSkip && cnt(10)) skip += 1; // 10飛び：何枚出しても1人
    if (skip) fx.skip = skip;
    let rv = 0;
    if (R.nineReverse) rv += cnt(9);
    if (R.qReverse) rv += cnt(12);
    if (rv % 2) fx.reverse = R.nineReverse && cnt(9) ? 'reverse' : 'qReverse';
    if (R.kReverse && cnt(13)) fx.kReverse = true;
    if (R.sevenPass && cnt(7)) fx.give = cnt(7);
    const nat9 = m.cards.filter((id) => { const c = C.card(id); return !c.joker && c.r === 9; }).length;
    if (R.nineReturn && effOn && !C.isRun(m) && nat9) fx.nineReturn = nat9; // 階段では起きない・ジョーカーは数えない
    if (R.tenDiscard && cnt(10)) fx.discard = cnt(10);
    if (R.sevenAttach && cnt(7)) fx.attach = cnt(7);
    if (R.queenBomber && cnt(12)) fx.bomber = cnt(12);
    if (R.bloodyMary && isN(12, 3)) fx.bloody = true;
    if (R.death && isN(4, 3)) fx.death = true;
    if (R.thief && isN(4, 3) && !(s.prevOrder && s.prevOrder[0] === seat)) fx.thief = true; // 前回の大富豪は使えない
    if (R.deathSentence && isN(4, 4)) fx.sentence = true;
    if (R.countdown && isN(4, 1) && !m.jokers && s.prevOrder && s.prevOrder[s.n - 1] === seat && !s.countdown) fx.countdown = true;
    const single = m.type === 'group' && m.n === 1 && !m.jokers;
    if (R.redFive && single && m.rank === 5 && C.isRed(m.suits[0])) fx.redFive = true;
    if (R.fiveColor && single && m.rank === 5) fx.fiveColor = C.colorOf(m.suits[0]);
    if (R.damian && isN(6, 3)) fx.damian = true;
    if (R.satan && isN(6, 3)) fx.satan = true;
    if (R.blackSevenDraw && effOn) {
      const b = m.cards.filter((id) => { const c = C.card(id); return !c.joker && c.r === 7 && C.isBlack(c.s); }).length;
      // 手の総枚数分。黒7で上がった場合・捨て山がその枚数以下なら起きない
      if (b && s.players[seat].hand.length > m.cards.length && s.discard.length > m.cards.length) fx.blackDraw = m.cards.length;
    }
    if (R.nineShuffle && isN(9, 2) && s.n >= 4) fx.shuffle = true;
    if (R.galaxy && isN(9, 3) && s.discard.length > 1 && s.players[seat].hand.length - 3 > 1) fx.galaxy = true;
    if (R.nineBet && cnt(9)) { fx.bet = cnt(9); if (!fx.cut) fx.cut = 'bet'; }
    if (R.zombie && isN(3, 3)) fx.zombie = true;
    if (R.salvage && cnt(3) && !C.isRun(m)) fx.salvage = true;
    if (R.qLove && cnt(12) && m.type === 'group') fx.qLove = cnt(12);
    if (R.qUnlock && cnt(12)) fx.qUnlock = true;
    if (R.kingPastor && cnt(13)) fx.kingPastor = true;
    if (R.kingPrivilege && isN(13, 3)) fx.privilege = true;
    if (R.reKing && cnt(13)) fx.reKing = cnt(13);
    if (R.jeanne && cnt(12) && !C.isRun(m)) fx.jeanne = cnt(12);
    if (R.nero && isN(13, 3)) fx.nero = true;
    if (R.arthur && isN(13, 3)) fx.arthur = true;
    if (R.blackMarket && isN(14, 3)) fx.blackMarket = true;
    if (R.aTax && prevF && cnt(14) && !['catapult', 'guerrilla', 'oikaku'].includes(kind)) fx.aTax = true;
    if (R.nextAce && cnt(14) && !C.isRun(m) && s.players[seat].hand.length > m.cards.length) fx.nextAce = true;
    if (R.tyrant && cnt(15)) fx.tyrant = true;
    if ((s.customFx || []).some((e) => e.type === 'noEffect')) Object.keys(fx).forEach((k) => { if (k !== 'rev' && k !== 'revLock') delete fx[k]; });
    // オーメン：ラウンド終了まで、カードを出して起きる効果は全て無効（上がりの判定は別）
    if (s.omen) Object.keys(fx).forEach((k) => { if (k !== 'win' && k !== 'lucky') delete fx[k]; });
    const trig = L.customTrig(s, m, seat, R);
    if (trig.length) {
      fx.custom = trig.map((c) => c.id);
      trig.forEach((c) => {
        if (c.effect === 'cut' && !fx.cut) fx.cut = 'custom';
        if (c.effect === 'skip') fx.skip = (fx.skip || 0) + c.n;
        if (c.effect === 'extraTurn') fx.extraTurn = true;
        if (c.effect === 'win' && c.target === 'self') fx.cwin = true;
      });
    }
    if ((s.customFx || []).some((e) => e.type === 'noRev')) { delete fx.rev; delete fx.revLock; }
    return fx;
  };
  const EFFECT_KEYS = ['cut', 'eleven', 'twoBack', 'skip', 'reverse', 'kReverse', 'give', 'nineReturn', 'discard', 'attach', 'bomber', 'bet', 'salvage', 'qLove',
    'kingPastor', 'reKing', 'aTax', 'nextAce', 'tyrant', 'redFive', 'fiveColor', 'blackDraw', 'sixBack', 'qUnlock'];
  // 割り込みできる選択肢
  L.counterOptions = function (s, seat, cur, R) {
    const opts = [];
    const hand = s.players[seat].hand;
    const fx = cur.fx;
    const nat = (r) => hand.filter((id) => !C.card(id).joker && C.card(id).r === r);
    if (fx.cut === 'eight' || fx.cut === 'strongEight') {
      const k = cur.played.posRanks.filter((r) => r === 8).length || 1;
      if (R.fourStop && k <= 2 && nat(4).length >= 2 * k) opts.push({ v: 'fourStop', label: `4止め（4を${2 * k}枚）`, cards: nat(4).slice(0, 2 * k) });
      if (R.sevenCounter && nat(7).length >= k) opts.push({ v: 'sevenCounter', label: `7カウンター（7を${k}枚）`, cards: nat(7).slice(0, k) });
      if (R.tenReturn && cur.played.type === 'group' && !cur.played.jokers && cur.played.rank === 8) {
        const suits = cur.played.cards.map(C.card).filter((c) => !c.joker && c.r === 8).map((c) => c.s);
        const t = nat(10).find((id) => suits.includes(C.card(id).s));
        if (t) opts.push({ v: 'tenReturn', label: `10返し（${C.cardLabel(t)}）`, cards: [t] });
      }
    }
    const pm = cur.played;
    if (R.spadeReturn && pm.type === 'group' && pm.n === 1 && !pm.jokers && pm.suits[0] !== 'S' && EFFECT_KEYS.some((k) => fx[k])) {
      const sp = 'S' + pm.rank;
      if (hand.includes(sp)) opts.push({ v: 'spadeReturn', label: `スペード返し（${C.cardLabel(sp)}）`, cards: [sp] });
    }
    return opts;
  };

  // ===== エンジン =====
  class Engine {
    constructor(players, rules) {
      this.R = rules;
      const n = players.length;
      this.s = {
        rules, n, round: 0, totalRounds: rules.rounds, phase: 'init', seatOrder: players.map((_, i) => i),
        players: players.map((p, i) => ({ name: p.name, cpu: !!p.cpu, diff: p.diff || 'strong', uid: p.uid || null, key: p.key || 'p' + i, isHost: !!p.isHost, offline: false,
          hand: [], done: false, place: null, score: 0, title: null, rankIdx: null, lastPts: 0, foul: false, fallen: false, lost: null })),
        events: [], evSeq: 0, prevOrder: null, history: [], titleHist: [], deadline: 0, richStreak: 0, lastFallen: false, keepRev: false,
        bank: Array(n).fill((rules.timeBank || 0) * 1000), queue: [], pending: null,
      };
    }
    ev(type, data) {
      const s = this.s;
      const e = Object.assign({ id: ++s.evSeq, type }, data || {});
      s.events.push(e);
      if (s.events.length > 60) s.events.shift();
      return e;
    }
    msg(t, sub, c, big) { this.ev('msg', { t, sub: sub || '', c: c || '#ffd36b', big: !!big }); }
    move(from, to, n, cards) { if (n > 0) this.ev('move', { from, to, n, cards: cards || null }); }
    nm(i) { return this.s.players[i] ? this.s.players[i].name : '?'; }
    active() { return this.s.players.map((p, i) => (p.done ? -1 : i)).filter((i) => i >= 0); }
    nextActive(seat, d) { return L.nextActive(this.s, seat, d); }
    hand(i) { return this.s.players[i].hand; }
    take(i, ids) { const p = this.s.players[i]; p.hand = p.hand.filter((id) => !ids.includes(id)); this.syncTable(i); }
    // 場札：表のカードが手札から無くなったら、その列の次のカードを表にする
    syncTable(i) {
      const p = this.s.players[i];
      if (!p.table || !p.fronts) return;
      p.fronts.forEach((id, k) => {
        if (id && p.hand.includes(id)) return;
        p.fronts[k] = null;
        if (id == null && !p.table[k].length) return;
        if (p.table[k].length && !p.done) {
          const nx = p.table[k].pop();
          p.hand.push(nx);
          p.fronts[k] = nx;
          this.ev('flip', { seat: i, col: k, id: nx });
        }
      });
    }
    syncTables() { this.s.players.forEach((p, i) => this.syncTable(i)); }
    giveTo(i, ids) { const p = this.s.players[i]; ids.forEach((id) => { if (!p.hand.includes(id)) p.hand.push(id); }); C.sortHand(p.hand, NORMAL); }
    recordEvasion(seat, keptHand, given) {
      const s = this.s, R = this.R;
      if (!R.datsuzei) return;
      const val = (id) => C.cardVal(id, NORMAL, {});
      const g = R.jokerExempt ? given.filter((id) => !C.card(id).joker) : given;
      if (!g.length) return;
      const minG = Math.min(...g.map(val));
      const kept = keptHand.filter((id) => !(R.jokerExempt && C.card(id).joker) && val(id) > minG);
      if (kept.length) { s.evaders = (s.evaders || []).filter((e) => e.seat !== seat); s.evaders.push({ seat, kept }); }
    }
    jeanneAside(seat, k) {
      const s = this.s;
      const ks = this.hand(seat).filter((id) => { const c = C.card(id); return !c.joker && c.r === 13; }).slice(0, k);
      if (!ks.length) return;
      this.take(seat, ks); s.fieldAll.push(...ks);
      this.msg('ジャンヌダルク', `${this.nm(seat)}が${ks.map(C.cardLabel).join('・')}を脇に置いた`, '#ffb0e0');
      this.move(seat, 'pile', ks.length, ks);
    }
    drawRandom(seat, k) {
      const s = this.s;
      let got = 0;
      for (let i = 0; i < k && s.discard.length; i++) {
        const id = s.discard.splice(Math.floor(Math.random() * s.discard.length), 1)[0];
        this.giveTo(seat, [id]);
        got++;
      }
      this.move('discard', seat, got);
      return got;
    }
    whoMustAct() {
      const s = this.s;
      if (s.phase === 'rogue' && s.rogue) return Object.keys(s.rogue.offers).map(Number).filter((i) => !L.rogueDone(s, s.rogue, i));
      if (s.pending) return [s.pending.seat];
      if (s.phase === 'play' && s.turn >= 0) return [s.turn];
      return [];
    }

    // ===== ラウンド開始 =====
    startRound() {
      const s = this.s, R = this.R, n = s.n;
      s.round++;
      if (s.prevOrder) {
        if (R.seatChange === 'random') shuffle(s.seatOrder);
        else if (R.seatChange === 'rank') s.seatOrder = s.prevOrder.slice();
        else if (R.seatChange === 'rankRev') s.seatOrder = s.prevOrder.slice().reverse();
      }
      const deck = shuffle(C.makeDeck(R.jokers).filter((id) => !(s.permRemoved || []).includes(id))); // 強化8切りで除外したカードは使わない
      s.deckIds = deck.slice();
      s.players.forEach((p) => Object.assign(p, { hand: [], done: false, place: null, foul: false, fallen: false, lost: null, table: null, fronts: null }));
      const tab = L.tableau(s);
      if (tab) {
        // 2人戦の場札：4列×3枚を裏向きに配り、最前の4枚を表に。残りは交互に配り切る
        s.players.forEach((p) => {
          p.table = [[], [], [], []];
          for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) if (deck.length) p.table[k].push(deck.pop());
          p.fronts = p.table.map((col) => (col.length ? col.pop() : null));
          p.fronts.forEach((id) => id && p.hand.push(id));
        });
      }
      const rem = deck.length % n;
      s.blind = R.dealRemainder === 'blind' && !tab ? deck.splice(0, rem) : [];
      let seq;
      if (R.dealRemainder === 'poor' && s.prevOrder && !tab) seq = s.prevOrder.slice().reverse();
      else { const st = Math.floor(Math.random() * n); seq = s.seatOrder.slice(st).concat(s.seatOrder.slice(0, st)); }
      deck.forEach((id, k) => s.players[seq[k % n]].hand.push(id));
      s.players.forEach((p) => C.sortHand(p.hand, NORMAL));
      Object.assign(s, { phase: 'exchange', field: null, fieldOwner: -1, fieldAll: [], pile: [], discard: [], removed: [], passed: Array(n).fill(false),
        revolution: !!s.keepRev, elevenBack: false, revLocked: false, revCount: 0, religion: false, absRank: null, arthur: false, lock: {}, streak: {},
        dir: 1, finishOrder: [], bottom: [], fallen: [], queue: [], pending: null, cur: null, mustCard: null, mustPlay: false, leaderPassCount: 0,
        yoyuuSeat: -1, skipTurns: Array(n).fill(0), sentenced: Array(n).fill(false), damian: false, countdown: null, guillotine: null, kRev: false,
        aceLeader: null, salvageSeat: null, strong11Next: false, pendingRev: false, reliefUsed: Array(n).fill(false), evaders: [], gekokujo: false,
        revField: false, playedBy: {}, customFx: [], turn: -1, tmp: { got: {}, trade: {}, nero: {}, kp: {} }, fellThisRound: false,
        luckyField: false, sentenceField: false, omen: false, elevenUsed: false, aside: [] });
      this.ev('round', { round: s.round });
      const Q = s.queue;
      const prev = s.prevOrder;
      if (prev && prev.length === n) {
        const rich = prev[0], poor = prev[n - 1];
        if (tab) { /* 場札ルールではカード交換なし */ }
        else if (R.tenpen && this.hand(poor).every((id) => { const c = C.card(id); return !c.joker && c.r <= 10; })) {
          const t = s.players[rich].hand;
          s.players[rich].hand = s.players[poor].hand;
          s.players[poor].hand = t;
          this.msg('天変地異', `${this.nm(poor)} ⇄ ${this.nm(rich)}`, '#c58bff', true);
        } else if (R.exchange) {
          let bonus = 0;
          let fixedTop = 0;
          if (R.defense === 'defense') {
            // 大貧民から大富豪になった人は3枚。そのまま大富豪を守っても3枚
            const h = s.history || [];
            const rose = h.length >= 2 && h[h.length - 2][n - 1] === rich;
            if (rose) s.def3 = rich;
            else if (s.def3 !== rich || s.richStreak < 2) s.def3 = null;
            if (s.def3 === rich) fixedTop = 3;
            else if (s.richStreak >= 2) bonus += 1;
          }
          if (R.defense === 'royal' && s.richStreak >= 2) bonus += s.richStreak - 1;
          if (R.miyakoTax && s.lastFallen) bonus += 1;
          let pairs;
          if (R.zettaiOusei) pairs = prev.slice(1).map((p, i) => [rich, p, i + 1]);
          else {
            // 階級名で枚数を決める：富豪⇄貧民1枚／大富豪⇄大貧民2枚／超富豪⇄超貧民3枚
            const names = UD.rankNames(n, R);
            const K = { '富豪': 1, '大富豪': 2, '超富豪': 3 };
            pairs = [];
            for (let i = 0; i < Math.floor(n / 2); i++) {
              const k = K[names[i]];
              if (k && names[n - 1 - i].includes('貧民')) pairs.push([prev[i], prev[n - 1 - i], k]);
            }
            if (pairs.length) pairs[0][2] = (fixedTop || pairs[0][2]) + bonus;
          }
          if (R.exchangeOrder === 'simul' && !R.fuseKoukan) {
            // 同時交換：上位は受け取る前に返すカードを選ぶ → 全員一斉に交換
            s.tmp.sim = {};
            const budget = {};
            pairs.forEach(([r, p, kk], i) => {
              if (budget[r] == null) budget[r] = this.hand(r).length;
              const k = Math.min(kk, budget[r], this.hand(p).length);
              budget[r] -= k;
              if (!k) return;
              Q.push({ kind: 'cards', purpose: 'simulRet', seat: r, to: p, pair: i, min: k, max: k, title: 'カード交換（同時）', desc: `${this.nm(p)}に渡すカードを${k}枚選んでください（受け取る前に選びます）` });
              if (R.datsuzei) Q.push({ kind: 'cards', purpose: 'simulTrib', seat: p, to: r, pair: i, min: k, max: k, title: '献上（同時）', desc: `${this.nm(r)}に献上する${k}枚を選んでください（最強でないと脱税）` });
              else Q.push({ kind: 'cards', purpose: 'simulTrib', strict: true, seat: p, to: r, pair: i, min: k, max: k, title: '献上（同時）', desc: `${this.nm(r)}に渡す最強のカードを${k}枚選んでください（光っているカードから）` });
            });
            Q.push({ auto: true, purpose: 'simulApply', pairs: pairs.map(([r, p, kk]) => [r, p, kk]) });
          } else pairs.forEach(([r, p, kk]) => {
            if (R.fuseKoukan) Q.push({ auto: true, purpose: 'mk', make: 'blindPick', seat: r, from: p, k: kk });
            else if (R.datsuzei) Q.push({ kind: 'cards', purpose: 'tribute', seat: p, to: r, min: Math.min(kk, this.hand(p).length), max: Math.min(kk, this.hand(p).length), title: '献上', desc: `${this.nm(r)}に献上する${kk}枚を選んでください（最強でないと脱税）` });
            else { const k = Math.min(kk, this.hand(p).length); if (k) Q.push({ kind: 'cards', purpose: 'tribute', strict: true, seat: p, to: r, min: k, max: k, title: '献上', desc: `${this.nm(r)}に渡す最強のカードを${k}枚選んでください（光っているカードから）` }); }
            Q.push({ auto: true, purpose: 'mk', make: 'return', seat: r, to: p, k: kk });
          });
          if (R.torihiki) {
            // 平民が2人以上いるとき：同じ数字・別マークのカード同士を交換できる
            const names = UD.rankNames(n, R);
            const heimin = prev.filter((x, i) => names[i] === '平民');
            for (let i = 0; i + 1 < heimin.length; i += 2) {
              const a = heimin[i], b = heimin[i + 1];
              Q.push({ kind: 'cards', purpose: 'tradeOffer', seat: a, to: b, min: 0, max: 1, title: '取引', desc: `${this.nm(b)}と取引できます。出すカードを1枚選んでください（同じ数字で別のマークのカードと交換。しない場合は何も選ばずに決定）` });
              Q.push({ auto: true, purpose: 'mk', make: 'tradeAnswer', seat: b, from: a });
            }
          }
          if (R.dokkinhou) Q.push({ auto: true, purpose: 'dokkin', seat: rich });
        }
        if (R.guillotine) Q.push(numChoice('guillotineSet', poor, 'ギロチン時計', 'nを決めてください（10〜50）。誰かがパスするたびにカウンターが1減り、n回目にパスした人が負けになります', 10, 50));
      }
      Q.push({ auto: true, purpose: 'beginPlay' });
      this.runQueue();
    }
    beginPlay() {
      const s = this.s, R = this.R;
      s.phase = 'play';
      let leader = -1;
      // 場札ルール：1回目はランダム、2回目以降は貧民から（♦3スタートなし）
      const mode = L.tableau(s) ? (s.prevOrder ? 'poor' : 'random') : !s.prevOrder || R.startLater === 'same' ? 'card' : R.startLater;
      if (mode === 'card') {
        if (R.startCard !== 'random') {
          leader = s.players.findIndex((p) => p.hand.includes(R.startCard));
          if (leader >= 0 && R.startMustInclude) s.mustCard = R.startCard;
        }
      } else if (mode !== 'random') leader = mode === 'poor' ? s.prevOrder[s.n - 1] : s.prevOrder[0];
      if (leader < 0) leader = Math.floor(Math.random() * s.n);
      if ((s.lastFallenSeats || []).includes(leader)) leader = this.nextActive(leader); // 都落ちした人は最初の親になれない
      if (R.yoyuu && s.prevOrder) s.yoyuuSeat = s.prevOrder[0];
      s.turn = leader;
      this.ev('start', { seat: leader, card: s.mustCard });
      if (s.guillotine) this.msg('ギロチン時計', `カウンター ${s.guillotine}`, '#b6b6c8');
      if (R.monopoly) {
        const w = s.players.map((p, i) => (C.SUITS.some((su) => { for (let r = 3; r <= 15; r++) if (!p.hand.includes(su + r)) return false; return true; }) ? i : -1)).filter((i) => i >= 0);
        if (w.length === 1) {
          this.msg('モノポリー', `${this.nm(w[0])}が13枚の連番で即上がり！`, '#ffd36b', true);
          this.finish(w[0], null, true);
          if (s.phase === 'play' && s.players[s.turn].done) s.turn = this.nextActive(s.turn);
        }
      }
    }
    // ゲーム開始（ローグライクなら先にルールを選ぶ）
    begin() { if (this.R.rogue) this.startRogue(); else this.startRound(); }
    startRogue() {
      const s = this.s;
      s.picks = s.picks || {};
      s.picksAll = s.picksAll || [];
      const offers = {}, need = {};
      const loser = s.prevOrder ? s.prevOrder[s.n - 1] : -1;
      s.players.forEach((p, i) => {
        const o = this.rogueOffer(i, []);
        if (o.length) { offers[i] = o; need[i] = i === loser ? Number(this.R.rogueLoser) || 1 : 1; }
      });
      if (!Object.keys(offers).length) { this.startRound(); return; }
      s.phase = 'rogue';
      s.pending = null;
      s.rogue = { offers, chosen: {}, need, round: s.round + 1, scope: this.R.rogueScope || 'choose' };
      this.ev('rogueStart', { round: s.round + 1 });
    }
    rogueOffer(i, skip) {
      const pool = L.roguePool(this.s, i, skip);
      for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]]; }
      return pool.slice(0, 3);
    }
    doRogue(seat, v, all) {
      const s = this.s, rg = s.rogue;
      if (!rg || !rg.offers[seat] || L.rogueDone(s, rg, seat) || !rg.offers[seat].includes(v)) return false;
      const scope = rg.scope || 'choose';
      const toAll = scope === 'all' ? true : scope === 'self' ? false : !!all;
      const list = (rg.chosen[seat] = rg.chosen[seat] || []);
      list.push({ id: v, all: toAll });
      // 最下位など、まだ獲得できる場合は新しい3択を出す
      if (!L.rogueDone(s, rg, seat)) {
        const o = this.rogueOffer(seat, list.map((x) => x.id));
        if (o.length) rg.offers[seat] = o; else rg.need[seat] = list.length;
      }
      if (Object.keys(rg.offers).every((i) => L.rogueDone(s, rg, i))) {
        Object.entries(rg.chosen).forEach(([i, l]) => l.forEach((x) => {
          if (x.all) { if (!s.picksAll.includes(x.id)) s.picksAll.push(x.id); this.R[x.id] = true; }
          else (s.picks[i] = s.picks[i] || []).push(x.id);
        }));
        this.ev('roguePicked', { picks: JSON.parse(JSON.stringify(rg.chosen)) });
        s.rogue = null;
        this.startRound();
      }
      return true;
    }
    nextRound() {
      const s = this.s, R = this.R;
      if (s.phase !== 'roundEnd') return false;
      if (R.ruleChange && R.ruleChange !== 'none') {
        s.phase = 'ruleEdit';
        const n = s.n;
        const Q = [];
        if (R.ruleChange === 'master') {
          let m = s.players.findIndex((p) => p.isHost);
          if (m < 0) m = s.players.findIndex((p) => !p.cpu);
          if (m < 0) m = 0;
          Q.push({ kind: 'rules', purpose: 'ruleAll', seat: m, title: 'ルール変更', desc: 'マスターとして、次のラウンドのルールを自由に変更できます' });
        } else {
          const seats = R.ruleChange === 'loser' ? [s.prevOrder[n - 1]] : s.prevOrder.slice().reverse();
          seats.forEach((i) => Q.push({ kind: 'rule1', purpose: 'ruleOne', seat: i, title: 'ルール変更', desc: 'ルールを1箇所だけ切り替えられます（変更しなくてもOK）' }));
        }
        Q.push({ auto: true, purpose: 'ruleDone' });
        s.queue = Q;
        this.runQueue();
        return true;
      }
      this.begin();
      return true;
    }

    // ===== 手番の操作 =====
    act(seat, a) {
      const s = this.s;
      try {
        if (!a) return false;
        if (a.t === 'rogue') return s.phase === 'rogue' && this.doRogue(seat, a.v, a.all);
        if (a.t === 'resolve') {
          if (!s.pending || s.pending.seat !== seat) return false;
          const ok = this.resolve(a.v);
          if (ok) this.runQueue();
          this.syncTables();
          return ok;
        }
        if (s.pending || s.phase !== 'play' || s.turn !== seat) return false;
        let ok = false;
        if (a.t === 'play') ok = this.doPlay(seat, a.cards || [], a);
        else if (a.t === 'pass') ok = this.doPass(seat);
        else if (a.t === 'dokan') ok = this.doDokan(seat);
        else if (a.t === 'relief') ok = this.doRelief(seat);
        if (ok) this.runQueue();
        if (ok) this.syncTables();
        return ok;
      } catch (e) { console.error(e); return false; }
    }

    doPlay(seat, ids, hint) {
      const s = this.s, R = L.rulesFor(this.s, seat);
      const p = s.players[seat];
      if (!L.canPlayNow(s, seat)) return false;
      if (!ids.length || new Set(ids).size !== ids.length || !ids.every((id) => p.hand.includes(id))) return false;
      let cands = C.parseMeld(ids, R).map((m) => ({ m, k: C.classify(m, s, R) })).filter((x) => x.k);
      if (s.mustCard) cands = cands.filter((x) => x.m.cards.includes(s.mustCard));
      const okc = cands.filter((x) => L.customOk(x.m, s, seat));
      if (okc.length) cands = okc;
      else if (cands.length && (s.field || L.allMoves(s, seat).some((m) => L.customOk(m, s, seat)))) return false;
      if (!cands.length) return false;
      let pick = hint && hint.type ? cands.find((x) => x.m.type === hint.type && x.m.rank === hint.rank) : null;
      if (!pick) {
        cands.sort((a, b) => C.meldVal(a.m, s, R) - C.meldVal(b.m, s, R));
        pick = s.field ? cands[0] : cands[cands.length - 1];
      }
      const { m, k: kind } = pick;
      // 脱税：献上したカードより強いカード（献上時に持っていたもの）を出したら発覚
      if (R.datsuzei) {
        const ev = (s.evaders || []).find((e) => e.seat === seat);
        if (ev && ids.some((id) => ev.kept.includes(id))) {
          s.evaders = s.evaders.filter((e) => e !== ev);
          this.msg('脱税発覚', `${this.nm(seat)}は献上したカードより強い${ids.filter((id) => ev.kept.includes(id)).map(C.cardLabel).join('・')}を持っていた`, '#ff3355', true);
          if (this.R.datsuzeiPenalty === 'redo') {
            this.msg('ゲーム無効', '開始時の階級で配り直します', '#ff3355', true);
            s.round--;
            this.startRound();
            return true;
          }
          this.lose(seat, '脱税');
          if (s.phase === 'play' && s.turn === seat) this.advance(seat, 0);
          return true;
        }
      }
      this.take(seat, ids);
      s.mustCard = null; s.mustPlay = false; s.leaderPassCount = 0;
      if (s.customFx && s.customFx.length) s.customFx = s.customFx.filter((e) => e.until !== 'next'); // 「次のカードが出されるまで」
      const prevF = s.field;
      const prevLock = Object.assign({}, s.lock);
      const fx = L.computeFx(s, m, kind, seat, R);
      if (prevF) {
        if (kind === 'guerrilla') s.lock = Object.assign({}, s.lock, { guerrilla: m.rank });
        else if (['normal', 'lead'].includes(kind) && !s.omen) s.lock = C.nextLock(prevF, m, s, R); // オーメン中はしばりも起きない
      }
      let newF = m;
      if (kind === 'catapult') newF = C.makeGroup(prevF.cards.filter((id) => s.fieldAll.includes(id) && !m.cards.includes(id)).concat(m.cards), R) || m;
      const prevOwner = s.fieldOwner;
      s.field = newF;
      s.fieldOwner = seat;
      s.fieldAll.push(...m.cards);
      m.cards.forEach((id) => (s.playedBy[id] = seat));
      s.pile.push({ seat, m: newF });

      if (s.pile.length > 4) s.pile.shift();
      s.revField = !!fx.rev;
      if (!R.lockPass) s.passed.fill(false);
      s.passed[seat] = false;
      this.ev('play', { seat, cards: m.cards, name: C.meldName(newF), left: p.hand.length });
      // どかん（特殊効果より先に判定。今の手番に近い人から上位）
      const dk = L.dokanWinners(s, seat);
      if (dk.length) {
        const tot = L.sum(s.fieldAll);
        dk.forEach((w) => {
          if (s.phase !== 'play') return;
          this.msg('どかん！', `${this.nm(w)}：場の合計 ${tot} ＝ 手札の合計`, '#ff7a2f', true);
          this.finish(w, null, true, true);
        });
        if (s.phase !== 'play') return true;
      }
      s.cur = { seat, m: newF, played: m, kind, fx, prevF, prevLock, prevOwner };
      // 割り込み
      const Q = [];
      if (fx.cut === 'eight' || fx.cut === 'strongEight' || R.spadeReturn) {
        let c = seat;
        for (let i = 0; i < s.n; i++) {
          c = this.nextActive(c);
          if (c < 0 || c === seat) break;
          const opts = L.counterOptions(s, c, s.cur, L.rulesFor(s, c));
          if (opts.length) Q.push({ kind: 'choice', purpose: 'counter', seat: c, title: '割り込み', desc: `${this.nm(seat)}の「${C.meldName(m)}」に割り込みますか？`,
            options: opts.map((o) => ({ v: o.v, label: o.label })).concat([{ v: 'no', label: 'しない' }]) });
        }
      }
      Q.push({ auto: true, purpose: 'applyFx' });
      s.queue.push(...Q);
      return true;
    }

    doPass(seat) {
      const s = this.s, R = this.R;
      if (!L.canPass(s, seat)) return false;
      let lost = false;
      const pl = (s.customFx || []).find((e) => e.type === 'passLose' && e.targets.includes(seat));
      if (pl) { this.lose(seat, pl.name); lost = true; }
      else if (s.field && s.damian) { this.lose(seat, 'ダミアン'); lost = true; }
      else if (s.sentenced[seat] && !s.sentenceField) { this.lose(seat, '死の宣告'); lost = true; }
      if (!lost && s.countdown && s.countdown.left > 0) {
        if (s.countdown.left === 1) { s.countdown = null; this.lose(seat, '終焉のカウントダウン'); lost = true; }
        else { s.countdown.left--; this.msg('終焉のカウントダウン', `残り ${s.countdown.left}`, '#b6b6c8'); }
      }
      if (!lost && R.guillotine && s.guillotine != null) {
        s.guillotine--;
        if (s.guillotine <= 0) { s.guillotine = null; this.lose(seat, 'ギロチン時計'); lost = true; }
      }
      if (s.phase !== 'play') return true;
      if (!lost) this.ev('pass', { seat, g: s.guillotine, cd: s.countdown ? s.countdown.left : null });
      if (s.yoyuuSeat === seat) s.yoyuuSeat = -1;
      s.mustCard = null;
      if (s.field) { s.passed[seat] = true; this.advance(seat, 0); }
      else {
        s.leaderPassCount++;
        if (R.leaderPass && s.leaderPassCount >= this.active().length) s.mustPlay = true;
        s.turn = this.nextActive(seat);
      }
      return true;
    }
    doDokan(seat) {
      const s = this.s;
      if (!L.canDokan(s, seat)) return false;
      this.msg('どかん！', `${this.nm(seat)}：場の合計 ${L.sum(s.fieldAll)} ＝ 手札の合計`, '#ff7a2f', true);
      this.finish(seat, null, true);
      if (s.phase === 'play') this.advance(seat, 0);
      return true;
    }
    doRelief(seat) {
      const s = this.s;
      if (!L.canRelief(s, seat)) return false;
      const got = s.fieldAll.slice();
      this.giveTo(seat, got);
      s.fieldAll = [];
      s.reliefUsed[seat] = true;
      this.msg('物資救援', `${this.nm(seat)}が場のカード${got.length}枚を回収`, '#7ee3ff');
      this.move('pile', seat, got.length);
      this.clearField(seat);
      return true;
    }

    // ===== 効果の適用 =====
    applyFx() {
      const s = this.s, cur = s.cur;
      if (!cur) return;
      const R = L.rulesFor(s, cur.seat);
      const fx = cur.fx, seat = cur.seat, p = s.players[seat];
      const lab = [];
      if (['catapult', 'guerrilla', 'down', 'assassin', 'jokerReturn'].includes(cur.kind)) lab.push(cur.kind);
      if (fx.spadeOwner == null) {
        if (fx.rev) {
          if (R.revDelay && !fx.win) { s.pendingRev = !s.pendingRev; lab.push('revDelay'); }
          else { s.revolution = !s.revolution; lab.push(fx.rev); }
          s.revCount = (s.revCount || 0) + 1;
        }
        if (fx.revLock) { s.revLocked = true; if (fx.rev !== 'omen') lab.push('revLock'); }
        if (fx.rev === 'omen') { s.omen = true; s.lock = {}; s.streak = {}; }
        if (fx.religion) { s.religion = !s.religion; lab.push('religion'); }
        if (fx.abs) { s.absRank = fx.abs; lab.push('abs'); }
        if (fx.cut && UD.FX_INFO[fx.cut]) lab.push(fx.cut);
        if (!fx.cut) {
          if (fx.eleven) { s.elevenBack = !s.elevenBack; s.elevenUsed = true; lab.push(fx.strong11 ? 'strong11' : 'eleven'); if (fx.strong11) s.strong11Next = true; }
          if (fx.twoBack) { s.elevenBack = !s.elevenBack; lab.push('twoBack'); }
          if (fx.sixBack) { s.elevenBack = false; lab.push('sixBack'); }
        }
        const pl = cur.prevLock || {};
        if (fx.qUnlock && (s.lock.suits || s.lock.colors || s.lock.num || s.lock.partial || s.lock.parity != null)) { s.lock = {}; s.streak = {}; lab.push('qUnlock'); }
        else if (fx.fiveColor && !fx.cut) { s.lock = { colors: [fx.fiveColor] }; lab.push('fiveColor'); }
        else if (!fx.cut) {
          if (s.lock.geki && !pl.geki) lab.push('gekiShibari');
          else {
            if (s.lock.suits && !pl.suits) lab.push('shibari');
            if (s.lock.num && !pl.num) lab.push('numShibari');
          }
          if (s.lock.colors && !pl.colors) lab.push('colorShibari');
          if (s.lock.partial && !pl.partial) lab.push('kataShibari');
        }
        if (s.religion && !cur.prevF && cur.m.type === 'group' && !cur.m.allJoker) {
          s.lock.parity = C.faceNum(cur.m.cards.find((id) => !C.card(id).joker)) % 2;
        }
        if (fx.skip) lab.push(R.fiveSkip && cur.played.posRanks.includes(5) ? 'skip' : 'tenSkip');
        if (fx.reverse) lab.push(fx.reverse);
        if (fx.kReverse) { if (!s.kRev) { s.kRev = true; s.dir *= -1; } lab.push('kReverse'); }
        if (fx.countdown) lab.push('countdown');
        if (fx.lucky) s.luckyField = true;
        if (fx.sentence) s.sentenceField = true;
        if (fx.damian) { s.damian = true; lab.push('damian'); }
        if (fx.salvage) { s.salvageSeat = seat; lab.push('salvage'); }
        if (fx.arthur) { s.arthur = true; lab.push('arthur'); }
        if (fx.nextAce) { s.aceLeader = seat; lab.push('nextAce'); }
        ['give', 'nineReturn', 'discard', 'attach', 'bomber', 'bloody', 'death', 'thief', 'sentence', 'redFive', 'satan', 'blackDraw', 'shuffle', 'galaxy',
          'zombie', 'qLove', 'kingPastor', 'privilege', 'reKing', 'nero', 'blackMarket', 'aTax', 'tyrant', 'bet', 'jeanne'].forEach((k) => { if (fx[k]) lab.push(k); });
        if (fx.win === 'lucky') lab.push('lucky');
        (fx.custom || []).forEach((id) => { const c = (R.custom || []).find((x) => x.id === id); if (c) lab.push('c:' + (c.name || '自作ルール')); });
      }
      if (lab.length) this.ev('fx', { seat, fx: [...new Set(lab)] });
      if (fx.jeanne && !fx.win) this.jeanneAside(seat, fx.jeanne);
      if (fx.win) { this.finish(seat, null, true); cur.finished = true; }
      else if (!p.hand.length) { this.finish(seat, cur.played); cur.finished = true; }
      if (s.phase !== 'play') return;
      if (fx.spadeOwner != null) { s.queue.push({ auto: true, purpose: 'finalize' }); return; }
      const Q = [];
      const mk = (make, extra) => Q.push(Object.assign({ auto: true, purpose: 'mk', make, seat }, extra || {}));
      if (fx.give) mk('give', { k: fx.give });
      if (fx.nineReturn) mk('nineReturn', { k: fx.nineReturn });
      if (fx.discard) mk('discard', { k: fx.discard });
      if (fx.attach) mk('attach', { k: fx.attach });
      if (fx.bomber) mk('bomber', { k: fx.bomber });
      if (fx.countdown) Q.push(numChoice('countdownSet', seat, '終焉のカウントダウン', 'nを指定してください（4〜10）。誰かがパスするたびに1減り、1のときにパスした人が負けになります', 4, 10));
      if (fx.bloody) Q.push({ auto: true, purpose: 'strip', seat, k: 2, name: 'ブラッディメアリ', aside: true });
      if (fx.death) Q.push({ auto: true, purpose: 'strip', seat, k: 1, name: 'DEATH' });
      if (fx.thief) mk('thief');
      if (fx.sentence) mk('sentence');
      if (fx.redFive) mk('redFive');
      if (fx.blackMarket) mk('blackMarket');
      if (fx.privilege) mk('privilege');
      if (fx.nero) mk('nero');
      if (fx.kingPastor) mk('kp');
      if (fx.zombie) mk('pile', { k: 1, why: 'zombie' });
      if (fx.satan) mk('pile', { k: 1, why: 'satan' });
      if (fx.qLove) mk('pile', { k: fx.qLove, why: 'qLove' });
      if (fx.galaxy) mk('galaxyOut');
      if (fx.reKing) Q.push({ auto: true, purpose: 'reKing', seat, k: fx.reKing });
      if (fx.blackDraw) Q.push({ auto: true, purpose: 'draw', seat, k: fx.blackDraw, name: '黒7' });
      if (fx.tyrant) Q.push({ auto: true, purpose: 'tyrant', seat });
      if (fx.aTax) Q.push({ auto: true, purpose: 'aTax', seat });
      if (fx.shuffle) mk('shuffle');
      for (let i = 0; i < (fx.bet || 0); i++) mk('bet');
      (fx.custom || []).forEach((id) => Q.push({ auto: true, purpose: 'customApply', rid: id, seat }));
      Q.push({ auto: true, purpose: 'finalize' });
      s.queue.push(...Q);
    }

    finalize() {
      const s = this.s, R = this.R, cur = s.cur;
      s.cur = null;
      if (!cur || s.phase !== 'play') return;
      const fx = cur.fx, seat = cur.seat;
      if (fx.reverse) s.dir *= -1;
      if (fx.yuugou) { s.skipTurns[seat] += 1; if (cur.prevOwner >= 0 && cur.prevOwner !== seat) s.skipTurns[cur.prevOwner] += 2; }
      if (fx.spadeOwner != null) { this.advance(fx.spadeOwner, 0); return; }
      if (fx.cut) { this.clearField(fx.cutLeader != null ? fx.cutLeader : seat, fx.cut === 'strongEight'); return; }
      if (fx.shuffle) { this.clearField(this.nextActive(seat)); return; } // 9シャッフル：新しい次の人が親
      if (R.agariNagashi && cur.finished) { this.clearField(this.nextActive(seat)); return; }
      if ((fx.qLove || fx.extraTurn) && !s.players[seat].done) { s.turn = seat; s.passed[seat] = false; return; }
      this.advance(seat, (fx.skip || 0) + (fx.aTax ? 1 : 0));
    }

    applyCounter(c, v) {
      const s = this.s, cur = s.cur, R = L.rulesFor(this.s, c);
      const opt = L.counterOptions(s, c, cur, R).find((o) => o.v === v);
      if (!opt) return;
      this.take(c, opt.cards);
      s.fieldAll.push(...opt.cards);
      this.ev('play', { seat: c, cards: opt.cards, name: opt.label, left: this.hand(c).length, counter: true });
      if (v === 'spadeReturn') {
        const m = C.makeGroup(opt.cards, R);
        s.field = m; s.fieldOwner = c; s.pile.push({ seat: c, m });
        cur.fx = { spadeOwner: c };
        this.msg('スペード返し', `${this.nm(c)}が効果を打ち消した`, '#9db3ff', true);
      } else if (v === 'tenReturn') {
        cur.fx.cut = 'tenReturn';
        cur.fx.cutLeader = c;
        this.msg('10返し', `${this.nm(c)}が8切りを返して親に`, '#7ef5ff', true);
      } else {
        cur.fx.cut = null;
        this.msg(v === 'fourStop' ? '4止め' : '7カウンター', `${this.nm(c)}が8切りを阻止`, '#ff9a3c', true);
      }
      if (!this.hand(c).length) this.finish(c, null);
    }

    // ===== 選択待ちの処理 =====
    runQueue() {
      const s = this.s;
      let guard = 0;
      while (s.queue.length && guard++ < 400) {
        if (s.phase !== 'play' && s.phase !== 'exchange' && s.phase !== 'ruleEdit') { s.queue = []; break; }
        const st = s.queue[0];
        if (st.auto) { s.queue.shift(); this.auto(st); continue; }
        if (st.needHand && !this.hand(st.seat).length) { s.queue.shift(); continue; }
        s.pending = st;
        return;
      }
      s.pending = null;
      if (s.phase === 'play' && s.customFx && s.customFx.length) {
        s.customFx = s.customFx.filter((e) => {
          if (e.until !== 'lap') return true;
          if (s.players[e.lapSeat].done) return false;
          if (!e.armed) { if (s.turn !== e.lapSeat) e.armed = true; return true; }
          return s.turn !== e.lapSeat;
        });
      }
    }
    pushFront(steps) { this.s.queue.unshift(...[].concat(steps).filter(Boolean)); }

    auto(st) {
      const s = this.s, R = this.R;
      switch (st.purpose) {
        case 'beginPlay': this.beginPlay(); break;
        case 'ruleDone': this.begin(); break;
        case 'customApply': {
          const c = (L.rulesFor(s, st.seat).custom || []).find((x) => x.id === st.rid);
          if (!c) break;
          const E = UD.customEffect(c.effect);
          if (E.target && c.target === 'choose') {
            const list = s.seatOrder.filter((i) => !s.players[i].done && (i !== st.seat || ['win', 'points', 'draw', 'discardChoose', 'rest'].includes(c.effect)));
            if (list.length) this.pushFront({ kind: 'choice', purpose: 'customTarget', seat: st.seat, rid: c.id, title: c.name || '自作ルール', desc: `${UD.customText(c)}：対象を選んでください`,
              options: list.map((i) => ({ v: i, label: i === st.seat ? `${this.nm(i)}（自分）` : this.nm(i) })) });
            break;
          }
          this.customEffect(c, st.seat, this.customTargets(c, st.seat));
          break;
        }
        case 'applyFx': this.applyFx(); break;
        case 'finalize': this.finalize(); break;
        case 'mk': this.pushFront(this.make(st)); break;
        case 'tributeAuto': {
          const ids = strongestOf(this.hand(st.seat), st.k, R.jokerExempt);
          this.take(st.seat, ids); this.giveTo(st.to, ids);
          s.tmp.got[st.to] = ids;
          this.ev('tribute', { from: st.seat, to: st.to, count: ids.length });
          this.move(st.seat, st.to, ids.length);
          break;
        }
        case 'simulApply': {
          const sim = s.tmp.sim || {};
          const moves = [];
          st.pairs.forEach(([r, p, kk], i) => {
            const ret = (sim['r' + i] || []).filter((id) => this.hand(r).includes(id));
            if (!ret.length) return;
            const used = moves.filter((m) => m.from === p).flatMap((m) => m.ids);
            const pool = this.hand(p).filter((id) => !used.includes(id));
            const trib = sim['t' + i] ? sim['t' + i].filter((id) => pool.includes(id)) : strongestOf(pool, ret.length, R.jokerExempt);
            if (sim['t' + i] && R.datsuzei) this.recordEvasion(p, pool.filter((id) => !trib.includes(id)), trib);
            moves.push({ from: r, to: p, ids: ret }, { from: p, to: r, ids: trib });
          });
          moves.forEach((m) => this.take(m.from, m.ids));
          moves.forEach((m) => {
            this.giveTo(m.to, m.ids);
            this.move(m.from, m.to, m.ids.length);
          });
          moves.forEach((m, j) => { if (j % 2 === 0) this.ev('exchange', { from: m.from, to: m.to, count: m.ids.length }); else this.ev('tribute', { from: m.from, to: m.to, count: m.ids.length }); });
          this.msg('一斉交換', 'カードを同時に交換した', '#7ee3ff');
          s.tmp.sim = {};
          break;
        }
        case 'tradeApply': {
          const a = s.tmp.trade[st.a], b = s.tmp.trade[st.b];
          if (a && b) {
            this.take(st.a, [a]); this.take(st.b, [b]); this.giveTo(st.a, [b]); this.giveTo(st.b, [a]);
            this.msg('取引', `${this.nm(st.a)}の${C.cardLabel(a)} ⇄ ${this.nm(st.b)}の${C.cardLabel(b)}`, '#7ee3ff');
            this.move(st.a, st.b, 1); this.move(st.b, st.a, 1);
          } else this.msg('取引', '取引は成立しなかった', '#888');
          s.tmp.trade = {};
          break;
        }
        case 'dokkin': {
          const h = this.hand(st.seat);
          const twos = h.filter((id) => C.card(id).r === 15 && !C.card(id).joker);
          if (twos.length + h.filter((id) => C.card(id).joker).length >= 5) {
            this.msg('独占禁止法', `${this.nm(st.seat)}の2を全員に配布`, '#ff9a3c', true);
            const others = s.seatOrder.filter((i) => i !== st.seat);
            const steps = [];
            others.forEach((o, i) => {
              if (!twos[i]) return;
              this.take(st.seat, [twos[i]]); this.giveTo(o, [twos[i]]); this.move(st.seat, o, 1);
              steps.push({ kind: 'cards', purpose: 'return', seat: o, to: st.seat, min: 1, max: 1, title: '独占禁止法', desc: `${this.nm(st.seat)}に返すカードを1枚選択` });
            });
            this.pushFront(steps);
          }
          break;
        }
        case 'strip': {
          const hits = [];
          s.seatOrder.forEach((i) => {
            if (i === st.seat || s.players[i].done) return;
            const ids = strongestOf(this.hand(i), st.k, false);
            if (ids.length) { this.take(i, ids); (st.aside ? s.fieldAll : s.discard).push(...ids); hits.push(i); this.move(i, 'discard', ids.length, ids); }
          });
          this.msg(st.name, `他の全員が最強のカードを${st.k}枚捨てた`, '#a01030');
          this.checkEmpty();
          break;
        }
        case 'draw': { const g = this.drawRandom(st.seat, st.k); if (g) this.msg(st.name, `${this.nm(st.seat)}が捨て山から${g}枚拾った`); break; }
        case 'tyrant': {
          // 革命中は出した本人だけが拾う。捨て山が足りなければ不発
          const who = s.revolution ? [st.seat] : s.seatOrder.filter((i) => i !== st.seat && !s.players[i].done);
          if (!who.length || s.discard.length < who.length) { this.msg('暴君', '捨て山が足りず不発', '#888'); break; }
          who.forEach((i) => this.drawRandom(i, 1));
          this.msg('暴君', s.revolution ? `革命中：${this.nm(st.seat)}が捨て山から1枚拾った` : '他の全員が捨て山から1枚拾った', '#a01030');
          break;
        }
        case 'reKing': {
          // 場の全員が、出したKの枚数分ずつ捨て山から引く。足りなければ不発
          const who = s.seatOrder.filter((i) => !s.players[i].done || i === st.seat);
          if (s.discard.length < who.length * st.k) { this.msg('Re:KING', '捨て山が足りず不発', '#888'); break; }
          who.forEach((i) => this.drawRandom(i, st.k));
          this.msg('Re:KING', `全員が捨て山から${st.k}枚ずつ引いた`, '#ffd36b');
          break;
        }
        case 'aTax': {
          const cur = s.cur;
          if (cur && cur.prevF) {
            const ids = cur.prevF.cards.filter((id) => s.fieldAll.includes(id));
            s.fieldAll = s.fieldAll.filter((id) => !ids.includes(id));
            s.pile = s.pile.filter((x) => x.m !== cur.prevF && x.m.cards.join() !== cur.prevF.cards.join());
            if (s.field && s.field.cards.some((id) => ids.includes(id))) {
              s.field = C.makeGroup(s.field.cards.filter((id) => !ids.includes(id)), L.rulesFor(s, st.seat)) || cur.played;
              if (s.cur) s.cur.m = s.field;
              if (s.pile.length) s.pile[s.pile.length - 1] = { seat: st.seat, m: s.field };
            }
            this.giveTo(st.seat, ids);
            this.move('pile', st.seat, ids.length);
            this.msg('A税収', `${this.nm(st.seat)}が直前のカード${ids.length}枚を回収`);
          }
          break;
        }
        case 'kpApply': {
          const moves = Object.entries(s.tmp.kp).map(([from, id]) => ({ from: +from, id, to: this.nextActive(+from) }));
          moves.forEach((mv) => { if (mv.to >= 0) { this.take(mv.from, [mv.id]); } });
          moves.forEach((mv) => { if (mv.to >= 0) { this.giveTo(mv.to, [mv.id]); this.move(mv.from, mv.to, 1); } });
          s.tmp.kp = {};
          this.msg('キング牧師', '全員が1枚ずつ次の人に渡した');
          this.checkEmpty();
          break;
        }
      }
    }

    // 選択ステップを作る（その時点の状況で）
    make(st) {
      const s = this.s, R = this.R, seat = st.seat;
      const h = this.hand(seat);
      const others = (needHand) => s.seatOrder.filter((i) => i !== seat && !s.players[i].done && (!needHand || this.hand(i).length));
      const choose = (purpose, title, desc, list, extra, noOpt) => {
        if (!list.length) return null;
        const options = list.map((i) => ({ v: i, label: this.nm(i) }));
        if (noOpt) options.push({ v: 'no', label: 'しない' });
        return Object.assign({ kind: 'choice', purpose, seat, title, desc, options }, extra || {});
      };
      switch (st.make) {
        case 'return': {
          const k = Math.min(st.k, h.length);
          return k ? { kind: 'cards', purpose: 'return', seat, to: st.to, min: k, max: k, title: 'カード交換', desc: `${this.nm(st.to)}に返すカードを${k}枚選んでください（水色＝受け取ったカード）` } : null;
        }
        case 'blindPick': {
          const cnt = this.hand(st.from).length;
          const k = Math.min(st.k, cnt);
          return k ? { kind: 'pick', purpose: 'blindPick', seat, from: st.from, to: st.from, hidden: true, count: cnt, min: k, max: k, k: st.k, title: '伏せ交換',
            desc: `${this.nm(st.from)}の手札（左が弱い順・裏向き）から${k}枚抜き取ってください` } : null;
        }
        case 'give': case 'nineReturn': {
          if (!h.length || s.players[seat].done) return null;
          const to = st.make === 'give' ? this.nextActive(seat) : this.nextActive(seat, -s.dir);
          if (to < 0 || to === seat) return null;
          const k = Math.min(st.k, h.length);
          return { kind: 'cards', purpose: 'give', seat, to, min: k, max: k, title: st.make === 'give' ? '7渡し' : '9戻し', desc: `${this.nm(to)}に渡すカードを${k}枚選んでください`, needHand: true };
        }
        case 'discard': case 'attach': {
          if (!h.length) return null;
          const k = Math.min(st.k, h.length);
          if (st.make === 'attach') return { kind: 'cards', purpose: 'attach', seat, min: k, max: k, title: '7付け', desc: `場に添えるカードを${k}枚選んでください（場の強さには影響しません）`, needHand: true };
          return { kind: 'cards', purpose: 'discard', seat, min: 0, max: k, title: '10捨て', desc: `捨てるカードを${k}枚まで選んでください`, needHand: true };
        }
        case 'bomber': return { kind: 'ranks', purpose: 'bomber', seat, min: 1, max: st.k, title: '12ボンバー', desc: `全員の手札から消す数字を${st.k}つまで選んでください` };
        case 'thief': {
          const list = [...new Set([this.nextActive(seat, 1), this.nextActive(seat, -1)])].filter((i) => i >= 0 && i !== seat && this.hand(i).length);
          return choose('thief', 'シーフ', '最強のカードをもらう相手を選んでください（前後の人。大貧民からは2枚、それ以外は1枚）', list);
        }
        case 'privilege': {
          const list = [...new Set([this.nextActive(seat, 1), this.nextActive(seat, -1)])].filter((i) => i >= 0 && i !== seat);
          return choose('privilege', '王の特権', '手札を丸ごと交換する相手を選んでください', list, null, true);
        }
        case 'sentence': return choose('sentence', '死の宣告', 'パスしたら負けになる相手を指名してください', others(false));
        case 'redFive': return choose('redFive', '赤い5', '手札を混ぜて配り直す相手を選んでください', others(true));
        case 'blackMarket': return h.length ? choose('blackMarket', '闇市', '取引する相手を選んでください（自分の好きな2枚 ⇄ 相手の最強2枚）', others(true)) : null;
        case 'bet': return h.length ? choose('bet', '9賭け', 'あなたの手札から1枚抜いて捨てさせる相手を指名してください', others(false)) : null;
        case 'shuffle': return { kind: 'order', purpose: 'shuffle', seat, options: s.seatOrder.filter((i) => i !== seat), title: '9シャッフル', desc: 'あなたの次から座る順に、他のプレイヤーを選んでください' };
        case 'galaxyOut': {
          const k = Math.min(2, h.length);
          return k ? { kind: 'cards', purpose: 'galaxyOut', seat, min: k, max: k, title: '銀河鉄道', desc: `脇に置くカードを${k}枚選んでください（その後、捨て山から2枚引く。脇のカードは場が流れたら捨て山へ）`, needHand: true } : null;
        }
        case 'pile': {
          const pool = s.discard.filter((id) => s.playedBy[id] !== seat);
          if (!pool.length) return null;
          const k = Math.min(st.k, pool.length);
          const T = { zombie: ['ゾンビ', `次の人（${this.nm(this.nextActive(seat))}）に渡すカードを捨て山から${k}枚選んでください`], satan: ['サタン', '捨て山から拾うカードを1枚選んでください'],
            qLove: ['Qラブ', `捨て山から拾うカードを${k}枚選んでください`], salvage: ['サルベージ', '捨て山から拾うカードを1枚選んでください'] }[st.why];
          return { kind: 'pick', purpose: 'pile', why: st.why, seat, cards: pool, min: k, max: k, title: T[0], desc: T[1] + '（自分が出したカードは除く）' };
        }
        case 'salvage': return this.make({ make: 'pile', seat, k: 1, why: 'salvage' });
        case 'nero': {
          const os = others(true);
          if (!os.length) return null;
          // 各対戦相手の手札を見て、それぞれから1枚ずつ選んで奪う
          return os.map((o) => ({ auto: true, purpose: 'mk', make: 'neroFrom', seat, from: o }));
        }
        case 'neroFrom': {
          const cards = this.hand(st.from).slice();
          return cards.length && !s.players[st.from].done ? { kind: 'pick', purpose: 'neroFrom', seat, from: st.from, cards, min: 1, max: 1, title: 'ネロ', desc: `${this.nm(st.from)}の手札から奪うカードを1枚選んでください` } : null;
        }
        case 'tradeAnswer': {
          const a = s.tmp.trade[st.from];
          if (!a) return null;
          const ca = C.card(a);
          const allow = h.filter((id) => { const c = C.card(id); return !c.joker && !ca.joker && c.r === ca.r && c.s !== ca.s; });
          if (!allow.length) { this.msg('取引', `${this.nm(seat)}は同じ数字の別マークを持っていない`, '#888'); s.tmp.trade = {}; return null; }
          return [{ kind: 'cards', purpose: 'tradeAnswer', seat, to: st.from, allow, min: 0, max: 1, title: '取引',
            desc: `${this.nm(st.from)}が${C.cardLabel(a)}で取引を申し込んでいます。応じるなら同じ数字で別マークのカードを1枚選んでください（応じない場合は何も選ばずに決定）` },
            { auto: true, purpose: 'tradeApply', a: st.from, b: seat }];
        }
        case 'neroPick': {
          const cards = Object.values(s.tmp.nero).filter((id) => s.players.some((p) => p.hand.includes(id)));
          return cards.length ? { kind: 'pick', purpose: 'neroPick', seat, cards, min: 1, max: 1, title: 'ネロ', desc: '奪うカードを1枚選んでください' } : null;
        }
        case 'kp': {
          s.tmp.kp = {};
          const list = s.seatOrder.filter((i) => !s.players[i].done && this.hand(i).length);
          if (list.length < 2) return null;
          return list.map((i) => ({ kind: 'cards', purpose: 'kpGive', seat: i, min: 1, max: 1, title: 'キング牧師', desc: `次の人（${this.nm(this.nextActive(i))}）に渡すカードを1枚選んでください` }))
            .concat([{ auto: true, purpose: 'kpApply' }]);
        }
      }
      return null;
    }

    resolve(v) {
      const s = this.s, R = this.R;
      const st = s.queue[0];
      if (!st || st.auto) return false;
      const h = this.hand(st.seat);
      let val = v;
      if (st.kind === 'cards') {
        if (!Array.isArray(v) || new Set(v).size !== v.length || v.length < st.min || v.length > st.max || !v.every((id) => h.includes(id))) return false;
        if (st.strict && !L.tributeOK(h, v, R)) return false;
        if (st.allow && v.some((id) => !st.allow.includes(id))) return false;
        if (st.purpose === 'simulRet' || st.purpose === 'simulTrib') {
          const taken = Object.entries(s.tmp.sim || {}).filter(([k]) => k[0] === (st.purpose === 'simulRet' ? 'r' : 't')).flatMap(([, ids]) => ids);
          if (v.some((id) => taken.includes(id))) return false;
        }
      } else if (st.kind === 'choice') {
        const o = st.options.find((x) => x.v === v);
        if (!o) return false;
        val = o.v;
      } else if (st.kind === 'pick') {
        if (!Array.isArray(v) || new Set(v).size !== v.length || v.length < st.min || v.length > st.max) return false;
        if (st.hidden) { if (!v.every((x) => Number.isInteger(x) && x >= 0 && x < st.count)) return false; }
        else if (!v.every((id) => st.cards.includes(id))) return false;
      } else if (st.kind === 'ranks') {
        val = [...new Set((v || []).map(Number))].filter((r) => r >= 3 && r <= 15);
        if (val.length < st.min || val.length > st.max) return false;
      } else if (st.kind === 'rules') {
        if (!v || typeof v !== 'object') return false;
        val = UD.normalizeRules(v);
      } else if (st.kind === 'rule1') {
        if (v != null && typeof v.id === 'string' && v.id.startsWith('custom:')) {
          if (!(this.R.custom || []).some((c) => 'custom:' + c.id === v.id)) return false;
          val = { id: v.id, value: !!v.value };
        } else if (v != null) {
          const d = UD.RULE_DEFS.find((x) => x.id === v.id);
          if (!d || !UD.isEditableOne(d)) return false;
          if (d.type === 'bool') val = { id: d.id, value: !!v.value };
          else { const o = d.options.find((x) => x[0] === v.value); if (!o) return false; val = { id: d.id, value: o[0] }; }
        } else val = null;
      } else if (st.kind === 'order') {
        if (!Array.isArray(v) || v.length !== st.options.length || !st.options.every((x) => v.includes(x))) return false;
      } else return false;
      s.queue.shift();
      s.pending = null;
      this.handle(st, val);
      if (s.phase === 'play') this.checkEmpty();
      return true;
    }

    handle(st, v) {
      const s = this.s, R = this.R, seat = st.seat;
      switch (st.purpose) {
        case 'tribute': {
          this.take(seat, v); this.giveTo(st.to, v);
          s.tmp.got[st.to] = v;
          this.recordEvasion(seat, this.hand(seat), v);
          this.ev('tribute', { from: seat, to: st.to, count: v.length });
          this.move(seat, st.to, v.length);
          break;
        }
        case 'return': case 'give': case 'neroNone':
          if (!v.length) break;
          this.take(seat, v); this.giveTo(st.to, v);
          this.ev(st.purpose === 'return' ? 'exchange' : 'give', { from: seat, to: st.to, count: v.length });
          this.move(seat, st.to, v.length);
          break;
        case 'trade': s.tmp.trade[seat] = v[0]; break;
        case 'simulRet': s.tmp.sim['r' + st.pair] = v; break;
        case 'simulTrib': s.tmp.sim['t' + st.pair] = v; break;
        case 'customTarget': {
          const c = (L.rulesFor(s, seat).custom || []).find((x) => x.id === st.rid);
          if (c) this.customEffect(c, seat, [v]);
          break;
        }
        case 'ruleAll':
          this.setRules(v);
          this.msg('ルール変更', `${this.nm(seat)}がルールを変更した`, '#7ee3ff', true);
          break;
        case 'ruleOne': {
          if (!v) { this.msg('ルール変更なし', `${this.nm(seat)}は変更しなかった`, '#a99cc0'); break; }
          if (v.id.startsWith('custom:')) {
            const nr = UD.normalizeRules(this.R);
            const c = nr.custom.find((x) => 'custom:' + x.id === v.id);
            c.enabled = v.value;
            this.setRules(nr);
            this.msg('ルール変更', `${this.nm(seat)}：自作ルール「${c.name || UD.customText(c)}」を${v.value ? 'ON' : 'OFF'}に`, '#7ee3ff', true);
            break;
          }
          const d = UD.RULE_DEFS.find((x) => x.id === v.id);
          const nr = UD.normalizeRules(this.R);
          if (nr.ruleScope === 'individual' && UD.isIndivRule(d)) {
            nr.indiv[d.id] = {};
            if (v.value) s.players.forEach((p) => (nr.indiv[d.id][p.key] = true));
          } else nr[d.id] = v.value;
          const ex = v.value === true && UD.EXCLUSIVE.find((x) => x.includes(d.id));
          if (ex) ex.forEach((x) => { if (x !== d.id) nr[x] = false; }); // 併用できないルールはOFF
          this.setRules(nr);
          this.msg('ルール変更', `${this.nm(seat)}：「${d.name}」を${UD.ruleValueLabel(d, v.value)}に`, '#7ee3ff', true);
          break;
        }
        case 'guillotineSet': s.guillotine = v; this.msg('ギロチン時計', `${this.nm(seat)}がn=${v}にセット（${v}回目にパスした人が負け）`, '#b6b6c8', true); break;
        case 'countdownSet': s.countdown = { left: v, by: seat }; this.msg('終焉のカウントダウン', `${this.nm(seat)}がn=${v}を指定`, '#b6b6c8', true); break;
        case 'tradeOffer': if (v.length) s.tmp.trade[seat] = v[0]; else { s.tmp.trade = {}; this.msg('取引', `${this.nm(seat)}は取引しなかった`, '#888'); } break;
        case 'tradeAnswer': if (v.length) s.tmp.trade[seat] = v[0]; break;
        case 'attach':
          if (!v.length) break;
          this.take(seat, v); s.fieldAll.push(...v);
          this.msg('7付け', `${this.nm(seat)}が${v.map(C.cardLabel).join('・')}を場に添えた`, '#7ee3ff');
          this.move(seat, 'pile', v.length, v);
          break;
        case 'neroFrom': {
          const id = v[0];
          if (this.hand(st.from).includes(id)) { this.take(st.from, [id]); this.giveTo(seat, [id]); this.move(st.from, seat, 1); this.msg('ネロ', `${this.nm(seat)}が${this.nm(st.from)}から${C.cardLabel(id)}を奪った`); }
          break;
        }
        case 'counter': if (v !== 'no') { this.applyCounter(seat, v); s.queue = s.queue.filter((x) => x.purpose !== 'counter'); } break;
        case 'discard': case 'galaxyOut':
          if (!v.length) break;
          this.take(seat, v);
          if (st.purpose === 'galaxyOut') {
            const g = this.drawRandom(seat, 2);
            s.fieldAll.push(...v); // 脇に置く（場が流れたら捨て山へ）
            this.move(seat, 'pile', v.length, v);
            this.msg('銀河鉄道', `${v.map(C.cardLabel).join('・')}を脇に置き、捨て山から${g}枚引いた`, '#7ea0ff');
          } else { s.discard.push(...v); this.ev('discard', { seat, cards: v }); this.move(seat, 'discard', v.length, v); }
          break;
        case 'bomber': {
          const hits = {};
          s.players.forEach((pl, i) => {
            if (pl.done && i !== seat) return;
            const rm = pl.hand.filter((id) => { const c = C.card(id); return !c.joker && v.includes(c.r); });
            if (rm.length) { hits[i] = rm.length; this.take(i, rm); s.discard.push(...rm); }
          });
          this.ev('bomber', { seat, ranks: v, hits });
          break;
        }
        case 'thief': {
          const k = s.prevOrder && s.prevOrder[s.n - 1] === v ? 2 : 1; // 大貧民からは2枚
          const ids = strongestOf(this.hand(v), k, false);
          this.take(v, ids); this.giveTo(seat, ids);
          this.msg('シーフ', `${this.nm(v)}が最強のカード${ids.length}枚を${this.nm(seat)}に渡した`, '#9cff8a');
          this.move(v, seat, ids.length);
          break;
        }
        case 'privilege': {
          if (v === 'no') break;
          const a = s.players[seat], b = s.players[v];
          [a.hand, b.hand] = [b.hand, a.hand];
          this.msg('王の特権', `${this.nm(seat)} ⇄ ${this.nm(v)} 手札を丸ごと交換`, '#ffd36b', true);
          break;
        }
        case 'sentence': s.sentenced[v] = true; this.msg('死の宣告', `${this.nm(v)}はパスしたら負け`, '#8f8fa8', true); break;
        case 'redFive': {
          const na = this.hand(seat).length, nb = this.hand(v).length;
          const all = shuffle(this.hand(seat).concat(this.hand(v)));
          // 同じ枚数ずつ。奇数なら元々手札が多かった方に1枚多く
          const ka = Math.floor(all.length / 2) + (all.length % 2 && na > nb ? 1 : 0);
          s.players[seat].hand = C.sortHand(all.slice(0, ka), NORMAL);
          s.players[v].hand = C.sortHand(all.slice(ka), NORMAL);
          this.msg('赤い5', `${this.nm(seat)}と${this.nm(v)}の手札を混ぜて配り直した`, '#ff5a6e');
          break;
        }
        case 'blackMarket': {
          const k = Math.min(2, this.hand(seat).length);
          this.pushFront({ kind: 'cards', purpose: 'bmGive', seat, to: v, min: k, max: k, title: '闇市', desc: `${this.nm(v)}に渡すカードを${k}枚選んでください` });
          break;
        }
        case 'bmGive': {
          const taken = strongestOf(this.hand(st.to), v.length, false);
          this.take(st.to, taken); this.take(seat, v);
          this.giveTo(seat, taken); this.giveTo(st.to, v);
          this.msg('闇市', `${this.nm(seat)}と${this.nm(st.to)}が${v.length}枚ずつ取引`, '#888');
          this.move(seat, st.to, v.length); this.move(st.to, seat, taken.length);
          break;
        }
        case 'bet': {
          const list = shuffle(this.hand(seat).slice());
          this.pushFront({ kind: 'pick', purpose: 'betPick', seat: v, owner: seat, list, hidden: true, count: list.length, min: 1, max: 1, title: '9賭け',
            desc: `${this.nm(seat)}の手札（裏向き）から捨てさせる1枚を選んでください` });
          break;
        }
        case 'betPick': {
          const id = st.list[v[0]];
          if (id && this.hand(st.owner).includes(id)) {
            this.take(st.owner, [id]); s.discard.push(id);
            this.msg('9賭け', `${this.nm(st.owner)}の${C.cardLabel(id)}が捨てられた`, '#c58bff');
            this.move(st.owner, 'discard', 1, [id]);
          }
          break;
        }
        case 'shuffle': {
          const pos = L.posOf(s, seat);
          const arr = [seat].concat(v);
          const order = Array(s.n);
          arr.forEach((x, i) => (order[(pos + i) % s.n] = x));
          s.seatOrder = order;
          this.msg('9シャッフル', '席順が変わった', '#6dffb0', true);
          this.ev('seats', {});
          break;
        }
        case 'pile': {
          s.discard = s.discard.filter((id) => !v.includes(id));
          const to = st.why === 'zombie' ? this.nextActive(seat) : seat;
          this.giveTo(to >= 0 ? to : seat, v);
          this.move('discard', to >= 0 ? to : seat, v.length, v);
          this.msg(st.title, st.why === 'zombie' ? `${this.nm(to)}に${v.map(C.cardLabel).join('・')}を押し付けた` : `${this.nm(seat)}が${v.map(C.cardLabel).join('・')}を拾った`, '#7ee3ff');
          break;
        }
        case 'neroDeposit': s.tmp.nero[seat] = v[0]; break;
        case 'neroPick': {
          const id = v[0];
          const owner = s.players.findIndex((p) => p.hand.includes(id));
          if (owner >= 0) { this.take(owner, [id]); this.giveTo(seat, [id]); this.move(owner, seat, 1); this.msg('ネロ', `${this.nm(seat)}が${this.nm(owner)}から奪った`); }
          s.tmp.nero = {};
          break;
        }
        case 'kpGive': s.tmp.kp[seat] = v[0]; break;
        case 'blindPick': {
          const sorted = C.sortHand(this.hand(st.from).slice(), NORMAL);
          const ids = v.map((i) => sorted[i]).filter(Boolean);
          this.take(st.from, ids); this.giveTo(seat, ids);
          s.tmp.got[seat] = ids;
          this.move(st.from, seat, ids.length);
          this.msg('伏せ交換', `${this.nm(seat)}が${this.nm(st.from)}から${ids.length}枚抜き取った`);
          break;
        }
      }
    }

    customTargets(c, seat) {
      const s = this.s;
      const act = s.seatOrder.filter((i) => !s.players[i].done);
      const others = act.filter((i) => i !== seat);
      let T = [];
      switch (c.target) {
        case 'self': T = [seat]; break;
        case 'next': T = [this.nextActive(seat)]; break;
        case 'prev': T = [this.nextActive(seat, -s.dir)]; break;
        case 'others': T = others; break;
        case 'all': T = act.includes(seat) ? act : [seat].concat(act); break;
        case 'most': if (others.length) T = [others.slice().sort((a, b) => s.players[b].hand.length - s.players[a].hand.length)[0]]; break;
        case 'fewest': if (others.length) T = [others.slice().sort((a, b) => s.players[a].hand.length - s.players[b].hand.length)[0]]; break;
      }
      return [...new Set(T)].filter((i) => i != null && i >= 0);
    }
    customEffect(c, seat, T) {
      const s = this.s, n = c.n, name = c.name || '自作ルール';
      const played = s.cur ? s.cur.played : null;
      switch (c.effect) {
        case 'revolution':
          if (!s.revLocked && !(s.customFx || []).some((e) => e.type === 'noRev')) { s.revolution = !s.revolution; this.ev('fx', { seat, fx: ['revolution'] }); }
          break;
        case 'reverse': s.dir *= -1; this.ev('fx', { seat, fx: ['reverse'] }); break;
        case 'draw': T.forEach((t) => this.drawRandom(t, n)); break;
        case 'discardStrong':
          T.forEach((t) => { const ids = strongestOf(this.hand(t), n, false); if (ids.length) { this.take(t, ids); s.discard.push(...ids); this.move(t, 'discard', ids.length, ids); } });
          this.checkEmpty();
          break;
        case 'discardChoose':
          this.pushFront(T.filter((t) => this.hand(t).length).map((t) => ({ kind: 'cards', purpose: 'discard', seat: t, min: 0, max: Math.min(n, this.hand(t).length), title: name, desc: `捨てるカードを${Math.min(n, this.hand(t).length)}枚まで選んでください`, needHand: true })));
          break;
        case 'give':
          if (this.hand(seat).length) this.pushFront(T.filter((t) => t !== seat).map((t) => ({ kind: 'cards', purpose: 'give', seat, to: t, min: 0, max: n, title: name, desc: `${this.nm(t)}に渡すカードを${n}枚まで選んでください`, needHand: true })));
          break;
        case 'take':
          T.filter((t) => t !== seat).forEach((t) => { const ids = strongestOf(this.hand(t), n, false); if (ids.length) { this.take(t, ids); this.giveTo(seat, ids); this.move(t, seat, ids.length); } });
          this.checkEmpty();
          break;
        case 'swap': {
          const t = T.find((x) => x !== seat);
          if (t != null) { const a = s.players[seat], b = s.players[t]; [a.hand, b.hand] = [b.hand, a.hand]; this.msg(name, `${this.nm(seat)} ⇄ ${this.nm(t)} 手札を交換`, '#c58bff'); this.checkEmpty(); }
          break;
        }
        case 'rest': T.forEach((t) => (s.skipTurns[t] += n)); break;
        case 'win': T.forEach((t) => { if (s.phase === 'play') this.finish(t, null, true); }); break;
        case 'lose': T.forEach((t) => { if (s.phase === 'play') this.lose(t, name); }); break;
        case 'points': T.forEach((t) => (s.players[t].score += n)); this.msg(name, `${T.map((t) => this.nm(t)).join('・')} ${n > 0 ? '+' : ''}${n}点`, '#ffd36b'); break;
        case 'clearLock': s.lock = {}; s.streak = {}; break;
        case 'resetRev': s.revolution = false; s.elevenBack = false; break;
        case 'takeField': {
          const keep = played ? played.cards : [];
          const ids = s.fieldAll.filter((id) => !keep.includes(id));
          if (ids.length) {
            s.fieldAll = s.fieldAll.filter((id) => keep.includes(id));
            s.pile = s.pile.filter((x) => x.m.cards.some((id) => keep.includes(id)));
            this.giveTo(seat, ids);
            this.move('pile', seat, ids.length);
          }
          break;
        }
        case 'discardRandom':
          T.forEach((t) => { const h = this.hand(t).slice(); const ids = []; for (let i = 0; i < n && h.length; i++) ids.push(h.splice(Math.floor(Math.random() * h.length), 1)[0]); if (ids.length) { this.take(t, ids); s.discard.push(...ids); this.move(t, 'discard', ids.length, ids); } });
          this.checkEmpty();
          break;
        case 'stealRandom':
          T.filter((t) => t !== seat).forEach((t) => { const h = this.hand(t).slice(); const ids = []; for (let i = 0; i < n && h.length; i++) ids.push(h.splice(Math.floor(Math.random() * h.length), 1)[0]); if (ids.length) { this.take(t, ids); this.giveTo(seat, ids); this.move(t, seat, ids.length); } });
          this.checkEmpty();
          break;
        case 'giveWeakest':
          T.filter((t) => t !== seat).forEach((t) => {
            const ids = this.hand(seat).slice().sort((a, b) => C.cardVal(a, NORMAL, {}) - C.cardVal(b, NORMAL, {})).slice(0, n);
            if (ids.length) { this.take(seat, ids); this.giveTo(t, ids); this.move(seat, t, ids.length, ids); }
          });
          this.checkEmpty();
          break;
        case 'swapRandom':
          T.filter((t) => t !== seat).forEach((t) => {
            const a = this.hand(seat), b = this.hand(t);
            if (!a.length || !b.length) return;
            const x = a[Math.floor(Math.random() * a.length)], y = b[Math.floor(Math.random() * b.length)];
            this.take(seat, [x]); this.take(t, [y]); this.giveTo(seat, [y]); this.giveTo(t, [x]);
            this.move(seat, t, 1); this.move(t, seat, 1);
          });
          break;
        case 'shuffleHands': {
          const who = [...new Set([seat].concat(T))].filter((i) => !s.players[i].done || i === seat);
          const counts = who.map((i) => this.hand(i).length);
          const all = shuffle(who.flatMap((i) => this.hand(i)));
          who.forEach((i, k) => { s.players[i].hand = C.sortHand(all.splice(0, counts[k]), NORMAL); });
          this.msg(name, `${who.map((i) => this.nm(i)).join('・')}の手札を混ぜて配り直した`, '#c58bff');
          break;
        }
        case 'rankBomb':
          this.pushFront({ kind: 'ranks', purpose: 'bomber', seat, min: 1, max: n, title: name, desc: `全員の手札から消す数字を${n}つまで選んでください` });
          break;
        case 'tempRev': case 'restrict': case 'passLose': case 'noRev': case 'noPass': case 'frozen': case 'noEffect': {
          const e = { rid: c.id, type: c.effect, name, until: c.timing === 'instant' ? 'clear' : c.timing, lapSeat: seat, armed: false, targets: T, rmode: c.rmode,
            rsuits: c.rmode === 'sameSuit' ? (played ? [...new Set(played.suits)] : []) : c.rsuits.slice(), rranks: c.rranks.slice(),
            rcolors: played ? [...new Set(played.suits.map(C.colorOf))] : [] };
          s.customFx.push(e);
          break;
        }
      }
    }
    setRules(r) {
      (this.s.picksAll || []).forEach((id) => (r[id] = true)); // ローグライクで全員に適用したルールは残す
      this.R = r;
      this.s.rules = r;
      this.s.totalRounds = r.rounds;
    }
    checkEmpty() {
      const s = this.s;
      if (s.phase !== 'play') return;
      s.seatOrder.forEach((i) => { this.syncTable(i); if (s.phase === 'play' && !s.players[i].done && !s.players[i].hand.length) this.finish(i, null); });
    }

    // ===== 手番進行 =====
    advance(from, skips) {
      const s = this.s, n = s.n, R = this.R;
      if (s.phase !== 'play') return;
      const owner = s.fieldOwner;
      const ownerActive = owner >= 0 && !s.players[owner].done;
      if (s.field) {
        const others = this.active().filter((x) => x !== owner);
        if (others.length && others.every((x) => s.passed[x])) { this.clearField(ownerActive ? owner : this.nextActive(owner)); return; }
      }
      let cur = from, skipped = 0;
      for (let i = 0; i < n * 8; i++) {
        cur = L.nextSeat(s, cur, s.dir);
        if (s.field && cur === owner && ownerActive) { this.clearField(owner); return; }
        if (s.players[cur].done) continue;
        if (s.field && R.lockPass && s.passed[cur]) continue;
        if (skipped < skips) { skipped++; this.ev('skipped', { seat: cur }); continue; }
        if (s.skipTurns[cur] > 0) { s.skipTurns[cur]--; this.ev('skipped', { seat: cur }); continue; }
        if ((s.customFx || []).some((e) => e.type === 'frozen' && e.targets.includes(cur)) && i < n * 4) {
          this.ev('skipped', { seat: cur });
          if (s.field) {
            s.passed[cur] = true; // 飛ばされた番はパス扱い（場が流れるように）
            const others = this.active().filter((x) => x !== owner);
            if (others.length && others.every((x) => s.passed[x])) { this.clearField(ownerActive ? owner : this.nextActive(owner)); return; }
          }
          continue;
        }
        s.turn = cur;
        return;
      }
      this.clearField(this.nextActive(owner >= 0 ? owner : from));
    }

    clearField(leader, toGame) {
      const s = this.s;
      if (toGame) { s.removed.push(...s.fieldAll); s.permRemoved = (s.permRemoved || []).concat(s.fieldAll); } else s.discard.push(...s.fieldAll);
      s.customFx = (s.customFx || []).filter((e) => e.until !== 'clear');
      Object.assign(s, { fieldAll: [], field: null, pile: [], lock: {}, streak: {}, revField: false, elevenBack: false, fieldOwner: -1, damian: false, leaderPassCount: 0,
        luckyField: false, sentenceField: false, elevenUsed: false });
      if (s.strong11Next) { s.elevenBack = true; s.strong11Next = false; }
      s.passed.fill(false);
      if (s.kRev) { s.kRev = false; s.dir *= -1; }
      if (s.pendingRev) { s.pendingRev = false; s.revolution = !s.revolution; this.ev('fx', { seat: -1, fx: ['revApply'] }); }
      if (s.aceLeader != null) { if (!s.players[s.aceLeader].done) leader = s.aceLeader; s.aceLeader = null; }
      if (leader == null || leader < 0 || s.players[leader].done) leader = this.nextActive(leader == null || leader < 0 ? s.seatOrder[0] : leader);
      s.turn = leader;
      this.ev('clear', { leader });
      if (s.salvageSeat != null) {
        const sv = s.salvageSeat;
        s.salvageSeat = null;
        if (!s.players[sv].done) this.pushFront({ auto: true, purpose: 'mk', make: 'salvage', seat: sv });
      }
    }

    // ===== 上がり・負け =====
    finish(seat, m, win, noFall) {
      const s = this.s, R = this.R, n = s.n;
      const p = s.players[seat];
      if (p.done || s.phase !== 'play') return;
      if (p.table && !win) { this.syncTable(seat); if (p.hand.length) return; } // 場札が残っていればまだ上がりではない
      if (p.hand.length) { s.discard.push(...p.hand); p.hand = []; }
      if (p.table) { p.table.forEach((c) => s.discard.push(...c)); p.table = [[], [], [], []]; p.fronts = [null, null, null, null]; }
      p.done = true;
      const reason = !win && m ? C.forbiddenReason(m, s, L.rulesFor(s, seat)) : null;
      if (reason) {
        p.foul = true;
        s.bottom.push(seat);
        this.ev('foul', { seat, reason });
      } else {
        s.finishOrder.push(seat);
        p.place = s.finishOrder.length;
        this.ev('finish', { seat, place: p.place });
        const prev = s.prevOrder;
        if (s.finishOrder.length === 1 && prev) {
          if (R.gekokujo && seat === prev[n - 1]) {
            s.gekokujo = true;
            this.msg('下克上', '大貧民が1位！ 全員の階級が逆転', '#ff3355', true);
            this.endRound();
            return;
          }
          if (!noFall) {
            if (R.miyakoochi && prev[0] !== seat && !s.players[prev[0]].done) this.fallOut(prev[0], '都落ち');
            // 京落ち：大富豪が1着なら富豪が負け。都落ちがOFFなら、富豪以外が1着になった時点で富豪が負け
            const kyou = R.miyakoochi ? prev[0] === seat : prev[1] !== seat;
            if (R.kyouochi && n >= 4 && kyou && !s.players[prev[1]].done) this.fallOut(prev[1], '京落ち');
          }
        }
      }
      this.checkRoundEnd();
    }
    fallOut(i, reason) {
      const s = this.s;
      const h = s.players[i].hand;
      if (h.length) { s.discard.push(...h); s.players[i].hand = []; } // 手札は捨て山へ
      const pl = s.players[i];
      if (pl.table) { pl.table.forEach((c) => s.discard.push(...c)); pl.table = [[], [], [], []]; pl.fronts = [null, null, null, null]; }
      Object.assign(s.players[i], { done: true, fallen: true });
      s.fallen.push(i);
      s.fellThisRound = true;
      this.ev('fall', { seat: i, reason });
    }
    lose(i, reason) {
      const s = this.s;
      const p = s.players[i];
      if (p.done) return;
      p.done = true;
      p.lost = reason;
      if (reason === 'ダミアン') s.bottom.unshift(i); else s.bottom.push(i); // ダミアンは後からパスした人ほど下位
      this.ev('lose', { seat: i, reason });
      this.checkRoundEnd();
    }
    checkRoundEnd() {
      const s = this.s;
      const act = this.active();
      if (act.length <= 1 && s.phase === 'play') {
        if (act.length === 1) {
          const last = act[0];
          s.players[last].done = true;
          s.finishOrder.push(last);
          s.players[last].place = s.finishOrder.length;
        }
        this.endRound();
        return true;
      }
      return false;
    }
    endRound() {
      const s = this.s, R = this.R;
      let order;
      if (s.gekokujo && s.prevOrder) order = s.prevOrder.slice().reverse();
      else order = s.finishOrder.concat(s.bottom.slice().reverse()).concat(s.fallen);
      s.players.forEach((p, i) => { if (!order.includes(i)) order.splice(s.finishOrder.length, 0, i); });
      order = [...new Set(order)];
      const names = UD.rankNames(s.n, R);
      const zero = UD.zeroIndex(s.n);
      order.forEach((seat, i) => {
        const p = s.players[seat];
        p.title = names[i];
        p.rankIdx = i;
        p.lastPts = R.scoring ? zero - i : 0;
        p.score += p.lastPts;
      });
      s.richStreak = s.prevOrder && s.prevOrder[0] === order[0] ? s.richStreak + 1 : 1;
      s.lastFallen = s.fellThisRound;
      s.lastFallenSeats = s.fallen.slice();
      s.keepRev = R.revolutionKeep ? s.revolution : false;
      s.prevOrder = order;
      s.history.push(order.slice());
      const th = Array(s.n);
      order.forEach((seat, i) => (th[seat] = names[i]));
      s.titleHist.push({ round: s.round, titles: th });
      if (s.titleHist.length > 10) s.titleHist.shift();
      s.queue = [];
      s.pending = null;
      s.cur = null;
      const maxScore = Math.max(...s.players.map((p) => p.score));
      const byRounds = R.rounds < 99 && s.round >= R.rounds;
      const byTarget = !!(R.scoring && R.targetScore && maxScore >= R.targetScore);
      s.phase = 'roundEnd';
      if (byRounds || byTarget) this.endGame(true, byRounds);
      this.ev('roundEnd', { order });
    }
  }
  // ゲーム終了（ラウンド結果画面からなら、そのラウンドを最終ラウンドとしてスコア2倍）
  // double：ラウンド数どおりに最終ラウンドを終えたときだけスコア2倍
  Engine.prototype.endGame = function (silent, double) {
    const s = this.s, R = this.R;
    if (s.phase === 'gameEnd') return false;
    if (s.phase === 'roundEnd') {
      if (R.scoring && double) { s.players.forEach((p) => { p.score += p.lastPts; p.lastPts *= 2; }); s.finalDouble = true; }
    } else if (s.phase !== 'ruleEdit') { s.aborted = true; s.queue = []; s.pending = null; s.cur = null; }
    s.queue = []; s.pending = null;
    s.phase = 'gameEnd';
    const base = s.prevOrder || s.seatOrder;
    s.finalOrder = R.scoring ? base.slice().sort((a, b) => s.players[b].score - s.players[a].score || base.indexOf(a) - base.indexOf(b)) : base.slice();
    if (!silent) this.ev('gameEnd', {});
    return true;
  };
  UD.Engine = Engine;
})();
