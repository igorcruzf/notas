// Regras do Notas aplicadas pelo log de eventos da biblioteca de salas (sem rede).
const test = require('node:test');
const assert = require('node:assert');
const Salas = require('../vendor/salas.js');
const { definition, viewFor, parseRange, parseThemes, ThemeDeck } = require('../game.js');

const GAME = definition();

function table(names, range = { min: 1, max: 100 }) {
  const events = [];
  let seq = 0;
  const push = (type, by, data) => {
    const ev = { id: `ev${String(++seq).padStart(4, '0')}`, ts: seq, by, type, data };
    events.push(ev);
    const d = Salas.derive(GAME, events);
    if (d.rejected.has(ev.id)) {
      events.pop();
      throw new Error(d.rejected.get(ev.id));
    }
    return d;
  };
  const ids = names.map((n) => n.toLowerCase());
  push('$create', ids[0], { options: range });
  ids.forEach((id, i) => push('$join', id, { name: names[i] }));
  const t = {
    ids,
    events,
    // como o app: toda ação leva o `step` que a pessoa está vendo
    act: (by, type, data) => push(type, by, type.startsWith('$') ? data : { step: t.st.step, ...data }),
    get d() {
      return Salas.derive(GAME, events);
    },
    get st() {
      return t.d.state;
    },
    view: (pid) => viewFor(t.st, pid, t.d.roster, () => true),
  };
  return t;
}

test('números distintos dentro da faixa, e cada um só vê o seu', () => {
  const t = table(['Ana', 'Bia', 'Caio', 'Duda', 'Edu']);
  t.act('ana', 'start');
  const nums = t.ids.map((id) => t.view(id).myNumber);
  assert.strictEqual(new Set(nums).size, nums.length);
  nums.forEach((n) => assert.ok(Number.isInteger(n) && n >= 1 && n <= 100));
  const v = t.view('bia');
  assert.ok(!('numbers' in v));
  assert.deepStrictEqual(v.flips, []);
});

test('faixa pequena: usa todos os números sem repetir', () => {
  const t = table(['A', 'B', 'C'], { min: 0, max: 2 });
  t.act('a', 'start');
  for (let r = 0; r < 20; r++) {
    t.act('a', 'next');
    assert.deepStrictEqual(t.ids.map((id) => t.view(id).myNumber).sort(), [0, 1, 2]);
  }
});

test('faixa menor que o número de jogadores não deixa começar', () => {
  const t = table(['A', 'B', 'C'], { min: 1, max: 2 });
  assert.throws(() => t.act('a', 'start'), /menos números que jogadores/);
});

test('só quem organiza controla rodada, faixa e tema', () => {
  const t = table(['Ana', 'Bia']);
  assert.throws(() => t.act('bia', 'start'), /organiza/);
  assert.throws(() => t.act('bia', 'range', { min: 1, max: 10 }), /organiza/);
  t.act('ana', 'range', { min: 5, max: 15 });
  t.act('ana', 'start');
  assert.throws(() => t.act('bia', 'pickTheme', { theme: { t: 'x' } }), /organiza/);
  t.act('ana', 'pickTheme', { theme: { t: '  Coisas pesadas ', lo: 'leve', hi: 'pesado' } });
  assert.deepStrictEqual(t.view('bia').theme, { t: 'Coisas pesadas', lo: 'leve', hi: 'pesado' });
  assert.throws(() => t.act('ana', 'range', { min: 1, max: 9 }), /entre as rodadas/);
});

test('quem organiza sai: a próxima pessoa assume a sala', () => {
  const t = table(['Ana', 'Bia', 'Caio']);
  t.act('ana', 'start');
  t.act('ana', '$leave');
  assert.strictEqual(t.view('bia').hostId, 'bia');
  t.act('bia', 'pickTheme', { theme: { t: 'Animais' } });
  t.act('bia', 'next');
  assert.strictEqual(t.view('ana').myNumber ?? null, null);
  assert.strictEqual(Object.keys(t.st.numbers).length, 2);
  // e se a Bia ficar ausente, o Caio passa a organizar
  t.act('caio', '$away', { player: 'bia' });
  assert.strictEqual(t.view('caio').hostId, 'caio');
  assert.ok(t.view('bia').myNumber != null, 'ausente continua com o número da rodada');
});

test('virar carta revela o número na ordem em que viraram', () => {
  const t = table(['Ana', 'Bia', 'Caio']);
  t.act('ana', 'start');
  t.act('caio', 'reveal');
  t.act('ana', 'reveal');
  t.act('ana', 'reveal'); // repetir não muda a ordem
  const v = t.view('bia');
  assert.deepStrictEqual(v.flips.map((f) => f.id), ['caio', 'ana']);
  assert.strictEqual(v.flips[0].number, t.view('caio').myNumber);
  assert.strictEqual(v.myRevealed, false);
  t.act('caio', 'hide');
  assert.deepStrictEqual(t.view('bia').flips.map((f) => f.id), ['ana']);
  t.act('ana', 'next');
  assert.deepStrictEqual(t.view('bia').flips, []);
});

test('quem entra no meio da rodada recebe número livre; sem número sobrando, não entra', () => {
  const t = table(['A', 'B'], { min: 1, max: 3 });
  t.act('a', 'start');
  t.act('c', '$join', { name: 'C' });
  assert.deepStrictEqual(['a', 'b', 'c'].map((id) => t.view(id).myNumber).sort(), [1, 2, 3]);
  assert.throws(() => t.act('d', '$join', { name: 'D' }), /Não sobrou número/);
});

test('mesmo log em outra ordem dá os mesmos números em todos os celulares', () => {
  const t = table(['Ana', 'Bia', 'Caio']);
  t.act('ana', 'start');
  t.act('bia', 'reveal');
  assert.deepStrictEqual(Salas.derive(GAME, t.events).state, Salas.derive(GAME, [...t.events].reverse()).state);
});

test('validação da faixa', () => {
  assert.deepStrictEqual(parseRange('1', '100'), { min: 1, max: 100 });
  assert.deepStrictEqual(parseRange('-10', '10'), { min: -10, max: 10 });
  assert.throws(() => parseRange('10', '10'), /maior/);
  assert.throws(() => parseRange('', '10'), /inteiros/);
  assert.throws(() => parseRange('1.5', '10'), /inteiros/);
  assert.throws(() => parseRange('1', '99999'), /faixa vai/);
});

test('importação de temas: linhas com | e JSON', () => {
  const list = parseThemes('# comentário\nCoisas pesadas | levinho | pesadíssimo\n\nSó o tema\nTema com baixo | baixo');
  assert.deepStrictEqual(list, [
    { t: 'Coisas pesadas', lo: 'levinho', hi: 'pesadíssimo' },
    { t: 'Só o tema', lo: '', hi: '' },
    { t: 'Tema com baixo', lo: 'baixo', hi: '' },
  ]);
  assert.deepStrictEqual(parseThemes('[{"t":"A","lo":"b","hi":"c"},{"t":""}]'), [{ t: 'A', lo: 'b', hi: 'c' }]);
  assert.throws(() => parseThemes('[oops'), /JSON/);
});

test('sugestões não repetem até passar pela lista toda', () => {
  const deck = new ThemeDeck([{ t: 'a' }, { t: 'b' }, { t: 'c' }, { t: 'd' }, { t: 'e' }, { t: 'f' }]);
  const seen = [...deck.next(3), ...deck.next(3)].map((x) => x.t);
  assert.strictEqual(new Set(seen).size, 6);
  assert.deepStrictEqual(new ThemeDeck([]).next(3), []);
});

test('virar a carta no instante em que outra rodada começa não revela o número novo', () => {
  const t = table(['Ana', 'Bia', 'Caio']);
  t.act('ana', 'start');
  const old = t.st.step;
  t.act('ana', 'next');
  assert.throws(() => t.act('bia', 'reveal', { step: old }), /já passou/);
  assert.equal(t.view('ana').flips.length, 0);
  assert.throws(() => t.act('ana', 'start'), /já começou/);
  assert.throws(() => t.act('ana', 'next', { step: old }), /já passou/, 'dois toques em "nova rodada" não pulam duas');
});

test('mesa vota e tira alguém: some da fila e o número volta a ficar livre', () => {
  const t = table(['Ana', 'Bia', 'Caio', 'Duda'], { min: 1, max: 4 });
  t.act('ana', 'start');
  t.act('duda', 'reveal');
  t.act('ana', '$kick', { player: 'duda', vote: true });
  t.act('bia', '$kick', { player: 'duda', vote: true });
  assert.equal(t.view('ana').flips.length, 0);
  assert.ok(!t.view('ana').players.some((p) => p.id === 'duda'));
  t.act('edu', '$join', { name: 'Edu' }); // cabe de novo na faixa 1–4
  assert.ok(t.view('edu').myNumber != null);
});

test('quem organiza encerra a rodada: volta para a espera sem tema, número nem carta virada', () => {
  const t = table(['Ana', 'Bia', 'Caio']);
  t.act('ana', 'start');
  t.act('ana', 'pickTheme', { theme: { t: 'Animais' } });
  t.act('bia', 'reveal');
  assert.throws(() => t.act('bia', 'lobby'), /Só quem organiza/);
  t.act('ana', 'lobby');
  const v = t.view('bia');
  assert.deepStrictEqual([v.phase, v.theme, v.myNumber, v.myRevealed, v.flips], ['lobby', null, null, false, []]);
  t.act('ana', 'range', { min: 1, max: 10 });
  t.act('ana', 'start');
  assert.strictEqual(t.view('bia').round, 2);
  assert.ok(t.view('bia').myNumber <= 10);
});
