// Notas — regras da sala. Roda no navegador de quem cria a sala (e no Node, para testes).
//
// O jogo: cada um recebe um número secreto dentro da faixa da sala. O grupo
// recebe um tema, cada um fala algo do tema que "vale" o seu número, e todos
// colocam os celulares em fila na mesa, do menor para o maior. No fim cada um
// vira a carta no próprio celular. O app não sabe onde cada celular está:
// quem confere a fila é o grupo.
(function (root) {
  'use strict';

  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 15;
  const RANGE_LIMIT = 9999;
  const COLORS = ['#FFD84D', '#7FE3B8', '#FF9CC2', '#8FCBFF', '#FFB36B', '#C7A6FF', '#B6E86A', '#FF8C7A', '#6FE0E8', '#F2C2FF', '#E8D9A0', '#A8F0D8', '#FFC9A8', '#9FB4FF', '#D4F28A'];

  // ---------- utilidades ----------

  function randomInt(n) {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return buf[0] % n;
  }

  function uid() {
    const chars = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({ length: 12 }, () => chars[randomInt(chars.length)]).join('');
  }

  function roomCode() {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    return Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join('');
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const clean = (text, max) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, max);
  const cleanName = (name) => clean(name, 18);

  function cleanTheme(th) {
    if (!th) return null;
    const t = clean(th.t, 120);
    if (!t) return null;
    return { t, lo: clean(th.lo, 60), hi: clean(th.hi, 60) };
  }

  /** Valida a faixa de números. Devolve {min, max} ou lança GameError. */
  function parseRange(min, max) {
    const blank = (v) => v == null || String(v).trim() === '';
    const a = blank(min) ? NaN : Number(min);
    const b = blank(max) ? NaN : Number(max);
    if (!Number.isInteger(a) || !Number.isInteger(b)) throw new GameError('Use números inteiros na faixa.');
    if (a < -RANGE_LIMIT || b > RANGE_LIMIT) throw new GameError(`A faixa vai de ${-RANGE_LIMIT} a ${RANGE_LIMIT}.`);
    if (b <= a) throw new GameError('O número final precisa ser maior que o inicial.');
    return { min: a, max: b };
  }

  class GameError extends Error {}

  // ---------- sala ----------

  class Room {
    constructor(themes, data) {
      this.themes = themes || [];
      this.onChange = () => {};
      Object.assign(
        this,
        {
          code: roomCode(),
          min: 1,
          max: 100,
          players: [],
          hostId: null,
          phase: 'lobby', // 'lobby' | 'round'
          round: 0,
          theme: null,
          options: [], // sugestões de tema mostradas para quem escolhe
          themeQueue: [], // índices embaralhados de this.themes
          numbers: {}, // pid -> número
          revealed: {}, // pid -> ordem em que virou (1, 2, 3...)
          revealCount: 0,
        },
        data || {}
      );
      for (const p of this.players) p.online = 0;
    }

    toJSON() {
      const { themes, onChange, ...rest } = this;
      void themes; void onChange;
      return rest;
    }

    // ---- jogadores ----

    player(id) {
      return this.players.find((p) => p.id === id);
    }

    join(name, pid) {
      if (pid && this.player(pid)) return pid;
      name = cleanName(name);
      if (!name) throw new GameError('Escreva seu nome.');
      if (this.players.length >= MAX_PLAYERS) throw new GameError('Essa sala está cheia.');
      if (this.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new GameError('Já tem alguém com esse nome na sala.');
      if (this.phase === 'round' && this.players.length >= this.max - this.min + 1) throw new GameError('Não sobrou número para mais ninguém nesta faixa.');
      const used = new Set(this.players.map((p) => p.color));
      const color = COLORS.find((c) => !used.has(c)) || COLORS[this.players.length % COLORS.length];
      const p = { id: uid(), name, color, online: 0 };
      this.players.push(p);
      if (!this.hostId) this.hostId = p.id;
      // quem chega no meio da rodada recebe um número que ainda não saiu
      if (this.phase === 'round') this.numbers[p.id] = this.freeNumber();
      this.changed();
      return p.id;
    }

    connect(pid) {
      const p = this.player(pid);
      if (!p) return;
      p.online += 1;
      this.changed();
    }

    disconnect(pid) {
      const p = this.player(pid);
      if (!p) return;
      p.online = Math.max(0, p.online - 1);
      this.changed();
    }

    changed() {
      this.onChange();
    }

    // ---- números e temas ----

    freeNumber() {
      const taken = new Set(Object.values(this.numbers));
      const size = this.max - this.min + 1;
      if (taken.size >= size) throw new GameError('Não sobrou número nesta faixa.');
      // sorteio direto; com faixa quase cheia, cai para a lista de livres
      if (taken.size < size / 2) {
        for (;;) {
          const n = this.min + randomInt(size);
          if (!taken.has(n)) return n;
        }
      }
      const free = [];
      for (let n = this.min; n <= this.max; n++) if (!taken.has(n)) free.push(n);
      return free[randomInt(free.length)];
    }

    deal() {
      if (this.players.length > this.max - this.min + 1) {
        throw new GameError(`A faixa ${this.min}–${this.max} tem menos números que jogadores.`);
      }
      this.numbers = {};
      for (const p of this.players) this.numbers[p.id] = this.freeNumber();
      this.revealed = {};
      this.revealCount = 0;
    }

    nextThemes(count) {
      const out = [];
      if (!this.themes.length) return out;
      for (let guard = 0; out.length < count && guard < count * 3; guard++) {
        if (!this.themeQueue.length) this.themeQueue = shuffle(this.themes.map((_, i) => i));
        const idx = this.themeQueue.shift();
        if (this.themes[idx] && !out.includes(idx)) out.push(idx);
      }
      return out.map((i) => this.themes[i]);
    }

    newRound() {
      this.deal();
      this.round += 1;
      this.phase = 'round';
      this.theme = null;
      this.options = this.nextThemes(3);
    }

    // ---- ações ----

    act(pid, body) {
      const me = this.player(pid);
      if (!me) throw new GameError('Você não está nesta sala.');
      const isHost = pid === this.hostId;
      const hostOnly = () => {
        if (!isHost) throw new GameError('Só quem criou a sala pode fazer isso.');
      };
      switch (body.type) {
        case 'range': {
          hostOnly();
          if (this.phase !== 'lobby') throw new GameError('Mude a faixa entre as rodadas.');
          Object.assign(this, parseRange(body.min, body.max));
          break;
        }
        case 'start': {
          hostOnly();
          if (this.players.length < MIN_PLAYERS) throw new GameError(`Precisa de pelo menos ${MIN_PLAYERS} pessoas.`);
          this.newRound();
          break;
        }
        case 'next': {
          hostOnly();
          this.newRound();
          break;
        }
        case 'lobby': {
          hostOnly();
          this.phase = 'lobby';
          this.theme = null;
          this.options = [];
          this.numbers = {};
          this.revealed = {};
          this.revealCount = 0;
          break;
        }
        case 'moreThemes': {
          hostOnly();
          if (this.phase !== 'round') throw new GameError('Comece a rodada primeiro.');
          this.options = this.nextThemes(3);
          break;
        }
        case 'pickTheme': {
          hostOnly();
          if (this.phase !== 'round') throw new GameError('Comece a rodada primeiro.');
          const th = cleanTheme(body.theme);
          if (!th) throw new GameError('Escreva o tema.');
          this.theme = th;
          this.options = [];
          break;
        }
        case 'changeTheme': {
          hostOnly();
          if (this.phase !== 'round') throw new GameError('Comece a rodada primeiro.');
          this.theme = null;
          this.options = this.nextThemes(3);
          break;
        }
        case 'reveal': {
          if (this.phase !== 'round') throw new GameError('A rodada ainda não começou.');
          if (!this.revealed[pid]) this.revealed[pid] = ++this.revealCount;
          break;
        }
        case 'hide': {
          if (this.phase !== 'round') return;
          delete this.revealed[pid];
          break;
        }
        case 'leave': {
          if (isHost) throw new GameError('Quem criou a sala encerra a sala em vez de sair.');
          this.players = this.players.filter((p) => p.id !== pid);
          delete this.numbers[pid];
          delete this.revealed[pid];
          break;
        }
        default:
          throw new GameError('Ação desconhecida.');
      }
      this.changed();
    }

    // ---- o que cada celular recebe (o número dos outros só depois de virado) ----

    viewFor(pid) {
      const flips = Object.entries(this.revealed)
        .sort((a, b) => a[1] - b[1])
        .map(([id]) => ({ id, number: this.numbers[id] }))
        .filter((f) => f.number != null && this.player(f.id));
      return {
        code: this.code,
        me: pid,
        hostId: this.hostId,
        phase: this.phase,
        round: this.round,
        min: this.min,
        max: this.max,
        minPlayers: MIN_PLAYERS,
        maxPlayers: MAX_PLAYERS,
        theme: this.theme,
        options: pid === this.hostId ? this.options : [],
        myNumber: this.phase === 'round' ? this.numbers[pid] ?? null : null,
        myRevealed: Boolean(this.revealed[pid]),
        flips,
        players: this.players.map((p) => ({
          id: p.id,
          name: p.name,
          color: p.color,
          online: p.online > 0,
          revealed: Boolean(this.revealed[p.id]),
        })),
      };
    }
  }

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
        throw new GameError('O JSON de temas não está válido.');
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

  const api = { Room, GameError, roomCode, parseRange, parseThemes, MIN_PLAYERS, MAX_PLAYERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NotasGame = api;
})(typeof window !== 'undefined' ? window : globalThis);
