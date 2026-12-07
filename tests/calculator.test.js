const test = require('node:test');
const assert = require('node:assert/strict');
const { journalProgress, summarize, parseQuantity } = require('../js/calculator');

const blacksmith = { id: 'T4_JOURNAL_WARRIOR', capacity: 3600 };
const fletcher = { id: 'T4_JOURNAL_HUNTER', capacity: 3600 };
const master = { id: 'T6_JOURNAL_WARRIOR', capacity: 14400 };

test('splits exact fills and carries excess over as many journals as needed', () => {
  assert.deepEqual(journalProgress(720000n, 3600), {
    buy: 2n, full: 2n, remainder: 0n, percent: 0,
  });
  assert.deepEqual(journalProgress(900000n, 3600), {
    buy: 3n, full: 2n, remainder: 180000n, percent: 50,
  });
  assert.equal(journalProgress(0n, 3600).buy, 0n);
});

test('groups by official journal ID before rounding', () => {
  const rows = [
    { quantity: '3', variant: { fame: 72000, journal: blacksmith } },
    { quantity: '2', variant: { fame: 72000, journal: blacksmith } },
    { quantity: '1', variant: { fame: 72000, journal: fletcher } },
    { quantity: '1', variant: { fame: 432000, journal: master } },
  ];
  const result = summarize(rows);
  assert.equal(result.rows[0].buy, 1n);
  assert.equal(result.rows[1].buy, 1n);
  assert.equal(result.groups.get(blacksmith.id).buy, 1n);
  assert.equal(result.groups.get(blacksmith.id).full, 1n);
  assert.equal(result.groups.get(fletcher.id).percent, 20);
  assert.equal(result.groups.get(master.id).percent, 30);
  assert.equal(result.buy, 3n);
  assert.equal(result.full, 1n);
});

test('distinguishes explicit zero fame from unresolved values', () => {
  const result = summarize([
    { quantity: '2', variant: { fame: 0, journal: null } },
    { quantity: '1', variant: { fame: null, journal: null } },
    { quantity: '0', variant: { fame: null, journal: null } },
  ]);
  assert.equal(result.rows[0].buy, 0n);
  assert.equal(result.rows[1].buy, null);
  assert.equal(result.unresolved, 1);
  assert.equal(result.groups.size, 0);
});

test('preserves hundredths and handles counts beyond Number.MAX_SAFE_INTEGER', () => {
  const result = summarize([
    { quantity: '9007199254740993', variant: { fame: 360000, journal: blacksmith } },
    { quantity: '5', variant: { fame: 2475, journal: blacksmith } },
  ]);
  assert.equal(result.full, 9007199254740993n);
  assert.equal(result.buy, 9007199254740994n);
  assert.equal(result.groups.get(blacksmith.id).remainder, 12375n);
});

test('accepts nonnegative whole units without rounding or scientific notation', () => {
  assert.equal(parseQuantity('0010'), 10n);
  assert.equal(parseQuantity('0'), 0n);
  for (const invalid of ['', '-1', '2.5', '1e3', 'NaN', '9'.repeat(25)]) {
    assert.equal(parseQuantity(invalid), null);
  }
});
