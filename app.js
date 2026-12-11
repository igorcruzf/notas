// Notas — interface. Renderiza a visão que a sala manda para cada jogador.
(() => {
  'use strict';

  const $app = document.getElementById('app');
  const $toast = document.getElementById('toast');
  const params = new URLSearchParams(location.search);

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço */ } },
  };

  const S = {
    session: readSession(),
    state: null,
    net: null,
    offline: false,
    drafts: {
      name: store.get('notas:name', ''),
      code: (params.get('sala') || '').toUpperCase().slice(0, 4),
      min: String(store.get('notas:min', 1)),
      max: String(store.get('notas:max', 100)),
    },
    homeMode: params.get('sala') ? 'join' : 'create',
    homeError: '',
    importOpen: false,
    customOpen: false,
    rangeOpen: false,
    peek: false,
    busy: false,
    screenKey: '',
  };

  // ---------- util ----------

  function readSession() {
    try { return JSON.parse(sessionStorage.getItem('notas:session')) || null; } catch { return null; }
  }
  function saveSession(s) {
    S.session = s;
    if (s) sessionStorage.setItem('notas:session', JSON.stringify(s));
    else sessionStorage.removeItem('notas:session');
  }
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initial = (name) => h((name || '?').trim().charAt(0).toUpperCase());

  let toastTimer;
  function toast(msg) {
    $toast.textContent = msg;
    $toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.classList.remove('show'), 2600);
  }

  const basePath = location.pathname.replace(/index\.html$/, '');
  const inviteUrl = (code) => `${location.origin}${basePath}?sala=${code}`;

  async function act(type, data = {}) {
    if (S.busy || !S.net) return;
    S.busy = true;
    try {
      await S.net.act({ type, ...data });
    } catch (e) {
      toast(e.message);
    } finally {
      S.busy = false;
    }
  }

  // ---------- temas ----------

  const myThemes = () => store.get('notas:mythemes', []);
  const useBuiltin = () => store.get('notas:useBuiltin', true);
  const useMine = () => store.get('notas:useMine', true);

  function themePool() {
    const pool = [];
    if (useBuiltin()) pool.push(...NOTAS_THEMES);
    if (useMine()) pool.push(...myThemes());
    return pool;
  }

  // ---------- conexão ----------
  // Quem cria a sala hospeda o jogo no próprio navegador; os outros se conectam nele.

  const handlers = {
    onView: (view) => {
      S.state = view;
      render();
    },
    onStatus: (ok) => {
      if (S.offline === !ok) return;
      S.offline = !ok;
      render();
    },
    onClosed: () => {
      S.homeError = 'A sala foi encerrada por quem criou.';
      leaveLocal();
    },
  };

  async function createRoom(name, range) {
    const room = new NotasGame.Room(themePool());
    Object.assign(room, range);
    const pid = room.join(name);
    const net = new NotasNet.HostNet(room, pid, handlers);
    S.net = net;
    await net.start(true);
    room.connect(pid);
    saveSession({ code: room.code, pid, host: true });
  }

  async function joinRoom(code, name) {
    const net = new NotasNet.ClientNet(code, handlers);
    S.net = net;
    const pid = await net.join(name, null);
    saveSession({ code, pid, host: false, name });
  }

  async function resume() {
    const s = S.session;
    try {
      if (s.host) {
        const saved = JSON.parse(sessionStorage.getItem('notas:room') || 'null');
        if (!saved || saved.code !== s.code) throw new Error('Essa sala não existe mais. Crie uma nova.');
        const room = new NotasGame.Room(themePool(), saved);
        const net = new NotasNet.HostNet(room, s.pid, handlers);
        S.net = net;
        room.connect(s.pid);
        await net.start(false);
      } else {
        const net = new NotasNet.ClientNet(s.code, handlers);
        S.net = net;
        await net.join(s.name, s.pid);
      }
    } catch (e) {
      S.homeError = e.message;
      leaveLocal();
    }
  }

  function leaveLocal() {
    if (S.net) S.net.close();
    S.net = null;
    S.state = null;
    S.offline = false;
    S.homeMode = 'create';
    S.drafts.code = '';
    saveSession(null);
    history.replaceState(null, '', basePath);
    render();
  }

  // ---------- cores ----------

  // Do azul (baixo) ao vermelho (alto): a fila de celulares virados vira um degradê.
  function numberColor(n, min, max) {
    const f = max > min ? (n - min) / (max - min) : 0.5;
    const hue = Math.round(215 - 215 * f);
    return `hsl(${hue} 88% 62%)`;
  }

  // ---------- telas ----------

  function homeView() {
    const join = S.homeMode === 'join';
    const mine = myThemes();
    return `
      <main class="home stage">
        <header class="brand">
          <div class="logo" aria-hidden="true"><span>1</span><span>?</span><span>100</span></div>
          <h1>Notas</h1>
          <p class="tag">Cada um recebe um número secreto. Falem sobre o tema, ponham os celulares em fila do menor para o maior e virem as cartas.</p>
        </header>
        <div class="tabs" role="tablist">
          <button role="tab" aria-selected="${!join}" data-action="mode" data-mode="create" class="${!join ? 'on' : ''}">Criar sala</button>
          <button role="tab" aria-selected="${join}" data-action="mode" data-mode="join" class="${join ? 'on' : ''}">Entrar</button>
        </div>
        <form data-form="home" class="panel" autocomplete="off">
          <label class="field"><span>Seu nome</span>
            <input data-draft="name" maxlength="18" placeholder="Como te chamam" enterkeyhint="go"></label>
          ${join ? `
            <label class="field"><span>Código da sala</span>
              <input data-draft="code" class="code-in" maxlength="4" placeholder="ABCD" autocapitalize="characters" inputmode="text"></label>
          ` : `
            <fieldset class="field range">
              <legend>Números das cartas</legend>
              <div class="range-row">
                <label><span>de</span><input data-draft="min" inputmode="numeric" pattern="-?[0-9]*" maxlength="5"></label>
                <label><span>até</span><input data-draft="max" inputmode="numeric" pattern="-?[0-9]*" maxlength="5"></label>
              </div>
              <div class="chips">
                ${[[1, 100], [1, 50], [1, 20], [0, 10]].map(([a, b]) => `<button type="button" class="chip" data-action="preset" data-min="${a}" data-max="${b}">${a}–${b}</button>`).join('')}
              </div>
            </fieldset>
            <fieldset class="field">
              <legend>Sugestões de tema</legend>
              <label class="check"><input type="checkbox" data-pref="useBuiltin" ${useBuiltin() ? 'checked' : ''}> Temas do Notas <small>(${NOTAS_THEMES.length})</small></label>
              <label class="check"><input type="checkbox" data-pref="useMine" ${useMine() && mine.length ? 'checked' : ''} ${mine.length ? '' : 'disabled'}> Meus temas <small>(${mine.length})</small></label>
              <button type="button" class="link" data-action="toggleImport">${S.importOpen ? 'Fechar importação' : mine.length ? 'Trocar meus temas' : 'Importar meus temas'}</button>
              ${S.importOpen ? importView(mine) : ''}
            </fieldset>
          `}
          ${S.homeError ? `<p class="error" role="alert">${h(S.homeError)}</p>` : ''}
          <button type="submit" class="btn primary">${join ? 'Entrar na sala' : 'Criar sala'}</button>
        </form>
      </main>`;
  }

  function importView(mine) {
    return `
      <div class="import">
        <p class="hint">Uma linha por tema: <code>Tema | número baixo | número alto</code>. Ex.: <code>Coisas pesadas | levinho | pesadíssimo</code></p>
        <textarea data-draft="import" rows="6" placeholder="Cole aqui os seus temas"></textarea>
        <div class="row">
          <label class="btn ghost file">Abrir arquivo .txt<input type="file" accept=".txt,.json,text/plain,application/json" data-file="import" hidden></label>
          <button type="button" class="btn" data-action="saveImport">Salvar temas</button>
        </div>
        ${mine.length ? `<button type="button" class="link danger" data-action="clearImport">Apagar meus ${mine.length} temas</button>` : ''}
      </div>`;
  }

  function topBar(st) {
    const isHost = st.me === st.hostId;
    return `
      <header class="top">
        <div class="room">
          <span class="label">Sala</span>
          <b class="code">${h(st.code)}</b>
          ${S.offline ? '<span class="status off">reconectando…</span>' : ''}
        </div>
        <div class="top-actions">
          <button class="btn small ghost" data-action="share">Convidar</button>
          <button class="btn small ghost" data-action="leave">${isHost ? 'Encerrar' : 'Sair'}</button>
        </div>
      </header>`;
  }

  function playersView(st) {
    return `
      <ul class="players ${st.players.length > 8 ? 'compact' : ''}">
        ${st.players.map((p) => `
          <li class="${p.online ? '' : 'away'} ${p.revealed ? 'flipped' : ''}">
            <span class="dot" style="--c:${p.color}">${initial(p.name)}</span>
            <span class="pname">${h(p.name)}${p.id === st.me ? ' <small>(você)</small>' : ''}${p.id === st.hostId ? ' <small class="crown">sala</small>' : ''}</span>
            ${st.phase === 'round' ? `<span class="pflag">${p.revealed ? 'virou' : ''}</span>` : ''}
          </li>`).join('')}
      </ul>`;
  }

  function lobbyView(st) {
    const isHost = st.me === st.hostId;
    const host = st.players.find((p) => p.id === st.hostId);
    const enough = st.players.length >= st.minPlayers;
    return `
      ${topBar(st)}
      <main class="stage lobby">
        <section class="invite">
          <p>Chame o pessoal com o código</p>
          <div class="big-code">${h(st.code)}</div>
        </section>
        <section class="panel">
          <div class="range-show">
            <span>Cartas de <b>${st.min}</b> até <b>${st.max}</b></span>
            ${isHost ? `<button class="link" data-action="toggleRange">${S.rangeOpen ? 'Fechar' : 'Mudar'}</button>` : ''}
          </div>
          ${isHost && S.rangeOpen ? `
            <form data-form="range" class="range-row inline">
              <label><span>de</span><input data-draft="min" inputmode="numeric" maxlength="5"></label>
              <label><span>até</span><input data-draft="max" inputmode="numeric" maxlength="5"></label>
              <button class="btn small" type="submit">Salvar</button>
            </form>` : ''}
          <h2>${st.players.length} ${st.players.length === 1 ? 'pessoa' : 'pessoas'} na sala</h2>
          ${playersView(st)}
        </section>
        ${isHost
          ? `<button class="btn primary big" data-action="start" ${enough ? '' : 'disabled'}>${enough ? 'Começar rodada' : `Esperando mais gente (mín. ${st.minPlayers})`}</button>`
          : `<p class="wait">Esperando ${h(host ? host.name : 'quem criou a sala')} começar.</p>`}
      </main>`;
  }

  function scaleView(st, theme) {
    return `
      <div class="scale">
        <div class="end lo"><b>${st.min}</b><span>${h(theme.lo || '')}</span></div>
        <div class="bar" aria-hidden="true"></div>
        <div class="end hi"><b>${st.max}</b><span>${h(theme.hi || '')}</span></div>
      </div>`;
  }

  function themeView(st) {
    const isHost = st.me === st.hostId;
    if (st.theme) {
      return `
        <section class="theme">
          <p class="label">Tema</p>
          <h2>${h(st.theme.t)}</h2>
          ${scaleView(st, st.theme)}
          ${isHost ? '<button class="link" data-action="changeTheme">Trocar tema</button>' : ''}
        </section>`;
    }
    if (!isHost) {
      const host = st.players.find((p) => p.id === st.hostId);
      return `<section class="theme pending"><p class="label">Tema</p><h2>${h(host ? host.name : 'Quem criou a sala')} está escolhendo o tema…</h2><p class="hint">Já dá para espiar seu número.</p></section>`;
    }
    return `
      <section class="theme choose">
        <p class="label">Escolha o tema</p>
        ${st.options.length ? `
          <div class="options">
            ${st.options.map((o, i) => `
              <button class="option" data-action="pickOption" data-i="${i}">
                <b>${h(o.t)}</b>
                <span>${h(o.lo || '…')} → ${h(o.hi || '…')}</span>
              </button>`).join('')}
          </div>
        ` : '<p class="hint">Sem sugestões ligadas. Escreva um tema abaixo.</p>'}
        <div class="links">
          ${st.options.length ? '<button class="link" data-action="moreThemes">Outros temas</button>' : ''}
          <button class="link" data-action="toggleCustom">${S.customOpen ? 'Fechar' : 'Escrever um tema'}</button>
        </div>
        ${S.customOpen ? `
          <form data-form="custom" class="custom" autocomplete="off">
            <input data-draft="ct" maxlength="120" placeholder="Tema (ex.: Coisas que cabem na mochila)">
            <div class="row">
              <input data-draft="clo" maxlength="60" placeholder="${st.min} = …">
              <input data-draft="chi" maxlength="60" placeholder="${st.max} = …">
            </div>
            <button class="btn" type="submit">Usar este tema</button>
          </form>` : ''}
      </section>`;
  }

  function cardView(st) {
    const n = st.myNumber;
    if (n == null) return '<section class="card-area"><p class="hint">Você entra na próxima rodada.</p></section>';
    if (st.myRevealed) {
      return `
        <section class="card-area">
          <div class="card face" style="--bg:${numberColor(n, st.min, st.max)}">
            <span class="num" data-fit>${n}</span>
            <span class="who">${h((st.players.find((p) => p.id === st.me) || {}).name)}</span>
          </div>
          <button class="link" data-action="hide">Desvirar</button>
        </section>`;
    }
    return `
      <section class="card-area">
        <div class="card back ${S.peek ? 'peeking' : ''}" data-peek role="button" aria-label="Segure para ver seu número">
          <span class="peek-num" style="--bg:${numberColor(n, st.min, st.max)}">${n}</span>
          <span class="back-hint">Segure para ver seu número</span>
        </div>
        <button class="btn primary big" data-action="reveal">Virar carta</button>
      </section>`;
  }

  function flipsView(st) {
    if (!st.flips.length) return '';
    let prev = null;
    const total = st.players.length;
    const items = st.flips.map((f) => {
      const p = st.players.find((x) => x.id === f.id);
      const drop = prev != null && f.number < prev;
      prev = f.number;
      return `<li class="${drop ? 'drop' : ''}" style="--bg:${numberColor(f.number, st.min, st.max)}"><b>${f.number}</b><span>${h(p ? p.name : '')}</span></li>`;
    });
    return `
      <section class="flips">
        <p class="label">Ordem em que viraram · ${st.flips.length} de ${total}</p>
        <ol>${items.join('')}</ol>
        <p class="hint">Se virarem um por vez seguindo a fila, um número menor que o anterior aparece marcado.</p>
      </section>`;
  }

  function roundView(st) {
    const isHost = st.me === st.hostId;
    const allFlipped = st.players.length > 0 && st.players.every((p) => p.revealed);
    return `
      ${topBar(st)}
      <main class="stage round ${st.myRevealed ? 'is-flipped' : ''}">
        <p class="round-tag">Rodada ${st.round} · cartas de ${st.min} a ${st.max}</p>
        ${themeView(st)}
        ${cardView(st)}
        ${flipsView(st)}
        <section class="panel">${playersView(st)}</section>
        ${isHost ? `
          <div class="host-bar">
            <button class="btn ${allFlipped ? 'primary' : ''}" data-action="next">Nova rodada</button>
            <button class="btn ghost" data-action="lobby">Voltar à sala</button>
          </div>` : ''}
      </main>`;
  }

  // ---------- render ----------

  function render() {
    const st = S.state;
    const active = document.activeElement;
    const focusKey = active && active.dataset ? active.dataset.draft : null;
    const sel = focusKey && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;

    let key, html;
    if (!S.session) { key = 'home'; html = homeView(); }
    else if (!st) { key = 'loading'; html = '<div class="loading">Entrando na sala…</div>'; }
    else if (st.phase === 'lobby') { key = 'lobby'; html = lobbyView(st); }
    else { key = `round:${st.round}`; html = roundView(st); }

    const changed = key !== S.screenKey;
    if (changed && key.startsWith('round')) {
      S.customOpen = false;
      S.peek = false;
      delete S.drafts.ct; delete S.drafts.clo; delete S.drafts.chi;
    }
    S.screenKey = key;

    $app.innerHTML = html;
    document.body.classList.toggle('flipped', Boolean(st && st.phase === 'round' && st.myRevealed));
    fitNumbers();
    const stage = $app.querySelector('.stage');
    if (changed && stage) { stage.classList.add('enter'); window.scrollTo({ top: 0 }); }

    $app.querySelectorAll('[data-draft]').forEach((el) => {
      const k = el.dataset.draft;
      if (S.drafts[k] != null) el.value = S.drafts[k];
    });
    if (focusKey) {
      const el = $app.querySelector(`[data-draft="${focusKey}"]`);
      if (el) {
        el.focus({ preventScroll: true });
        if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch { /* ignore */ }
      }
    }
  }

  // Número da carta virada ocupando a carta toda.
  function fitNumbers() {
    $app.querySelectorAll('[data-fit]').forEach((el) => {
      const box = el.parentElement;
      const W = box.clientWidth * 0.86;
      const H = box.clientHeight * 0.7;
      el.style.fontSize = '100px';
      const size = Math.min((100 * W) / el.scrollWidth, (100 * H) / el.scrollHeight, 420);
      el.style.fontSize = `${Math.max(40, Math.floor(size))}px`;
    });
  }
  window.addEventListener('resize', fitNumbers);
  window.addEventListener('orientationchange', () => setTimeout(fitNumbers, 200));
  if (document.fonts) document.fonts.ready.then(fitNumbers);

  // ---------- eventos ----------

  document.addEventListener('input', (e) => {
    const k = e.target.dataset && e.target.dataset.draft;
    if (!k) return;
    if (k === 'code') {
      const v = e.target.value.toUpperCase().replace(/[^A-Z]/g, '');
      if (v !== e.target.value) e.target.value = v;
    }
    if (k === 'min' || k === 'max') {
      const v = e.target.value.replace(/[^0-9-]/g, '').replace(/(?!^)-/g, '');
      if (v !== e.target.value) e.target.value = v;
    }
    S.drafts[k] = e.target.value;
  });

  document.addEventListener('change', async (e) => {
    const pref = e.target.dataset && e.target.dataset.pref;
    if (pref) {
      store.set(`notas:${pref}`, e.target.checked);
      return;
    }
    if (e.target.dataset && e.target.dataset.file === 'import') {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      S.drafts.import = await file.text();
      render();
    }
  });

  function readRange() {
    return NotasGame.parseRange((S.drafts.min || '').trim(), (S.drafts.max || '').trim());
  }

  document.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target.dataset.form;
    if (form === 'home') {
      const name = (S.drafts.name || '').trim();
      if (!name) {
        S.homeError = 'Escreva seu nome para entrar.';
        render();
        $app.querySelector('[data-draft="name"]').focus();
        return;
      }
      store.set('notas:name', name);
      if (S.busy) return;
      const btn = e.target.querySelector('[type="submit"]');
      const label = btn.textContent;
      S.busy = true;
      btn.disabled = true;
      btn.textContent = S.homeMode === 'join' ? 'Procurando a sala…' : 'Abrindo a sala…';
      try {
        if (S.homeMode === 'join') {
          const code = (S.drafts.code || '').trim();
          if (code.length !== 4) throw new Error('O código tem 4 letras.');
          await joinRoom(code, name);
        } else {
          const range = readRange();
          store.set('notas:min', range.min);
          store.set('notas:max', range.max);
          await createRoom(name, range);
        }
        S.homeError = '';
        history.replaceState(null, '', `${basePath}?sala=${S.session.code}`);
      } catch (err) {
        if (S.net) S.net.close();
        S.net = null;
        S.homeError = err.message;
      } finally {
        S.busy = false;
        btn.disabled = false;
        btn.textContent = label;
      }
      render();
    }
    if (form === 'range') {
      try {
        const range = readRange();
        await act('range', range);
        store.set('notas:min', range.min);
        store.set('notas:max', range.max);
        S.rangeOpen = false;
        render();
      } catch (err) {
        toast(err.message);
      }
    }
    if (form === 'custom') {
      const t = (S.drafts.ct || '').trim();
      if (!t) return toast('Escreva o tema.');
      document.activeElement && document.activeElement.blur();
      await act('pickTheme', { theme: { t, lo: S.drafts.clo || '', hi: S.drafts.chi || '' } });
    }
  });

  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const a = el.dataset.action;
    const st = S.state;
    switch (a) {
      case 'mode':
        S.homeMode = el.dataset.mode;
        S.homeError = '';
        render();
        if (S.homeMode === 'join') $app.querySelector('[data-draft="code"]').focus();
        break;
      case 'preset':
        S.drafts.min = el.dataset.min;
        S.drafts.max = el.dataset.max;
        render();
        break;
      case 'toggleImport':
        S.importOpen = !S.importOpen;
        render();
        break;
      case 'saveImport': {
        try {
          const list = NotasGame.parseThemes(S.drafts.import);
          if (!list.length) return toast('Nenhum tema encontrado. Use uma linha por tema.');
          store.set('notas:mythemes', list);
          store.set('notas:useMine', true);
          S.drafts.import = '';
          S.importOpen = false;
          toast(`${list.length} temas salvos neste celular.`);
          render();
        } catch (err) {
          toast(err.message);
        }
        break;
      }
      case 'clearImport':
        if (!confirm('Apagar os temas importados deste celular?')) return;
        store.set('notas:mythemes', []);
        render();
        break;
      case 'toggleRange':
        S.rangeOpen = !S.rangeOpen;
        S.drafts.min = String(st.min);
        S.drafts.max = String(st.max);
        render();
        break;
      case 'toggleCustom':
        S.customOpen = !S.customOpen;
        render();
        if (S.customOpen) $app.querySelector('[data-draft="ct"]').focus();
        break;
      case 'pickOption': {
        const o = st.options[Number(el.dataset.i)];
        if (o) act('pickTheme', { theme: o });
        break;
      }
      case 'share': {
        const url = inviteUrl(st.code);
        if (navigator.share) {
          try { await navigator.share({ title: 'Notas', text: `Bora jogar Notas? Sala ${st.code}`, url }); return; } catch { /* cancelado */ }
        }
        try {
          await navigator.clipboard.writeText(url);
          toast('Link do convite copiado.');
        } catch {
          toast(url);
        }
        break;
      }
      case 'leave':
        if (S.session.host) {
          if (!confirm('Encerrar a sala? Ela roda no seu celular, então acaba para todo mundo.')) return;
          leaveLocal();
        } else {
          if (!confirm('Sair desta sala?')) return;
          act('leave').finally(leaveLocal);
        }
        break;
      case 'next':
        if (!st.players.every((p) => p.revealed) && !confirm('Nem todo mundo virou a carta. Começar outra rodada mesmo assim?')) return;
        act('next');
        break;
      case 'lobby':
        if (!confirm('Voltar à sala? A rodada atual termina.')) return;
        act('lobby');
        break;
      default:
        act(a);
    }
  });

  // Segurar para espiar: mostra o número só enquanto o dedo está na carta.
  function setPeek(on) {
    if (S.peek === on) return;
    S.peek = on;
    const card = $app.querySelector('[data-peek]');
    if (card) card.classList.toggle('peeking', on);
  }
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest('[data-peek]')) { e.preventDefault(); setPeek(true); }
  });
  ['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, () => setPeek(false)));
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-peek]')) e.preventDefault(); });
  document.addEventListener('visibilitychange', () => setPeek(false));

  // Mantém a tela acesa enquanto o celular está na mesa.
  let wakeLock = null;
  async function keepAwake() {
    if (!S.session || wakeLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch { /* sem permissão: tudo bem */ }
  }
  document.addEventListener('visibilitychange', keepAwake);
  document.addEventListener('pointerdown', keepAwake);

  // ---------- início ----------

  render();
  if (S.session) resume();
})();
