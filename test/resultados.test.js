// Como a partida acabou, para o perfil de cada pessoa (a opção `results` do base.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../game.js');

test('a mesa vence a rodada se todo mundo virou na ordem', () => {
  assert.deepEqual(G.results({ phase: 'round', numbers: { a: 7, b: 3 }, revealed: { b: 1, a: 2 } }), { by: { a: 'won', b: 'won' } });
  assert.deepEqual(G.results({ phase: 'round', numbers: { a: 7, b: 3 }, revealed: { a: 1, b: 2 } }), { by: { a: 'lost', b: 'lost' } });
  assert.deepEqual(G.results({ phase: 'round', numbers: { a: 7, b: 3 }, revealed: { a: 1 } }), null);
  assert.deepEqual(G.results({ phase: 'round', numbers: {}, revealed: {} }), null);
  assert.deepEqual(G.results({ phase: 'lobby', numbers: {}, revealed: {} }), null);
});
