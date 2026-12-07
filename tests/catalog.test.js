const test = require('node:test');
const assert = require('node:assert/strict');
require('../data/items');
require('../data/journals');
const { create, iconUrl } = require('../js/catalog');
const { summarize } = require('../js/calculator');

const { AlbionItemData: data, AlbionJournalData: journalData } = globalThis;
const catalog = create(data, journalData);
const variant = (id) => catalog.variants.get(id);

test('covers the weapon, armor, off-hand and wearable Tinker families', () => {
  const weapons = [
    'arcanestaff', 'axe', 'bow', 'crossbow', 'cursestaff', 'dagger', 'firestaff',
    'froststaff', 'hammer', 'holystaff', 'knuckles', 'mace', 'naturestaff',
    'quarterstaff', 'shapeshifterstaff', 'spear', 'sword',
  ];
  assert.deepEqual(catalog.tree.find((node) => node.key === 'weapons').children.map((node) => node.key).sort(), weapons);
  for (const family of weapons) assert.equal(catalog.within(['weapons', family]).length, 8, family);
  for (const material of ['plate', 'leather', 'cloth']) {
    for (const slot of ['head', 'armor', 'shoes']) {
      const pieces = catalog.within(['armors', material, slot]);
      const expected = material === 'leather' ? 10 : 9;
      assert.equal(pieces.filter((piece) => piece.tiers[4]).length, expected, `${material}/${slot}`);
    }
  }
  for (const family of ['shieldtype', 'booktype', 'torchtype']) {
    assert.equal(catalog.within(['offhands', family]).length, 6, family);
  }
  for (const family of ['gathering', 'capes', 'bags']) assert.ok(catalog.within(['other', family]).length);
  assert.equal(catalog.items.size, 279);
  assert.equal(catalog.variants.size, 7027);
  assert.equal(data.unresolved.length, 0);
});

test('all variants have unique official IDs, recipes, and compatible journals', () => {
  const ids = new Set();
  for (const item of data.items) {
    for (const [tier, entry] of Object.entries(item.tiers)) {
      const levels = Object.keys(entry.levels).map(Number);
      assert.deepEqual(levels, Number(tier) >= 4 ? [0, 1, 2, 3, 4] : [0], item.id);
      for (const level of levels) {
        const [id, fame, recipeIndex] = entry.levels[level];
        assert.equal(id, `T${tier}_${item.id}${level ? `@${level}` : ''}`);
        assert.ok(!ids.has(id), id);
        ids.add(id);
        assert.ok(entry.names.every(Boolean), id);
        assert.ok(Number.isSafeInteger(fame) && fame >= 0, id);
        const recipes = data.recipes[recipeIndex];
        assert.ok(recipes.length, id);
        for (const recipe of recipes) {
          assert.ok(recipe.length, id);
          for (const [material, units] of recipe) {
            assert.ok(data.materials[material].every(Boolean) && units > 0, id);
          }
        }
        if (fame === 0) {
          assert.equal(entry.journalId, null, id);
        } else {
          const journal = journalData.journals[entry.journalId];
          assert.equal(journal.tier, Number(tier), id);
          assert.ok(entry.stations.some((station) => data.stations[station].journal === journal.type), id);
        }
      }
    }
  }
  assert.equal(ids.size, data.variantCount);
});

test('journal capacities and station mapping match the game across tiers', () => {
  const capacities = [900, 1800, 3600, 7200, 14400, 28380, 58590];
  for (const type of ['WARRIOR', 'HUNTER', 'MAGE', 'TOOLMAKER']) {
    for (const [index, capacity] of capacities.entries()) {
      const id = `T${index + 2}_JOURNAL_${type}`;
      assert.equal(journalData.journals[id].capacity, capacity);
      assert.equal(journalData.journals[id].emptyId, `${id}_EMPTY`);
    }
  }
  for (const [id, type] of Object.entries({
    T4_2H_CROSSBOW: 'WARRIOR', T4_2H_KNUCKLES_SET1: 'WARRIOR',
    T4_2H_SHAPESHIFTER_SET1: 'HUNTER', T4_MAIN_SPEAR: 'HUNTER',
    T4_OFF_TORCH: 'HUNTER', T4_OFF_BOOK: 'MAGE', T4_OFF_SHIELD: 'WARRIOR',
    T4_BAG: 'TOOLMAKER', T4_ARMOR_GATHERER_FIBER: 'TOOLMAKER',
  })) assert.equal(variant(id).journal.type, type, id);
});

test('fame matches normal items, artifacts, avalonian, fey, crystal, and royal recipes', () => {
  const verified = {
    T2_MAIN_SWORD: 36, T3_MAIN_SWORD: 180,
    T4_2H_BOW: 720, T4_MAIN_MACE: 540, T4_ARMOR_PLATE_SET1: 360,
    T4_HEAD_PLATE_SET1: 180, T4_SHOES_PLATE_SET1: 180, T4_OFF_SHIELD: 180,
    T4_MAIN_ROCKMACE_KEEPER: 594, T4_HEAD_PLATE_AVALON: 252,
    T4_HEAD_PLATE_FEY: 234, T4_2H_BOW_CRYSTAL: 1008,
    T6_ARMOR_PLATE_SET1: 4320, 'T6_ARMOR_PLATE_SET1@2': 17280,
    'T4_ARMOR_PLATE_ROYAL@4': 0, T1_MAIN_SWORD: 0,
  };
  for (const [id, fame] of Object.entries(verified)) assert.equal(variant(id).fame, fame * 100, id);
  assert.equal(variant('T4_MAIN_ROCKMACE_KEEPER').recipes.length, 2);
  assert.equal(variant('T4_ARMOR_PLATE_ROYAL@4').recipes[0][0][0], 'T4_ARMOR_PLATE_SET1@4');
  assert.equal(variant('T3_MAIN_SWORD@1'), undefined);
});

test('all tiers and enchantments use independently documented normal bow fame', () => {
  const fameTable = {
    2: [48], 3: [240], 4: [720, 1440, 2880, 5760, 11520],
    5: [2880, 5760, 11520, 23040, 46080],
    6: [8640, 17280, 34560, 69120, 138240],
    7: [20640, 41280, 82560, 165120, 330240],
    8: [44640, 89280, 178560, 357120, 714240],
  };
  for (const [tier, values] of Object.entries(fameTable)) {
    values.forEach((fame, level) => {
      const id = `T${tier}_2H_BOW${level ? `@${level}` : ''}`;
      assert.equal(variant(id).fame, fame * 100, id);
    });
  }
});

test('search is bilingual and accent-insensitive and returns one official variant per item', () => {
  assert.deepEqual(catalog.filter(['weapons', 'mace'], 4, 2, 'Bedrock', 'es').map((v) => v.id), ['T4_MAIN_ROCKMACE_KEEPER@2']);
  assert.ok(catalog.filter(['weapons', 'mace'], 4, 2, 'MAZA iniciado', 'en').length >= 1);
  const results = catalog.filter([], 8, 4, '', 'es');
  assert.equal(new Set(results.map((v) => v.item.id)).size, results.length);
  assert.ok(results.every((v) => v.id.startsWith('T8_') && v.id.endsWith('@4')));
  assert.match(iconUrl('T6_ARMOR_PLATE_SET1@2'), /T6_ARMOR_PLATE_SET1@2\.png/);
});

test('real mixed crafts share the same journal across enchantments and artifact types', () => {
  const output = summarize([
    { variant: variant('T4_ARMOR_PLATE_SET1'), quantity: '3' },
    { variant: variant('T4_MAIN_ROCKMACE_KEEPER@1'), quantity: '2' },
    { variant: variant('T4_OFF_SHIELD'), quantity: '1' },
    { variant: variant('T4_ARMOR_PLATE_ROYAL@4'), quantity: '50' },
    { variant: variant('T5_OFF_SHIELD'), quantity: '1' },
    { variant: variant('T4_OFF_TORCH'), quantity: '1' },
  ]);
  const smith = output.groups.get('T4_JOURNAL_WARRIOR');
  assert.equal(smith.fame, 363600n);
  assert.equal(smith.buy, 2n);
  assert.equal(smith.full, 1n);
  assert.equal(smith.percent, 1);
  assert.equal(output.buy, 4n);
  assert.equal(output.full, 1n);
});
