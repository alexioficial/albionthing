((root) => {
  'use strict';

  // Store fame in hundredths so recipe factors and large batches stay exact.
  const FAME_SCALE = 100n;
  const MAX_QUANTITY_DIGITS = 24;

  function parseQuantity(value) {
    const digits = String(value).trim();
    if (!/^\d+$/.test(digits) || digits.length > MAX_QUANTITY_DIGITS) return null;
    return BigInt(digits);
  }

  function journalProgress(fame, capacity) {
    const target = BigInt(capacity) * FAME_SCALE;
    const full = fame / target;
    const remainder = fame % target;
    return {
      buy: full + (remainder > 0n ? 1n : 0n),
      full,
      remainder,
      percent: Number(remainder) / Number(target) * 100,
    };
  }

  function summarize(crafts) {
    const groups = new Map();
    let unresolved = 0;
    const rows = crafts.map(({ quantity, variant }) => {
      const units = parseQuantity(quantity) ?? 0n;
      if (variant.fame === null || (variant.fame > 0 && !variant.journal)) {
        if (units > 0n) unresolved++;
        return { fame: null, buy: null };
      }
      const fame = BigInt(variant.fame) * units;
      const journal = variant.journal;
      if (!journal || fame === 0n) return { fame, buy: 0n };

      const group = groups.get(journal.id) ?? { journal, fame: 0n };
      group.fame += fame;
      groups.set(journal.id, group);
      return { fame, ...journalProgress(fame, journal.capacity) };
    });

    let buy = 0n;
    let full = 0n;
    for (const group of groups.values()) {
      Object.assign(group, journalProgress(group.fame, group.journal.capacity));
      buy += group.buy;
      full += group.full;
    }
    return { rows, groups, buy, full, unresolved };
  }

  const calculator = { FAME_SCALE, MAX_QUANTITY_DIGITS, parseQuantity, journalProgress, summarize };
  if (typeof module === 'object' && module.exports) module.exports = calculator;
  else root.AlbionCalculator = calculator;
})(globalThis);
