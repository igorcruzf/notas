// Notas — regras do jogo.
//
// A partida é um log de eventos que todos os celulares têm (biblioteca salas.js). Cada celular
// aplica os mesmos eventos na mesma ordem com estas regras e chega ao mesmo estado: não existe
// mais "quem criou a sala" segurando o jogo. Os sorteios usam ctx.random, igual em todos.
//
// Quem está na sala vem de ctx.roster. Quem organiza (escolhe tema, começa rodada) é o primeiro
// a ter chegado que ainda está participando: se essa pessoa sair, a próxima assume.
(function (root) {
  'use strict';

  const MIN_PLAYERS = 2;
  const RANGE_LIMIT = 9999;
  const COLORS = ['#FFD84D', '#7FE3B8', '#FF9CC2', '#8FCBFF', '#FFB36B', '#C7A6FF', '#B6E86A', '#FF8C7A', '#6FE0E8', '#F2C2FF', '#E8D9A0', '#A8F0D8', '#FFC9A8', '#9FB4FF', '#D4F28A'];

  /** Rodada nova, ou de volta à espera. O `step` sobe junto, e o que foi tocado olhando a tela de antes não vale mais. */
  function go(st, phase) {
    st.phase = phase;
    st.step += 1;
  }

  const clean = (text, max) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, max);

  function cleanTheme(th) {
    if (!th) return null;
    const t = clean(th.t, 120);
    if (!t) return null;
    return { t, lo: clean(th.lo, 60), hi: clean(th.hi, 60) };
  }

  class GameError extends Error {}
  const fail = (msg) => {
    throw new GameError(msg);
  };

  /** Valida a faixa de números. Devolve {min, max} ou lança GameError. */
  function parseRange(min, max) {
    const blank = (v) => v == null || String(v).trim() === '';
    const a = blank(min) ? NaN : Number(min);
    const b = blank(max) ? NaN : Number(max);
    if (!Number.isInteger(a) || !Number.isInteger(b)) fail('Use números inteiros na faixa.');
    if (a < -RANGE_LIMIT || b > RANGE_LIMIT) fail(`A faixa vai de ${-RANGE_LIMIT} a ${RANGE_LIMIT}.`);
    if (b <= a) fail('O número final precisa ser maior que o inicial.');
    return { min: a, max: b };
  }

  // ---------- regras ----------

  const isHost = (ctx, pid) => {
    const host = ctx.roster.host();
    return Boolean(host && host.id === pid);
  };

  function freeNumber(st, ctx) {
    const taken = new Set(Object.values(st.numbers));
    const size = st.max - st.min + 1;
    if (taken.size >= size) fail('Não sobrou número para mais ninguém nesta faixa.');
    if (taken.size < size / 2) {
      for (;;) {
        const n = st.min + ctx.randomInt(size);
        if (!taken.has(n)) return n;
      }
    }
    const free = [];
    for (let n = st.min; n <= st.max; n++) if (!taken.has(n)) free.push(n);
    return free[ctx.randomInt(free.length)];
  }

  function newRound(st, ctx) {
    const people = ctx.roster.active();
    if (people.length > st.max - st.min + 1) fail(`A faixa ${st.min}–${st.max} tem menos números que jogadores.`);
    st.numbers = {};
    for (const p of people) st.numbers[p.id] = freeNumber(st, ctx);
    st.revealed = {};
    st.revealCount = 0;
    st.round += 1;
    st.theme = null;
    go(st, 'round');
  }

  function definition() {
    return {
      id: 'notas',
      // suba quando mudar o resultado de algum evento (celulares com versões diferentes divergiriam)
      version: 3,
      // sem maxPlayers: entra quem quiser

      setup(options) {
        let range = { min: 1, max: 100 };
        try {
          range = parseRange(options && options.min, options && options.max);
        } catch {
          /* opções inválidas: faixa padrão */
        }
        return {
          ...range,
          colors: {},
          phase: 'lobby', // 'lobby' | 'round'
          step: 0,
          round: 0,
          theme: null,
          numbers: {}, // pid -> número
          revealed: {}, // pid -> ordem em que virou (1, 2, 3...)
          revealCount: 0,
        };
      },

      apply(st, ev, ctx) {
        const pid = ev.by;
        const d = ev.data || {};
        const hostOnly = () => {
          if (!isHost(ctx, pid)) fail('Só quem organiza a sala pode fazer isso.');
        };
        // Toque dado olhando a rodada de antes (virar a carta no instante em que outra começou) não pode cair na
        // nova e mostrar o número novo.
        if (!ev.type.startsWith('$') && d.step !== st.step) fail('Essa rodada já passou.');
        switch (ev.type) {
          // ---- quem está na sala (eventos da biblioteca) ----
          case '$join': {
            // Chegou no meio da rodada: recebe um número livre (ou não entra, se não sobrou).
            if (st.phase === 'round' && st.numbers[pid] == null) st.numbers[pid] = freeNumber(st, ctx);
            if (!st.colors[pid]) {
              const used = new Set(Object.values(st.colors));
              st.colors[pid] = COLORS.find((c) => !used.has(c)) || COLORS[Object.keys(st.colors).length % COLORS.length];
            }
            return;
          }
          case '$leave': {
            delete st.numbers[d.player];
            delete st.revealed[d.player];
            return;
          }
          case '$away':
          case '$back':
          case '$rename':
            // Ausente continua com o número: o celular dele pode estar na fila da mesa.
            return;

          // ---- partida ----
          case 'range': {
            hostOnly();
            if (st.phase !== 'lobby') fail('Mude a faixa entre as rodadas.');
            const r = parseRange(d.min, d.max);
            if (ctx.roster.active().length > r.max - r.min + 1) fail('Essa faixa tem menos números que jogadores.');
            Object.assign(st, r);
            return;
          }
          case 'start': {
            hostOnly();
            if (st.phase !== 'lobby') fail('A rodada já começou.');
            if (ctx.roster.present().length < MIN_PLAYERS) fail(`Precisa de pelo menos ${MIN_PLAYERS} pessoas.`);
            return newRound(st, ctx);
          }
          case 'next': {
            hostOnly();
            if (st.phase !== 'round') fail('Comece a rodada primeiro.');
            return newRound(st, ctx);
          }
          case 'lobby': {
            hostOnly();
            st.theme = null;
            st.numbers = {};
            st.revealed = {};
            st.revealCount = 0;
            return go(st, 'lobby');
          }
          case 'pickTheme': {
            hostOnly();
            if (st.phase !== 'round') fail('Comece a rodada primeiro.');
            const th = cleanTheme(d.theme);
            if (!th) fail('Escreva o tema.');
            st.theme = th;
            return;
          }
          case 'changeTheme': {
            hostOnly();
            if (st.phase !== 'round') fail('Comece a rodada primeiro.');
            st.theme = null;
            return;
          }
          case 'reveal': {
            if (st.phase !== 'round') fail('A rodada ainda não começou.');
            if (st.numbers[pid] == null) fail('Você entra na próxima rodada.');
            if (!st.revealed[pid]) st.revealed[pid] = ++st.revealCount;
            return;
          }
          case 'hide': {
            if (st.phase !== 'round') fail('A rodada ainda não começou.');
            delete st.revealed[pid];
            return;
          }
          default:
            fail('Ação desconhecida.');
        }
      },
    };
  }

  /** A rodada vale quando todo mundo virou a carta. A mesa vence se nenhuma saiu fora de ordem. */
  function results(st) {
    const ids = Object.keys(st.numbers);
    if (st.phase !== 'round' || !ids.length || !ids.every((id) => st.revealed[id])) return null;
    const flips = ids.sort((a, b) => st.revealed[a] - st.revealed[b]).map((id) => st.numbers[id]);
    const won = flips.every((n, i) => !i || n > flips[i - 1]);
    return { by: Object.fromEntries(ids.map((id) => [id, won ? 'won' : 'lost'])) };
  }

  // ---------- visão de cada jogador (o número dos outros só aparece quando viram) ----------

  function viewFor(st, pid, roster, isOnline) {
    const host = roster.host();
    const flips = Object.entries(st.revealed)
      .sort((a, b) => a[1] - b[1])
      .map(([id]) => ({ id, number: st.numbers[id] }))
      .filter((f) => f.number != null && roster.get(f.id) && !roster.get(f.id).left);
    return {
      me: pid,
      hostId: host ? host.id : null,
      phase: st.phase,
      step: st.step,
      round: st.round,
      min: st.min,
      max: st.max,
      minPlayers: MIN_PLAYERS,
      theme: st.theme,
      myNumber: st.phase === 'round' ? st.numbers[pid] ?? null : null,
      myRevealed: Boolean(st.revealed[pid]),
      flips,
      players: roster.active().map((p) => ({
        id: p.id,
        name: p.name,
        color: st.colors[p.id] || COLORS[0],
        online: isOnline(p.id),
        away: p.away,
        playing: st.numbers[p.id] != null,
        revealed: Boolean(st.revealed[p.id]),
      })),
    };
  }

  // ---------- temas (sugestões ficam só no celular de quem organiza) ----------

  /**
   * Lê temas colados pelo usuário. Uma linha por tema:
   *   Tema | o que é o número baixo | o que é o número alto
   * Também aceita JSON: [{ "t": "...", "lo": "...", "hi": "..." }].
   */
  function parseThemes(text) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    if (raw.startsWith('[')) {
      try {
        return JSON.parse(raw).map(cleanTheme).filter(Boolean);
      } catch {
        fail('O JSON de temas não está válido.');
      }
    }
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const [t, lo, hi] = line.split('|').map((s) => s.trim());
        return cleanTheme({ t, lo, hi });
      })
      .filter(Boolean);
  }

  /** Baralho de sugestões: não repete até passar pela lista toda. */
  class ThemeDeck {
    constructor(themes, random = Math.random) {
      this.themes = themes || [];
      this.random = random;
      this.queue = [];
    }

    next(count) {
      const out = [];
      if (!this.themes.length) return out;
      for (let guard = 0; out.length < count && guard < count * 3; guard++) {
        if (!this.queue.length) {
          this.queue = this.themes.map((_, i) => i);
          for (let i = this.queue.length - 1; i > 0; i--) {
            const j = Math.floor(this.random() * (i + 1));
            [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
          }
        }
        const idx = this.queue.shift();
        if (this.themes[idx] && !out.includes(idx)) out.push(idx);
      }
      return out.map((i) => this.themes[i]);
    }
  }

  const api = { definition, results, viewFor, GameError, parseRange, parseThemes, ThemeDeck, MIN_PLAYERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NotasGame = api;
})(typeof window !== 'undefined' ? window : globalThis);
