const test = require('node:test');
const assert = require('node:assert');
const { Room, parseRange, parseThemes } = require('../game.js');
const { THEMES } = require('../themes.js');

function roomWith(names, range = { min: 1, max: 100 }) {
  const room = new Room(THEMES);
  Object.assign(room, range);
  const ids = names.map((n) => room.join(n));
  ids.forEach((id) => room.connect(id));
  return { room, ids };
}

test('números distintos dentro da faixa e secretos para os outros', () => {
  const { room, ids } = roomWith(['Ana', 'Bia', 'Caio', 'Duda', 'Edu']);
  room.act(ids[0], { type: 'start' });
  const nums = ids.map((id) => room.viewFor(id).myNumber);
  assert.strictEqual(new Set(nums).size, nums.length);
  nums.forEach((n) => assert.ok(Number.isInteger(n) && n >= 1 && n <= 100));
  // a visão de Bia não contém o número de ninguém além do dela
  const v = room.viewFor(ids[1]);
  const json = JSON.stringify(v);
  assert.ok(!('numbers' in v));
  assert.deepStrictEqual(v.flips, []);
  nums.filter((_, i) => i !== 1).forEach((n) => assert.ok(!new RegExp(`"myNumber":${n}\\b`).test(json)));
});

test('faixa pequena: usa todos os números sem repetir', () => {
  const { room, ids } = roomWith(['A', 'B', 'C'], { min: 0, max: 2 });
  for (let r = 0; r < 20; r++) {
    room.act(ids[0], { type: 'next' });
    const nums = ids.map((id) => room.viewFor(id).myNumber).sort();
    assert.deepStrictEqual(nums, [0, 1, 2]);
  }
});

test('faixa menor que o número de jogadores não deixa começar', () => {
  const { room, ids } = roomWith(['A', 'B', 'C'], { min: 1, max: 2 });
  assert.throws(() => room.act(ids[0], { type: 'start' }), /menos números que jogadores/);
});

test('só quem criou a sala controla rodada, faixa e tema', () => {
  const { room, ids } = roomWith(['Ana', 'Bia']);
  assert.throws(() => room.act(ids[1], { type: 'start' }), /Só quem criou/);
  assert.throws(() => room.act(ids[1], { type: 'range', min: 1, max: 10 }), /Só quem criou/);
  room.act(ids[0], { type: 'range', min: 5, max: 15 });
  room.act(ids[0], { type: 'start' });
  assert.strictEqual(room.viewFor(ids[1]).options.length, 0, 'sugestões só para quem escolhe');
  assert.strictEqual(room.viewFor(ids[0]).options.length, 3);
  assert.throws(() => room.act(ids[1], { type: 'pickTheme', theme: { t: 'x' } }), /Só quem criou/);
  room.act(ids[0], { type: 'pickTheme', theme: room.viewFor(ids[0]).options[1] });
  assert.ok(room.viewFor(ids[1]).theme.t);
  assert.throws(() => room.act(ids[0], { type: 'range', min: 1, max: 9 }), /entre as rodadas/);
});

test('virar carta revela o número na ordem em que viraram', () => {
  const { room, ids } = roomWith(['Ana', 'Bia', 'Caio']);
  room.act(ids[0], { type: 'start' });
  room.act(ids[2], { type: 'reveal' });
  room.act(ids[0], { type: 'reveal' });
  room.act(ids[0], { type: 'reveal' }); // repetir não muda a ordem
  const v = room.viewFor(ids[1]);
  assert.deepStrictEqual(v.flips.map((f) => f.id), [ids[2], ids[0]]);
  assert.strictEqual(v.flips[0].number, room.viewFor(ids[2]).myNumber);
  assert.strictEqual(v.myRevealed, false);
  room.act(ids[2], { type: 'hide' });
  assert.deepStrictEqual(room.viewFor(ids[1]).flips.map((f) => f.id), [ids[0]]);
  room.act(ids[0], { type: 'next' });
  assert.deepStrictEqual(room.viewFor(ids[1]).flips, []);
});

test('quem entra no meio da rodada recebe número livre', () => {
  const { room, ids } = roomWith(['A', 'B'], { min: 1, max: 3 });
  room.act(ids[0], { type: 'start' });
  const late = room.join('C');
  const nums = [...ids, late].map((id) => room.viewFor(id).myNumber).sort();
  assert.deepStrictEqual(nums, [1, 2, 3]);
  assert.throws(() => room.join('D'), /Não sobrou número/);
});

test('sala restaurada (recarregar a página de quem criou) mantém os números', () => {
  const { room, ids } = roomWith(['Ana', 'Bia']);
  room.act(ids[0], { type: 'start' });
  const before = room.viewFor(ids[1]).myNumber;
  const copy = new Room(THEMES, JSON.parse(JSON.stringify(room)));
  assert.strictEqual(copy.viewFor(ids[1]).myNumber, before);
  assert.strictEqual(copy.players.every((p) => p.online === 0), true);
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
  const themes = [{ t: 'a' }, { t: 'b' }, { t: 'c' }, { t: 'd' }, { t: 'e' }, { t: 'f' }];
  const room = new Room(themes);
  const seen = [];
  for (let i = 0; i < 2; i++) seen.push(...room.nextThemes(3).map((x) => x.t));
  assert.strictEqual(new Set(seen).size, 6);
});

test('sem temas: rodada começa e aceita tema escrito', () => {
  const room = new Room([]);
  const a = room.join('A');
  room.join('B');
  room.act(a, { type: 'start' });
  assert.deepStrictEqual(room.viewFor(a).options, []);
  room.act(a, { type: 'pickTheme', theme: { t: '  Meu tema  ', lo: 'x', hi: 'y' } });
  assert.deepStrictEqual(room.viewFor(a).theme, { t: 'Meu tema', lo: 'x', hi: 'y' });
});
