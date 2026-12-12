'use strict';

/* =========================================================================
   Solitario (Klondike) — terza modalità di TARDIS vs Dalek.
   Interamente DOM + CSS (niente canvas): ogni carta è un <div> posizionato
   in assoluto con transform, così spostamenti e distribuzione sono animati
   via CSS transition. Input unificato mouse/touch con Pointer Events.
   Nessuna dipendenza esterna; le immagini delle carte sono in assets/cards
   (generate con scripts/generate_cards.py).
   ========================================================================= */

window.Solitaire = (() => {
  const SUITS = ['H', 'D', 'C', 'S'];          // cuori, quadri, fiori, picche
  const SUIT_SYMBOLS = ['♥', '♦', '♣', '♠'];
  const BACKS = {
    blu: { label: 'TARDIS blu', src: 'assets/cards/back-blu.webp' },
    rosso: { label: 'Dalek rosso', src: 'assets/cards/back-rosso.webp' },
  };
  const CARD_RATIO = 406 / 300;                 // altezza / larghezza immagini
  const KEYS = {
    back: 'twd-sol-back',
    draw: 'twd-sol-draw',
    save: 'twd-sol-save',
    wins: 'twd-sol-wins',
    bestTime: (d) => `twd-sol-best-time-${d}`,
    bestScore: (d) => `twd-sol-best-score-${d}`,
  };

  const suitOf = (id) => Math.floor(id / 13);
  const rankOf = (id) => (id % 13) + 1;
  const isRed = (id) => suitOf(id) < 2;
  const frontSrc = (id) => `assets/cards/${rankOf(id)}${SUITS[suitOf(id)]}.webp`;
  const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const $ = (id) => document.getElementById(id);
  // url() dentro una custom property CSS viene risolto rispetto al foglio di
  // stile che usa var() (css/), non alla pagina: serve un URL assoluto.
  const cssUrl = (src) => `url("${new URL(src, document.baseURI).href}")`;

  // ---------------------------------------------------------------------
  // Preferenze e record (localStorage)
  // ---------------------------------------------------------------------
  const Prefs = {
    get back() { return BACKS[localStorage.getItem(KEYS.back)] ? localStorage.getItem(KEYS.back) : 'blu'; },
    set back(v) { localStorage.setItem(KEYS.back, v); },
    get draw() { return localStorage.getItem(KEYS.draw) === '3' ? 3 : 1; },
    set draw(v) { localStorage.setItem(KEYS.draw, String(v)); },
  };

  function recordText(draw = Prefs.draw) {
    const t = Number(localStorage.getItem(KEYS.bestTime(draw)) || 0);
    const wins = Number(localStorage.getItem(KEYS.wins) || 0);
    return `${t ? fmtTime(t) : '—'} · vittorie: ${wins}`;
  }

  function hasSavedGame() {
    try {
      const s = JSON.parse(localStorage.getItem(KEYS.save) || 'null');
      return !!(s && s.piles && s.moves > 0);
    } catch { return false; }
  }

  // ---------------------------------------------------------------------
  // Stato
  // ---------------------------------------------------------------------
  let opts = {};
  let root, table, cardEls = [], slotEls = {};
  let s = null;                // { piles: {stock, waste, f[4], t[7]}, up[52], score, moves, elapsed, draw, won }
  let history = [];
  let geo = null;              // geometria calcolata da layout()
  let pos = [];                // posizione corrente di ogni carta {x, y}
  let drag = null;
  let timer = null;
  let boosted = new Set();     // carte appena spostate: z-index alto durante il volo
  let autoCompleting = false;

  const snapshot = () => JSON.stringify({ piles: s.piles, up: s.up, score: s.score, moves: s.moves });
  const save = () => { if (s && !s.won) localStorage.setItem(KEYS.save, JSON.stringify(s)); };

  function sound(name) {
    const a = opts.audio;
    if (a && typeof a[name] === 'function') a[name]();
  }

  // ---------------------------------------------------------------------
  // DOM
  // ---------------------------------------------------------------------
  function build() {
    root = $('solitaire');
    table = $('sol-table');

    const mk = (cls, extra = '') => {
      const d = document.createElement('div');
      d.className = `sol-slot ${cls}`;
      d.innerHTML = extra;
      table.appendChild(d);
      return d;
    };
    slotEls.stock = mk('slot-stock', '<span>↻</span>');
    slotEls.stock.dataset.pile = 'stock';
    slotEls.f = SUIT_SYMBOLS.map((sym, i) => {
      const el = mk('slot-foundation', `<span>${sym}</span>`);
      el.dataset.pile = `f${i}`;
      return el;
    });
    slotEls.t = Array.from({ length: 7 }, (_, i) => {
      const el = mk('slot-tableau');
      el.dataset.pile = `t${i}`;
      return el;
    });

    for (let id = 0; id < 52; id++) {
      const el = document.createElement('div');
      el.className = 'card down';
      el.dataset.id = id;
      el.style.setProperty('--front', cssUrl(frontSrc(id)));
      el.setAttribute('aria-label', `${rankOf(id)} ${SUIT_SYMBOLS[suitOf(id)]}`);
      table.appendChild(el);
      cardEls.push(el);
      pos.push({ x: 0, y: 0 });
    }

    table.addEventListener('pointerdown', onDown);
    table.addEventListener('pointermove', onMove);
    table.addEventListener('pointerup', onUp);
    table.addEventListener('pointercancel', onCancel);
    table.addEventListener('contextmenu', (e) => e.preventDefault());

    $('sol-btn-menu').addEventListener('click', () => close());
    $('sol-btn-new').addEventListener('click', () => { sound('select'); newGame(); });
    $('sol-btn-undo').addEventListener('click', undo);
    $('sol-btn-back').addEventListener('click', () => setBack(Prefs.back === 'blu' ? 'rosso' : 'blu'));
    $('sol-btn-mute').addEventListener('click', () => { if (opts.toggleMute) opts.toggleMute(); updateMute(); });
    $('sol-btn-auto').addEventListener('click', autoComplete);
    $('sol-win-new').addEventListener('click', () => { sound('select'); newGame(); });
    $('sol-win-menu').addEventListener('click', () => close());

    window.addEventListener('resize', () => { if (isOpen()) layout(true); });
    window.addEventListener('keydown', (e) => {
      if (!isOpen()) return;
      if ((e.key === 'z' && (e.ctrlKey || e.metaKey)) || e.key === 'u' || e.key === 'Backspace') {
        e.preventDefault();
        undo();
      }
    });
    document.addEventListener('visibilitychange', save);
    window.addEventListener('pagehide', save);
  }

  const isOpen = () => root && !root.classList.contains('hidden');

  function setBack(name) {
    if (!BACKS[name]) return;
    Prefs.back = name;
    if (root) root.style.setProperty('--card-back', cssUrl(BACKS[name].src));
    const b = $('sol-btn-back');
    if (b) b.style.backgroundImage = cssUrl(BACKS[name].src);
    document.querySelectorAll('.back-option').forEach((o) => {
      const active = o.dataset.back === name;
      o.classList.toggle('active', active);
      o.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    sound('select');
  }

  function updateMute() {
    const a = opts.audio;
    $('sol-btn-mute').textContent = a && a.muted ? '🔇' : '🔊';
  }

  function preload() {
    const srcs = Object.values(BACKS).map((b) => b.src);
    for (let id = 0; id < 52; id++) srcs.push(frontSrc(id));
    srcs.forEach((src) => { const i = new Image(); i.src = src; });
  }

  // ---------------------------------------------------------------------
  // Partita
  // ---------------------------------------------------------------------
  function newGame() {
    const deck = Array.from({ length: 52 }, (_, i) => i);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    s = {
      piles: { stock: [], waste: [], f: [[], [], [], []], t: [[], [], [], [], [], [], []] },
      up: new Array(52).fill(false),
      score: 0, moves: 0, elapsed: 0, draw: Prefs.draw, won: false,
    };
    const order = [];
    for (let row = 0; row < 7; row++) {
      for (let col = row; col < 7; col++) {
        const id = deck.pop();
        s.piles.t[col].push(id);
        order.push(id);
        if (col === row) s.up[id] = true;
      }
    }
    s.piles.stock = deck;
    history = [];
    hideWin();
    sound('shuffle');

    // Animazione di distribuzione: tutte le carte partono dal mazzo.
    computeGeometry();
    cardEls.forEach((el) => { el.classList.add('no-anim'); });
    for (let id = 0; id < 52; id++) {
      pos[id] = { x: geo.stockX, y: geo.topY };
      cardEls[id].style.transform = `translate(${geo.stockX}px, ${geo.topY}px)`;
      cardEls[id].classList.toggle('up', false);
      cardEls[id].classList.toggle('down', true);
    }
    void table.offsetWidth;
    cardEls.forEach((el) => el.classList.remove('no-anim'));
    order.forEach((id, k) => { cardEls[id].style.transitionDelay = `${k * 22}ms`; });
    layout();
    setTimeout(() => cardEls.forEach((el) => { el.style.transitionDelay = ''; }), order.length * 22 + 400);
    save();
    updateStats();
  }

  function pileRef(name) {
    if (name === 'stock' || name === 'waste') return s.piles[name];
    return s.piles[name[0]][Number(name.slice(1))];
  }

  function locate(id) {
    const p = s.piles;
    if (p.stock.includes(id)) return { name: 'stock', index: p.stock.indexOf(id) };
    if (p.waste.includes(id)) return { name: 'waste', index: p.waste.indexOf(id) };
    for (let i = 0; i < 4; i++) if (p.f[i].includes(id)) return { name: `f${i}`, index: p.f[i].indexOf(id) };
    for (let i = 0; i < 7; i++) if (p.t[i].includes(id)) return { name: `t${i}`, index: p.t[i].indexOf(id) };
    return null;
  }

  // Le carte che si possono prendere partendo da `id` (null se non movibili).
  function movableFrom(id) {
    const loc = locate(id);
    if (!loc || !s.up[id]) return null;
    const pile = pileRef(loc.name);
    if (loc.name === 'stock') return null;
    if (loc.name === 'waste' || loc.name[0] === 'f') {
      return loc.index === pile.length - 1 ? { loc, cards: [id] } : null;
    }
    return { loc, cards: pile.slice(loc.index) };
  }

  function canDrop(cards, target) {
    const pile = pileRef(target);
    const lead = cards[0];
    const top = pile[pile.length - 1];
    if (target[0] === 'f') {
      if (cards.length !== 1) return false;
      if (top === undefined) return rankOf(lead) === 1;
      return suitOf(top) === suitOf(lead) && rankOf(lead) === rankOf(top) + 1;
    }
    if (target[0] === 't') {
      if (top === undefined) return rankOf(lead) === 13;
      return s.up[top] && isRed(top) !== isRed(lead) && rankOf(lead) === rankOf(top) - 1;
    }
    return false;
  }

  function startTimer() {
    if (timer) return;
    timer = setInterval(() => {
      if (!s || s.won || s.moves === 0 || document.hidden || !isOpen()) return;
      s.elapsed++;
      updateStats();
      if (s.elapsed % 10 === 0) save();
    }, 1000);
  }

  function commit(prev) {
    history.push(prev);
    if (history.length > 300) history.shift();
    s.moves++;
    save();
    updateStats();
    checkWin();
  }

  function moveCards(from, cards, to) {
    const prev = snapshot();
    const src = pileRef(from);
    src.splice(src.length - cards.length, cards.length);
    pileRef(to).push(...cards);

    // Punteggio in stile classico
    if (to[0] === 'f') s.score += 10;
    if (from === 'waste' && to[0] === 't') s.score += 5;
    if (from[0] === 'f' && to[0] === 't') s.score = Math.max(0, s.score - 15);

    // Scopre automaticamente la nuova carta in cima alla colonna
    if (from[0] === 't' && src.length && !s.up[src[src.length - 1]]) {
      s.up[src[src.length - 1]] = true;
      s.score += 5;
      sound('flip');
    }
    cards.forEach((id) => boosted.add(id));
    sound(to[0] === 'f' ? 'cardFoundation' : 'card');
    commit(prev);
    layout();
  }

  function drawFromStock() {
    const p = s.piles;
    if (!p.stock.length && !p.waste.length) return;
    const prev = snapshot();
    if (!p.stock.length) {
      // Rigira gli scarti nel mazzo
      p.stock = p.waste.reverse();
      p.waste = [];
      p.stock.forEach((id) => { s.up[id] = false; });
      if (s.draw === 1) s.score = Math.max(0, s.score - 100);
      sound('shuffle');
    } else {
      const n = Math.min(s.draw, p.stock.length);
      for (let i = 0; i < n; i++) {
        const id = p.stock.pop();
        s.up[id] = true;
        p.waste.push(id);
        boosted.add(id);
      }
      sound('flip');
    }
    commit(prev);
    layout();
  }

  // Tocco singolo su una carta scoperta: la manda dove può andare.
  function autoMove(id) {
    const m = movableFrom(id);
    if (!m) return false;
    if (m.cards.length === 1) {
      for (let i = 0; i < 4; i++) {
        if (canDrop(m.cards, `f${i}`)) { moveCards(m.loc.name, m.cards, `f${i}`); return true; }
      }
    }
    const kingAtBottom = m.loc.name[0] === 't' && m.loc.index === 0;
    const order = [0, 1, 2, 3, 4, 5, 6].sort((a, b) => (s.piles.t[a].length ? 0 : 1) - (s.piles.t[b].length ? 0 : 1));
    for (const i of order) {
      const target = `t${i}`;
      if (target === m.loc.name) continue;
      if (!s.piles.t[i].length && kingAtBottom) continue;
      if (canDrop(m.cards, target)) { moveCards(m.loc.name, m.cards, target); return true; }
    }
    return false;
  }

  function undo() {
    if (!history.length || autoCompleting || (s && s.won)) return;
    const prev = JSON.parse(history.pop());
    Object.assign(s, prev);
    sound('select');
    save();
    updateStats();
    layout();
  }

  function canAutoComplete() {
    const p = s.piles;
    return !s.won && !p.stock.length && !p.waste.length && p.t.every((col) => col.every((id) => s.up[id]));
  }

  function autoComplete() {
    if (!canAutoComplete() || autoCompleting) return;
    autoCompleting = true;
    const step = () => {
      if (s.won) { autoCompleting = false; return; }
      let best = null;
      s.piles.t.forEach((col, i) => {
        const id = col[col.length - 1];
        if (id === undefined) return;
        for (let f = 0; f < 4; f++) {
          if (canDrop([id], `f${f}`) && (!best || rankOf(id) < rankOf(best.id))) best = { id, from: `t${i}`, to: `f${f}` };
        }
      });
      if (!best) { autoCompleting = false; return; }
      moveCards(best.from, [best.id], best.to);
      setTimeout(step, 90);
    };
    step();
  }

  function checkWin() {
    if (s.piles.f.every((f) => f.length === 13)) {
      s.won = true;
      localStorage.removeItem(KEYS.save);
      const wins = Number(localStorage.getItem(KEYS.wins) || 0) + 1;
      localStorage.setItem(KEYS.wins, String(wins));
      const bt = Number(localStorage.getItem(KEYS.bestTime(s.draw)) || 0);
      const newTime = !bt || s.elapsed < bt;
      if (newTime) localStorage.setItem(KEYS.bestTime(s.draw), String(s.elapsed));
      const bs = Number(localStorage.getItem(KEYS.bestScore(s.draw)) || 0);
      if (s.score > bs) localStorage.setItem(KEYS.bestScore(s.draw), String(s.score));
      setTimeout(() => showWin(newTime), 500);
    }
  }

  function showWin(newRecord) {
    sound('levelUp');
    $('sol-win-time').textContent = fmtTime(s.elapsed);
    $('sol-win-moves').textContent = s.moves;
    $('sol-win-score').textContent = s.score;
    $('sol-win-record').classList.toggle('hidden', !newRecord);
    $('sol-win').classList.remove('hidden');
    cardEls.forEach((el, i) => { el.style.animationDelay = `${(i % 13) * 60}ms`; el.classList.add('celebrate'); });
  }

  function hideWin() {
    $('sol-win').classList.add('hidden');
    cardEls.forEach((el) => { el.classList.remove('celebrate'); el.style.animationDelay = ''; });
  }

  function updateStats() {
    $('sol-time').textContent = fmtTime(s.elapsed);
    $('sol-moves').textContent = s.moves;
    $('sol-score').textContent = s.score;
    $('sol-btn-undo').disabled = !history.length;
    $('sol-btn-auto').classList.toggle('hidden', !canAutoComplete());
    $('sol-draw-label').textContent = `Pesca ${s.draw}`;
  }

  // ---------------------------------------------------------------------
  // Layout: calcola dimensioni e posizioni di slot e carte
  // ---------------------------------------------------------------------
  function computeGeometry() {
    const W = table.clientWidth;
    const H = table.clientHeight;
    const g = Math.max(4, Math.min(16, W * 0.012));
    const cw = Math.floor(Math.max(36, Math.min(150, (W - 8 * g) / 7, (H - 3 * g) / (CARD_RATIO * 3.4))));
    const ch = Math.round(cw * CARD_RATIO);
    const offX = Math.max(0, (W - (7 * cw + 8 * g)) / 2);
    const colX = (i) => offX + g + i * (cw + g);
    geo = {
      W, H, g, cw, ch, colX,
      topY: g,
      tabY: g + ch + g * 1.6,
      stockX: colX(0),
      wasteX: colX(1),
    };
    table.style.setProperty('--cw', `${cw}px`);
    table.style.setProperty('--ch', `${ch}px`);
  }

  function place(el, x, y, z) {
    el.style.transform = `translate(${x}px, ${y}px)`;
    if (z !== undefined) el.style.zIndex = z;
  }

  function layout(noAnim = false) {
    if (!s) return;
    computeGeometry();
    const { cw, ch, colX, topY, tabY, H, g } = geo;
    const p = s.piles;

    if (noAnim) cardEls.forEach((el) => el.classList.add('no-anim'));

    place(slotEls.stock, colX(0), topY);
    slotEls.stock.classList.toggle('can-recycle', !p.stock.length && p.waste.length > 0);
    slotEls.f.forEach((el, i) => place(el, colX(3 + i), topY));
    slotEls.t.forEach((el, i) => place(el, colX(i), tabY));

    const setCard = (id, x, y, z) => {
      pos[id] = { x, y };
      const el = cardEls[id];
      el.classList.toggle('up', s.up[id]);
      el.classList.toggle('down', !s.up[id]);
      place(el, x, y, (boosted.has(id) ? 500 : 0) + z);
    };

    p.stock.forEach((id, i) => setCard(id, colX(0), topY, 1 + i));

    const fanN = s.draw === 3 ? Math.min(3, p.waste.length) : 1;
    p.waste.forEach((id, i) => {
      const k = i - (p.waste.length - fanN);
      const x = colX(1) + (k > 0 ? k * cw * 0.28 : 0);
      setCard(id, x, topY, 100 + i);
    });

    p.f.forEach((pile, fi) => pile.forEach((id, i) => setCard(id, colX(3 + fi), topY, 200 + i)));

    const avail = H - tabY - ch - g;
    p.t.forEach((col, ci) => {
      let downOff = ch * 0.11;
      let upOff = ch * 0.27;
      const nDown = col.filter((id) => !s.up[id]).length;
      const nUp = col.length - nDown;
      const need = nDown * downOff + Math.max(0, nUp - 1) * upOff;
      if (need > avail && need > 0) {
        const k = Math.max(0.15, avail / need);
        downOff *= k; upOff *= k;
      }
      let y = tabY;
      col.forEach((id, i) => {
        setCard(id, colX(ci), y, 300 + i);
        y += s.up[id] ? upOff : downOff;
      });
    });

    if (noAnim) {
      void table.offsetWidth;
      cardEls.forEach((el) => el.classList.remove('no-anim'));
    }
    if (boosted.size) {
      const ids = [...boosted];
      setTimeout(() => {
        ids.forEach((id) => boosted.delete(id));
        if (!drag) relayerZ();
      }, 320);
    }
    updateStats();
  }

  // Ricalcola solo gli z-index (senza muovere nulla) dopo un'animazione.
  function relayerZ() {
    const p = s.piles;
    p.stock.forEach((id, i) => { cardEls[id].style.zIndex = 1 + i; });
    p.waste.forEach((id, i) => { cardEls[id].style.zIndex = 100 + i; });
    p.f.forEach((pile) => pile.forEach((id, i) => { cardEls[id].style.zIndex = 200 + i; }));
    p.t.forEach((col) => col.forEach((id, i) => { cardEls[id].style.zIndex = 300 + i; }));
  }

  // ---------------------------------------------------------------------
  // Input: tocco / trascinamento
  // ---------------------------------------------------------------------
  function localPoint(e) {
    const r = table.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onDown(e) {
    if (!s || s.won || autoCompleting || drag) return;
    if (e.button !== undefined && e.button !== 0) return;
    const pt = localPoint(e);
    const cardEl = e.target.closest('.card');
    const slotEl = e.target.closest('.sol-slot');
    drag = { pointerId: e.pointerId, startX: pt.x, startY: pt.y, moved: false, cards: null, from: null, target: null };

    if (cardEl) {
      const id = Number(cardEl.dataset.id);
      drag.target = { type: 'card', id };
      const m = movableFrom(id);
      if (m) { drag.cards = m.cards; drag.from = m.loc.name; }
    } else if (slotEl) {
      drag.target = { type: 'slot', pile: slotEl.dataset.pile };
    }
    try { table.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.pointerId || !drag.cards) return;
    const pt = localPoint(e);
    const dx = pt.x - drag.startX;
    const dy = pt.y - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      drag.cards.forEach((id, i) => {
        cardEls[id].classList.add('dragging');
        cardEls[id].style.zIndex = 1000 + i;
      });
    }
    drag.dx = dx; drag.dy = dy;
    drag.cards.forEach((id) => place(cardEls[id], pos[id].x + dx, pos[id].y + dy));
  }

  function dropTarget() {
    const lead = drag.cards[0];
    const r = { x: pos[lead].x + drag.dx, y: pos[lead].y + drag.dy, w: geo.cw, h: geo.ch };
    const overlap = (a) => {
      const w = Math.min(r.x + r.w, a.x + a.w) - Math.max(r.x, a.x);
      const h = Math.min(r.y + r.h, a.y + a.h) - Math.max(r.y, a.y);
      return w > 0 && h > 0 ? w * h : 0;
    };
    let best = null;
    const consider = (name, rect) => {
      if (name === drag.from || !canDrop(drag.cards, name)) return;
      const a = overlap(rect);
      if (a > 0 && (!best || a > best.area)) best = { name, area: a };
    };
    for (let i = 0; i < 4; i++) consider(`f${i}`, { x: geo.colX(3 + i), y: geo.topY, w: geo.cw, h: geo.ch });
    for (let i = 0; i < 7; i++) {
      const col = s.piles.t[i];
      const top = col[col.length - 1];
      const y = top === undefined ? geo.tabY : pos[top].y;
      consider(`t${i}`, { x: geo.colX(i), y, w: geo.cw, h: geo.ch + geo.ch * 0.3 });
    }
    return best && best.name;
  }

  function endDrag() {
    if (drag && drag.cards) drag.cards.forEach((id) => cardEls[id].classList.remove('dragging'));
    drag = null;
  }

  function onUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    if (d.moved) {
      const target = dropTarget();
      const cards = d.cards;
      const from = d.from;
      endDrag();
      if (target) moveCards(from, cards, target);
      else { layout(); sound('invalid'); }
      return;
    }
    endDrag();
    startTimer();
    // Tocco senza trascinamento
    if (!d.target) return;
    if (d.target.type === 'slot') {
      if (d.target.pile === 'stock') drawFromStock();
      return;
    }
    const id = d.target.id;
    const loc = locate(id);
    if (!loc) return;
    if (loc.name === 'stock') { drawFromStock(); return; }
    if (!s.up[id]) {
      // carta coperta in cima a una colonna (caso raro): la scopre
      const pile = pileRef(loc.name);
      if (loc.name[0] === 't' && loc.index === pile.length - 1) {
        const prev = snapshot();
        s.up[id] = true;
        s.score += 5;
        sound('flip');
        commit(prev);
        layout();
      }
      return;
    }
    if (!autoMove(id)) {
      const el = cardEls[id];
      el.classList.remove('shake');
      void el.offsetWidth;
      el.classList.add('shake');
      sound('invalid');
    }
  }

  function onCancel(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    endDrag();
    layout();
  }

  // ---------------------------------------------------------------------
  // API pubblica
  // ---------------------------------------------------------------------
  function init(options) {
    opts = options || {};
    build();
    setBack(Prefs.back);
    document.querySelectorAll('.back-option').forEach((o) => {
      o.addEventListener('click', () => setBack(o.dataset.back));
    });
    document.querySelectorAll('.draw-option').forEach((o) => {
      const sync = () => document.querySelectorAll('.draw-option').forEach((x) => {
        const active = Number(x.dataset.draw) === Prefs.draw;
        x.classList.toggle('active', active);
        x.setAttribute('aria-checked', active ? 'true' : 'false');
      });
      o.addEventListener('click', () => {
        Prefs.draw = Number(o.dataset.draw);
        sync();
        sound('select');
        if (opts.onPrefsChange) opts.onPrefsChange();
      });
      sync();
    });
  }

  function open({ resume = false } = {}) {
    root.classList.remove('hidden');
    preload();
    updateMute();
    let restored = false;
    if (resume) {
      try {
        const saved = JSON.parse(localStorage.getItem(KEYS.save) || 'null');
        if (saved && saved.piles) { s = saved; history = []; restored = true; }
      } catch { /* salvataggio corrotto: nuova partita */ }
    }
    startTimer();
    if (restored) { hideWin(); layout(true); } else newGame();
  }

  function close() {
    save();
    endDrag();
    root.classList.add('hidden');
    sound('select');
    if (opts.onExit) opts.onExit();
  }

  return { init, open, close, recordText, hasSavedGame, get draw() { return Prefs.draw; } };
})();
