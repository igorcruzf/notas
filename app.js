// Notas — interface. Renderiza a visão de cada jogador a partir da sala compartilhada.
// A sala, os toques, o redesenho e as telas iguais em todos os jogos vêm da Igoteca (/base.js).
(() => {
  'use strict';

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço */ } },
  };

  const { S, $app, h, plural, ask, toast, act, render, isHost, trocaBtn, resumeBox, homeForm, avatarBox, faceOf, start } = Base.game({
    game: NotasGame.definition(),
    title: 'Notas',
    live: ['round'],
    avatar: true,
    view: (cur, online) => NotasGame.viewFor(cur.state, cur.me, cur.roster, online),
    results: NotasGame.results,
    begins: ['start', 'next'], // cada rodada é uma partida
    own: () => ({ options: [], optionsRound: 0, customOpen: false, rangeOpen: false, peek: false, faceUp: false }),
    options: readRange,
    closed: refill,
    end: { ask: 'Encerrar a rodada? A mesa volta para a espera.', action: 'lobby' },
    note: (id) => (S.state.players.some((p) => p.id === id && p.revealed) ? 'virou a carta' : ''),
    home: homeView,
    rules,
    screen: (st) => (st.phase === 'round' ? roundView(st) : lobbyView(st)),
    before: newRound,
    after: (st) => { S.faceUp = st.myRevealed; },
    clean: (k, v) => (k === 'min' || k === 'max' ? v.replace(/[^0-9-]/g, '').replace(/(?!^)-/g, '') : v),
    submit,
    action: (a, el, st) => (actions[a] ? actions[a](el, st) : act(a)),
  });

  // ---------- faixa de números ----------

  let typed = { min: String(store.get('notas:min', 1)), max: String(store.get('notas:max', 100)) };

  /** Lê os dois campos da faixa (na tela inicial ou na espera) e guarda para a próxima sala. */
  function readRange() {
    const { min, max } = S.drafts;
    typed = { min, max };
    const range = NotasGame.parseRange(min, max);
    store.set('notas:min', range.min);
    store.set('notas:max', range.max);
    return range;
  }

  /** base.js limpa os campos quando a sala fecha e quando a faixa não serve: aqui eles voltam como estavam. */
  function refill() {
    S.drafts = { ...typed, ...S.drafts };
  }

  // ---------- temas ----------

  const myThemes = () => store.get('notas:mythemes', []);
  const useBuiltin = () => store.get('notas:useBuiltin', true);
  const useMine = () => store.get('notas:useMine', true);

  let themeDeck = null;
  function drawThemes() {
    if (!themeDeck) themeDeck = new NotasGame.ThemeDeck([...(useBuiltin() ? NOTAS_THEMES : []), ...(useMine() ? myThemes() : [])]);
    return themeDeck.next(3);
  }

  function saveThemes(key, value) {
    store.set(`notas:${key}`, value);
    themeDeck = null; // as próximas sugestões já saem dos temas novos
  }

  // As sugestões saem dos temas deste celular (inclusive os importados) e só quem organiza vê.
  function hostOptions(st) {
    if (S.optionsRound !== st.round) {
      S.optionsRound = st.round;
      S.options = drawThemes();
    }
    return S.options;
  }

  // ---------- cores ----------

  // Do azul (baixo) ao vermelho (alto): a fila de celulares virados vira um degradê.
  function numberColor(n, min, max) {
    const f = max > min ? (n - min) / (max - min) : 0.5;
    const hue = Math.round(215 - 215 * f);
    return `hsl(${hue} 88% 62%)`;
  }

  // ---------- tela inicial ----------

  const rangeInput = (draft, label) => `<label><span>${label}</span><input class="input" data-draft="${draft}" inputmode="numeric" pattern="-?[0-9]*" maxlength="5" autocomplete="off"></label>`;
  const rangeInputs = () => rangeInput('min', 'de') + rangeInput('max', 'até');

  /** As regras: na tela inicial e na aba "Mesa", no meio da partida, onde todo mundo já entrou na sala. */
  function rules(home) {
    return `
      <ol>
        <li>${home ? 'Cada pessoa abre o site no próprio celular e entra na mesma sala. Precisa de 2 ou mais. ' : ''}Todos jogam juntos: ou a mesa inteira acerta, ou ninguém.</li>
        <li>A cada rodada, cada um recebe um <b>número secreto</b>, diferente dos outros. Segure a carta para ver o seu, sem mostrar para ninguém.</li>
        <li>Quem organiza escolhe um <b>tema</b>, tipo “Coisas pesadas”. Cada um fala algo que combine com o seu número: quem tem 95 diz “um caminhão”; quem tem 3, “uma pena”. <b>Não vale falar números.</b></li>
        <li>Conversem e ponham os celulares em fila na mesa, do <b>menor para o maior</b>.</li>
        <li>Virem as cartas uma por vez, começando pela menor. O app marca todo número que saiu fora de ordem. Nenhum marcado? A mesa venceu a rodada.</li>
      </ol>`;
  }

  function homeView() {
    return `
      <header class="hero">
        <div class="logo" aria-hidden="true"><span>1</span><span>?</span><span>100</span></div>
        <h1>Notas</h1>
        <p class="tag">Cada um recebe um número secreto. Falem sobre o tema, ponham os celulares em fila do menor para o maior e virem as cartas.</p>
      </header>
      ${resumeBox()}
      ${homeForm(`
        <div class="field" role="group" aria-label="Números das cartas">
          <span>Números das cartas</span>
          <div class="range-row">${rangeInputs()}</div>
          <div class="chips">
            ${[[1, 100], [1, 50], [1, 20], [0, 10]].map(([a, b]) => `<button type="button" class="chip" data-action="preset" data-min="${a}" data-max="${b}">${a}–${b}</button>`).join('')}
          </div>
        </div>
        ${sourcesView()}`)}
      ${avatarBox()}
      <details class="howto"><summary>Como se joga</summary>${rules(true)}</details>
      <a class="igoteca-link" href="https://igorcruzf.github.io/">Mais jogos na <b>Igoteca</b></a>`;
  }

  let importOpen = false;

  function sourcesView() {
    const mine = myThemes().length;
    return `
      <div class="field" role="group" aria-label="Sugestões de tema">
        <span class="split">Sugestões de tema <button type="button" class="link" data-action="toggleImport" aria-pressed="${importOpen}">${importOpen ? 'Fechar importação' : mine ? 'Trocar meus temas' : 'Importar meus temas'}</button></span>
        <div class="checks">
          <label class="check"><input type="checkbox" data-pref="useBuiltin" ${useBuiltin() ? 'checked' : ''}><span>Temas do Notas <small>(${NOTAS_THEMES.length})</small></span></label>
          <label class="check"><input type="checkbox" data-pref="useMine" ${useMine() && mine ? 'checked' : ''} ${mine ? '' : 'disabled'}><span>Meus temas <small>(${mine})</small></span></label>
        </div>
        ${importOpen ? importView(mine) : ''}
      </div>`;
  }

  function importView(mine) {
    return `
      <p class="hint">Uma linha por tema: <code>Tema | número baixo | número alto</code>. Ex.: <code>Coisas pesadas | levinho | pesadíssimo</code></p>
      <textarea class="input" data-draft="import" rows="6" aria-label="Meus temas" placeholder="Cole aqui os seus temas"></textarea>
      <div class="pair">
        <label class="btn btn-line">Abrir arquivo .txt<input type="file" accept=".txt,.json,text/plain,application/json" data-file="import" hidden></label>
        <button type="button" class="btn btn-line" data-action="saveImport">Salvar temas</button>
      </div>
      ${mine ? `<button type="button" class="link danger" data-action="clearImport">Apagar ${mine === 1 ? 'meu tema' : `meus ${mine} temas`}</button>` : ''}`;
  }

  // ---------- espera ----------

  function playersView(st) {
    return `
      <ul class="players ${st.players.length > 8 ? 'compact' : ''}">
        ${st.players.map((p) => `
          <li data-pessoa="${h(p.id)}" class="${p.online && !p.away ? '' : 'away'}">
            <span class="dot" style="--c:${p.color}">${faceOf(p)}</span>
            <span class="pname">${h(p.name)}${p.id === st.me ? ' <small>(você)</small>' : ''}${p.id === st.hostId ? ' <small class="crown">organiza</small>' : ''}${p.away ? ' <small>ausente</small>' : ''}</span>
          </li>`).join('')}
      </ul>`;
  }

  const hostName = (st) => h((st.players.find((p) => p.id === st.hostId) || { name: 'Quem organiza' }).name);

  function lobbyView(st) {
    const enough = st.players.filter((p) => !p.away).length >= st.minPlayers;
    return `
      <section class="stage">
        <p class="invite">Chame o pessoal com o código</p>
        <div class="big-code">${h(st.code)}</div>
        <div class="pair"><button class="btn btn-line" data-action="share">Convidar</button>${trocaBtn('btn btn-line')}</div>
        <div class="panel">
          <div class="split range-show">
            <span>Cartas de <b>${st.min}</b> até <b>${st.max}</b></span>
            ${isHost(st) ? `<button class="link" data-action="toggleRange" aria-pressed="${S.rangeOpen}">${S.rangeOpen ? 'Fechar' : 'Mudar'}</button>` : ''}
          </div>
          ${isHost(st) && S.rangeOpen ? `<form data-form="range" class="range-row inline" novalidate>${rangeInputs()}<button class="btn btn-line" type="submit">Salvar</button></form>` : ''}
          <h2>${plural(st.players.length, 'pessoa', 'pessoas')} na sala</h2>
          ${playersView(st)}
        </div>
      </section>
      <footer class="dock">${isHost(st)
        ? `<button class="btn btn-go" data-action="start" ${enough ? '' : 'disabled'}>${enough ? 'Começar rodada' : `Esperando mais gente (mín. ${st.minPlayers})`}</button>`
        : `<p class="wait">Esperando ${hostName(st)} começar.</p>`}</footer>`;
  }

  // ---------- rodada ----------

  const deckTag = (st) => `Rodada ${st.round} · cartas de ${st.min} a ${st.max}`;
  /** Tema comprido sai em letra menor (no painel e na lista). */
  const lengthClass = (t) => (t.length > 70 ? 'longest' : t.length > 34 ? 'long' : '');

  function themeView(st) {
    if (!st.theme) {
      return `
        <div class="theme">
          <p class="label"><span>${deckTag(st)}</span></p>
          <h2 class="long">${hostName(st)} está escolhendo o tema…</h2>
          <p class="hint">Já dá para espiar seu número.</p>
        </div>`;
    }
    const { t, lo, hi } = st.theme;
    return `
      <div class="theme">
        <p class="label"><span>Rodada ${st.round} · tema</span>${isHost(st) ? '<button class="link" data-action="changeTheme">Trocar tema</button>' : ''}</p>
        <h2 class="${lengthClass(t)}">${h(t)}</h2>
        <div class="scale"><span><b>${st.min}</b>${h(lo)}</span><span><b>${st.max}</b>${h(hi)}</span></div>
      </div>`;
  }

  /** Só o primeiro nome, a não ser que duas pessoas da mesa tenham o mesmo. */
  function shortName(p, players) {
    const first = (x) => x.name.split(' ')[0];
    return players.some((x) => x !== p && first(x) === first(p)) ? p.name : first(p);
  }

  /** As cartas na ordem em que viraram. O lugar de quem falta já fica guardado: nada muda de lugar quando alguém vira. */
  function flipsView(st) {
    const total = st.players.filter((p) => p.playing).length;
    let last = -Infinity;
    let wrong = false;
    const cards = st.flips.map((f) => {
      const drop = f.number < last;
      last = f.number;
      wrong = wrong || drop;
      const p = st.players.find((x) => x.id === f.id);
      return `<li class="${drop ? 'drop' : ''}" style="--bg:${numberColor(f.number, st.min, st.max)};--len:${String(f.number).length}"><b>${f.number}</b><span>${h(p ? shortName(p, st.players) : '')}</span></li>`;
    });
    while (cards.length < total) cards.push('<li class="empty" aria-hidden="true"></li>');
    const count = wrong ? '✕ fora de ordem' : `${st.flips.length} de ${total}`;
    return `
      <div class="flips">
        <p>${st.flips.length ? `Ordem em que viraram · ${count}` : 'Virem uma por vez, da menor para a maior'}</p>
        <ol class="${total > 10 ? 'many' : ''}" style="--cols:${total <= 5 ? total : total <= 10 ? Math.ceil(total / 2) : 5}">${cards.join('')}</ol>
      </div>`;
  }

  function cardView(st) {
    const n = st.myNumber;
    if (n == null) return '<p class="hint">Você entra na próxima rodada.</p>';
    const bg = `--bg:${numberColor(n, st.min, st.max)}`;
    if (st.myRevealed) {
      const me = st.players.find((p) => p.id === st.me);
      // só gira na hora em que vira, e não a cada vez que outra pessoa vira a dela
      return `
        <div class="card face ${S.faceUp ? '' : 'turning'}" style="${bg}">
          <span class="num" data-fit>${n}</span>
          <span class="who">${h(me ? me.name : '')}</span>
        </div>`;
    }
    return `
      <div class="card back ${S.peek ? 'peeking' : ''}" data-peek role="button" aria-label="Segure para ver seu número">
        <span class="peek-num" style="${bg}">${n}</span>
        <span class="back-hint">Segure para ver seu número</span>
      </div>`;
  }

  /** Enquanto escolhe o tema, quem organiza vê a lista de sugestões, ou os campos para escrever um. */
  function chooseView(st) {
    const options = hostOptions(st);
    const writing = S.customOpen || !options.length;
    const piece = writing ? `
      <form class="custom" id="custom" data-form="custom" autocomplete="off" novalidate>
        <input class="input" data-draft="ct" maxlength="120" enterkeyhint="done" placeholder="Ex.: Coisas que cabem na mochila">
        <div class="pair">
          <input class="input" data-draft="clo" maxlength="60" enterkeyhint="done" placeholder="${st.min} = …">
          <input class="input" data-draft="chi" maxlength="60" enterkeyhint="done" placeholder="${st.max} = …">
        </div>
      </form>` : `
      <div class="options">${options.map((o, i) => `
        <button class="option" data-action="pickOption" data-i="${i}"><b class="${lengthClass(o.t)}">${h(o.t)}</b><span>${h(o.lo || '…')} → ${h(o.hi || '…')}</span></button>`).join('')}
      </div>`;
    const buttons = writing ? `
      ${options.length ? '<button class="btn btn-line" data-action="toggleCustom">Voltar</button>' : ''}
      <button class="btn btn-go" type="submit" form="custom">Usar este tema</button>` : `
      <button class="btn btn-line" data-action="moreThemes">Outros temas</button>
      <button class="btn btn-line" data-action="toggleCustom">Escrever um tema</button>`;
    return `
      <section class="painel">
        <div class="theme">
          <p class="label"><span>${deckTag(st)}</span></p>
          <h2>${writing ? 'Escreva um tema' : 'Escolha o tema'}</h2>
          ${options.length ? '' : '<p class="hint">Sem sugestões ligadas.</p>'}
        </div>
      </section>
      <section class="palco">${piece}</section>
      <footer class="dock">${buttons}</footer>`;
  }

  // Quem está ausente não segura a rodada.
  const allTurned = (st) => st.players.every((p) => !p.playing || p.away || p.revealed);

  function roundView(st) {
    if (isHost(st) && !st.theme) return chooseView(st);
    const turn = st.myNumber == null ? ''
      : st.myRevealed ? '<button class="link" data-action="hide">Desvirar</button>'
      : '<button class="btn btn-go" data-action="reveal">Virar carta</button>';
    return `
      <section class="painel ${st.myRevealed ? 'is-flipped' : ''}">
        ${themeView(st)}
        ${st.theme || st.flips.length ? flipsView(st) : ''}
      </section>
      <section class="palco">${cardView(st)}</section>
      <footer class="dock">
        ${isHost(st) ? `<button class="btn ${allTurned(st) ? 'btn-go' : 'btn-line'}" data-action="next">Nova rodada</button>` : ''}
        ${turn}
      </footer>`;
  }

  /** Rodada nova: some o que era da rodada de antes. */
  function newRound(st, moved) {
    if (!moved || st.phase !== 'round') return;
    S.customOpen = false;
    S.peek = false;
    for (const k of ['ct', 'clo', 'chi']) delete S.drafts[k];
  }

  // ---------- toques e campos ----------

  function submit(form) {
    if (form === 'range') {
      try {
        S.rangeOpen = !act('range', readRange());
      } catch (err) {
        return toast(err.message);
      }
      return render();
    }
    const t = (S.drafts.ct || '').trim();
    if (!t) return toast('Escreva o tema.');
    document.activeElement.blur();
    act('pickTheme', { theme: { t, lo: S.drafts.clo || '', hi: S.drafts.chi || '' } });
  }

  const actions = {
    preset(el) {
      S.drafts.min = el.dataset.min;
      S.drafts.max = el.dataset.max;
      render();
    },
    toggleImport() {
      importOpen = !importOpen;
      render();
    },
    saveImport() {
      let list;
      try {
        list = NotasGame.parseThemes(S.drafts.import);
      } catch (err) {
        return toast(err.message);
      }
      if (!list.length) return toast('Nenhum tema encontrado. Use uma linha por tema.');
      saveThemes('mythemes', list);
      saveThemes('useMine', true);
      S.drafts.import = '';
      importOpen = false;
      toast(`${plural(list.length, 'tema salvo', 'temas salvos')} neste celular.`);
      render();
    },
    async clearImport() {
      if (!(await ask('Apagar os temas importados deste celular?', 'Apagar', { anyPhase: true }))) return;
      saveThemes('mythemes', []);
      render();
    },
    toggleRange(el, st) {
      S.rangeOpen = !S.rangeOpen;
      S.drafts.min = String(st.min);
      S.drafts.max = String(st.max);
      render();
    },
    toggleCustom() {
      S.customOpen = !S.customOpen;
      render();
      if (S.customOpen) $app.querySelector('[data-draft="ct"]').focus();
    },
    moreThemes() {
      S.options = drawThemes();
      render();
    },
    pickOption(el) { act('pickTheme', { theme: S.options[Number(el.dataset.i)] }); },
    changeTheme() {
      S.options = drawThemes();
      S.customOpen = false;
      act('changeTheme');
    },
    async next(el, st) {
      if (!allTurned(st) && !(await ask('Nem todo mundo virou a carta. Começar outra rodada mesmo assim?'))) return;
      act('next');
    },
  };

  document.addEventListener('change', async (e) => {
    const { pref, file } = e.target.dataset;
    if (pref) saveThemes(pref, e.target.checked);
    if (file && e.target.files[0]) {
      S.drafts.import = await e.target.files[0].text();
      render();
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

  refill();
  start();
})();
