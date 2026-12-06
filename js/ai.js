/* 究極大富豪 - CPU思考 */
(function () {
  const UD = (window.UD = window.UD || {});
  const C = UD.Cards, L = UD.Logic;

  function groupsOnly(nat) {
    const by = {};
    nat.forEach((c) => (by[c.r] = by[c.r] || []).push(c.id));
    return Object.keys(by).map((r) => C.makeGroup(by[r]));
  }
  function seqFirst(nat, minLen) {
    let rest = nat.slice();
    const melds = [];
    const runs = [];
    C.SUITS.forEach((s) => {
      const rs = rest.filter((c) => c.s === s).sort((a, b) => a.r - b.r);
      let cur = [];
      rs.forEach((c) => {
        if (cur.length && c.r === cur[cur.length - 1].r + 1) cur.push(c);
        else { if (cur.length >= minLen) runs.push(cur); cur = [c]; }
      });
      if (cur.length >= minLen) runs.push(cur);
    });
    runs.sort((a, b) => b.length - a.length);
    runs.forEach((run) => {
      if (!run.every((c) => rest.includes(c))) return;
      const before = groupsOnly(rest).length;
      const after = groupsOnly(rest.filter((c) => !run.includes(c))).length + 1;
      if (after < before) {
        rest = rest.filter((c) => !run.includes(c));
        melds.push(C.makeRun(run.map((c) => c.id), run.map((c) => c.r), 'seq'));
      }
    });
    return melds.concat(groupsOnly(rest));
  }
  function plan(ids, R) {
    const cs = ids.map(C.card);
    const nat = cs.filter((c) => !c.joker);
    let best = groupsOnly(nat);
    if (R.sequence) { const b = seqFirst(nat, R.sequence); if (b.length < best.length) best = b; }
    cs.filter((c) => c.joker).forEach((c) => best.push(C.makeGroup([c.id])));
    return best;
  }

  function makeCtx(s, seat, diff) {
    const R = L.rulesFor(s, seat);
    const known = new Set(s.players[seat].hand);
    if (diff === 'strong') [].concat(s.discard || [], s.fieldAll || [], s.removed || []).forEach((id) => known.add(id));
    const unseen = {}, unseenSet = { S: new Set(), H: new Set(), D: new Set(), C: new Set() };
    let unseenJ = 0, unseenS3 = false;
    (s.deckIds || C.makeDeck(R.jokers)).forEach((id) => {
      if (known.has(id) || (s.blind || []).includes(id)) return;
      const c = C.card(id);
      if (c.joker) { unseenJ++; return; }
      unseen[c.r] = (unseen[c.r] || 0) + 1;
      unseenSet[c.s].add(c.r);
      if (id === 'S3') unseenS3 = true;
    });
    const opps = s.players.map((p, i) => ({ p, i })).filter((o) => o.i !== seat && !o.p.done);
    const oppMin = opps.length ? Math.min(...opps.map((o) => L.left(o.p))) : 99;
    const owner = s.fieldOwner;
    const ownerLow = !!(s.field && owner >= 0 && owner !== seat && !s.players[owner].done && L.left(s.players[owner]) <= 2);
    const st = { revolution: !!s.revolution, religion: s.religion, absRank: s.absRank, arthur: s.arthur };
    return { R, st, unseen, unseenSet, unseenJ, unseenS3, oppMin, ownerLow, diff };
  }
  const sv = (r, ctx) => C.rankVal(r, ctx.st);

  function isControl(m, ctx) {
    const R = ctx.R;
    if (m.allJoker) return C.jokerVal(ctx.st, R) > 60 && !(R.spade3 && m.n === 1 && ctx.unseenS3);
    if (m.type === 'emperor' || C.specialCut(m, R)) return true;
    if (R.eightCut && m.posRanks.includes(8) && (m.type === 'group' || R.eightSeq)) return true;
    if (ctx.diff === 'normal') return m.type === 'group' ? sv(m.rank, ctx) >= 14 : m.n >= 5;
    if (m.type === 'group') {
      if (R.revolution && m.n >= R.revolution) return true;
      if (m.n === 1 && ctx.unseenJ > 0) return false;
      const s0 = C.meldVal(m, ctx.st, R);
      for (let r = 3; r <= 15; r++) if (sv(r, ctx) > s0 && (ctx.unseen[r] || 0) + ctx.unseenJ >= m.n) return false;
      return true;
    }
    for (const su of C.SUITS) {
      const set = ctx.unseenSet[su];
      for (let st = 3; st + m.n - 1 <= 15; st++) {
        if (sv(st, ctx) <= sv(m.rank, ctx)) continue;
        let need = 0;
        for (let r = st; r < st + m.n; r++) if (!set.has(r)) need++;
        if (need <= ctx.unseenJ && need < m.n) return false;
      }
    }
    return true;
  }
  function forbidType(id, ctx) {
    const c = C.card(id), R = ctx.R;
    return (c.joker && R.finJoker) || (R.finEight && R.eightCut && c.r === 8) || (R.finTwo && c.r === (ctx.st.revolution ? 3 : 15)) || (R.finEleven && c.r === 11);
  }
  function H(ids, ctx) {
    if (!ids.length) return 500;
    const p = plan(ids, ctx.R);
    const M = p.length;
    let K = 0, sum = 0, cnt = 0;
    p.forEach((m) => {
      if (isControl(m, ctx)) K++;
      else { sum += m.allJoker ? 16 : C.meldVal(m, ctx.st, ctx.R); cnt++; }
    });
    let v = -10 * M + 6 * Math.min(K, M);
    if (M - K <= 1) v += 25;
    if (cnt) v += 0.45 * (sum / cnt);
    v -= 0.3 * ids.length;
    if (ids.every((id) => forbidType(id, ctx))) v -= 22;
    // ジョーカーを持っていること自体の価値（終盤の切り札・どんな組にもなれる）
    const jn = ids.filter((id) => C.card(id).joker).length;
    if (jn && ids.length > 2 && C.jokerVal(ctx.st, ctx.R) > 60) v += jn * Math.min(14, 4 + ids.length);
    return v;
  }
  function dropBest(ids, k, ctx) {
    let cur = ids.slice();
    const out = [];
    for (let i = 0; i < k && cur.length; i++) {
      let best = null, bv = -1e9;
      cur.forEach((id) => { const v = H(cur.filter((x) => x !== id), ctx); if (v > bv) { bv = v; best = id; } });
      out.push(best);
      cur = cur.filter((x) => x !== best);
    }
    return { rest: cur, out };
  }
  const valOf = (id, s) => C.cardVal(id, s, s.rules);

  function passLoses(s, seat) {
    const R = L.rulesFor(s, seat);
    const pl = (s.customFx || []).some((e) => e.type === 'passLose' && e.targets.includes(seat));
    return pl || (s.field && s.damian) || (s.sentenced[seat] && !s.sentenceField) || (s.countdown && s.countdown.left === 1) || (R.guillotine && s.guillotine === 1);
  }

  function choosePlay(s, seat, diff) {
    const R = L.rulesFor(s, seat);
    const hand = s.players[seat].hand;
    if (L.canDokan(s, seat)) return { t: 'dokan' };
    const moves = L.legalMoves(s, seat);
    const canPass = L.canPass(s, seat);
    const PASS = { t: 'pass' };
    if (!moves.length) return canPass ? PASS : null;
    if (diff !== 'weak' && L.canRelief(s, seat) && s.fieldAll.filter((id) => valOf(id, s) >= 14).length >= 2) return { t: 'relief' };
    const toAct = (m) => ({ t: 'play', cards: m.cards, type: m.type, rank: m.rank });
    if (diff === 'weak') {
      if (s.field && canPass && !passLoses(s, seat) && Math.random() < 0.3) return PASS;
      moves.sort((a, b) => a.n - b.n || C.meldVal(a, s, R) - C.meldVal(b, s, R));
      return toAct(moves[Math.floor(Math.random() * Math.min(3, moves.length))]);
    }
    const ctx0 = makeCtx(s, seat, diff);
    const strong = diff === 'strong';
    let best = null, bestV = -1e9;
    moves.forEach((m) => {
      const kind = C.classify(m, s, R);
      const after = hand.filter((id) => !m.cards.includes(id));
      const fx = L.computeFx(s, m, kind, seat, R);
      const ctx = Object.assign({}, ctx0, { st: Object.assign({}, ctx0.st) });
      if (fx.rev && !R.revDelay) ctx.st.revolution = !s.revolution;
      if (fx.religion) ctx.st.religion = !s.religion;
      if (fx.abs) ctx.st.absRank = fx.abs;
      let v;
      if (fx.win || fx.cwin) v = 1000;
      else if (!after.length && !L.hidden(s.players[seat])) v = C.forbiddenReason(m, { revolution: ctx.st.revolution }, R) ? -900 : 1000;
      else {
        let rem = after;
        const k = (fx.give || 0) + (fx.discard || 0) + (fx.attach || 0) + (fx.nineReturn || 0);
        if (k) rem = dropBest(after, Math.min(after.length, k), ctx).rest;
        v = H(rem, ctx);
        if (!rem.length) v += 300;
        if (fx.cut) v += 7;
        if (fx.skip) v += 1;
        if (fx.bomber) v += 2 * fx.bomber;
        ['satan', 'salvage', 'qLove', 'reKing', 'blackDraw', 'thief', 'nero'].forEach((x) => { if (fx[x]) v += 2; });
        ['bloody', 'death', 'damian', 'sentence', 'tyrant', 'zombie'].forEach((x) => { if (fx[x]) v += 3; });
        if (fx.galaxy) v += 1;
        // ジョーカーは温存：まだ手札の組が多いうちに使うと減点（相手が上がりそうなら別）
        const jk = m.cards.filter((id) => C.card(id).joker).length;
        if (jk && !ctx0.ownerLow && ctx0.oppMin > 2) {
          const pl = plan(rem, R).length;
          if (pl >= 3) v -= jk * (7 + Math.min(8, pl));
          else if (pl === 2) v -= jk * 3;
        }
        if (fx.extraTurn) v += 3;
        if (fx.custom) v += fx.custom.length;
        const ctrl = isControl(m, ctx);
        if (!s.field) {
          if (strong && !ctrl && m.type === 'group' && ctx0.oppMin === m.n) v -= 12;
        } else {
          if (ctrl) {
            v += 4;
            const p2 = plan(rem, R);
            const k2 = p2.filter((x) => isControl(x, ctx)).length;
            if (p2.length - k2 >= 2 && !ctx0.ownerLow) v -= 12;
          }
          if (strong && ctx0.ownerLow) v += 15;
        }
      }
      v += Math.random() * 0.5;
      if (v > bestV) { bestV = v; best = m; }
    });
    if (canPass) {
      let pv = H(hand, ctx0) - (s.field ? (R.lockPass ? 4 : 2) : 8);
      if (strong && ctx0.ownerLow) pv -= 15;
      if (passLoses(s, seat)) pv = -5000;
      if (s.yoyuuSeat === seat) pv = 1e9;
      if (pv >= bestV) return PASS;
    }
    return toAct(best);
  }

  function resolvePending(s, seat, diff) {
    const st = s.pending;
    const R = L.rulesFor(s, seat);
    if (st.kind === 'rules') return s.rules;
    if (st.kind === 'rule1') {
      if (Math.random() < 0.25) return null;
      const ds = UD.RULE_DEFS.filter((d) => UD.isEditableOne(d) && d.type === 'bool' && !['finJoker', 'finTwo', 'finEight', 'finSpade3', 'lockPass', 'exchange'].includes(d.id));
      const d = ds[Math.floor(Math.random() * ds.length)];
      const cur = s.rules.ruleScope === 'individual' && UD.isIndivRule(d) ? !!(s.rules.indiv[d.id] && Object.values(s.rules.indiv[d.id]).some(Boolean)) : !!s.rules[d.id];
      return { id: d.id, value: !cur };
    }
    const hand = s.players[seat].hand;
    const ctx = makeCtx(s, seat, diff === 'weak' ? 'normal' : diff);
    const fewest = (opts) => opts.filter((o) => typeof o.v === 'number').sort((a, b) => L.left(s.players[a.v]) - L.left(s.players[b.v]))[0];
    switch (st.kind) {
      case 'cards': {
        if (st.purpose === 'tradeOffer') {
          // 同じ数字・別マークとの交換なので、しばり対策に少しだけ使う
          return Math.random() < 0.5 && hand.length ? [hand[Math.floor(Math.random() * hand.length)]] : [];
        }
        if (st.purpose === 'tradeAnswer') return st.allow && st.allow.length && Math.random() < 0.6 ? [st.allow[0]] : [];
        let h2 = hand;
        if (st.purpose === 'simulRet' || st.purpose === 'simulTrib') {
          const taken = Object.entries((s.tmp && s.tmp.sim) || {}).filter(([k]) => k[0] === (st.purpose === 'simulRet' ? 'r' : 't')).flatMap(([, ids]) => ids);
          h2 = hand.filter((id) => !taken.includes(id));
        }
        if (st.purpose === 'tribute' || st.purpose === 'simulTrib') {
          const srt = h2.slice().sort((a, b) => valOf(b, { rules: R }) - valOf(a, { rules: R }));
          // 脱税ありなら、弱いCPUはたまに最強を出し惜しみする
          if (!st.strict && R.datsuzei && diff === 'weak' && srt.length > st.max && Math.random() < 0.4) return srt.slice(1, st.max + 1);
          return srt.slice(0, st.max);
        }
        const k = st.max;
        return dropBest(h2, k, ctx).out.slice(0, k);
      }
      case 'choice': {
        const o = st.options;
        if (st.purpose === 'counter') return Math.random() < 0.9 ? o[0].v : 'no';
        if (st.purpose === 'guillotineSet' || st.purpose === 'countdownSet') return o[Math.floor(Math.random() * o.length)].v;
        if (st.purpose === 'privilege') {
          const f = fewest(o);
          return f && L.left(s.players[f.v]) < L.left(s.players[seat]) ? f.v : 'no';
        }
        if (st.purpose === 'thief') return o[Math.floor(Math.random() * o.length)].v;
        if (st.purpose === 'customTarget') {
          const c = (R.custom || []).find((x) => x.id === st.rid);
          const good = c && (c.effect === 'win' || (c.effect === 'points' && c.n > 0) || c.effect === 'discardChoose');
          if (good && o.some((x) => x.v === seat)) return seat;
          const opp = o.filter((x) => x.v !== seat);
          if (c && c.effect === 'swap') { const f = opp.sort((a, b) => L.left(s.players[a.v]) - L.left(s.players[b.v]))[0]; return f ? f.v : o[0].v; }
          const f = opp.sort((a, b) => L.left(s.players[a.v]) - L.left(s.players[b.v]))[0];
          return f ? f.v : o[0].v;
        }
        const f = fewest(o);
        return f ? f.v : o[0].v;
      }
      case 'pick': {
        if (st.hidden) {
          const idx = [];
          if (st.purpose === 'blindPick') for (let i = 0; i < st.max; i++) idx.push(st.count - 1 - i);
          else idx.push(Math.floor(Math.random() * st.count));
          return idx;
        }
        const sorted = st.cards.slice().sort((a, b) => valOf(b, s) - valOf(a, s));
        if (st.why === 'zombie') sorted.reverse();
        return sorted.slice(0, st.max);
      }
      case 'ranks': {
        const mine = {};
        hand.forEach((id) => { const c = C.card(id); if (!c.joker) mine[c.r] = (mine[c.r] || 0) + 1; });
        const sc = [];
        for (let r = 3; r <= 15; r++) sc.push([r, (ctx.unseen[r] || 0) * (0.6 + sv(r, ctx) / 15) - 3 * (mine[r] || 0) + Math.random() * 0.3]);
        sc.sort((a, b) => b[1] - a[1]);
        return sc.slice(0, st.max).map((x) => x[0]);
      }
      case 'order': return st.options.slice().sort(() => Math.random() - 0.5);
    }
    return null;
  }

  UD.AI = {
    plan, H, legalMoves: (s, seat) => L.legalMoves(s, seat),
    decide(s, seat, diff) {
      diff = diff || 'strong';
      if (s.phase === 'rogue') {
        const offer = s.rogue && s.rogue.offers[seat];
        if (!offer) return null;
        // 強い（自分に有利な）ルールを優先して獲得する
        const PREF = ['eightCut', 'spade3', 'sandstorm', 'ambulance', 'rokurokubi', 'emperor', 'luckySeven', 'taepodong', 'daikakumei', 'dokan', 'tenDiscard', 'sevenAttach',
          'sevenPass', 'qLove', 'satan', 'salvage', 'thief', 'blackMarket', 'death', 'bloodyMary', 'damian', 'fourCut', 'qCut', 'redSeven', 'blackSeven', 'assassin', 'jokerReturn',
          'relief', 'catapult', 'downNumber', 'shitagiri', 'reKing', 'aTax', 'nextAce', 'fiveSkip', 'tenSkip', 'elevenBack', 'queenBomber'];
        const BAD = L.ROGUE_BAD || [];
        if (diff === 'weak') return { t: 'rogue', v: offer[Math.floor(Math.random() * offer.length)], all: Math.random() < 0.3 };
        const score = (id) => (BAD.includes(id) ? 200 : PREF.indexOf(id) < 0 ? 99 : PREF.indexOf(id));
        const best = offer.slice().sort((a, b) => score(a) - score(b));
        // 選べるとき：自分に有利なものは自分だけに。不利なもの（上がり禁止など）しかなければ全員に押し付ける
        return { t: 'rogue', v: best[0], all: BAD.includes(best[0]) };
      }
      if (s.pending) return s.pending.seat === seat ? { t: 'resolve', v: resolvePending(s, seat, diff) } : null;
      if (s.phase !== 'play' || s.turn !== seat) return null;
      return choosePlay(s, seat, diff);
    },
    hint(s, seat) { return choosePlay(s, seat, 'strong'); },
    auto(s, seat) {
      if (s.pending) return UD.AI.decide(s, seat, 'normal');
      if (L.canPass(s, seat) && !passLoses(s, seat) && s.field) return { t: 'pass' };
      return UD.AI.decide(s, seat, 'normal');
    },
  };
})();
