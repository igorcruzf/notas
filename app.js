// Notas — interface. Renderiza a visão de cada jogador a partir da sala compartilhada.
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
    room: null, // sala aberta (salas.js)
    state: null, // visão deste jogador
    joining: null, // { name } enquanto procura a sala para entrar
    claim: null, // jogador com o mesmo nome: "é você?"
    options: [], // sugestões de tema (só no celular de quem organiza)
    optionsKey: '',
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
    screenKey: '',
  };

  // ---------- util ----------

  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initial = (name) => h((name || '?').trim().charAt(0).toUpperCase());

  let toastTimer;
  const phaseKey = () => (S.state ? S.state.round : null);
  // Confirmação dentro da página: o confirm() nativo é bloqueado em alguns navegadores embutidos
  // (link aberto dentro de outro app) e a pergunta some sem a pessoa conseguir responder.
  // A resposta só vale para o momento da pergunta: se a partida andou enquanto a caixa estava
  // aberta, o "Sim" não faz nada (a ação sairia carimbada com a fase nova).
  // anyPhase: perguntas que não dependem da fase (sair, tirar alguém, coisas só deste celular).
  function ask(message, okLabel = 'Sim', { anyPhase = false } = {}) {
    const at = phaseKey();
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      if (typeof d.showModal !== 'function') return resolve(confirm(message)); // navegador sem <dialog>
      d.className = 'ask-dialog';
      d.innerHTML = '<p class="ask-msg"></p><div class="ask-actions"><button class="btn ghost" type="button" value="no">Cancelar</button><button class="btn primary" type="button" value="yes"></button></div>';
      d.querySelector('.ask-msg').textContent = message;
      d.querySelector('[value=yes]').textContent = okLabel;
      d.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (b) return d.close(b.value);
        const r = d.getBoundingClientRect();
        const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        if (!inside) d.close('no'); // tocou fora da caixa
      });
      d.addEventListener('close', () => {
        d.remove();
        const yes = d.returnValue === 'yes';
        const moved = !anyPhase && phaseKey() !== at;
        if (yes && moved) toast('A partida andou enquanto você decidia. Confira e tente de novo.');
        resolve(yes && !moved);
      });
      document.body.append(d);
      d.showModal();
      d.querySelector('[value=no]').focus(); // Enter sem querer não confirma nada destrutivo
    });
  }

  function toast(msg) {
    $toast.textContent = msg;
    $toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $toast.classList.remove('show'), 2600);
  }

  const basePath = location.pathname.replace(/index\.html$/, '');
  const passaBtn = (id) => (window.Mesa ? Mesa.botaoPassa(id, 'kick-btn') : ''); // "Passar a organização", só para quem organiza
  const trocaBtn = (cls) => (window.Mesa ? Mesa.botao(cls) : ''); // "Trocar de jogo"
  const inviteUrl = (code) => `${location.origin}${basePath}?sala=${code}`;

  function act(type, data) {
    if (!S.room) return;
    try {
      // toda ação diz de qual rodada ela é (as regras recusam ação de rodada que já passou)
      S.room.act(type, { round: S.state ? S.state.round : 0, ...data });
    } catch (e) {
      toast(e.message);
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

  // As sugestões saem dos temas deste celular (inclusive os importados) e só quem organiza vê.
  let themeDeck = null;
  function hostOptions(st) {
    const key = `${S.room && S.room.code}:${st.round}`;
    if (S.optionsKey !== key) {
      S.optionsKey = key;
      S.options = drawThemes();
    }
    return S.options;
  }
  function drawThemes() {
    if (!themeDeck) themeDeck = new NotasGame.ThemeDeck(themePool());
    return themeDeck.next(3);
  }

  // ---------- sala ----------
  // A partida vive em todos os celulares (biblioteca salas.js, em vendor/): ninguém precisa ficar
  // com a página aberta, quem fecha a aba volta como o mesmo jogador, e quem organiza pode sair
  // que a próxima pessoa assume.

  const GAME = NotasGame.definition();
  const RESUME_MS = 12 * 60 * 60 * 1000;

  function roomOptions() {
    // Só para testes locais: ?brokers=ws://localhost:3901/mqtt e ?away=5 (segundos).
    if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return {};
    const opts = {};
    if (params.get('brokers')) opts.brokers = params.get('brokers').split(',');
    if (params.get('away')) opts.awayAfterMs = Number(params.get('away')) * 1000;
    return opts;
  }

  function openRoom(code, joining) {
    closeRoom();
    const room = new Salas.Room(GAME, code, roomOptions());
    S.room = room;
    S.joining = joining || null;
    room.subscribe(onRoomChange);
    if (window.Mesa) Mesa.conecta(GAME.id, room, { convite: inviteUrl(room.code) });
    room.start().catch((e) => {
      if (S.room === room) goHome('', e.message);
    });
    const keep = ['brokers', 'away'].filter((k) => params.get(k)).map((k) => `&${k}=${encodeURIComponent(params.get(k))}`).join('');
    history.replaceState(null, '', `${basePath}?sala=${room.code}${keep}`);
    onRoomChange();
    return room;
  }

  function closeRoom() {
    if (window.Mesa) Mesa.desconecta();
    if (S.room) S.room.close();
    S.room = null;
    S.state = null;
    S.joining = null;
    S.claim = null;
    S.peopleOpen = false;
  }

  function goHome(code, error) {
    closeRoom();
    S.homeMode = code ? 'join' : 'create';
    S.drafts.code = code || '';
    S.homeError = error || '';
    history.replaceState(null, '', basePath);
    render();
  }

  function onRoomChange() {
    const room = S.room;
    if (!room || S.creating) return;
    const cur = room.current;
    if (!cur.player && S.joining) {
      // Entrando pelo código: espera achar a sala.
      if (cur.found === 'found') {
        const { name } = S.joining;
        S.joining = null;
        try {
          room.join(name);
          return;
        } catch (e) {
          if (e.code === 'name_taken' && e.player) S.claim = e.player;
          else return goHome(room.code, e.message);
        }
      } else if (cur.found === 'missing') {
        return goHome(room.code, 'Sala não encontrada. Confira o código.');
      }
    } else if (!cur.player && cur.removed) {
      return goHome('', cur.removed === 'kicked' ? 'A mesa votou para tirar você desta sala.' : 'Você saiu desta sala em outro aparelho.');
    } else if (!cur.player && !S.claim && cur.found === 'found') {
      return goHome(room.code, room.playerId ? 'Você não está mais nessa sala. Entre de novo.' : '');
    } else if (!cur.player && !S.claim && cur.found === 'missing') {
      return goHome('', 'Essa sala não existe mais. Crie uma nova.');
    }
    S.state = cur.player && cur.state ? { ...NotasGame.viewFor(cur.state, cur.me, cur.roster, (id) => room.isOnline(id)), code: room.code } : null;
    render();
  }

  function createRoom(name, range, code = Salas.newCode()) {
    const room = openRoom(code);
    S.creating = true; // criar = dois eventos (sala + entrar); não reage ao primeiro sozinho
    try {
      room.create(name, range);
    } finally {
      S.creating = false;
    }
    onRoomChange();
  }

  function joinRoom(code, name) {
    openRoom(code, { name });
  }

  function lastRoom() {
    const r = Salas.recentRooms(GAME.id)[0];
    return r && r.playerId && Date.now() - r.at < RESUME_MS ? r : null;
  }

  function resumeView() {
    const r = lastRoom();
    if (!r) return '';
    return `
      <div class="panel resume">
        <p>Você estava na sala <b>${h(r.code)}</b>${r.name ? ` como <b>${h(r.name)}</b>` : ''}.</p>
        <button class="btn primary" type="button" data-action="resume" data-code="${h(r.code)}">Voltar para a sala</button>
      </div>`;
  }

  function claimView() {
    const p = S.claim;
    return `
      <main class="stage claim">
        <h2>Já tem ${h(p.name)} nessa sala</h2>
        <p class="tag">É você em outro celular (ou abriu o site de novo)? Dá para continuar de onde parou.</p>
        <button class="btn primary big" data-action="claim">Sou eu, continuar como ${h(p.name)}</button>
        <button class="btn ghost" data-action="claimCancel">Não sou eu, usar outro nome</button>
      </main>`;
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
        ${resumeView()}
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
        <details class="howto">
          <summary>Como se joga</summary>
          <ol>
            <li>Cada pessoa abre o site no próprio celular e entra na mesma sala. Precisa de 2 ou mais. Todos jogam juntos: ou a mesa inteira acerta, ou ninguém.</li>
            <li>A cada rodada, cada um recebe um <b>número secreto</b>, diferente dos outros. Segure a carta para ver o seu, sem mostrar para ninguém.</li>
            <li>Quem organiza escolhe um <b>tema</b>, tipo “Coisas pesadas”. Cada um fala algo que combine com o seu número: quem tem 95 diz “um caminhão”; quem tem 3, “uma pena”. <b>Não vale falar números.</b></li>
            <li>Conversem e ponham os celulares em fila na mesa, do <b>menor para o maior</b>.</li>
            <li>Virem as cartas uma por vez, começando pela menor. O app marca todo número que saiu fora de ordem. Nenhum marcado? A mesa venceu a rodada.</li>
          </ol>
        </details>
        <a class="igoteca-link" href="https://igorcruzf.github.io/">Mais jogos na <b>Igoteca</b></a>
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
    const offline = S.room && S.room.status !== 'online';
    return `
      <header class="top">
        <div class="room">
          <span class="label">Sala</span>
          <b class="code">${h(st.code)}</b>
          ${offline ? '<span class="status off">reconectando…</span>' : ''}
        </div>
        <div class="top-actions">
          <button class="btn small ghost" data-action="share">Convidar</button>
          <button class="btn small ghost" data-action="people" aria-expanded="${S.peopleOpen}">Pessoas</button>
          <button class="btn small ghost" data-action="leave">Sair</button>
        </div>
      </header>
      ${S.room && S.room.current.outdated ? '<div class="banner"><span>Este celular está com outra versão do jogo.</span> <button class="link" data-action="reload">Recarregar</button></div>' : ''}
      ${kickBanners(st)}
      ${S.peopleOpen ? peopleSheet(st) : ''}`;
  }

  function playersView(st) {
    return `
      <ul class="players ${st.players.length > 8 ? 'compact' : ''}">
        ${st.players.map((p) => `
          <li class="${p.online && !p.away ? '' : 'away'} ${p.revealed ? 'flipped' : ''}">
            <span class="dot" style="--c:${p.color}">${initial(p.name)}</span>
            <span class="pname">${h(p.name)}${p.id === st.me ? ' <small>(você)</small>' : ''}${p.id === st.hostId ? ' <small class="crown">organiza</small>' : ''}${p.away ? ' <small>ausente</small>' : ''}</span>
            ${st.phase === 'round' ? `<span class="pflag">${p.revealed ? 'virou' : ''}</span>` : ''}
          </li>`).join('')}
      </ul>`;
  }

  function lobbyView(st) {
    const isHost = st.me === st.hostId;
    const host = st.players.find((p) => p.id === st.hostId);
    const enough = st.players.filter((p) => !p.away).length >= st.minPlayers;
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
        ${trocaBtn('btn ghost troca')}
        ${isHost
          ? `<button class="btn primary big" data-action="start" ${enough ? '' : 'disabled'}>${enough ? 'Começar rodada' : `Esperando mais gente (mín. ${st.minPlayers})`}</button>`
          : `<p class="wait">Esperando ${h(host ? host.name : 'quem organiza')} começar.</p>`}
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
      return `<section class="theme pending"><p class="label">Tema</p><h2>${h(host ? host.name : 'Quem organiza')} está escolhendo o tema…</h2><p class="hint">Já dá para espiar seu número.</p></section>`;
    }
    const options = hostOptions(st);
    return `
      <section class="theme choose">
        <p class="label">Escolha o tema</p>
        ${options.length ? `
          <div class="options">
            ${options.map((o, i) => `
              <button class="option" data-action="pickOption" data-i="${i}">
                <b>${h(o.t)}</b>
                <span>${h(o.lo || '…')} → ${h(o.hi || '…')}</span>
              </button>`).join('')}
          </div>
        ` : '<p class="hint">Sem sugestões ligadas. Escreva um tema abaixo.</p>'}
        <div class="links">
          ${options.length ? '<button class="link" data-action="moreThemes">Outros temas</button>' : ''}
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
    const total = st.players.filter((p) => p.playing).length;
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
        <p class="hint">Se virarem um por vez seguindo a fila do menor para o maior, um número menor que o anterior aparece marcado.</p>
      </section>`;
  }

  function roundView(st) {
    const isHost = st.me === st.hostId;
    const inLine = st.players.filter((p) => p.playing && !p.away);
    const allFlipped = inLine.length > 0 && inLine.every((p) => p.revealed);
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
            ${trocaBtn('btn ghost')}
          </div>` : allFlipped ? trocaBtn('btn ghost troca') : ''}
      </main>`;
  }

  // ---------- tirar alguém da mesa (votação) ----------

  /** Votação em andamento em que eu ainda não votei: aviso para a mesa decidir junto. */
  function kickBanners(st) {
    if (!S.room) return '';
    return st.players
      .filter((p) => p.id !== st.me)
      .map((p) => ({ p, k: S.room.kickStatus(p.id) }))
      .filter(({ k }) => k.votes > 0 && !k.mine)
      .map(({ p, k }) => `<div class="banner"><span>Votação para tirar <b>${h(p.name)}</b> da mesa: ${k.votes} de ${k.needed}.</span> <button class="link" data-action="kick" data-id="${h(p.id)}" data-vote="true">Votar também</button></div>`)
      .join('');
  }

  function peopleSheet(st) {
    const others = st.players.filter((p) => p.id !== st.me);
    const fresh = S.peopleFresh;
    S.peopleFresh = false;
    return `
      <div class="sheet-bg" data-action="peopleClose"></div>
      <section class="sheet${fresh ? ' fresh' : ''}" role="dialog" aria-label="Pessoas na mesa">
        <h3>Pessoas na mesa</h3>
        <p class="hint">Alguém foi embora ou o celular sumiu? A mesa vota: a pessoa sai com os votos de metade da mesa (pelo menos 2).</p>
        <ul class="kick-list">
          ${others.length ? others.map((p) => {
            const k = S.room.kickStatus(p.id);
            const status = [p.id === st.hostId ? 'organiza' : '', p.away ? 'ausente' : p.online ? '' : 'sem conexão'].filter(Boolean).join(', ');
            return `
              <li>
                <span class="dot" style="--c:${p.color}">${initial(p.name)}</span>
                <span class="kick-name">${h(p.name)}${status ? `<small>${status}</small>` : ''}${k.votes ? `<small>${k.votes} de ${k.needed} votos para sair</small>` : ''}</span>
                <button class="kick-btn${k.mine ? ' on' : ''}" data-action="kick" data-id="${h(p.id)}" data-vote="${!k.mine}">${k.mine ? 'Desfazer voto' : 'Votar para tirar'}</button>${passaBtn(p.id)}
              </li>`;
          }).join('') : '<li class="kick-empty">Só você por aqui.</li>'}
        </ul>
        <button class="btn ghost wide" data-action="peopleClose">Fechar</button>
      </section>`;
  }

  // ---------- render ----------

  function render() {
    const st = S.state;
    const active = document.activeElement;
    const focusKey = active && active.dataset ? active.dataset.draft : null;
    const sel = focusKey && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;

    let key, html;
    if (!S.room) { key = 'home'; html = homeView(); }
    else if (S.claim) { key = 'claim'; html = claimView(); }
    else if (!st) { key = 'loading'; html = `<div class="loading"><p>${S.room.found === 'searching' ? 'Procurando a sala…' : 'Entrando na sala…'}</p><button class="btn ghost" data-action="cancelSearch">Cancelar</button></div>`; }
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
      try {
        if (S.homeMode === 'join') {
          const code = Salas.normalizeCode(S.drafts.code || '');
          if (code.length !== 4) throw new Error('O código tem 4 letras.');
          joinRoom(code, name);
        } else {
          const range = readRange();
          store.set('notas:min', range.min);
          store.set('notas:max', range.max);
          createRoom(name, range);
        }
        S.homeError = '';
      } catch (err) {
        closeRoom();
        S.homeError = err.message;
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
        if (!(await ask('Apagar os temas importados deste celular?', 'Sim', { anyPhase: true }))) return;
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
        const o = S.options[Number(el.dataset.i)];
        if (o) act('pickTheme', { theme: o });
        break;
      }
      case 'share': {
        if (window.Mesa && Mesa.convite()) return;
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
      case 'leave': {
        if (!(await ask('Sair desta sala? Os outros continuam jogando.', 'Sim', { anyPhase: true }))) return;
        const room = S.room;
        S.room = null; // a saída é minha: não tratar como "saí em outro aparelho"
        try { room.leave(); } catch { /* já tinha saído */ }
        room.close();
        goHome();
        break;
      }
      case 'people':
        S.peopleOpen = !S.peopleOpen;
        S.peopleFresh = S.peopleOpen; // anima só ao abrir (a tela redesenha a cada novidade da sala)
        render();
        break;
      case 'peopleClose':
        S.peopleOpen = false;
        render();
        break;
      case 'kick': {
        const p = st.players.find((x) => x.id === el.dataset.id);
        if (!p) return;
        const yes = el.dataset.vote === 'true';
        if (yes && !(await ask(`Votar para tirar ${p.name} da mesa?`, 'Sim', { anyPhase: true }))) return;
        try {
          if (S.room.voteKick(p.id, yes)) toast(`${p.name} saiu da mesa.`);
        } catch (err) {
          toast(err.message);
        }
        break;
      }
      case 'cancelSearch':
        goHome(S.room ? S.room.code : '');
        break;
      case 'reload':
        location.reload();
        break;
      case 'resume':
        openRoom(el.dataset.code);
        break;
      case 'claim':
        try {
          S.room.claim(S.claim.id);
          S.claim = null;
          onRoomChange();
        } catch (err) {
          goHome(S.room.code, err.message);
        }
        break;
      case 'claimCancel':
        goHome(S.room.code, 'Escolha outro nome para entrar.');
        break;
      case 'moreThemes':
        S.options = drawThemes();
        render();
        break;
      case 'changeTheme':
        S.options = drawThemes();
        act('changeTheme');
        break;
      case 'next':
        if (!st.players.filter((p) => p.playing && !p.away).every((p) => p.revealed) && !(await ask('Nem todo mundo virou a carta. Começar outra rodada mesmo assim?'))) return;
        act('next', { round: st.round });
        break;
      case 'lobby':
        if (!(await ask('Voltar à sala? A rodada atual termina.'))) return;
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
    if (!S.state || wakeLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch { /* sem permissão: tudo bem */ }
  }
  document.addEventListener('visibilitychange', keepAwake);
  document.addEventListener('pointerdown', keepAwake);

  // ---------- início ----------

  // Abriu pelo link da sala (ou recarregou): se este celular já está nela, volta direto.
  const urlCode = Salas.normalizeCode(params.get('sala') || '');
  if (urlCode && Salas.recentRooms(GAME.id).some((r) => r.code === urlCode && r.playerId)) openRoom(urlCode);
  // Senão, a turma pode ter vindo de outro jogo da Igoteca: entra direto na sala nova (mesa.js).
  else if (!window.Mesa || !Mesa.recebe(GAME.id, {
    cria: (nome, code) => createRoom(nome, readRange(), code),
    entra: (nome, code) => openRoom(code, { name: nome }),
    erro: goHome,
  })) render();
})();
