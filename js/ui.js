/* 究極大富豪 - 画面・演出・進行制御 */
(function () {
  const UD = window.UD, C = UD.Cards, SFX = UD.SFX, Net = UD.Net;
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const CPU_NAMES = ['ミナト', 'ハルカ', 'ソウタ', 'ユイ', 'レン', 'アオイ', 'カイト', 'ヒナ', 'リク', 'サクラ', 'タクミ', 'ノゾミ', 'ゲンジ', 'シズク', 'ダイチ', 'ツバキ', 'ケンシン', 'マドカ'];
  const DIFF_LABEL = { strong: 'つよい', normal: 'ふつう', weak: 'よわい' };

  const App = {
    mode: null, uid: 'local', name: '', isHost: false, rules: null, lobby: { members: {}, cpus: {}, host: null, status: 'lobby' },
    localCpus: [], host: null, state: null, mySeat: -1, sel: [], queue: [], pumping: false, lastEv: 0,
    sortMode: 'str', prevHand: new Set(), log: [], seatEls: [], ruleDraft: null, ruleEditable: false, ruleTab: 0, bomberSel: [], wasMyTurn: false,
  };
  window.UDApp = App;
  App._render = () => render(); // テスト用

  // ===== 共通 =====
  function toast(msg) {
    const d = document.createElement('div');
    d.textContent = msg;
    $('toast').appendChild(d);
    setTimeout(() => d.remove(), 2700);
  }
  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    document.body.classList.toggle('inGame', id === 'scrGame');
  }
  function hue(str) { let h = 0; for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }
  function avatarHtml(name, cpu) {
    const h = hue(name);
    return `<div class="avatar" style="background:radial-gradient(circle at 35% 30%, hsl(${h},70%,62%), hsl(${h},60%,30%))">${esc((name || '?').slice(0, 1))}${cpu ? '<span class="bot">🤖</span>' : ''}</div>`;
  }
  function pickCpuName(used) {
    const pool = CPU_NAMES.filter((n) => !used.includes(n));
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : 'CPU' + Math.floor(Math.random() * 100);
  }
  // ===== トランプのスキン（各自の端末に保存） =====
  App.skin = (() => { try { return localStorage.getItem('ud_skin') || 'simple'; } catch (e) { return 'simple'; } })();
  // 数札のマークの位置（x: 0=左 1=中央 2=右、y: 0〜1）
  const PIPS = {
    1: [[1, .5]], 2: [[1, .12], [1, .88]], 3: [[1, .12], [1, .5], [1, .88]],
    4: [[0, .12], [2, .12], [0, .88], [2, .88]], 5: [[0, .12], [2, .12], [1, .5], [0, .88], [2, .88]],
    6: [[0, .12], [2, .12], [0, .5], [2, .5], [0, .88], [2, .88]],
    7: [[0, .12], [2, .12], [1, .31], [0, .5], [2, .5], [0, .88], [2, .88]],
    8: [[0, .12], [2, .12], [1, .31], [0, .5], [2, .5], [1, .69], [0, .88], [2, .88]],
    9: [[0, .12], [2, .12], [0, .37], [2, .37], [1, .5], [0, .63], [2, .63], [0, .88], [2, .88]],
    10: [[0, .12], [2, .12], [1, .25], [0, .37], [2, .37], [0, .63], [2, .63], [1, .75], [0, .88], [2, .88]],
  };
  // 絵札：オリジナルの図案（上下対称）
  function courtSVG(r, su, red) {
    const ink = red ? '#c8102e' : '#1b1b1b';
    const band = { 11: ['#1f4aa8', '#e8b923'], 12: ['#c8102e', '#1f4aa8'], 13: ['#e8b923', '#c8102e'] }[r];
    const hat = r === 13
      ? '<path d="M18 17 L20 7 L25 13 L30 5 L35 13 L40 7 L42 17 Z" fill="#e8b923" stroke="#1b1b1b" stroke-width=".8"/><circle cx="30" cy="5" r="1.6" fill="#c8102e"/>'
      : r === 12
        ? '<path d="M20 17 Q30 3 40 17 Z" fill="#e8b923" stroke="#1b1b1b" stroke-width=".8"/><circle cx="25" cy="12" r="1.2" fill="#1f4aa8"/><circle cx="30" cy="9" r="1.4" fill="#c8102e"/><circle cx="35" cy="12" r="1.2" fill="#1f4aa8"/>'
        : '<path d="M19 17 Q22 6 33 8 Q42 9 41 17 Z" fill="#c8102e" stroke="#1b1b1b" stroke-width=".8"/><path d="M33 8 Q44 4 46 12" fill="none" stroke="#1b1b1b" stroke-width="1"/>';
    const half = `<g>${hat}<ellipse cx="30" cy="22" rx="8" ry="7" fill="#f6dcc0" stroke="#1b1b1b" stroke-width=".8"/>`
      + `<path d="M26.5 21 h2 M31.5 21 h2" stroke="#1b1b1b" stroke-width=".9"/><path d="M28 25 q2 1.4 4 0" fill="none" stroke="#1b1b1b" stroke-width=".7"/>`
      + (r === 13 ? '<path d="M24 25 Q30 33 36 25 L36 28 Q30 35 24 28 Z" fill="#8a5a2b"/>' : '')
      + `<path d="M12 42 L18 29 Q30 25 42 29 L48 42 Z" fill="${band[0]}" stroke="#1b1b1b" stroke-width=".8"/>`
      + `<path d="M22 42 L26 30 L30 33 L34 30 L38 42 Z" fill="${band[1]}" stroke="#1b1b1b" stroke-width=".6"/>`
      + `<path d="M16 37 h28" stroke="#fff" stroke-width="1.2" stroke-dasharray="2 2"/>`
      + `<text x="44" y="38" font-size="9" text-anchor="middle" fill="${ink}">${C.SUIT_CH[su]}</text></g>`;
    return `<svg class="court" viewBox="0 0 60 84" preserveAspectRatio="none"><rect x="1" y="1" width="58" height="82" rx="2" fill="#fffdf6" stroke="${ink}" stroke-width="1.2"/>`
      + `${half}<g transform="rotate(180 30 42)">${half}</g><path d="M2 42 H58" stroke="${ink}" stroke-width=".6"/></svg>`;
  }
  function classicFace(el, c) {
    el.classList.add('classic');
    if (c.joker) {
      el.innerHTML = '<div class="ci jk">J<br>O<br>K<br>E<br>R</div><div class="ccl"><svg class="jester" viewBox="0 0 60 70"><path d="M30 34 L10 10 Q6 26 18 36 Z M30 34 L50 10 Q54 26 42 36 Z M30 34 L30 4 Q20 20 24 34 Z" fill="#c8102e" stroke="#1b1b1b" stroke-width="1"/>'
        + '<circle cx="10" cy="10" r="3" fill="#e8b923"/><circle cx="50" cy="10" r="3" fill="#e8b923"/><circle cx="30" cy="4" r="3" fill="#e8b923"/><ellipse cx="30" cy="46" rx="11" ry="12" fill="#f6dcc0" stroke="#1b1b1b"/>'
        + '<path d="M24 44 h3 M33 44 h3" stroke="#1b1b1b" stroke-width="1.2"/><path d="M24 50 q6 6 12 0" fill="none" stroke="#c8102e" stroke-width="1.4"/><path d="M14 62 L30 56 L46 62 L30 70 Z" fill="#1f4aa8" stroke="#1b1b1b"/></svg></div><div class="ci jk ci2">J<br>O<br>K<br>E<br>R</div>';
      return;
    }
    const L = C.label(c.r), S = C.SUIT_CH[c.s];
    const idx = `<div class="ci">${L}<span>${S}</span></div><div class="ci ci2">${L}<span>${S}</span></div>`;
    let mid;
    if (c.r >= 11 && c.r <= 13) mid = `<div class="ccl courtBox">${courtSVG(c.r, c.s, C.isRed(c.s))}</div>`;
    else {
      const n = c.r === 14 ? 1 : c.r === 15 ? 2 : c.r;
      const X = [22, 50, 78];
      mid = `<div class="ccl pips${n === 1 ? ' ace' : ''}">` + PIPS[n].map(([x, y]) => `<i style="left:${X[x]}%;top:${8 + y * 84}%"${y > .5 ? ' class="dn"' : ''}>${S}</i>`).join('') + '</div>';
    }
    el.innerHTML = idx + mid;
  }
  function cardEl(id) {
    const el = document.createElement('div');
    if (!id) { el.className = 'card back' + (App.skin === 'classic' ? ' classic' : ''); return el; }
    const c = C.card(id);
    if (App.skin === 'classic') {
      el.className = 'card' + (C.isRed(c.s) ? ' red' : '') + (c.joker ? ' joker' : '');
      el.dataset.id = id;
      classicFace(el, c);
      return el;
    }
    el.className = 'card' + (c.joker ? ' joker shine' : '') + (C.isRed(c.s) ? ' red' : '');
    el.dataset.id = id;
    if (c.joker) el.innerHTML = '<div class="cr">JO<br>KER</div><div class="cc"><div><b>★</b>JOKER</div></div>';
    else {
      const L = C.label(c.r), S = C.SUIT_CH[c.s], face = c.r >= 11 && c.r <= 13;
      el.innerHTML = `<div class="cr">${L}<small>${S}</small></div><div class="cc${face ? ' face' : ''}">${face ? L + S : S}</div><div class="cr cr2">${L}<small>${S}</small></div>`;
      if (c.r === 15 || c.r === 14) el.classList.add('shine');
    }
    return el;
  }
  const sgn = (v) => (v > 0 ? '+' : '') + v;
  function now() { return App.mode === 'online' ? Net.now() : Date.now(); }
  function loadRules() {
    try { return UD.normalizeRules(JSON.parse(localStorage.getItem('ud_rules') || 'null')); } catch (e) { return UD.defaultRules(); }
  }

  // ===== 背景 =====
  (function bg() {
    const box = $('bgCards');
    const deck = C.makeDeck(2);
    for (let i = 0; i < 14; i++) {
      const el = cardEl(Math.random() < 0.3 ? null : deck[Math.floor(Math.random() * deck.length)]);
      el.classList.add('bgCard');
      el.style.setProperty('--cw', '70px');
      el.style.left = Math.random() * 95 + '%';
      el.style.animationDuration = 14 + Math.random() * 16 + 's';
      el.style.animationDelay = -Math.random() * 30 + 's';
      box.appendChild(el);
    }
  })();

  // ===== タイトル =====
  $('inName').value = localStorage.getItem('ud_name') || '';
  function getName() {
    const n = $('inName').value.trim() || 'プレイヤー';
    localStorage.setItem('ud_name', n);
    App.name = n;
    return n;
  }
  $('btnSolo').onclick = () => {
    SFX.unlock();
    getName();
    App.mode = 'solo'; App.isHost = true; App.uid = 'local';
    App.rules = loadRules();
    if (!App.localCpus.length) {
      const used = [];
      for (let i = 0; i < 3; i++) { const n = pickCpuName(used); used.push(n); App.localCpus.push({ name: n, diff: 'strong' }); }
    }
    show('scrLobby');
    renderLobby();
  };
  async function netStart(fn) {
    SFX.unlock();
    getName();
    $('netStatus').textContent = '接続中…';
    try {
      await Net.init();
      App.uid = Net.uid;
      await fn();
      $('netStatus').textContent = '';
    } catch (e) {
      console.error(e);
      $('netStatus').textContent = e.message || String(e);
    }
  }
  $('btnCreate').onclick = () => netStart(async () => {
    App.rules = loadRules();
    const code = await Net.createRoom(App.name, App.rules);
    App.mode = 'online'; App.isHost = true;
    subscribeRoom(code);
  });
  $('btnJoin').onclick = () => netStart(async () => {
    const code = $('inCode').value.trim();
    if (!/^\d{5}$/.test(code)) throw new Error('5桁のルーム番号を入力してください');
    const v = await Net.joinRoom(code, App.name);
    App.mode = 'online'; App.isHost = v.host === Net.uid;
    subscribeRoom(code);
  });
  $('inCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoin').click(); });

  // ===== オンライン購読 =====
  function subscribeRoom(code) {
    App.code = code;
    App.lobby = { members: {}, cpus: {}, host: null, status: 'lobby' };
    show('scrLobby');
    Net.on('host', (s) => { App.lobby.host = s.val(); App.isHost = App.lobby.host === Net.uid; renderLobby(); });
    Net.on('members', (s) => {
      App.lobby.members = s.val() || {};
      renderLobby();
      if (App.host) {
        App.host.eng.s.players.forEach((p) => {
          if (p.cpu || !p.uid || p.uid === App.uid) return;
          const m = App.lobby.members[p.uid];
          App.host.setOffline(p.uid, !(m && m.online));
        });
      }
    });
    Net.on('cpus', (s) => { App.lobby.cpus = s.val() || {}; renderLobby(); });
    Net.on('rulesJson', (s) => { if (s.val()) App.rules = UD.normalizeRules(JSON.parse(s.val())); renderLobby(); });
    Net.on('status', (s) => {
      const st = s.val();
      const prev = App.lobby.status;
      App.lobby.status = st;
      if (st === 'closed' || st === null) {
        if (!App.isHost || st === 'closed') { toast('ルームが閉じられました'); backToTitle(); }
        return;
      }
      if (st === 'lobby' && prev === 'playing') { enterLobbyFromGame(); }
      if (st === 'playing') enterGame();
    });
    Net.on('stateJson', (s) => { const v = s.val(); if (v) onState(JSON.parse(v)); });
    if (App.isHost) {
      Net.on('actions', (snap) => {
        const v = snap.val();
        snap.ref.remove();
        if (!App.host || !v) return;
        const seat = App.host.eng.s.players.findIndex((p) => p.uid === v.uid);
        if (seat >= 0) { try { App.host.handle(seat, JSON.parse(v.j)); } catch (e) { console.warn(e); } }
      }, 'child_added');
    }
  }

  // ===== ロビー =====
  function lobbyEntries() {
    if (App.mode === 'solo') {
      App.localCpus.forEach((c) => { if (!c.id) c.id = 'L' + Math.random().toString(36).slice(2, 8); });
      return [{ name: App.name, human: true, me: true, host: true, pkey: 'local' }].concat(App.localCpus.map((c, i) => ({ name: c.name, cpu: true, diff: c.diff, key: i, pkey: 'cpu:' + c.id })));
    }
    const mem = Object.entries(App.lobby.members).filter(([, m]) => m.online)
      .sort((a, b) => (a[1].joinedAt || 0) - (b[1].joinedAt || 0))
      .map(([uid, m]) => ({ name: m.name, human: true, uid, me: uid === App.uid, host: uid === App.lobby.host, pkey: uid }));
    const cpus = Object.entries(App.lobby.cpus).sort((a, b) => (a[1].t || 0) - (b[1].t || 0)).map(([k, c]) => ({ name: c.name, cpu: true, diff: c.diff, key: k, pkey: 'cpu:' + k }));
    return mem.concat(cpus);
  }
  function renderLobby() {
    if (!$('scrLobby').classList.contains('active')) return;
    const ents = lobbyEntries();
    const host = App.isHost;
    $('lobbyTitle').textContent = App.mode === 'solo' ? 'CPU対戦' : 'オンラインロビー';
    $('roomCodeBox').classList.toggle('hidden', App.mode !== 'online');
    $('roomCode').textContent = App.code || '';
    const list = $('seatList');
    list.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const e = ents[i];
      const d = document.createElement('div');
      if (!e) { d.className = 'seatItem empty'; d.textContent = '空き席'; list.appendChild(d); continue; }
      d.className = 'seatItem';
      let sub = e.cpu ? 'CPU' : e.host ? 'ホスト' : 'プレイヤー';
      if (e.me) sub += '（あなた）';
      let ctl = '';
      if (e.cpu && host) {
        ctl = `<select data-k="${e.key}">${Object.entries(DIFF_LABEL).map(([k, v]) => `<option value="${k}"${k === e.diff ? ' selected' : ''}>${v}</option>`).join('')}</select><button class="x" data-rm="${e.key}">✕</button>`;
      } else if (e.cpu) sub += '・' + DIFF_LABEL[e.diff];
      d.innerHTML = `${avatarHtml(e.name, e.cpu)}<div class="sInfo"><div class="nm" title="${esc(e.name)}">${esc(e.name)}</div><div class="sub">${sub}</div>${ctl ? `<div class="sCtl">${ctl}</div>` : ''}</div>`;
      list.appendChild(d);
    }
    list.querySelectorAll('select[data-k]').forEach((s) => (s.onchange = () => setCpuDiff(s.dataset.k, s.value)));
    list.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => removeCpu(b.dataset.rm)));
    $('lobbyHostCtl').classList.toggle('hidden', !host);
    $('playerCount').textContent = `${ents.length} / 6`;
    $('btnCodeUse').classList.toggle('hidden', !host);
    $('btnAddCpu').disabled = ents.length >= 6;
    $('btnStart').classList.toggle('hidden', !host);
    $('btnStart').disabled = ents.length < 2;
    $('btnRules').textContent = host ? 'ルール設定' : 'ルールを見る';
    $('lobbyHint').textContent = host ? (ents.length < 2 ? '2人以上で開始できます（CPUを追加してください）' : `${ents.length}人で開始します`) : 'ホストの開始を待っています…';
    $('ruleSummary').innerHTML = ruleSummaryHtml(App.rules || UD.defaultRules());
  }
  function ruleSummaryHtml(r, players) {
    players = players || lobbyPlayers();
    const indiv = r.ruleScope === 'individual';
    const tags = UD.RULE_DEFS.filter((d) => d.cat !== '進行').map((d) => {
      if (indiv && UD.isIndivRule(d)) {
        const who = players.filter((p) => r.indiv && r.indiv[d.id] && r.indiv[d.id][p.key]).map((p) => p.name);
        return who.length ? `<span class="tag">${esc(d.name)}（${esc(who.join('・'))}）</span>` : '';
      }
      if (!(UD.isRuleOn(d, r[d.id]) || d.id === 'jokers')) return '';
      return `<span class="tag">${esc(d.name)}${d.type === 'select' ? '：' + esc(UD.ruleValueLabel(d, r[d.id])) : ''}</span>`;
    }).filter(Boolean).concat((r.custom || []).filter((c) => c.enabled).map((c) => `<span class="tag" style="border-color:#c58bff">★${esc(c.name || '自作ルール')}</span>`));
    const prog = UD.RULE_DEFS.filter((d) => d.cat === '進行').map((d) => `${d.name}：${UD.ruleValueLabel(d, r[d.id])}`).join('　');
    return `<div style="color:var(--gold);font-weight:900;margin-bottom:4px">採用ルール ${tags.length}個</div>${tags.join('')}<div style="margin-top:6px;font-size:12px;color:#a99cc0">${esc(prog)}</div>`;
  }
  $('btnAddCpu').onclick = () => {
    const used = lobbyEntries().map((e) => e.name);
    const c = { name: pickCpuName(used), diff: $('selCpuDiff').value };
    if (App.mode === 'solo') { App.localCpus.push(c); renderLobby(); }
    else Net.room.child('cpus').push(Object.assign(c, { t: Date.now() }));
  };
  function setCpuDiff(k, v) {
    if (App.mode === 'solo') { App.localCpus[k].diff = v; renderLobby(); }
    else Net.set(`cpus/${k}/diff`, v);
  }
  function removeCpu(k) {
    if (App.mode === 'solo') { App.localCpus.splice(+k, 1); renderLobby(); }
    else Net.set(`cpus/${k}`, null);
  }
  $('btnCopyCode').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(App.code || ''); toast('ルーム番号をコピーしました'); };
  $('btnLeave').onclick = async () => {
    if (App.mode === 'online') await Net.leave(App.isHost);
    backToTitle();
  };
  function backToTitle() {
    if (App.host) { App.host.stop(); App.host = null; }
    if (App.mode === 'online') Net.detach();
    App.mode = null; App.state = null; App.queue = [];
    $('resultPanel').classList.add('hidden');
    show('scrTitle');
  }
  $('btnRules').onclick = () => openRules(App.rules || UD.normalizeRules(), App.isHost ? 'lobby' : 'view', lobbyPlayers());
  function lobbyPlayers() { return lobbyEntries().map((e) => ({ key: e.pkey, name: e.name })); }
  const statePlayers = (s) => s.players.map((p) => ({ key: p.key, name: p.name }));

  // ===== ルール設定 =====
  // mode: lobby（ロビーで編集）/ view（閲覧）/ master（ラウンド間に自由変更）/ one（ラウンド間に1箇所だけ）
  function openRules(rules, mode, players) {
    App.ruleBase = UD.normalizeRules(rules);
    App.ruleDraft = UD.normalizeRules(rules);
    App.ruleMode = mode;
    App.ruleEditable = mode !== 'view';
    App.rulePlayers = players || [];
    App.ruleOne = null;
    App.cEdit = null;
    $('ruleModal').classList.remove('hidden');
    $('presets').classList.toggle('hidden', !(mode === 'lobby' || mode === 'master'));
    $('presets').innerHTML = UD.PRESETS.map((p) => `<button data-p="${p.id}">${esc(p.name)}<small>${esc(p.desc)}</small></button>`).join('');
    $('presets').querySelectorAll('button').forEach((b) => (b.onclick = () => { App.ruleDraft = UD.applyPreset(b.dataset.p, App.ruleDraft); renderRuleList(); toast(`プリセット「${b.textContent.split('\n')[0]}」を適用`); }));
    $('ruleTabs').innerHTML = UD.RULE_CATS.map((c, i) => `<button data-i="${i}">${c}</button>`).join('');
    $('ruleTabs').querySelectorAll('button').forEach((b) => (b.onclick = () => { App.ruleTab = +b.dataset.i; renderRuleList(); }));
    $('modalTitleText').textContent = { lobby: 'ローカルルール設定', view: '採用中のルール', master: 'ルール変更（マスター）', one: 'ルール変更（1箇所だけ）' }[mode];
    $('btnRuleSkip').classList.toggle('hidden', mode !== 'one');
    $('btnMCodeUse').classList.toggle('hidden', !(mode === 'lobby' || mode === 'master'));
    $('btnMCodeCopy').classList.toggle('hidden', mode === 'one');
    renderRuleList();
  }
  const allOn = (r, id, players) => players.length > 0 && players.every((p) => r.indiv && r.indiv[id] && r.indiv[id][p.key]);
  function renderRuleList() {
    const r = App.ruleDraft, mode = App.ruleMode, ed = App.ruleEditable;
    const indiv = r.ruleScope === 'individual';
    $('ruleTabs').querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === App.ruleTab));
    const cat = UD.RULE_CATS[App.ruleTab];
    if (cat === '自作ルール') { renderCustomTab(); return; }
    $('ruleList').innerHTML = (mode === 'one' ? '<div class="rd" style="padding:6px 4px;color:var(--gold)">変更したいルールを1つだけ切り替えてください（進行タブは変更できません）</div>' : '') +
      UD.RULE_DEFS.filter((d) => d.cat === cat).map((d) => {
        const lock = !ed || (mode === 'one' && !UD.isEditableOne(d)) || (mode === 'master' && d.id === 'ruleScope' && false);
        const changed = App.ruleOne && App.ruleOne.id === d.id;
        let ctl;
        if (indiv && UD.isIndivRule(d) && mode !== 'one') {
          ctl = '<div class="indivChips">' + App.rulePlayers.map((p) => `<span class="ichip${r.indiv[d.id] && r.indiv[d.id][p.key] ? ' on' : ''}${lock ? ' lock' : ''}" data-ind="${d.id}" data-key="${esc(p.key)}">${esc(p.name)}</span>`).join('') + '</div>';
        } else if (d.type === 'bool') {
          const on = indiv && UD.isIndivRule(d) ? allOn(r, d.id, App.rulePlayers) : r[d.id];
          ctl = `<label class="toggle"><input type="checkbox" data-id="${d.id}"${on ? ' checked' : ''}${lock ? ' disabled' : ''}><span></span></label>`;
        } else ctl = `<select data-id="${d.id}"${lock ? ' disabled' : ''}>${d.options.map((o) => `<option value="${o[0]}"${o[0] == r[d.id] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select>`;
        const sub = indiv && UD.isIndivRule(d) && mode !== 'one' ? '<div class="rd" style="color:#7ee3ff">個別：ONにする人を選択</div>' : '';
        return `<div class="ruleRow${changed ? ' changed' : ''}${indiv && UD.isIndivRule(d) && mode !== 'one' ? ' indivRow' : ''}"><div class="rt"><div class="rn">${esc(d.name)}</div><div class="rd">${esc(d.desc)}</div>${sub}</div>${ctl}</div>`;
      }).join('');
    $('ruleList').querySelectorAll('[data-id]').forEach((el) => (el.onchange = () => {
      const d = UD.RULE_DEFS.find((x) => x.id === el.dataset.id);
      const val = d.type === 'bool' ? el.checked : d.options.find((o) => String(o[0]) === el.value)[0];
      if (mode === 'one') {
        App.ruleDraft = UD.normalizeRules(App.ruleBase);
        const base = indiv && UD.isIndivRule(d) ? allOn(App.ruleBase, d.id, App.rulePlayers) : App.ruleBase[d.id];
        App.ruleOne = val === base ? null : { id: d.id, value: val };
        if (App.ruleOne) applyOne(App.ruleDraft, App.ruleOne);
        renderRuleList();
        return;
      }
      if (indiv && UD.isIndivRule(d)) { App.ruleDraft.indiv[d.id] = {}; if (val) App.rulePlayers.forEach((p) => (App.ruleDraft.indiv[d.id][p.key] = true)); }
      else App.ruleDraft[d.id] = val;
      // 併用できないルールは、もう片方をOFFにする
      const ex = val === true && UD.EXCLUSIVE.find((x) => x.includes(d.id));
      if (ex) {
        const other = ex.find((x) => x !== d.id);
        if (App.ruleDraft[other]) {
          App.ruleDraft[other] = false;
          toast(`「${defOf(other).name}」とは併用できないため、OFFにしました`);
          renderRuleList();
          return;
        }
      }
      if (d.id === 'ruleScope' && val === 'individual') {
        UD.INDIV_IDS.forEach((id) => {
          if (App.ruleDraft.indiv[id] && Object.keys(App.ruleDraft.indiv[id]).length) return;
          App.ruleDraft.indiv[id] = {};
          if (App.ruleDraft[id]) App.rulePlayers.forEach((p) => (App.ruleDraft.indiv[id][p.key] = true));
        });
      }
      if (d.id === 'ruleScope') renderRuleList(); else renderRuleCount();
    }));
    $('ruleList').querySelectorAll('[data-ind]').forEach((el) => (el.onclick = () => {
      if (el.classList.contains('lock')) return;
      const id = el.dataset.ind, key = el.dataset.key;
      const m = (App.ruleDraft.indiv[id] = App.ruleDraft.indiv[id] || {});
      if (m[key]) delete m[key]; else m[key] = true;
      el.classList.toggle('on', !!m[key]);
      renderRuleCount();
    }));
    renderRuleCount();
  }
  // ===== 自作ルール（ベータ） =====
  function renderCustomTab() {
    const r = App.ruleDraft, mode = App.ruleMode, ed = mode === 'lobby' || mode === 'master';
    if (App.cEdit) { renderCustomEditor(); return; }
    let h = '<div class="cIntro"><b>自作ルール（ベータ版）</b>：発動するカード・タイミング・対象者・効果を組み合わせて、オリジナルのルールを作れます。</div>';
    if (ed) h += '<div class="optBtns" style="justify-content:flex-start"><button class="btn gold" id="cNew">＋ 自作ルールを作る</button><button class="btn" id="cSample">サンプルを追加</button><button class="btn" id="cCodeUse">自作ルールコードを読み込む</button><button class="btn" id="cCodeCopy">自作ルールコードをコピー</button></div>';
    else if (r.custom.length) h += '<div class="optBtns" style="justify-content:flex-start"><button class="btn" id="cCodeCopy">自作ルールコードをコピー</button></div>';
    if (mode === 'one') h += '<div class="rd" style="padding:6px 4px;color:var(--gold)">自作ルールのON/OFFを1つだけ切り替えられます</div>';
    if (!r.custom.length) h += '<div class="rd" style="padding:12px 4px">まだ自作ルールはありません</div>';
    r.custom.forEach((c) => {
      const changed = App.ruleOne && App.ruleOne.id === 'custom:' + c.id;
      h += `<div class="ruleRow${changed ? ' changed' : ''}"><div class="rt"><div class="rn">★ ${esc(c.name || '（名前なし）')}</div><div class="rd">${esc(UD.customText(c))}</div>` +
        (ed ? `<div class="cBtns"><button class="btn tiny" data-cedit="${c.id}">編集</button><button class="btn tiny danger" data-cdel="${c.id}">削除</button></div>` : '') +
        `</div><label class="toggle"><input type="checkbox" data-cen="${c.id}"${c.enabled ? ' checked' : ''}${mode === 'view' ? ' disabled' : ''}><span></span></label></div>`;
    });
    $('ruleList').innerHTML = h;
    if ($('cNew')) $('cNew').onclick = () => { App.cEdit = UD.newCustom(); renderRuleList(); };
    if ($('cCodeCopy')) $('cCodeCopy').onclick = () => (r.custom.length ? showRuleCode(r, true) : toast('自作ルールがありません'));
    if ($('cCodeUse')) $('cCodeUse').onclick = () => askRuleCode(true, async (v) => {
      const add = await readCustomCode(v);
      App.ruleDraft.custom = UD.normalizeCustom(App.ruleDraft.custom.concat(add));
      renderRuleList();
      toast(`自作ルールを${add.length}個読み込みました（決定で確定）`);
    });
    if ($('cSample')) $('cSample').onclick = () => {
      const add = UD.normalizeCustom(UD.CUSTOM_SAMPLES.map((x) => Object.assign({}, x, { id: UD.newCustom().id + Math.random().toString(36).slice(2, 4) })));
      App.ruleDraft.custom = UD.normalizeCustom(App.ruleDraft.custom.concat(add));
      toast(`サンプルを${add.length}個追加しました`);
      renderRuleList();
    };
    $('ruleList').querySelectorAll('[data-cedit]').forEach((b) => (b.onclick = () => { App.cEdit = JSON.parse(JSON.stringify(App.ruleDraft.custom.find((c) => c.id === b.dataset.cedit))); renderRuleList(); }));
    $('ruleList').querySelectorAll('[data-cdel]').forEach((b) => (b.onclick = () => {
      if (!confirm('この自作ルールを削除しますか？')) return;
      App.ruleDraft.custom = App.ruleDraft.custom.filter((c) => c.id !== b.dataset.cdel);
      renderRuleList();
    }));
    $('ruleList').querySelectorAll('[data-cen]').forEach((el) => (el.onchange = () => {
      const id = el.dataset.cen;
      if (mode === 'one') {
        App.ruleDraft = UD.normalizeRules(App.ruleBase);
        const base = App.ruleBase.custom.find((c) => c.id === id).enabled;
        App.ruleOne = el.checked === base ? null : { id: 'custom:' + id, value: el.checked };
        if (App.ruleOne) App.ruleDraft.custom.find((c) => c.id === id).enabled = el.checked;
        renderRuleList();
        return;
      }
      App.ruleDraft.custom.find((c) => c.id === id).enabled = el.checked;
      renderRuleCount();
    }));
    renderRuleCount();
  }
  function renderCustomEditor() {
    const c = App.cEdit;
    const kind = UD.timingKind(c.timing);
    const E = UD.customEffect(c.effect);
    const chip = (attr, val, on, label) => `<span class="ichip${on ? ' on' : ''}" data-${attr}="${val}">${label}</span>`;
    const sel = (f, opts, v) => `<select data-cf="${f}">${opts.map((o) => `<option value="${o[0]}"${String(o[0]) === String(v) ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
    const ranks = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    let h = '<div class="cEditor">';
    h += `<div class="cRow"><label>名前</label><input id="cName" maxlength="20" value="${esc(c.name)}" placeholder="例：ハートの呪い"></div>`;
    h += '<div class="cSec">① 発動するカード</div>';
    h += `<div class="cRow"><label>数字</label><div class="chips">${ranks.map((r) => chip('crk', r, c.ranks.includes(r), C.label(r))).join('')}</div></div>`;
    h += `<div class="cRow"><label>マーク</label><div class="chips">${C.SUITS.map((x) => chip('csu', x, c.suits.includes(x), C.SUIT_CH[x])).join('')}${chip('cjk', 1, c.joker, 'ジョーカー')}</div></div>`;
    h += '<div class="rd" style="margin:-2px 0 6px 84px">何も選ばない＝どのカードでも／数字とマークを両方選ぶ＝そのマークのその数字</div>';
    if (kind !== 'always') h += `<div class="cRow"><label>枚数</label>${sel('count', UD.CUSTOM_COUNT, c.count)}</div>`;
    h += `<div class="cRow"><label>出し方</label>${sel('meld', UD.CUSTOM_MELD, c.meld)}</div>`;
    if (kind !== 'always') h += `<div class="cRow"><label>場面</label>${sel('when', UD.CUSTOM_WHEN, c.when)}</div>`;
    h += `<div class="cSec">② 発動タイミング</div><div class="cRow"><label>タイミング</label>${sel('timing', UD.CUSTOM_TIMING_ORDER.map((k) => UD.CUSTOM_TIMINGS.find((x) => x[0] === k)), c.timing)}</div>`;
    h += `<div class="cSec">③ 効果</div><div class="cRow"><label>効果</label>${sel('effect', UD.CUSTOM_EFFECTS.filter((e) => e.kind === kind).map((e) => [e.id, e.name]), c.effect)}</div>`;
    if (E.target) h += `<div class="cRow"><label>対象者</label>${sel('target', UD.CUSTOM_TARGETS, c.target)}</div>`;
    if (E.num) {
      const opts = [];
      for (let x = E.num[0]; x <= E.num[1]; x++) if (x !== 0) opts.push([x, (c.effect === 'points' && x > 0 ? '+' : '') + x]);
      h += `<div class="cRow"><label>数</label>${sel('n', opts, c.n)}</div>`;
    }
    if (c.effect === 'restrict') {
      h += `<div class="cRow"><label>出せるのは</label>${sel('rmode', UD.CUSTOM_RESTRICT, c.rmode)}</div>`;
      if (c.rmode === 'suits') h += `<div class="cRow"><label></label><div class="chips">${C.SUITS.map((x) => chip('crs', x, c.rsuits.includes(x), C.SUIT_CH[x])).join('')}</div></div>`;
      if (c.rmode === 'ranks') h += `<div class="cRow"><label></label><div class="chips">${ranks.map((r) => chip('crr', r, c.rranks.includes(r), C.label(r))).join('')}</div></div>`;
    }
    if (kind === 'instant' && ['tempRev'].includes(c.effect)) h += '';
    h += `<div class="cSec">プレビュー</div><div class="cPreview" id="cPrev"></div>`;
    h += '<div class="optBtns" style="margin-top:10px"><button class="btn" id="cCancel">キャンセル</button><button class="btn gold" id="cSave">保存</button></div></div>';
    $('ruleList').innerHTML = h;
    const prev = () => { $('cPrev').textContent = UD.customText(UD.normalizeCustom([c])[0]); };
    prev();
    $('cName').oninput = (e) => { c.name = e.target.value; prev(); };
    const tog = (arr, v) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); };
    $('ruleList').querySelectorAll('[data-crk]').forEach((el) => (el.onclick = () => { tog(c.ranks, +el.dataset.crk); renderCustomEditor(); }));
    $('ruleList').querySelectorAll('[data-csu]').forEach((el) => (el.onclick = () => { tog(c.suits, el.dataset.csu); renderCustomEditor(); }));
    $('ruleList').querySelectorAll('[data-cjk]').forEach((el) => (el.onclick = () => { c.joker = !c.joker; renderCustomEditor(); }));
    $('ruleList').querySelectorAll('[data-crs]').forEach((el) => (el.onclick = () => { tog(c.rsuits, el.dataset.crs); renderCustomEditor(); }));
    $('ruleList').querySelectorAll('[data-crr]').forEach((el) => (el.onclick = () => { tog(c.rranks, +el.dataset.crr); renderCustomEditor(); }));
    $('ruleList').querySelectorAll('[data-cf]').forEach((el) => (el.onchange = () => {
      const f = el.dataset.cf;
      c[f] = ['count', 'n'].includes(f) ? Number(el.value) : el.value;
      if (f === 'timing') { const k = UD.timingKind(c.timing); if (UD.customEffect(c.effect).kind !== k) c.effect = UD.CUSTOM_EFFECTS.find((e) => e.kind === k).id; }
      if (f === 'effect' || f === 'timing') { const e2 = UD.customEffect(c.effect); c.n = e2.num ? Math.max(1, e2.num[0]) : 1; }
      renderCustomEditor();
    }));
    $('cCancel').onclick = () => { App.cEdit = null; renderRuleList(); };
    $('cSave').onclick = () => {
      const nc = UD.normalizeCustom([c])[0];
      const list = App.ruleDraft.custom;
      const i = list.findIndex((x) => x.id === nc.id);
      if (i >= 0) list[i] = nc; else list.push(nc);
      App.cEdit = null;
      toast('自作ルールを保存しました（右下の決定で確定）');
      renderRuleList();
    };
  }
  function applyOne(r, one) {
    const d = UD.RULE_DEFS.find((x) => x.id === one.id);
    if (r.ruleScope === 'individual' && UD.isIndivRule(d)) { r.indiv[d.id] = {}; if (one.value) App.rulePlayers.forEach((p) => (r.indiv[d.id][p.key] = true)); }
    else r[d.id] = one.value;
  }
  function renderRuleCount() {
    const r = App.ruleDraft;
    const indiv = r.ruleScope === 'individual';
    const n = UD.RULE_DEFS.filter((d) => d.cat !== '進行' && d.id !== 'jokers' && (indiv && UD.isIndivRule(d) ? r.indiv[d.id] && Object.values(r.indiv[d.id]).some(Boolean) : UD.isRuleOn(d, r[d.id]))).length;
    const cn = (r.custom || []).filter((c) => c.enabled).length;
    let t = `ONのルール：${n}個 / 全${UD.RULE_DEFS.filter((d) => d.cat !== '進行' && d.id !== 'jokers').length}個${cn ? `　＋自作${cn}個` : ''}`;
    if (App.ruleMode === 'one') {
      if (!App.ruleOne) t = 'まだ変更していません';
      else if (App.ruleOne.id.startsWith('custom:')) { const c = App.ruleBase.custom.find((x) => 'custom:' + x.id === App.ruleOne.id); t = `変更：★${c.name || '自作ルール'} → ${App.ruleOne.value ? 'ON' : 'OFF'}`; }
      else t = `変更：${UD.RULE_DEFS.find((x) => x.id === App.ruleOne.id).name} → ${UD.ruleValueLabel(UD.RULE_DEFS.find((x) => x.id === App.ruleOne.id), App.ruleOne.value)}`;
    }
    $('ruleCount').textContent = t;
    $('btnRuleOk').textContent = { lobby: '決定', view: '閉じる', master: 'このルールで次のラウンドへ', one: 'これに決定' }[App.ruleMode];
    $('btnRuleOk').disabled = App.ruleMode === 'one' && !App.ruleOne;
  }
  $('btnRuleClose').onclick = () => $('ruleModal').classList.add('hidden');
  $('btnRuleSkip').onclick = () => { $('ruleModal').classList.add('hidden'); sendAction({ t: 'resolve', v: null }); };
  $('btnRuleOk').onclick = () => {
    $('ruleModal').classList.add('hidden');
    const mode = App.ruleMode;
    if (mode === 'view') return;
    if (mode === 'master') { sendAction({ t: 'resolve', v: UD.normalizeRules(App.ruleDraft) }); return; }
    if (mode === 'one') { if (App.ruleOne) sendAction({ t: 'resolve', v: App.ruleOne }); return; }
    App.rules = UD.normalizeRules(App.ruleDraft);
    localStorage.setItem('ud_rules', JSON.stringify(App.rules));
    if (App.mode === 'online') Net.set('rulesJson', JSON.stringify(App.rules));
    renderLobby();
  };

  // ===== ホスト制御 =====
  function animTime(e) {
    switch (e.type) {
      case 'play': return 700;
      case 'fx': return (e.fx || []).length * 950;
      case 'msg': return e.big ? 1300 : 700;
      case 'move': return 450;
      case 'pass': case 'skipped': return 350;
      case 'clear': return 650;
      case 'round': return 1800;
      case 'finish': case 'foul': case 'fall': case 'lose': case 'bomber': return 1500;
      case 'start': return 500;
      case 'rogueStart': return 1300;
      case 'roguePicked': return 3200;
      default: return 0;
    }
  }
  class HostCtl {
    constructor(players, rules, publish) {
      this.eng = new UD.Engine(players, rules);
      this.publish = publish;
      this.timers = [];
      this.lastSched = 0;
      this.dlKey = '';
      this.turnStart = 0;
      this.actor = -1;
    }
    start() { this.eng.begin(); this.changed(); }
    isBot(i) { const p = this.eng.s.players[i]; return p.cpu || p.offline; }
    changed() {
      const s = this.eng.s;
      let delay = 0;
      s.events.forEach((e) => { if (e.id > this.lastSched) delay += animTime(e); });
      this.lastSched = s.evSeq;
      delay = Math.min(delay, 9000);
      const T = App.mode === 'online' ? s.rules.turnTime || 0 : 0;
      const bankOn = App.mode === 'online' && s.rules.timeBank;
      const humans = this.eng.whoMustAct().filter((i) => !this.isBot(i));
      const key = s.phase + ':' + (s.phase === 'rogue' ? 'R' + s.round : humans.join(',')) + ':' + s.turn + ':' + (s.pending ? s.pending.purpose + s.pending.seat : '') + ':' + s.evSeq;
      if ((T || bankOn) && humans.length) {
        if (key !== this.dlKey || !s.deadline) {
          const who = humans[0];
          this.turnStart = now() + delay;
          this.actor = who;
          s.deadline = this.turnStart + (bankOn ? s.bank[who] || 0 : 0) + (T || 15) * 1000;
        }
      } else { s.deadline = 0; this.actor = -1; }
      this.dlKey = key;
      this.publish(s);
      this.schedule(delay);
    }
    schedule(delay) {
      this.timers.forEach(clearTimeout);
      this.timers = [];
      const s = this.eng.s;
      const who = this.eng.whoMustAct();
      if (!who.length) return;
      const bot = who.find((i) => this.isBot(i));
      if (bot !== undefined) {
        const t = delay + s.rules.cpuSpeed * (s.pending ? 0.6 : 0.7 + Math.random() * 0.6);
        this.timers.push(setTimeout(() => {
          const snap = JSON.parse(JSON.stringify(this.eng.s));
          const p = snap.players[bot];
          let ok = false;
          try { const a = UD.AI.decide(snap, bot, p.cpu ? p.diff : 'normal'); ok = a && this.eng.act(bot, a); } catch (e) { console.error(e); }
          if (!ok) { const fb = UD.AI.auto(snap, bot); if (!fb || !this.eng.act(bot, fb)) console.warn('CPU行動失敗', bot); }
          this.changed();
        }, t));
      }
      if (s.deadline) {
        this.timers.push(setTimeout(() => {
          const snap = JSON.parse(JSON.stringify(this.eng.s));
          this.eng.whoMustAct().filter((i) => !this.isBot(i)).forEach((i) => {
            if (s.rules.timeBank) this.eng.s.bank[i] = 0;
            const a = UD.AI.auto(snap, i);
            if (!a || !this.eng.act(i, a)) { const b = UD.AI.decide(snap, i, 'normal'); if (b) this.eng.act(i, b); }
          });
          this.dlKey = '';
          this.changed();
        }, Math.max(500, s.deadline - now() + 300)));
      }
    }
    handle(seat, a) {
      const s = this.eng.s;
      if (this.eng.act(seat, a)) {
        if (s.rules.timeBank && seat === this.actor && this.turnStart) s.bank[seat] = Math.max(0, (s.bank[seat] || 0) - Math.max(0, now() - this.turnStart));
        this.changed();
        return true;
      }
      return false;
    }
    next() { if (this.eng.nextRound()) this.changed(); }
    endGame() { if (this.eng.endGame()) this.changed(); }
    setOffline(uid, off) {
      let ch = false;
      this.eng.s.players.forEach((p) => { if (p.uid === uid && !!p.offline !== off) { p.offline = off; ch = true; } });
      if (ch) this.changed();
    }
    stop() { this.timers.forEach(clearTimeout); this.timers = []; }
  }

  $('btnStart').onclick = () => {
    const ents = lobbyEntries();
    if (ents.length < 2) return;
    const players = ents.slice(0, 6).map((e) => ({ name: e.name, cpu: !!e.cpu, diff: e.diff, uid: e.cpu ? null : e.uid || 'local', key: e.pkey, isHost: !!e.host }));
    const rules = UD.normalizeRules(App.rules);
    if (App.host) App.host.stop();
    if (App.mode === 'solo') {
      App.host = new HostCtl(players, rules, (s) => onState(JSON.parse(JSON.stringify(s))));
      enterGame();
      App.host.start();
    } else {
      App.host = new HostCtl(players, rules, (s) => Net.set('stateJson', JSON.stringify(s)));
      Net.update({ actions: null, stateJson: null }).then(() => {
        enterGame();
        App.host.start();
        Net.set('status', 'playing');
      });
    }
  };

  // ===== ゲーム画面 =====
  function enterGame() {
    if ($('scrGame').classList.contains('active')) return;
    App.state = null; App.queue = []; App.lastEv = 0; App.sel = []; App.log = []; App.prevHand = new Set(); App.wasMyTurn = false;
    App.pickSel = []; App.orderSel = []; App.pendKey = '';
    $('seats').innerHTML = ''; App.seatEls = [];
    $('field').innerHTML = ''; $('fieldName').textContent = '';
    $('resultPanel').classList.add('hidden');
    $('pendPanel').classList.add('hidden');
    $('logBox').innerHTML = '';
    show('scrGame');
  }
  function enterLobbyFromGame() {
    if (App.host) { App.host.stop(); App.host = null; }
    App.state = null;
    $('resultPanel').classList.add('hidden');
    show('scrLobby');
    renderLobby();
  }

  function sendAction(a) {
    SFX.unlock();
    if ((App.pumping || App.queue.length) && a.t !== 'rogue') { if (App.opt) { App.opt = null; renderHand(); } return; } // 送れなかったら手札に戻す
    if (App.host) {
      if (!App.host.handle(App.mySeat, a)) { toast('その操作はできません'); App.opt = null; }
    } else Net.pushAction(a);
    App.sel = []; App.pickSel = []; App.orderSel = [];
  }

  // 手札から出ていったカード（出した・渡した・捨てた・奪われた等）は、状態が届いた瞬間に手札から外す
  // 手札と枚数は、アニメーションやエフェクトより先に即時反映する
  function leaveHand(s, evs) {
    const me = s.players[App.mySeat];
    if (!me) return;
    if (evs.some((e) => e.type === 'round')) return; // 配り直しは配るアニメーションで表示
    const dom = [...document.querySelectorAll('#hand .card, #myTable .card.tfront')].map((el) => el.dataset.id);
    const gone = dom.filter((id) => !me.hand.includes(id));
    const added = me.hand.filter((id) => !dom.includes(id));
    if (gone.length) {
      App.leaveRects = App.leaveRects || {};
      gone.forEach((id) => { const el = document.querySelector(`#hand .card[data-id="${id}"], #myTable .card[data-id="${id}"]`); if (el) App.leaveRects[id] = centerOf(el); });
    }
    if (gone.length || added.length) renderHand(s);
    if (App.seatEls.length) renderSeats(s, { countsOnly: true });
  }
  function onState(s) {
    if (!$('scrGame').classList.contains('active')) enterGame();
    App.queue.push(s);
    pump();
  }
  async function pump() {
    if (App.pumping) return;
    App.pumping = true;
    try {
      while (App.queue.length) {
        const s = App.queue.shift();
        if (s.evSeq < App.lastEv) App.lastEv = 0;
        const mySeat = s.players.findIndex((p) => p.uid === App.uid);
        App.mySeat = mySeat >= 0 ? mySeat : 0;
        App.cur = s;
        if (!App.seatEls.length || App.seatEls.length !== s.n) buildSeats(s);
        const evs = s.events.filter((e) => e.id > App.lastEv);
        const fast = App.queue.length > 2 || (!App.state && evs.length > 8);
        leaveHand(s, evs);
        App.histBatch = s.evSeq;
        App.lastEv = s.evSeq;
        if (evs.length) document.body.classList.add('busy');
        for (const e of evs) {
          addLog(e, s);
          if (!fast) { try { await animateEvent(e, s); } catch (err) { console.error(err); } }
        }
        App.state = s;
        if (App.opt && s.players[App.mySeat] && !App.opt.ids.some((id) => s.players[App.mySeat].hand.includes(id))) App.opt = null;
        render();
      }
    } finally { App.pumping = false; document.body.classList.remove('busy'); }
  }

  // ----- 席 -----
  const relOf = (s, i) => (UD.Logic.posOf(s, i) - UD.Logic.posOf(s, App.mySeat) + s.n) % s.n;
  function seatPos(rel, n) {
    const W = window.innerWidth, Hh = window.innerHeight;
    const handH = $('myArea').offsetHeight || 200;
    if (rel === 0) return { x: Math.max(80, Math.min(W * 0.12, 160)), y: Hh - handH - 34 };
    const mobile = W < 720;
    // 相手は左→上→右の弧に並べる（自分の席と重ならない）
    const deg = n === 2 ? 270 : 168 + ((rel - 1) * 204) / (n - 2);
    const ang = deg * (Math.PI / 180);
    const cx = W / 2, cy = Hh * 0.4;
    const rx = W * (mobile ? 0.38 : 0.42), ry = Hh * (mobile ? 0.25 : 0.3);
    let x = cx + rx * Math.cos(ang), y = cy + ry * Math.sin(ang);
    y = Math.max(mobile ? 100 : 104, Math.min(y, Hh - handH - 70));
    x = Math.max(mobile ? 48 : 90, Math.min(W - (mobile ? 48 : 90), x));
    return { x, y };
  }
  function buildSeats(s) {
    $('seats').innerHTML = '';
    App.seatEls = s.players.map((p, i) => {
      const el = document.createElement('div');
      el.className = 'seat' + (i === App.mySeat ? ' me' : '');
      el.innerHTML = '<div class="pw"></div>';
      $('seats').appendChild(el);
      return el;
    });
    layoutSeats(s);
  }
  function layoutSeats(s) {
    s = s || App.cur || App.state;
    if (!s) return;
    const pos = App.seatEls.map((el, i) => seatPos(relOf(s, i), s.n));
    // 自分の席が他の席（公開された手札や称号を含む）と重なるなら、重ならない位置まで右へずらす
    const me = App.mySeat;
    if (App.seatEls[me]) {
      const size = App.seatEls.map((el) => ({ w: el.offsetWidth, h: el.offsetHeight }));
      const M = 10;
      const hit = (x, y) => pos.some((q, i) => i !== me && Math.abs(q.x - x) * 2 < size[i].w + size[me].w + M * 2 && Math.abs(q.y - y) * 2 < size[i].h + size[me].h + M * 2);
      const p0 = pos[me], W = window.innerWidth;
      if (hit(p0.x, p0.y)) {
        let best = null;
        for (let dx = 20; p0.x + dx < W * 0.5; dx += 20) if (!hit(p0.x + dx, p0.y)) { best = { x: p0.x + dx, y: p0.y }; break; }
        if (!best) for (let dy = 10; dy < 120; dy += 10) if (!hit(p0.x, p0.y + dy)) { best = { x: p0.x, y: p0.y + dy }; break; }
        if (best) pos[me] = best;
      }
    }
    App.seatEls.forEach((el, i) => {
      const p = pos[i];
      el.style.transition = 'left .6s, top .6s';
      el.style.left = p.x + 'px';
      el.style.top = p.y + 'px';
    });
  }
  window.addEventListener('resize', () => { layoutSeats(); if (App.state) renderHand(); });

  function renderSeats(s, o) {
    o = o || {};
    s.players.forEach((p, i) => {
      const el = App.seatEls[i];
      if (!el) return;
      const isTurn = s.pending ? s.pending.seat === i : s.phase === 'play' && s.turn === i;
      if (!o.countsOnly) el.classList.toggle('turn', !!isTurn);
      el.classList.toggle('done', p.done);
      el.classList.toggle('offline', !!p.offline && !p.cpu);
      const lowTitle = p.title && p.title.includes('貧民');
      let status = '';
      if (p.done && s.phase === 'play') {
        if (p.foul) status = '<div class="place foul">反則</div>';
        else if (p.lost) status = `<div class="place foul">負け</div>`;
        else if (p.fallen) status = '<div class="place foul">転落</div>';
        else if (p.place) status = `<div class="place">${p.place}位</div>`;
      } else if (s.phase === 'play') {
        const tags = [];
        if (s.field && s.passed[i] && s.rules.lockPass) tags.push('パス中');
        if (s.sentenced && s.sentenced[i]) tags.push('☠宣告');
        if (s.skipTurns && s.skipTurns[i]) tags.push(`休み${s.skipTurns[i]}`);
        if (tags.length) status = `<div class="cnt" style="color:#a99cc0">${tags.join(' ')}</div>`;
      }
      // 上がった人は他の人の手札を見られる
      const viewerDone = s.phase === 'play' && s.players[App.mySeat] && s.players[App.mySeat].done;
      let fan = '', open = '';
      const tf = UD.Logic.fronts(p), hid = UD.Logic.hidden(p);
      let tab = '';
      if (p.table && !p.done && i !== App.mySeat) {
        tab = '<div class="oppTable">' + p.table.map((col, k) => {
          const id = p.fronts[k] && p.hand.includes(p.fronts[k]) ? p.fronts[k] : null;
          return `<div class="otc">${col.length ? `<div class="card back${App.skin === 'classic' ? ' classic' : ''} ob"></div>` : ''}${id ? cardEl(id).outerHTML : ''}${col.length ? `<span>${col.length}</span>` : ''}</div>`;
        }).join('') + '</div>';
      }
      const handN = p.hand.length - tf.length;
      if (i !== App.mySeat && !p.done) {
        if (viewerDone) open = '<div class="openHand">' + C.sortHand(p.hand.slice(), { revolution: s.revolution }, s.rules).map((id) => cardEl(id).outerHTML).join('') + '</div>';
        else {
          const k = Math.min(handN, 9);
          for (let j = 0; j < k; j++) fan += `<div class="card back${App.skin === 'classic' ? ' classic' : ''}" style="transform:rotate(${(j - (k - 1) / 2) * 11}deg)"></div>`;
          fan = `<div class="fan">${fan}</div>`;
        }
      }
      const bank = s.rules.timeBank && App.mode === 'online' && s.bank ? ` ⏱${Math.ceil((s.bank[i] || 0) / 1000)}s` : '';
      const hu = hue(p.name);
      const html = `<div class="plate">${fan}${p.title ? `<div class="title${lowTitle ? ' low' : ''}">${esc(p.title)}</div>` : ''}<div class="nameTag">${esc(p.name)}${p.offline && !p.cpu ? '(切断)' : ''}</div>` +
        `<div class="ava" style="background:linear-gradient(160deg,hsl(${hu},65%,62%),hsl(${hu},60%,32%))">${esc((p.name || '?').slice(0, 1))}${p.cpu ? '<span class="bot">🤖</span>' : ''}<div class="timer"></div></div>` +
        `<div class="cnt2">${p.table ? `手札${handN}<small>場${tf.length + hid}</small>` : `${p.hand.length}枚`}${s.rules.scoring ? `<small>${sgn(p.score)}点</small>` : ''}${bank}${s.picks && s.picks[i] && s.picks[i].length ? `<small class="pk">★${s.picks[i].length}</small>` : ''}</div></div>${tab}${status}${open}`;
      const pw = el.querySelector('.pw');
      if (pw.dataset.h !== html) { pw.innerHTML = html; pw.dataset.h = html; }
    });
  }

  // ----- 場 -----
  const meldTf = (h, back) => `translate(-50%,-50%) translate(${(h % 24) - 12 - back * 34}px, ${(h % 13) - 6 - back * 14}px) rotate(${(h % 16) - 8 - back * 3}deg)`;
  function meldEl(cards, idx, total) {
    const m = document.createElement('div');
    const back = total - 1 - idx;
    m.className = 'meld' + (back > 0 ? ' old' : '');
    cards.forEach((id) => m.appendChild(cardEl(id)));
    const h = hue(cards.join());
    m.dataset.h = h;
    m.dataset.back = back;
    m.style.transform = meldTf(h, back);
    m.style.setProperty('--t', m.style.transform);
    return m;
  }
  // 新しいカードが出た瞬間、元の場のカードを少しずらして暗くする
  function shiftField() {
    $('field').querySelectorAll('.meld').forEach((m) => {
      const back = Number(m.dataset.back || 0) + 1;
      if (back > 2) { m.style.opacity = '0'; setTimeout(() => m.remove(), 350); return; }
      m.dataset.back = back;
      m.classList.add('old');
      m.style.transform = meldTf(Number(m.dataset.h), back);
      m.style.setProperty('--t', m.style.transform);
    });
  }
  // 進行方向の矢印（楕円の形はそのまま、矢印だけが楕円上を回る）
  function buildDir(dir) {
    const box = $('dirRing');
    if (box.dataset.dir === String(dir)) return;
    box.dataset.dir = dir;
    const path = 'M 500 80 A 420 220 0 1 1 499.9 80 Z';
    const kp = dir === -1 ? 'keyPoints="1;0" keyTimes="0;1" calcMode="linear"' : '';
    let arrows = '';
    for (let i = 0; i < 4; i++) arrows += `<path d="M -14 -10 L 12 0 L -14 10 L -7 0 Z" fill="rgba(255,236,170,.55)"><animateMotion dur="24s" repeatCount="indefinite" rotate="auto" begin="${-i * 6}s" ${kp} path="${path}"/></path>`;
    box.innerHTML = `<svg id="dirSvg" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid meet"><path d="${path}" fill="none" stroke="rgba(255,255,255,.13)" stroke-width="3" stroke-dasharray="10 12"/>${arrows}</svg>`;
  }
  function renderField(s) {
    const f = $('field');
    const key = (s.pile || []).map((x) => x.m.cards.join()).join('|');
    if (f.dataset.k !== key) {
      f.innerHTML = '';
      const pile = (s.pile || []).slice(-3);
      pile.forEach((x, i) => f.appendChild(meldEl(x.m.cards, i, pile.length)));
      f.dataset.k = key;
    }
    let fn = s.field ? `${s.players[s.fieldOwner] ? s.players[s.fieldOwner].name : ''}：${C.meldName(s.field)}` : (s.phase === 'play' ? '場は空です' : '');
    if (UD.Logic.rulesFor(s, App.mySeat).dokan && s.field && s.fieldAll) fn += `（合計${UD.Logic.sum(s.fieldAll)}）`;
    $('fieldName').textContent = fn;
    $('felt').classList.toggle('rev', !!s.revolution);
    $('felt').classList.toggle('eb', !!s.elevenBack);
    buildDir(s.dir === -1 ? -1 : 1);
  }
  // ギロチン時計・カウントダウンの大きな表示（数字だけ更新）
  function renderBigCounter(s) {
    let el = $('bigCounter');
    if (!el) { el = document.createElement('div'); el.id = 'bigCounter'; el.innerHTML = '<div class="bcLabel"></div><div class="bcNum"></div>'; $('hudLeft').appendChild(el); }
    let label = '', num = null, cls = '';
    if (s.guillotine != null && s.phase === 'play') { label = 'ギロチン時計'; num = s.guillotine; cls = s.guillotine <= 5 ? 'danger' : ''; }
    else if (s.countdown && s.phase === 'play') { label = '終焉のカウントダウン'; num = s.countdown.left; cls = 'danger'; }
    el.classList.toggle('hidden', num == null);
    if (num == null) { el.dataset.v = ''; return; }
    el.className = cls;
    el.querySelector('.bcLabel').textContent = label;
    const n = el.querySelector('.bcNum');
    if (el.dataset.v !== String(num)) {
      const first = !el.dataset.v;
      el.dataset.v = num;
      n.textContent = num;
      if (!first) { n.classList.remove('tick'); void n.offsetWidth; n.classList.add('tick'); }
    }
  }
  function renderChips(s) {
    const ch = [];
    const L = s.lock || {};
    if (s.revolution) ch.push('<span class="chip rev">革命中</span>');
    if (s.pendingRev) ch.push('<span class="chip rev">革命予約</span>');
    if (s.elevenBack) ch.push('<span class="chip eb">強さ逆転（バック）</span>');
    if (s.strong11Next) ch.push('<span class="chip eb">次の場も逆転</span>');
    if (s.religion) ch.push('<span class="chip holy">宗教革命（Q最強）</span>');
    if (s.absRank) ch.push(`<span class="chip holy">絶対：${C.label(s.absRank)}が最強</span>`);
    if (s.arthur) ch.push('<span class="chip holy">アーサー（JOKER弱体）</span>');
    if (s.revLocked) ch.push('<span class="chip omen">革命不可</span>');
    if (L.suits) ch.push(`<span class="chip lock">${L.geki ? '激' : ''}しばり ${L.suits.map((x) => C.SUIT_CH[x]).join('')}</span>`);
    if (L.colors) ch.push(`<span class="chip lock">色しばり ${L.colors.map((x) => (x === 'R' ? '赤' : '黒')).join('')}</span>`);
    if (L.partial) ch.push(`<span class="chip lock">片しばり ${C.SUIT_CH[L.partial]}</span>`);
    if (L.num && !L.geki) ch.push('<span class="chip lock">数字しばり</span>');
    if (L.parity != null) ch.push(`<span class="chip lock">${L.parity ? '奇数' : '偶数'}しばり</span>`);
    if (L.guerrilla) ch.push(`<span class="chip lock">ゲリラ：${C.label(L.guerrilla)}</span>`);
    if (s.damian) ch.push('<span class="chip dark">ダミアン：パスで負け</span>');
    if (s.countdown) ch.push(`<span class="chip dark">カウントダウン ${s.countdown.left}</span>`);
    renderBigCounter(s);
    const UNT = { clear: '流れるまで', lap: '1周', round: 'ラウンド中' };
    (s.customFx || []).forEach((e) => {
      const who = e.targets && e.targets.length && e.targets.length < s.n && ['restrict', 'passLose'].includes(e.type) ? '：' + e.targets.map((i) => s.players[i].name).join('・') : '';
      ch.push(`<span class="chip custom">★${esc(e.name)}${esc(who)}（${UNT[e.until] || ''}）</span>`);
    });
    if (s.dir === -1) ch.push('<span class="chip">逆回り</span>');
    if (s.discard) ch.push(`<span class="chip">捨て山 ${s.discard.length}</span>`);
    // 変わったチップだけ差し替える（毎回描き直さない）
    const box = $('chips');
    const want = ch.map((h) => h.trim());
    const have = [...box.children];
    want.forEach((h, i) => {
      if (have[i] && have[i].outerHTML === h) return;
      const t = document.createElement('template');
      t.innerHTML = h;
      const el = t.content.firstChild;
      const same = have.find((x) => x.outerHTML === h);
      if (same) box.insertBefore(same, box.children[i] || null);
      else box.insertBefore(el, box.children[i] || null);
    });
    while (box.children.length > want.length) box.lastChild.remove();
    $('roundNo').textContent = s.round;
    $('roundMax').textContent = s.rules.rounds >= 99 ? '∞' : s.rules.rounds;
  }

  // ----- 手札 -----
  function myHand(s) {
    const p = s.players[App.mySeat];
    if (!p) return [];
    const h = p.hand.slice();
    if (App.sortMode === 'suit') {
      const so = { S: 0, H: 1, D: 2, C: 3, X: 4 };
      h.sort((a, b) => so[C.card(a).s] - so[C.card(b).s] || C.card(a).r - C.card(b).r);
    } else C.sortHand(h, { revolution: s.revolution, religion: s.religion, absRank: s.absRank, arthur: s.arthur }, s.rules);
    return h;
  }
  function myMode(s) {
    if (!s) return 'none';
    const me = App.mySeat;
    if (s.pending) return s.pending.seat === me ? 'pend_' + s.pending.kind : 'wait';
    if (s.phase !== 'play') return 'none';
    return s.turn === me && !s.players[me].done ? 'play' : 'wait';
  }
  function clientLegal(s, ids) {
    if (!ids.length || !UD.Logic.canPlayNow(s, App.mySeat)) return null;
    const R = UD.Logic.rulesFor(s, App.mySeat);
    let ms = C.parseMeld(ids, R).filter((m) => C.classify(m, s, R));
    if (s.mustCard) ms = ms.filter((m) => m.cards.includes(s.mustCard));
    const Lg = UD.Logic, me = App.mySeat;
    const okc = ms.filter((m) => Lg.customOk(m, s, me));
    if (okc.length) ms = okc;
    else if (ms.length && (s.field || Lg.allMoves(s, me).some((m) => Lg.customOk(m, s, me)))) return null;
    if (!ms.length) return null;
    ms.sort((a, b) => C.meldVal(a, s, R) - C.meldVal(b, s, R));
    return s.field ? ms[0] : ms[ms.length - 1];
  }
  function renderHand(sOver, opts) {
    const s = sOver || App.state;
    opts = opts || {};
    if (!s) return;
    const box = $('hand');
    const oldPos = {};
    box.querySelectorAll('.card').forEach((el) => { const r = el.getBoundingClientRect(); oldPos[el.dataset.id] = { x: r.left, y: r.top }; });
    if (App.opt && Date.now() - App.opt.t > 5000) App.opt = null;
    const hidden = (App.opt ? App.opt.ids : []).concat(opts.exclude || []);
    const meP = s.players[App.mySeat];
    const fronts = UD.Logic.fronts(meP); // 表向きの場札は手札の列には並べず、場札の列に出す
    const ids = myHand(s).filter((id) => !hidden.includes(id) && !fronts.includes(id));
    App.sel = App.sel.filter((id) => ids.includes(id) || fronts.includes(id));
    const mode = sOver ? 'wait' : myMode(s);
    let playable = null;
    if (mode === 'play') {
      playable = new Set();
      UD.Logic.legalMoves(s, App.mySeat).forEach((m) => m.cards.forEach((id) => playable.add(id)));
    } else if (mode === 'pend_cards' && s.pending.allow) {
      playable = new Set(s.pending.allow);
    } else if (mode === 'pend_cards' && s.pending.strict) {
      playable = new Set(UD.Logic.tributeEligible(myHand(s), s.pending.max, UD.Logic.rulesFor(s, App.mySeat)));
    }
    const got = (s.tmp && s.tmp.got && s.tmp.got[App.mySeat]) || [];
    const n = ids.length;
    const W = Math.min(window.innerWidth - 20, 1150);
    const cw = Math.max(46, Math.min(window.innerWidth * 0.066, 80));
    const ov = n > 1 && n * (cw + 4) > W ? -(cw - (W - cw) / (n - 1)) : 3;
    const spread = Math.min(1.6, 22 / Math.max(n, 1));
    box.innerHTML = '';
    ids.forEach((id, i) => {
      const el = cardEl(id);
      const off = i - (n - 1) / 2;
      el.style.setProperty('--ov', ov + 'px');
      el.style.setProperty('--rot', off * spread + 'deg');
      el.style.setProperty('--dy', Math.abs(off) * Math.abs(off) * spread * 0.35 + 'px');
      el.style.zIndex = i + 1;
      if (App.sel.includes(id)) el.classList.add('sel');
      if (playable && !playable.has(id)) el.classList.add('dim');
      if (got.includes(id) && s.phase === 'exchange') el.classList.add('got');
      if (opts.deal) { el.classList.add('deal'); el.style.animationDelay = i * 55 + 'ms'; }
      else if (!App.prevHand.has(id) && App.prevHand.size) { el.classList.add('enter'); el.style.animationDelay = (i % 6) * 40 + 'ms'; }
      el.onclick = () => { toggleSel(id); if (matchMedia('(hover: none)').matches) showTip(el, id, s, 1600); };
      el.onmouseenter = () => showTip(el, id, s);
      el.onmouseleave = hideTip;
      box.appendChild(el);
    });
    // 残ったカードは今の位置から新しい位置へなめらかに移動
    if (!opts.deal) box.querySelectorAll('.card').forEach((el) => {
      const o = oldPos[el.dataset.id];
      if (!o) return;
      const r = el.getBoundingClientRect();
      const dx = o.x - r.left, dy = o.y - r.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 280, easing: 'cubic-bezier(.3,.8,.3,1)' });
    });
    App.prevHand = new Set(ids);
    renderMyTable(s, meP, hidden, playable, opts);
    if (!sOver) renderActions();
  }
  // ----- 2人戦の場札（自分） -----
  function renderMyTable(s, p, hidden, playable, opts) {
    const box = $('myTable');
    const on = !!(p && p.table && !(opts && opts.deal && false));
    box.classList.toggle('hidden', !on);
    if (!on) { box.innerHTML = ''; App.prevFront = null; return; }
    const prevF = App.prevFront || [];
    box.innerHTML = '';
    p.table.forEach((col, k) => {
      const c = document.createElement('div');
      c.className = 'tcol';
      c.style.setProperty('--backs', col.length);
      for (let j = 0; j < col.length; j++) { const b = cardEl(null); b.classList.add('tback'); b.style.setProperty('--j', j); c.appendChild(b); }
      const id = p.fronts[k];
      if (id && p.hand.includes(id) && !hidden.includes(id)) {
        const el = cardEl(id);
        el.classList.add('tfront');
        el.style.setProperty('--j', col.length);
        if (App.sel.includes(id)) el.classList.add('sel');
        if (playable && !playable.has(id)) el.classList.add('dim');
        if (prevF.length && !prevF.includes(id)) el.classList.add('flipIn');
        el.onclick = () => { toggleSel(id); if (matchMedia('(hover: none)').matches) showTip(el, id, s, 1600); };
        el.onmouseenter = () => showTip(el, id, s);
        el.onmouseleave = hideTip;
        c.appendChild(el);
      } else if (!col.length) c.classList.add('empty');
      const lab = document.createElement('div');
      lab.className = 'tcnt';
      lab.textContent = col.length ? `+${col.length}` : '';
      c.appendChild(lab);
      box.appendChild(c);
    });
    App.prevFront = p.fronts.slice();
  }
  // ----- カードに関係するルール（適用中のものだけ） -----
  const RANK_RULES = {
    3: [['sandstorm', '3枚'], ['zombie', '3枚'], ['salvage'], ['assassin', '2に勝つ'], ['zettaiRev', '3枚']],
    4: [['fourStop', '8切りに割り込み'], ['death', '3枚'], ['fourCut'], ['countdown', '大貧民'], ['thief', '3枚'], ['deathSentence', '4枚'], ['zettaiRev', '4枚']],
    5: [['fiveSkip'], ['fiveCut', '革命中'], ['fiveColor', '1枚'], ['zettaiRev', '5枚']],
    6: [['sixCut', '革命中'], ['damian', '3枚'], ['satan', '3枚'], ['sixBack'], ['rokurokubi', '2枚'], ['omen', '3枚'], ['zettaiRev', '6枚']],
    7: [['sevenPass'], ['sevenCut', '革命中'], ['sevenAttach'], ['sevenCounter', '8切りに割り込み'], ['luckySeven', '3枚'], ['nanasan', '3枚']],
    8: [['eightCut'], ['strongEight', '3枚'], ['revNagashi'], ['finEight']],
    9: [['nineReverse'], ['nineReturn'], ['nineShuffle', '2枚'], ['ambulance', '2枚'], ['galaxy', '3枚'], ['nineBet'], ['coup', '3枚']],
    10: [['tenDiscard'], ['tenSkip'], ['tenReturn', '8切りに割り込み']],
    11: [['elevenBack'], ['strong11', '3枚'], ['igen', 'J-Q-K階段'], ['finEleven']],
    12: [['queenBomber'], ['qLove'], ['qReverse'], ['qCut'], ['bloodyMary', '3枚'], ['qUnlock'], ['jeanne'], ['igen', 'J-Q-K階段']],
    13: [['kingPastor'], ['kingPrivilege', '3枚'], ['reKing'], ['nero', '3枚'], ['kReverse'], ['arthur', '3枚'], ['shukyo', '4枚'], ['jeanne', 'Qと一緒に'], ['igen', 'J-Q-K階段']],
    14: [['blackMarket', '3枚'], ['aTax'], ['nextAce']],
    15: [['twoBack'], ['tyrant'], ['assassin', '3に負ける'], ['daikakumei', '4枚'], ['finTwo']],
  };
  function cardRules(id, s) {
    const R = UD.Logic.rulesFor(s, App.mySeat);
    const c = C.card(id);
    const out = [];
    const add = (rid, cond) => {
      const d = UD.RULE_DEFS.find((x) => x.id === rid);
      if (d && UD.isRuleOn(d, R[rid])) out.push(d.name + (cond ? `（${cond}）` : ''));
    };
    if (c.joker) {
      [['jokerReturn'], ['jokerRevWeak'], ['jokerPairRev', '2枚'], ['taepodong', '同じ数字4枚と'], ['finJoker']].forEach((x) => add(...x));
    } else {
      (RANK_RULES[c.r] || []).forEach((x) => add(...x));
      if (c.r === 7 && C.isBlack(c.s)) { add('blackSeven', '革命中'); add('blackSevenDraw'); }
      if (c.r === 7 && C.isRed(c.s)) add('redSeven');
      if (c.r === 5 && C.isRed(c.s)) add('redFive', '1枚');
      if (id === 'S3') { add('spade3', 'ジョーカーに勝つ'); add('finSpade3'); }
      if (c.r === 3 && R.revolution) add('finTwo', '革命中');
      if (c.s === 'S' && R.spadeReturn) add('spadeReturn');
      if (R.startCard === id && s.round === 1) add('startCard');
    }
    (R.custom || []).forEach((cr) => { if (cr.enabled && C.cardMatch(id, cr)) out.push('★' + (cr.name || '自作ルール')); });
    return [...new Set(out)];
  }
  function showTip(el, id, s, autoHide) {
    const list = cardRules(id, s);
    let tip = $('cardTip');
    if (!tip) { tip = document.createElement('div'); tip.id = 'cardTip'; document.body.appendChild(tip); }
    if (!list.length) { tip.classList.remove('on'); return; }
    tip.innerHTML = `<b>${esc(C.cardLabel(id))}</b>` + list.map((t) => `<span>${esc(t)}</span>`).join('');
    const r = el.getBoundingClientRect();
    tip.classList.add('on');
    const w = tip.offsetWidth;
    tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px';
    tip.style.top = Math.max(6, r.top - tip.offsetHeight - 26) + 'px';
    clearTimeout(App.tipT);
    if (autoHide) App.tipT = setTimeout(hideTip, autoHide);
  }
  function hideTip() { const t = $('cardTip'); if (t) t.classList.remove('on'); }

  function toggleSel(id) {
    const s = App.state;
    const mode = myMode(s);
    if (mode !== 'play' && mode !== 'pend_cards') return;
    const i = App.sel.indexOf(id);
    if (i >= 0) App.sel.splice(i, 1);
    else {
      if (mode === 'pend_cards' && s.pending.allow && !s.pending.allow.includes(id)) { toast('選べるのは光っているカードだけです'); return; }
      if (mode === 'pend_cards' && s.pending.strict && !UD.Logic.tributeEligible(myHand(s), s.pending.max, UD.Logic.rulesFor(s, App.mySeat)).includes(id)) { toast('献上できるのは強いカードだけです'); return; }
      const lim = mode === 'pend_cards' ? s.pending.max : 99;
      if (App.sel.length >= lim) App.sel.shift();
      App.sel.push(id);
    }
    SFX.play('select');
    document.querySelectorAll('#hand .card, #myTable .card.tfront').forEach((el) => el.classList.toggle('sel', App.sel.includes(el.dataset.id)));
    renderActions();
  }
  function renderActions() {
    const s = App.state;
    const mode = myMode(s);
    const play = $('btnPlay'), pass = $('btnPass'), msg = $('turnMsg');
    const Lg = UD.Logic, me = App.mySeat;
    play.disabled = true; pass.disabled = true;
    pass.textContent = 'パス'; play.textContent = '出す';
    $('btnHint').disabled = mode !== 'play';
    $('btnDokan').classList.toggle('hidden', !(s && Lg.canDokan(s, me)));
    $('btnRelief').classList.toggle('hidden', !(s && Lg.canRelief(s, me)));
    msg.className = '';
    const nameOf = (i) => (s.players[i] ? s.players[i].name : '');
    if (mode === 'play') {
      msg.className = 'mine';
      const m = clientLegal(s, App.sel);
      play.disabled = !m;
      pass.disabled = !Lg.canPass(s, me);
      if (s.yoyuuSeat === me) msg.textContent = '大富豪の余裕：最初の番はパスしてください';
      else if (App.sel.length) msg.textContent = m ? `▶ ${C.meldName(m)}` : 'その組み合わせは出せません';
      else msg.textContent = s.mustCard ? `あなたの番です（${C.cardLabel(s.mustCard)}を含めて出してください）` : s.field ? 'あなたの番です' : 'あなたが親です。好きなカードを出してください';
    } else if (mode === 'pend_cards') {
      const pd = s.pending;
      msg.className = 'mine';
      msg.textContent = `${pd.title}：${pd.desc}`;
      play.textContent = `決定 (${App.sel.length}/${pd.max})`;
      play.disabled = App.sel.length < pd.min || App.sel.length > pd.max || (pd.strict && !Lg.tributeOK(myHand(s), App.sel, Lg.rulesFor(s, me)));
      if (pd.min === 0) { pass.textContent = 'しない'; pass.disabled = false; }
    } else if (mode.startsWith('pend_')) {
      msg.className = 'mine';
      msg.textContent = `${s.pending.title}：選んでください`;
    } else if (s && s.pending) {
      msg.textContent = s.phase === 'ruleEdit' ? `${nameOf(s.pending.seat)}がルールを選んでいます…` : `${nameOf(s.pending.seat)}が「${s.pending.title}」を選んでいます…`;
    } else if (s && s.phase === 'play') {
      msg.textContent = s.players[me] && s.players[me].done ? `上がりました。${nameOf(s.turn)}の番です` : `${nameOf(s.turn)}の番です`;
    } else msg.textContent = '';
    renderPending();
    updateTimer();
  }

  // ----- 選択パネル -----
  function renderPending() {
    const s = App.state, P = $('pendPanel');
    const mode = myMode(s);
    if (!mode.startsWith('pend_') || mode === 'pend_cards') { P.classList.add('hidden'); App.pendKey = ''; return; }
    const pd = s.pending;
    const key = JSON.stringify([pd, App.pickSel, App.orderSel]);
    if (App.pendKey === key && !P.classList.contains('hidden')) return;
    if (App.pendKey.split('"purpose"')[1] !== key.split('"purpose"')[1]) { /* 新しい選択 */ }
    App.pendKey = key;
    P.classList.remove('hidden');
    let h = `<h3>${esc(pd.title)}</h3><div class="pdesc">${esc(pd.desc || '')}</div>`;
    if (pd.kind === 'rules' || pd.kind === 'rule1') {
      h += `<div class="optBtns"><button class="btn gold" id="btnOpenRuleEdit">ルール設定を開く</button>${pd.kind === 'rule1' ? '<button class="btn" id="btnRuleNoChange">変更しない</button>' : ''}</div>`;
      P.innerHTML = h;
      $('btnOpenRuleEdit').onclick = () => openRules(s.rules, pd.kind === 'rules' ? 'master' : 'one', statePlayers(s));
      if ($('btnRuleNoChange')) $('btnRuleNoChange').onclick = () => sendAction({ t: 'resolve', v: null });
      return;
    }
    if (pd.kind === 'choice' && pd.num) {
      // 数値を決める（範囲内なら自由に）
      const [lo, hi] = pd.num;
      if (App.numSel == null || App.numSel < lo || App.numSel > hi || App.numKey !== pd.purpose) { App.numSel = Math.round((lo + hi) / 2); App.numKey = pd.purpose; }
      h += `<div class="numPick"><button class="btn" data-nd="-5">−5</button><button class="btn" data-nd="-1">−1</button><div class="numVal" id="numVal">${App.numSel}</div><button class="btn" data-nd="1">＋1</button><button class="btn" data-nd="5">＋5</button></div>`
        + `<input type="range" class="numRange" id="numRange" min="${lo}" max="${hi}" value="${App.numSel}"><div class="numRangeLab"><span>${lo}</span><span>${hi}</span></div>`
        + `<div class="optBtns"><button class="btn gold" id="btnNumOk">${'この数に決定'}</button></div>`;
    } else if (pd.kind === 'choice') {
      h += '<div class="optBtns">' + pd.options.map((o, i) => `<button class="btn${o.v === 'no' ? '' : ' gold'}" data-i="${i}">${esc(o.label)}</button>`).join('') + '</div>';
    } else if (pd.kind === 'pick') {
      h += '<div class="pickGrid">';
      if (pd.hidden) for (let i = 0; i < pd.count; i++) h += `<div class="card back${App.pickSel.includes(i) ? ' sel' : ''}" data-x="${i}"></div>`;
      else pd.cards.forEach((id) => { h += `<div data-x="${id}" class="pk${App.pickSel.includes(id) ? ' sel' : ''}"></div>`; });
      h += `</div><button class="btn gold" id="btnPickOk">決定 (${App.pickSel.length}/${pd.max})</button>`;
    } else if (pd.kind === 'ranks') {
      h += '<div class="rankGrid">';
      for (let r = 3; r <= 15; r++) h += `<button data-r="${r}" class="${App.pickSel.includes(r) ? 'on' : ''}">${C.label(r)}</button>`;
      h += `</div><button class="btn gold" id="btnPickOk">決定 (${App.pickSel.length}/${pd.max})</button>`;
    } else if (pd.kind === 'order') {
      h += `<div class="pdesc">${App.orderSel.map((i, k) => `${k + 1}. ${esc(s.players[i].name)}`).join('　') || '（未選択）'}</div><div class="orderList">`;
      pd.options.forEach((i) => { h += `<div class="chipSeat${App.orderSel.includes(i) ? ' on' : ''}" data-o="${i}">${esc(s.players[i].name)}</div>`; });
      h += `</div><div class="optBtns"><button class="btn" id="btnOrderReset">やり直す</button><button class="btn gold" id="btnPickOk">決定</button></div>`;
    }
    P.innerHTML = h;
    if (pd.kind === 'choice' && pd.num) {
      const [lo, hi] = pd.num;
      const setN = (v) => { App.numSel = Math.max(lo, Math.min(hi, v)); $('numVal').textContent = App.numSel; $('numRange').value = App.numSel; };
      P.querySelectorAll('[data-nd]').forEach((b) => (b.onclick = () => { setN(App.numSel + +b.dataset.nd); SFX.play('select'); }));
      $('numRange').oninput = (e) => setN(+e.target.value);
      $('btnNumOk').onclick = () => sendAction({ t: 'resolve', v: App.numSel });
    }
    P.querySelectorAll('.pk').forEach((el) => { const c = cardEl(el.dataset.x); c.dataset.x = el.dataset.x; if (el.classList.contains('sel')) c.classList.add('sel'); el.replaceWith(c); });
    P.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => sendAction({ t: 'resolve', v: pd.options[+b.dataset.i].v })));
    P.querySelectorAll('.pickGrid [data-x]').forEach((el) => (el.onclick = () => {
      const x = pd.hidden ? +el.dataset.x : el.dataset.x;
      const i = App.pickSel.indexOf(x);
      if (i >= 0) App.pickSel.splice(i, 1);
      else { if (App.pickSel.length >= pd.max) App.pickSel.shift(); App.pickSel.push(x); }
      SFX.play('select'); renderPending();
    }));
    P.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => {
      const r = +b.dataset.r;
      const i = App.pickSel.indexOf(r);
      if (i >= 0) App.pickSel.splice(i, 1);
      else { if (App.pickSel.length >= pd.max) App.pickSel.shift(); App.pickSel.push(r); }
      SFX.play('select'); renderPending();
    }));
    P.querySelectorAll('[data-o]').forEach((b) => (b.onclick = () => {
      const i = +b.dataset.o;
      if (!App.orderSel.includes(i)) App.orderSel.push(i);
      SFX.play('select'); renderPending();
    }));
    if ($('btnOrderReset')) $('btnOrderReset').onclick = () => { App.orderSel = []; renderPending(); };
    const ok = $('btnPickOk');
    if (ok) {
      if (pd.kind === 'order') ok.disabled = App.orderSel.length !== pd.options.length;
      else ok.disabled = App.pickSel.length < pd.min || App.pickSel.length > pd.max;
      ok.onclick = () => sendAction({ t: 'resolve', v: pd.kind === 'order' ? App.orderSel.slice() : App.pickSel.slice() });
    }
  }

  $('btnPlay').onclick = () => {
    const s = App.state, mode = myMode(s);
    if (mode === 'play') {
      const m = clientLegal(s, App.sel);
      if (m) {
        // 押した瞬間に手札から外す（通信を待たない）
        const ids = App.sel.slice();
        const rects = {};
        ids.forEach((id) => { const el = document.querySelector(`#hand .card[data-id="${id}"], #myTable .card[data-id="${id}"]`); if (el) rects[id] = centerOf(el); });
        App.opt = { ids, rects, t: Date.now() };
        sendAction({ t: 'play', cards: ids, type: m.type, rank: m.rank });
      }
    } else if (mode === 'pend_cards') {
      const ids = App.sel.slice();
      const keep = ['trade', 'tradeOffer', 'tradeAnswer', 'neroDeposit', 'kpGive', 'simulRet', 'simulTrib'].includes(s.pending.purpose);
      if (ids.length && !keep) {
        const rects = {};
        ids.forEach((id) => { const el = document.querySelector(`#hand .card[data-id="${id}"], #myTable .card[data-id="${id}"]`); if (el) rects[id] = centerOf(el); });
        App.opt = { ids, rects, t: Date.now() };
        App.leaveRects = Object.assign(App.leaveRects || {}, rects);
      }
      sendAction({ t: 'resolve', v: ids });
    }
    if (!App.pumping) renderHand();
  };
  $('btnPass').onclick = () => {
    const s = App.state, mode = myMode(s);
    if (mode === 'play' && UD.Logic.canPass(s, App.mySeat)) sendAction({ t: 'pass' });
    else if (mode === 'pend_cards' && s.pending.min === 0) sendAction({ t: 'resolve', v: [] });
    if (!App.pumping) renderHand();
  };
  $('btnDokan').onclick = () => sendAction({ t: 'dokan' });
  $('btnRelief').onclick = () => sendAction({ t: 'relief' });
  $('btnHint').onclick = () => {
    const s = App.state;
    if (myMode(s) !== 'play') return;
    const a = UD.AI.hint(s, App.mySeat);
    if (!a || a.t === 'pass') { App.sel = []; toast('ヒント：ここはパスがおすすめ'); }
    else if (a.t !== 'play') toast(a.t === 'dokan' ? 'ヒント：どかん！できます' : 'ヒント：物資救援がおすすめ');
    else { App.sel = a.cards.slice(); const m = clientLegal(s, App.sel); toast('ヒント：' + (m ? C.meldName(m) : '')); }
    renderHand();
  };
  $('btnSort').onclick = () => { App.sortMode = App.sortMode === 'str' ? 'suit' : 'str'; toast(App.sortMode === 'str' ? '強さ順' : 'マーク順'); renderHand(); };
  document.addEventListener('keydown', (e) => {
    if (!$('scrGame').classList.contains('active') || e.target.tagName === 'INPUT') return;
    if (e.key === 'Enter') $('btnPlay').click();
    if (e.key === ' ') { e.preventDefault(); $('btnPass').click(); }
  });

  // ----- タイマー -----
  function updateTimer() {
    const s = App.state;
    App.seatEls.forEach((el) => { const t = el.querySelector('.timer'); if (t) t.style.background = ''; });
    if (!s || !s.deadline) return;
    const left = Math.max(0, s.deadline - now());
    const T = Math.max(1, (s.rules.turnTime || 15) * 1000 + (s.rules.timeBank || 0) * 1000);
    const frac = Math.min(1, left / T);
    const who = s.pending ? [s.pending.seat] : [s.turn];
    who.forEach((i) => {
      const t = App.seatEls[i] && App.seatEls[i].querySelector('.timer');
      if (t) {
        t.style.background = `conic-gradient(${frac < 0.3 ? '#ff4d5e' : '#f5c96a'} ${frac * 360}deg, transparent 0)`;
        t.style.webkitMask = 'radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3px))';
        t.style.mask = t.style.webkitMask;
      }
    });
    if (who.includes(App.mySeat) && left < 10000 && left > 0) {
      const sec = Math.ceil(left / 1000);
      if ($('turnMsg').dataset.sec != sec) { $('turnMsg').dataset.sec = sec; if (sec <= 5) SFX.play('tick'); }
      if (!$('turnMsg').textContent.includes('残り')) $('turnMsg').textContent += `（残り${sec}秒）`;
      else $('turnMsg').textContent = $('turnMsg').textContent.replace(/残り\d+秒/, `残り${sec}秒`);
    }
  }
  setInterval(updateTimer, 250);

  // ----- 結果 -----
  function renderResult(s) {
    const P = $('resultPanel');
    if (s.phase !== 'roundEnd' && s.phase !== 'gameEnd') { P.classList.add('hidden'); P.dataset.k = ''; return; }
    const k = s.phase + s.round;
    if (P.dataset.k === k) return;
    P.dataset.k = k;
    P.classList.remove('hidden');
    const final = s.phase === 'gameEnd';
    const sc = !!s.rules.scoring;
    const tag = (p) => (p.foul ? ' <small style="color:#ff8193">反則</small>' : '') + (p.fallen ? ' <small style="color:#ff8193">転落</small>' : '') + (p.lost ? ` <small style="color:#ff8193">${esc(p.lost)}</small>` : '');
    const ptHtml = (p, showLast) => (sc ? `<div class="pt">${sgn(p.score)}点${showLast ? `<small>${sgn(p.lastPts)}${s.finalDouble ? '（×2）' : ''}</small>` : ''}</div>` : '');
    let rows = '', note = '';
    if (!final) {
      rows = s.prevOrder.map((seat, i) => {
        const p = s.players[seat];
        return `<div class="resRow${i === 0 ? ' top' : ''}${seat === App.mySeat ? ' me' : ''}" style="animation-delay:${i * 0.12}s"><div class="pos">${i + 1}</div>${avatarHtml(p.name, p.cpu)}<div class="nm">${esc(p.name)}${tag(p)}</div><div class="tt">${esc(p.title)}</div>${ptHtml(p, true)}</div>`;
      }).join('');
      if (sc && s.rules.rounds < 99 && s.round === s.rules.rounds - 1) note = '次は最終ラウンド（スコア2倍）';
    } else if (!s.prevOrder) {
      rows = '<div class="hint" style="text-align:center">完了したラウンドがないため、順位はありません</div>';
    } else {
      rows = s.finalOrder.map((seat, i) => {
        const p = s.players[seat];
        return `<div class="resRow${i === 0 ? ' top' : ''}${seat === App.mySeat ? ' me' : ''}" style="animation-delay:${i * 0.15}s"><div class="pos">${i === 0 ? '👑' : i + 1}</div>${avatarHtml(p.name, p.cpu)}<div class="nm">${esc(p.name)}</div><div class="tt">最終：${esc(p.title)}</div>${ptHtml(p, !s.aborted)}</div>`;
      }).join('');
      note = (sc ? '合計スコアで決定' : '最後のラウンドの順位で決定') + (s.finalDouble ? '／最終ラウンドはスコア2倍' : '') + (s.aborted ? '／途中で終了したラウンドは集計外' : '');
    }
    const host = !!App.host;
    const btns = final
      ? (host ? `<button class="btn gold big" id="btnAgain">${App.mode === 'solo' ? 'ロビーに戻る' : 'ロビーに戻る（全員）'}</button>` : '<div class="hint">ホストの操作を待っています</div>') + '<button class="btn" id="btnToTitle">タイトルへ</button>'
      : host ? '<button class="btn" id="btnEndHere">ここで終了</button><button class="btn gold big" id="btnNext">次のラウンドへ</button>' : '<div class="hint">ホストが次のラウンドを開始します</div>';
    let table = '';
    if (!sc && s.titleHist && s.titleHist.length) {
      const hs = s.titleHist;
      table = `<div class="histWrap"><div class="hint" style="text-align:left;margin:10px 0 4px">直近${hs.length}ラウンドの結果</div><table class="hist"><tr><th></th>${hs.map((h) => `<th>R${h.round}</th>`).join('')}</tr>` +
        s.seatOrder.map((i) => `<tr${i === App.mySeat ? ' class="me"' : ''}><td class="hn">${esc(s.players[i].name)}</td>${hs.map((h) => { const t = h.titles[i] || ''; return `<td class="${t.includes('富豪') ? 'up' : t.includes('貧民') ? 'down' : ''}">${esc(t)}</td>`; }).join('')}</tr>`).join('') + '</table></div>';
    }
    const ruleNext = !final && s.rules.ruleChange && s.rules.ruleChange !== 'none' ? `<div class="hint" style="text-align:center;margin-top:8px">次のラウンドの前にルール変更があります（${UD.ruleValueLabel(UD.RULE_DEFS.find((d) => d.id === 'ruleChange'), s.rules.ruleChange)}）</div>` : '';
    P.innerHTML = `<div class="panel resultBox"><h2>${final ? '最終結果' : `ROUND ${s.round} 結果`}</h2>${note ? `<div class="hint" style="text-align:center;margin:-6px 0 10px">${note}</div>` : ''}${rows}${table}${ruleNext}<div class="resultBtns">${btns}</div></div>`;
    if ($('btnEndHere')) $('btnEndHere').onclick = () => {
      if (confirm(sc ? 'ここでゲームを終了して、合計スコアで最終結果を出しますか？' : 'このラウンドの順位を最終順位として終了しますか？')) App.host.endGame();
    };
    if (final) { SFX.play('fanfare'); const r = P.getBoundingClientRect(); confetti(r.width / 2, r.height * 0.3, 80); }
    if ($('btnNext')) $('btnNext').onclick = () => { App.host.next(); };
    if ($('btnAgain')) $('btnAgain').onclick = () => {
      if (App.mode === 'solo') enterLobbyFromGame();
      else Net.update({ status: 'lobby', stateJson: null, actions: null });
    };
    if ($('btnToTitle')) $('btnToTitle').onclick = quitGame;
  }

  function render() {
    const s = App.state;
    if (!s) return;
    renderSeats(s);
    renderField(s);
    renderChips(s);
    renderHand();
    layoutSeats(s); // 席の大きさ（公開手札など）が決まってから配置する
    renderResult(s);
    renderRogue(s);
    const mine = (myMode(s) !== 'wait' && myMode(s) !== 'none') || (s.phase === 'rogue' && s.rogue && s.rogue.offers[App.mySeat] && !UD.Logic.rogueDone(s, s.rogue, App.mySeat));
    if (mine && !App.wasMyTurn) SFX.play('turn');
    App.wasMyTurn = mine;
  }

  // ===== ローグライク（3択でルール獲得） =====
  const defOf = (id) => UD.RULE_DEFS.find((d) => d.id === id) || { name: id, desc: '', cat: '' };
  function renderRogue(s) {
    const P = $('rogueOverlay');
    if (s.phase !== 'rogue' || !s.rogue) { if (P.dataset.mode !== 'reveal') { P.classList.add('hidden'); P.dataset.k = ''; } return; }
    const Lg = UD.Logic, me = App.mySeat, rg = s.rogue;
    const offer = rg.offers[me], chosen = (rg.chosen[me] || []);
    const need = Lg.rogueNeed(s, rg, me), doneMe = Lg.rogueDone(s, rg, me);
    const ids = Object.keys(rg.offers);
    const done = ids.filter((i) => Lg.rogueDone(s, rg, +i)).length;
    const scope = rg.scope || 'choose';
    const key = JSON.stringify([rg.round, offer, chosen]);
    const prog = `（${done}/${ids.length}人が選択済み）`;
    if (P.dataset.k === key && !P.classList.contains('hidden')) { const pe = P.querySelector('.rogueProg'); if (pe) pe.textContent = prog; return; }
    P.dataset.k = key; P.dataset.mode = 'pick';
    P.classList.remove('hidden');
    const mine = (s.picks && s.picks[me]) || [], allL = s.picksAll || [];
    const sub = scope === 'self' ? '1つ選ぶと、あなたにだけ適用されます' : scope === 'all' ? '1つ選ぶと、全員に適用されます' : '「自分だけ」か「全員に」を選んで獲得します（不利なルールは全員に押し付けよう）';
    const cnt = need > 1 ? `<span class="rogueNeed">最下位ボーナス：${Math.min(chosen.length + 1, need)} / ${need} 個目</span>` : '';
    let h = `<div class="rogueBox"><div class="rogueTitle">ROUND ${rg.round}　ルール獲得</div>${cnt}<div class="rogueSub">${sub}（ラウンドごとに積み重なります）<span class="rogueProg">${prog}</span></div>`;
    if (offer && !doneMe) {
      h += '<div class="rogueCards">' + offer.map((id, i) => {
        const d = defOf(id);
        const btns = scope === 'choose' ? `<div class="rBtns"><span class="rBtn self" data-r="${id}" data-all="0">自分だけ</span><span class="rBtn all" data-r="${id}" data-all="1">全員に</span></div>` : '';
        return `<div class="rCard${scope === 'choose' ? ' two' : ''}"${scope === 'choose' ? '' : ` data-r="${id}" data-all="${scope === 'all' ? 1 : 0}"`} style="animation-delay:${i * 0.12}s"><div class="rCat">${esc(d.cat)}</div><div class="rName">${esc(d.name)}</div><div class="rDesc">${esc(d.desc)}</div>${btns}</div>`;
      }).join('') + '</div>';
    } else h += `<div class="rogueWait">${chosen.length ? chosen.map((x) => `「${esc(defOf(x.id).name)}」を${x.all ? '全員に適用' : '獲得'}！`).join('<br>') + '<br>' : ''}他のプレイヤーが選んでいます…</div>`;
    if (chosen.length && !doneMe) h += `<div class="rogueMine"><b>今回</b>${chosen.map((x) => `<span>${esc(defOf(x.id).name)}${x.all ? '（全員）' : ''}</span>`).join('')}</div>`;
    if (mine.length) h += `<div class="rogueMine"><b>自分だけ</b>${mine.map((id) => `<span>${esc(defOf(id).name)}</span>`).join('')}</div>`;
    if (allL.length) h += `<div class="rogueMine all"><b>全員に適用中</b>${allL.map((id) => `<span>${esc(defOf(id).name)}</span>`).join('')}</div>`;
    P.innerHTML = h + '</div>';
    P.querySelectorAll('[data-r]').forEach((b) => (b.onclick = (ev) => {
      ev.stopPropagation();
      if (P.dataset.sent === key) return;
      P.dataset.sent = key;
      SFX.play('select');
      (b.closest('.rCard') || b).classList.add('picked');
      sendAction({ t: 'rogue', v: b.dataset.r, all: b.dataset.all === '1' });
    }));
  }
  async function rogueReveal(e, s) {
    const P = $('rogueOverlay');
    P.dataset.mode = 'reveal';
    P.classList.remove('hidden');
    let k = 0;
    const rows = Object.entries(e.picks).map(([i, l]) => {
      const p = s.players[i];
      return [].concat(l).map((x) => `<div class="rvRow${+i === App.mySeat ? ' me' : ''}" style="animation-delay:${k++ * 0.15}s"><span class="rvName">${esc(p.name)}</span><span class="rvRule">${esc(defOf(x.id || x).name)}</span><span class="rvCnt${x.all ? ' all' : ''}">${x.all ? '全員に' : '★' + (s.picks[i] || []).length}</span></div>`).join('');
    }).join('');
    P.innerHTML = `<div class="rogueBox"><div class="rogueTitle">獲得したルール</div>${rows}</div>`;
    SFX.play('fanfare');
    await wait(2600 + Math.max(0, k - s.n) * 300);
    P.dataset.mode = ''; P.dataset.k = '';
    P.classList.add('hidden');
  }

  // ===== （？）直近のローカルルール =====
  const FX2RULE = { revolution: 'revolution', seqrev: 'seqRevolution', coup: 'coup', nanasan: 'nanasan', jokerRev: 'jokerPairRev', omen: 'omen', religion: 'shukyo', abs: 'zettaiRev',
    oikaku: 'oikaku', yuugou: 'yuugou', taepodong: 'taepodong', daikakumei: 'daikakumei', revDelay: 'revDelay', revApply: 'revDelay', revLock: 'superRev', eight: 'eightCut',
    strongEight: 'strongEight', sandstorm: 'sandstorm', ambulance: 'ambulance', rokurokubi: 'rokurokubi', spade3: 'spade3', emperor: 'emperor', shitagiri: 'shitagiri',
    revNagashi: 'revNagashi', four: 'fourCut', qcut: 'qCut', five: 'fiveCut', six: 'sixCut', seven: 'sevenCut', igen: 'igen', bet: 'nineBet', eleven: 'elevenBack',
    strong11: 'strong11', twoBack: 'twoBack', sixBack: 'sixBack', skip: 'fiveSkip', tenSkip: 'tenSkip', reverse: 'nineReverse', qReverse: 'qReverse', kReverse: 'kReverse',
    give: 'sevenPass', nineReturn: 'nineReturn', discard: 'tenDiscard', attach: 'sevenAttach', bomber: 'queenBomber', bloody: 'bloodyMary', death: 'death', thief: 'thief',
    sentence: 'deathSentence', countdown: 'countdown', redFive: 'redFive', fiveColor: 'fiveColor', damian: 'damian', satan: 'satan', blackDraw: 'blackSevenDraw',
    lucky: 'luckySeven', shuffle: 'nineShuffle', galaxy: 'galaxy', zombie: 'zombie', salvage: 'salvage', qLove: 'qLove', qUnlock: 'qUnlock', kingPastor: 'kingPastor',
    privilege: 'kingPrivilege', reKing: 'reKing', nero: 'nero', arthur: 'arthur', blackMarket: 'blackMarket', aTax: 'aTax', nextAce: 'nextAce', tyrant: 'tyrant',
    assassin: 'assassin', jokerReturn: 'jokerReturn', catapult: 'catapult', guerrilla: 'guerrilla', down: 'downNumber', shibari: 'shibari', colorShibari: 'colorShibari',
    numShibari: 'numShibari', kataShibari: 'kataShibari', gekiShibari: 'gekiShibari' };
  const MSG2RULE = { '4止め': 'fourStop', '7カウンター': 'sevenCounter', '10返し': 'tenReturn', 'スペード返し': 'spadeReturn', '天変地異': 'tenpen', '下克上': 'gekokujo',
    'モノポリー': 'monopoly', 'どかん！': 'dokan', '物資救援': 'relief', '独占禁止法': 'dokkinhou', '取引': 'torihiki', '脱税発覚': 'datsuzei', '伏せ交換': 'fuseKoukan',
    'ギロチン時計': 'guillotine', '一斉交換': 'exchangeOrder', 'ネロ': 'nero', '闇市': 'blackMarket', 'シーフ': 'thief', '王の特権': 'kingPrivilege', '赤い5': 'redFive',
    '死の宣告': 'deathSentence', '9賭け': 'nineBet', '9シャッフル': 'nineShuffle', '銀河鉄道': 'galaxy', 'キング牧師': 'kingPastor', 'A税収': 'aTax', '暴君': 'tyrant',
    'Re:KING': 'reKing', '黒7': 'blackSevenDraw', 'DEATH': 'death', 'ブラッディメアリ': 'bloodyMary', '都落ち': 'miyakoochi', '京落ち': 'kyouochi', 'ダミアン': 'damian',
    '終焉のカウントダウン': 'countdown', 'ゲーム無効': 'datsuzeiPenalty', 'ジャンヌダルク': 'jeanne', '7付け': 'sevenAttach', 'ラッキーセブン': 'luckySeven' };
  function explain(key, s) {
    if (key.startsWith('c:')) {
      const c = (s.rules.custom || []).find((x) => (x.name || '自作ルール') === key.slice(2));
      return { title: '★' + key.slice(2), desc: c ? UD.customText(c) : '自作ルール' };
    }
    const id = FX2RULE[key] || MSG2RULE[key] || key;
    const d = UD.RULE_DEFS.find((x) => x.id === id);
    if (d) return { title: d.name, desc: d.desc, id };
    return null;
  }
  function noteRule(e, s) {
    const items = [];
    const add = (it) => { if (it && !items.some((x) => x.title === it.title)) items.push(it); };
    if (e.type === 'fx') (e.fx || []).forEach((k) => add(explain(k, s)));
    else if (e.type === 'msg') add(explain(e.t, s));
    else if (e.type === 'bomber') add(explain('bomber', s));
    else if (e.type === 'fall' || e.type === 'lose') add(explain(e.reason, s) || ((s.rules.custom || []).some((c) => c.name === e.reason) ? explain('c:' + e.reason, s) : null));
    else if (e.type === 'foul') add({ title: '禁止上がり（' + e.reason + '）', desc: `最後の1手に「${e.reason}」を含んだため反則負け（最下位）。` });
    else if (e.type === 'roguePicked') Object.entries(e.picks).forEach(([i, l]) => [].concat(l).forEach((x) => { const d = defOf(x.id || x); add({ title: `${s.players[i].name}：${d.name}${x.all ? '（全員に適用）' : ''}`, desc: d.desc }); }));
    if (!items.length) return;
    App.ruleHist = App.ruleHist || [];
    const who = e.seat != null && e.seat >= 0 ? s.players[e.seat] && s.players[e.seat].name : e.from != null && s.players[e.from] ? s.players[e.from].name : '';
    let g = App.ruleHist[App.ruleHist.length - 1];
    if (!g || g.batch !== App.histBatch) { g = { batch: App.histBatch, round: s.round, who, items: [] }; App.ruleHist.push(g); }
    items.forEach((it) => { if (!g.items.some((x) => x.title === it.title)) g.items.push(it); });
    if (!g.who && who) g.who = who;
    if (App.ruleHist.length > 12) App.ruleHist.shift();
    $('btnHelp').classList.add('new');
  }
  function openHelp() {
    const s = App.state;
    const H = (App.ruleHist || []).slice().reverse();
    let h = '';
    if (!H.length) h += '<div class="pdesc">まだローカルルールは発動していません。</div>';
    H.slice(0, 6).forEach((g, gi) => {
      h += `<div class="hGroup${gi === 0 ? ' latest' : ''}"><div class="hHead">${gi === 0 ? '<b>直近</b>' : ''}ROUND ${g.round}${g.who ? '　' + esc(g.who) : ''}</div>` +
        g.items.map((it) => `<div class="hItem"><div class="hName">${esc(it.title)}</div><div class="hDesc">${esc(it.desc)}</div></div>`).join('') + '</div>';
    });
    if (s && ((s.picks && Object.keys(s.picks).length) || (s.picksAll && s.picksAll.length))) {
      h += '<div class="hGroup"><div class="hHead"><b>ローグライクで獲得したルール</b></div>';
      if (s.picksAll && s.picksAll.length) h += `<div class="hItem"><div class="hName">全員に適用中</div><div class="hDesc">${s.picksAll.map((id) => esc(defOf(id).name)).join('・')}</div></div>`;
      h += s.players.map((p, i) => {
        const l = (s.picks && s.picks[i]) || [];
        return `<div class="hItem"><div class="hName">${esc(p.name)}（★${l.length}）</div><div class="hDesc">${l.map((id) => esc(defOf(id).name)).join('・') || 'なし'}</div></div>`;
      }).join('') + '</div>';
    }
    $('helpBody').innerHTML = h;
    $('helpModal').classList.remove('hidden');
    $('btnHelp').classList.remove('new');
  }
  $('btnHelp').onclick = openHelp;
  $('btnHelpClose').onclick = () => $('helpModal').classList.add('hidden');

  // ===== 演出 =====
  function centerOf(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function seatCenter(i) {
    if (i === 'pile') return centerOf($('field'));
    if (i === 'discard') { const c = centerOf($('field')); return { x: c.x + 160, y: c.y - 40 }; }
    if (i === 'out') return { x: innerWidth + 80, y: innerHeight * 0.2 };
    if (i === App.mySeat) { const r = $('hand').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    const el = App.seatEls[i];
    return el ? centerOf(el) : { x: innerWidth / 2, y: innerHeight / 2 };
  }
  function flyOne(id, from, to, opts) {
    opts = opts || {};
    const el = cardEl(id);
    el.classList.add('fly');
    el.style.setProperty('--cw', (opts.cw || 64) + 'px');
    $('fxLayer').appendChild(el);
    const w = opts.cw || 64, h = w * 1.42;
    const anim = el.animate([
      { transform: `translate(${from.x - w / 2}px, ${from.y - h / 2}px) rotate(${opts.r0 || 0}deg) scale(${opts.s0 || 1})`, opacity: 1 },
      { transform: `translate(${(from.x + to.x) / 2 - w / 2}px, ${Math.min(from.y, to.y) - 60 - h / 2}px) rotate(${(opts.r1 || 0) / 2}deg) scale(1.25)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${to.x - w / 2}px, ${to.y - h / 2}px) perspective(600px) rotateX(${opts.tilt === false ? 0 : 40}deg) rotate(${opts.r1 || 0}deg) scale(${opts.s1 || 0.9})`, opacity: opts.fade ? 0 : 1 },
    ], { duration: opts.dur || 420, easing: 'cubic-bezier(.3,.7,.3,1)', delay: opts.delay || 0, fill: 'both' });
    return anim.finished.then(() => el.remove());
  }
  async function flyCards(seat, cards, s) {
    const to = centerOf($('field'));
    const froms = cards.map((id) => {
      if (seat === App.mySeat) {
        const h = document.querySelector(`#hand .card[data-id="${id}"]`);
        if (h) return centerOf(h);
        if (App.opt && App.opt.rects[id]) return App.opt.rects[id];
        if (App.leaveRects && App.leaveRects[id]) return App.leaveRects[id];
      }
      return seatCenter(seat);
    });
    shiftField();
    const fcw = parseFloat(getComputedStyle($('field')).getPropertyValue('--fcw')) || 80;
    const ps = cards.map((id, i) => flyOne(id, froms[i], { x: to.x + (i - (cards.length - 1) / 2) * fcw * 0.58, y: to.y }, { cw: fcw, delay: i * 40, tilt: false, s1: 1, r1: (Math.random() - 0.5) * 10, dur: 360 }));
    await Promise.all(ps);
    const f = $('field');
    f.appendChild(meldEl(cards, 0, 1));
    f.dataset.k = '__anim';
    ring(to.x, to.y, '#fff', 120);
  }
  function banner(text, sub, color, small, dur) {
    const b = document.createElement('div');
    b.className = 'banner' + (small ? ' small' : '');
    b.style.setProperty('--bc', color || '#ffd36b');
    if (dur) b.style.animationDuration = dur + 'ms';
    b.innerHTML = `<div class="bt">${esc(text)}</div>${sub ? `<div class="bs">${esc(sub)}</div>` : ''}`;
    $('fxLayer').appendChild(b);
    setTimeout(() => b.remove(), dur || 1500);
  }
  function flash(color) {
    const f = $('flash');
    f.style.background = color;
    f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
  }
  function tableFx(cls) {
    const t = $('table3d');
    t.classList.remove('shake', 'spin'); void t.offsetWidth; t.classList.add(cls);
    setTimeout(() => t.classList.remove(cls), 1500);
  }
  function slash() {
    const s = document.createElement('div');
    s.className = 'slash';
    $('fxLayer').appendChild(s);
    setTimeout(() => s.remove(), 600);
  }
  function ring(x, y, color, size) {
    const r = document.createElement('div');
    r.className = 'ring';
    r.style.left = x + 'px'; r.style.top = y + 'px';
    r.style.width = r.style.height = (size || 200) + 'px';
    r.style.setProperty('--bc', color);
    $('fxLayer').appendChild(r);
    setTimeout(() => r.remove(), 850);
  }
  function confetti(x, y, n) {
    const cols = ['#ffd36b', '#ff5a7a', '#7ee3ff', '#9cff8a', '#d49bff', '#fff'];
    for (let i = 0; i < (n || 40); i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      p.style.left = x + 'px'; p.style.top = y + 'px';
      p.style.background = cols[i % cols.length];
      const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 260;
      p.style.setProperty('--x', Math.cos(a) * d + 'px');
      p.style.setProperty('--y', Math.sin(a) * d + 120 + 'px');
      p.style.setProperty('--r', Math.random() * 1080 - 540 + 'deg');
      p.style.setProperty('--d', 1.2 + Math.random() * 0.8 + 's');
      $('fxLayer').appendChild(p);
      setTimeout(() => p.remove(), 2100);
    }
  }
  function bubble(seat, text, cls) {
    const el = App.seatEls[seat];
    if (!el) return;
    const b = document.createElement('div');
    b.className = 'bubble ' + (cls || '');
    b.textContent = text;
    el.appendChild(b);
    setTimeout(() => b.remove(), 1450);
  }
  async function flyMove(e) {
    const a = seatCenter(e.from), b = seatCenter(e.to);
    const ps = [];
    const mine = e.from === App.mySeat;
    const faceUp = e.cards && (mine || e.to === 'discard' || e.to === 'out' || e.from === 'discard');
    for (let i = 0; i < Math.min(e.n, 5); i++) {
      const id = e.cards ? e.cards[i] : null;
      const from = mine && id && App.leaveRects && App.leaveRects[id] ? App.leaveRects[id] : a;
      ps.push(flyOne(faceUp ? id : null, from, b, { cw: 44, delay: i * 80, tilt: false, s1: 0.7, fade: true, dur: 480, r1: e.to === 'out' ? 200 : 0 }));
    }
    await Promise.all(ps);
  }

  async function fxShow(key) {
    if (key.startsWith('c:')) {
      SFX.play('fx'); flash('rgba(197,139,255,.35)');
      banner('★' + key.slice(2), 'CUSTOM RULE', '#c58bff', true, 1200);
      await wait(850);
      return;
    }
    const d = UD.FX_INFO[key];
    if (!d) return;
    const [t, sub, col, kind] = d;
    if (kind === 'big') {
      SFX.play('revolution'); flash(col); tableFx('shake'); banner(t, sub, col, false, 1600);
      await wait(1150);
    } else if (kind === 'cut') {
      SFX.play('cut'); slash(); flash('rgba(160,255,255,.5)'); banner(t, sub, col, false, 1300);
      await wait(950);
    } else if (kind === 'rev') {
      SFX.play('fx'); tableFx('spin'); banner(t, sub, col, true, 1200);
      await wait(900);
    } else {
      SFX.play('fx'); banner(t, sub, col, kind !== 'mid', 1100);
      await wait(800);
    }
  }

  async function animateEvent(e, s) {
    const nm = (i) => (s.players[i] ? s.players[i].name : '?');
    switch (e.type) {
      case 'round': {
        $('resultPanel').classList.add('hidden'); $('resultPanel').dataset.k = '';
        $('pendPanel').classList.add('hidden');
        await wait(250);
        $('field').innerHTML = ''; $('field').dataset.k = ''; $('fieldName').textContent = '';
        $('felt').classList.remove('rev', 'eb');
        banner(`ROUND ${e.round}`, 'DEAL', '#7ee3ff', false, 1500);
        const c = centerOf($('field'));
        const ps = [];
        for (let k = 0; k < 4; k++) for (let i = 0; i < s.n; i++) {
          ps.push(flyOne(null, c, seatCenter(i), { cw: 44, delay: (k * s.n + i) * 45, tilt: false, s0: 0.8, s1: 0.7, fade: true, dur: 380 }));
          setTimeout(() => SFX.play('deal'), (k * s.n + i) * 45);
        }
        $('hand').innerHTML = '';
        App.prevHand = new Set();
        renderHand(s, { deal: true });
        await Promise.all(ps);
        await wait(300);
        break;
      }
      case 'start':
        toast(`${nm(e.seat)} からスタート${e.card ? `（${C.cardLabel(e.card)}を含めて出す）` : ''}`);
        await wait(300);
        break;
      case 'play':
        SFX.play('card');
        await flyCards(e.seat, e.cards, s);
        if (e.left === 1) bubble(e.seat, 'のこり1枚！', 'skip');
        break;
      case 'fx':
        for (const k of e.fx || []) await fxShow(k);
        renderField(s);
        break;
      case 'msg':
        SFX.play(e.big ? 'revolution' : 'fx');
        if (e.big) { flash(e.c); tableFx('shake'); }
        banner(e.t, e.sub, e.c, !e.big, e.big ? 1500 : 1100);
        await wait(e.big ? 1150 : 650);
        break;
      case 'move':
        SFX.play('deal');
        await flyMove(e);
        break;
      case 'pass':
        SFX.play('pass'); bubble(e.seat, e.g != null ? `パス（ギロチン${e.g}）` : 'パス', 'pass');
        await wait(260);
        break;
      case 'skipped':
        bubble(e.seat, 'SKIP', 'skip');
        await wait(300);
        break;
      case 'seats':
        layoutSeats(s);
        await wait(500);
        break;
      case 'clear':
        SFX.play('clear');
        $('field').querySelectorAll('.meld').forEach((m) => m.classList.add('sweep'));
        await wait(520);
        $('field').innerHTML = ''; $('field').dataset.k = '';
        break;
      case 'bomber': {
        SFX.play('bomb'); flash('rgba(255,120,40,.7)'); tableFx('shake');
        banner('12ボンバー', '指定：' + e.ranks.map(C.label).join('・'), '#ff7a2f', false, 1500);
        Object.keys(e.hits || {}).forEach((i) => { const c = seatCenter(+i); ring(c.x, c.y, '#ff7a2f', 220); bubble(+i, `-${e.hits[i]}枚`, 'skip'); });
        await wait(1200);
        break;
      }
      case 'finish': {
        SFX.play('finish');
        const c = seatCenter(e.seat);
        confetti(c.x, c.y, 50);
        banner(`${e.place}位 上がり！`, nm(e.seat), '#ffd36b', true, 1500);
        await wait(1200);
        break;
      }
      case 'foul':
        SFX.play('bad'); flash('rgba(255,0,40,.5)');
        banner('反則上がり', `${nm(e.seat)}（${e.reason}）・最下位`, '#ff3355', true, 1500);
        await wait(1200);
        break;
      case 'lose':
        SFX.play('bad'); flash('rgba(120,0,40,.6)'); tableFx('shake');
        banner('敗北', `${nm(e.seat)}・${e.reason}`, '#ff3355', true, 1500);
        await wait(1200);
        break;
      case 'fall':
        SFX.play('bad'); flash('rgba(120,0,200,.45)'); tableFx('shake');
        banner(e.reason || '都落ち', `${nm(e.seat)}・大貧民へ転落`, '#b06bff', true, 1500);
        await wait(1200);
        break;
      case 'roundEnd':
        await wait(300);
        break;
      case 'rogueStart':
        $('resultPanel').classList.add('hidden'); $('resultPanel').dataset.k = '';
        banner('ROGUE PICK', `ROUND ${e.round} ルール獲得`, '#c58bff', false, 1400);
        SFX.play('fx');
        await wait(900);
        break;
      case 'roguePicked':
        await rogueReveal(e, s);
        break;
    }
  }

  // ----- ログ -----
  function addLog(e, s) {
    try { noteRule(e, s); } catch (err) { console.warn(err); }
    const nm = (i) => (s.players[i] ? s.players[i].name : '?');
    const fxn = (k) => (k.startsWith('c:') ? '★' + k.slice(2) : UD.FX_INFO[k] ? UD.FX_INFO[k][0] : k);
    let t = '';
    switch (e.type) {
      case 'round': t = `━━ ROUND ${e.round} ━━`; break;
      case 'play': t = `${nm(e.seat)}：${e.name}`; break;
      case 'fx': t = `　【${e.fx.map(fxn).join('・')}】`; break;
      case 'msg': t = `◆ ${e.t}${e.sub ? '：' + e.sub : ''}`; break;
      case 'pass': t = `${nm(e.seat)}：パス`; break;
      case 'clear': t = '― 場が流れた ―'; break;
      case 'finish': t = `★ ${nm(e.seat)} ${e.place}位で上がり`; break;
      case 'foul': t = `✖ ${nm(e.seat)} 反則上がり（${e.reason}）`; break;
      case 'lose': t = `✖ ${nm(e.seat)} 敗北（${e.reason}）`; break;
      case 'fall': t = `✖ ${nm(e.seat)} ${e.reason}`; break;
      case 'bomber': t = `${nm(e.seat)}：12ボンバー（${e.ranks.map(C.label).join('・')}）`; break;
      case 'give': t = `${nm(e.from)} → ${nm(e.to)}：${e.count}枚渡した`; break;
      case 'tribute': t = `${nm(e.from)} → ${nm(e.to)}：${e.count}枚献上`; break;
      case 'exchange': t = `${nm(e.from)} → ${nm(e.to)}：${e.count}枚返却`; break;
      case 'discard': t = `${nm(e.seat)}：${e.cards.length}枚捨てた`; break;
      case 'skipped': t = `${nm(e.seat)}：スキップ`; break;
      default: return;
    }
    App.log.push(t);
    if (App.log.length > 150) App.log.shift();
    const box = $('logBox');
    const d = document.createElement('div');
    d.textContent = t;
    box.appendChild(d);
    while (box.children.length > 150) box.firstChild.remove();
    box.scrollTop = box.scrollHeight;
  }

  // ----- HUD -----
  $('btnLog').onclick = () => $('logBox').classList.toggle('hidden');
  $('btnRuleView').onclick = () => (App.state ? openRules(App.state.rules, 'view', statePlayers(App.state)) : openRules(App.rules, 'view', lobbyPlayers()));
  function setSkin(v) {
    App.skin = v;
    try { localStorage.setItem('ud_skin', v); } catch (e) {}
    document.body.classList.toggle('skinClassic', v === 'classic');
    if ($('selSkin')) $('selSkin').value = v;
    if (App.state && $('scrGame').classList.contains('active')) { $('hand').innerHTML = ''; $('field').innerHTML = ''; $('field').dataset.k = ''; App.seatEls.forEach((el) => el.querySelectorAll('.fan,.openHand').forEach((x) => (x.innerHTML = ''))); render(); }
    document.querySelectorAll('#bgCards .card').forEach((el) => { const id = el.dataset.id; const n = cardEl(id); n.className += ' bgCard'; n.style.cssText = el.style.cssText; el.replaceWith(n); });
  }
  if ($('selSkin')) $('selSkin').onchange = (e) => setSkin(e.target.value);
  if ($('btnSkin')) $('btnSkin').onclick = () => { setSkin(App.skin === 'classic' ? 'simple' : 'classic'); toast(App.skin === 'classic' ? 'トランプ：クラシック' : 'トランプ：シンプル'); };
  document.body.classList.toggle('skinClassic', App.skin === 'classic');
  if ($('selSkin')) $('selSkin').value = App.skin;
  $('btnMute').textContent = SFX.muted ? '🔇' : '🔊';
  $('btnMute').onclick = () => { $('btnMute').textContent = SFX.toggle() ? '🔇' : '🔊'; };
  async function quitGame() {
    if (App.mode === 'online') {
      if (App.isHost && !confirm('ホストが退出するとルームが閉じられます。退出しますか？')) return;
      await Net.leave(App.isHost);
    }
    backToTitle();
  }
  $('btnQuit').onclick = () => {
    const s = App.state;
    if (App.host && s && (s.phase === 'play' || s.phase === 'exchange' || s.phase === 'roundEnd')) {
      if (confirm('ゲームを終了して最終結果を表示しますか？\n（進行中のラウンドは集計されません）')) { App.host.endGame(); return; }
    }
    if (App.mode === 'solo') {
      if (!confirm('ロビーに戻りますか？')) return;
      enterLobbyFromGame();
      return;
    }
    quitGame();
  };

  // ===== ルールコード／自作ルールコード =====
  const b64 = (u8) => { let t = ''; u8.forEach((x) => (t += String.fromCharCode(x))); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = (str) => { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; const t = atob(str); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
  async function encodeCode(prefix, obj) {
    const json = JSON.stringify(obj);
    try {
      if (window.CompressionStream) {
        const st = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        return `${prefix}Z.${b64(new Uint8Array(await new Response(st).arrayBuffer()))}`;
      }
    } catch (e) { /* 圧縮できない環境 */ }
    return `${prefix}.${b64(new TextEncoder().encode(json))}`;
  }
  async function decodeCode(prefix, code) {
    code = (code || '').replace(/\s+/g, '');
    if (!code.startsWith(prefix)) throw new Error('コードの種類が違います');
    const rest = code.slice(prefix.length);
    let json;
    if (rest.startsWith('Z.')) {
      const st = new Blob([unb64(rest.slice(2))]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      json = await new Response(st).text();
    } else if (rest.startsWith('.')) json = new TextDecoder().decode(unb64(rest.slice(1)));
    else throw new Error('コードが読み取れません');
    return JSON.parse(json);
  }
  // 通常ルール：初期値から変えた項目だけ（個別設定と自作ルールは含めない）
  function ruleDiff(r) {
    const def = UD.defaultRules(), o = {};
    UD.RULE_DEFS.forEach((d) => { if (r[d.id] !== def[d.id]) o[d.id] = r[d.id]; });
    return o;
  }
  const RULE_PREFIX = 'UDR1', CUSTOM_PREFIX = 'UDC1';
  // ルールコード：オフラインで使える圧縮コード（数字＋英大文字・最大31文字）
  async function makeRuleCode(r) { return { code: UD.Code.encodeRules(r), short: true }; }
  async function makeCustomCode(list) { return { code: UD.Code.encodeCustom(list), short: true }; }
  async function readRuleCode(code, base) {
    const t = String(code || '').trim();
    let diff;
    if (t.startsWith(RULE_PREFIX)) diff = await decodeCode(RULE_PREFIX, t);
    else {
      const keep = {}; UD.Code.NOCODE.forEach((id) => (keep[id] = base[id]));
      return UD.normalizeRules(Object.assign(UD.defaultRules(), keep, UD.Code.decodeRules(t), { indiv: base.indiv, custom: base.custom }));
    }
    if (!diff || typeof diff !== 'object' || Array.isArray(diff)) throw new Error('コードが読み取れません');
    return UD.normalizeRules(Object.assign(UD.defaultRules(), diff, { indiv: base.indiv, custom: base.custom }));
  }
  async function readCustomCode(code) {
    const t = String(code || '').trim();
    if (!t.startsWith(CUSTOM_PREFIX)) return UD.Code.decodeCustom(t).map((c) => Object.assign(c, { id: UD.newCustom().id + Math.random().toString(36).slice(2, 4) }));
    const list = await decodeCode(CUSTOM_PREFIX, t);
    if (!Array.isArray(list)) throw new Error('コードが読み取れません');
    return UD.normalizeCustom(list.map((c) => Object.assign({}, c, { id: UD.newCustom().id + Math.random().toString(36).slice(2, 4) })));
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(() => true, () => false);
    return Promise.resolve(false);
  }
  // コード表示／入力ダイアログ
  function openCode(opt) {
    $('codeModal').classList.remove('hidden');
    $('codeTitle').textContent = opt.title;
    $('codeDesc').textContent = opt.desc;
    const ta = $('codeText');
    ta.value = opt.value || '';
    ta.readOnly = !!opt.readOnly;
    ta.placeholder = opt.readOnly ? '' : 'ここにコードを貼り付け';
    $('codeBtns').innerHTML = '';
    (opt.buttons || []).forEach((b) => {
      const el = document.createElement('button');
      el.className = 'btn' + (b.gold ? ' gold' : '');
      el.textContent = b.label;
      el.onclick = () => b.on(ta.value);
      $('codeBtns').appendChild(el);
    });
    if (opt.readOnly) { ta.focus(); ta.select(); } else setTimeout(() => ta.focus(), 50);
  }
  const closeCode = () => $('codeModal').classList.add('hidden');
  $('btnCodeClose').onclick = closeCode;
  async function showRuleCode(r, custom) {
    const res = custom ? await makeCustomCode(r.custom) : await makeRuleCode(r);
    const code = res.code;
    const ok = await copyText(code);
    $('codeText').classList.toggle('short', res.short);
    openCode({ title: custom ? '自作ルールコード' : 'ルールコード', readOnly: true, value: code,
      desc: (ok ? 'クリップボードにコピーしました。' : '下のコードをコピーしてください。') + (custom ? '自作ルール（' + r.custom.length + '個）が入っています。' : '通常ルールの設定が入っています（自作ルールと個別設定は含みません）。') +
        (custom ? '（名前はコードに含まれません）' : ''),
      buttons: [{ label: 'もう一度コピー', on: (v) => copyText(v).then((k) => toast(k ? 'コピーしました' : 'コピーできませんでした')) }, { label: '閉じる', gold: true, on: closeCode }] });
  }
  function askRuleCode(custom, apply) {
    $('codeText').classList.remove('short');
    openCode({ title: custom ? '自作ルールコードを読み込む' : 'ルールコードを使う', readOnly: false,
      desc: custom ? '自作ルールコードを入力してください。今ある自作ルールに追加されます。' : 'ルールコードを入力してください。通常ルールがコードの内容に置き換わります（自作ルールはそのまま）。',
      buttons: [{ label: 'キャンセル', on: closeCode }, { label: '読み込む', gold: true, on: async (v) => {
        try { await apply(v); closeCode(); } catch (e) { toast('読み込めませんでした：' + (e.message || e)); }
      } }] });
  }
  // ロビー
  $('btnCodeCopy').onclick = () => showRuleCode(App.rules || UD.normalizeRules(), false);
  $('btnCodeUse').onclick = () => askRuleCode(false, async (v) => {
    App.rules = await readRuleCode(v, App.rules || UD.normalizeRules());
    localStorage.setItem('ud_rules', JSON.stringify(App.rules));
    if (App.mode === 'online') Net.set('rulesJson', JSON.stringify(App.rules));
    renderLobby();
    toast('ルールコードを読み込みました');
  });
  // ルール設定画面
  $('btnMCodeCopy').onclick = () => showRuleCode(App.ruleDraft, false);
  $('btnMCodeUse').onclick = () => askRuleCode(false, async (v) => {
    App.ruleDraft = await readRuleCode(v, App.ruleDraft);
    renderRuleList();
    toast('ルールコードを読み込みました（決定で確定）');
  });
})();
