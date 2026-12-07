const fs = require('node:fs/promises');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const REVISION = 'd277a5cf8a76535f1dccadbf35b36350ae2665aa';
const FILES = ['items.json', 'formatted/items.json', 'buildings.json'];
const STATIONS = {
  FORGE: { journal: 'WARRIOR', es: 'Forja del guerrero', en: 'Warrior’s Forge' },
  HUNTERSLODGE: { journal: 'HUNTER', es: 'Logia del cazador', en: 'Hunter’s Lodge' },
  MAGICITEMS: { journal: 'MAGE', es: 'Torre del mago', en: 'Mage’s Tower' },
  TOOLMAKER: { journal: 'TOOLMAKER', es: 'Taller de herramientas', en: 'Toolmaker' },
};
const JOURNAL_LABELS = {
  WARRIOR: ['Herrero', 'Blacksmith'], HUNTER: ['Flechero', 'Fletcher'],
  MAGE: ['Herrero mágico', 'Imbuer'], TOOLMAKER: ['Hojalatero', 'Tinker'],
};
const CAPACITIES = { 2: 900, 3: 1800, 4: 3600, 5: 7200, 6: 14400, 7: 28380, 8: 58590 };
const list = (value) => value == null ? [] : Array.isArray(value) ? value : [value];
const idOf = (item) => item['@uniquename'];
const tierOf = (item) => Number(item['@tier']);
const sortIds = (left, right) => left.localeCompare(right, 'en');

function stationIndex(buildings) {
  const stations = new Map();
  for (const building of buildings.craftbuilding) {
    const code = /^T[1-8]_(\w+)$/.exec(idOf(building))?.[1];
    if (!Object.hasOwn(STATIONS, code)) continue;
    for (const entry of list(building.craftingitemlist?.craftitem)) {
      const id = idOf(entry);
      const codes = stations.get(id) ?? new Set();
      codes.add(code);
      stations.set(id, codes);
    }
  }
  return stations;
}

function categoryOf(item) {
  const slot = item['@slottype'];
  const market = item['@shopcategory'];
  const family = item['@shopsubcategory1'];
  if (market === 'weapons' && slot === 'mainhand') return ['weapons', family];
  if (market === 'offhands' && slot === 'offhand') return ['offhands', family];
  if (['head', 'armors', 'shoes'].includes(market) && /^(plate|leather|cloth)_/.test(family)) {
    return ['armors', family.split('_')[0], slot];
  }
  if (market === 'gathering' && ['head', 'armor', 'shoes', 'cape'].includes(slot)) {
    return ['other', 'gathering', family];
  }
  if (market === 'capes' && slot === 'cape') return ['other', 'capes'];
  if (market === 'bags' && slot === 'bag') return ['other', 'bags'];
  return null;
}

function itemKind(item) {
  const id = idOf(item);
  if (id.endsWith('_ROYAL')) return 'royal';
  if (id.endsWith('_AVALON')) return 'avalonian';
  if (id.endsWith('_CRYSTAL')) return 'crystal';
  if (id.endsWith('_FEY')) return 'fey';
  if (item['@destinyandjournalcraftfamefactor']) return 'artifact';
  return 'standard';
}

function readJournals(items, names) {
  const accepts = new Map();
  const journals = {};
  for (const item of items.journalitem) {
    const id = idOf(item);
    const match = /^T([2-8])_JOURNAL_(WARRIOR|HUNTER|MAGE|TOOLMAKER)$/.exec(id);
    if (!match) continue;
    const [, tier, type] = match;
    const capacity = Number(item['@maxfame']);
    if (capacity !== CAPACITIES[tier]) throw new Error(`Capacidad de ${id} cambió a ${capacity}`);
    const emptyId = `${id}_EMPTY`;
    if (!names.has(emptyId)) throw new Error(`Falta la entrada localizada de ${emptyId}`);
    journals[id] = { id, emptyId, tier: Number(tier), type, capacity, names: names.get(emptyId) };
    for (const mission of list(item.famefillingmissions?.craftitemfame)) {
      for (const entry of list(mission.validitem)) {
        const eligibleId = entry['@id'];
        const previous = accepts.get(eligibleId);
        if (previous && previous !== id) throw new Error(`Dos diarios para ${eligibleId}`);
        accepts.set(eligibleId, id);
      }
    }
  }
  if (Object.keys(journals).length !== 28) throw new Error('Se esperaban 28 diarios de artesanía');
  return { journals, accepts };
}

function createFameReader(items) {
  const refined = new Map();

  function materialFame(id) {
    const item = items.get(id);
    if (!item) return null;
    if (item['@famevalue'] != null) return Number(item['@famevalue']);
    if (item['@shopsubcategory1'] !== 'refinedresources') return null;
    if (refined.has(id)) return refined.get(id);

    // The first refining recipe is the regular recipe. Later alternatives
    // can replace part of its input with a faction token.
    const recipe = list(item.craftingrequirements)[0];
    if (!recipe?.craftresource) return null;
    let total = 0;
    for (const resource of list(recipe.craftresource)) {
      const fame = materialFame(idOf(resource));
      if (fame === null) return null;
      total += fame * Number(resource['@count']);
    }
    const value = total / Number(recipe['@amountcrafted'] ?? 1);
    refined.set(id, value);
    return value;
  }

  return function journalFame(item, variant, recipes) {
    if ((variant['@famevalue'] ?? item['@famevalue']) === '0') return 0;
    const factor = Number(variant['@destinyandjournalcraftfamefactor']
      ?? item['@destinyandjournalcraftfamefactor'] ?? 1);
    const values = new Set();
    for (const recipe of recipes) {
      let base = 0;
      for (const resource of list(recipe.craftresource)) {
        // In these equipment recipes, artifacts, tokens, and preserved
        // base equipment have zero return and contribute zero base fame.
        if (resource['@maxreturnamount'] === '0') continue;
        const fame = materialFame(idOf(resource));
        if (fame === null) return null;
        base += fame * Number(resource['@count']);
      }
      const scaled = base * factor * 100 / Number(recipe['@amountcrafted'] ?? 1);
      if (Math.abs(scaled - Math.round(scaled)) > 1e-6) return null;
      values.add(Math.round(scaled));
    }
    return values.size === 1 ? values.values().next().value : null;
  };
}

function generate(raw, formatted, buildings, revision) {
  const nodes = Object.values(raw.items).flat().filter((item) => item?.['@uniquename']);
  const itemIndex = new Map(nodes.map((item) => [idOf(item), item]));
  const names = new Map(formatted.map((item) => [
    item.UniqueName, [item.LocalizedNames?.['ES-ES'], item.LocalizedNames?.['EN-US']],
  ]));
  const stations = stationIndex(buildings.buildings);
  const { journals, accepts } = readJournals(raw.items, names);
  const getFame = createFameReader(itemIndex);
  const groups = new Map();
  const recipes = [];
  const recipeIndices = new Map();
  const materials = {};
  const variants = new Set();
  const unresolved = [];
  const excluded = [];

  function recipeIndex(requirements) {
    const recipesForVariant = requirements.map((recipe) => list(recipe.craftresource).map((resource) => {
      const id = idOf(resource);
      const enchantment = Number(resource['@enchantmentlevel'] ?? 0);
      const materialId = enchantment ? `${id}@${enchantment}` : id;
      materials[materialId] ??= names.get(materialId) ?? names.get(id) ?? [null, null];
      return [materialId, Number(resource['@count'])];
    }));
    const key = JSON.stringify(recipesForVariant);
    if (!recipeIndices.has(key)) {
      recipeIndices.set(key, recipes.length);
      recipes.push(recipesForVariant);
    }
    return recipeIndices.get(key);
  }

  for (const item of nodes) {
    const id = idOf(item);
    const tier = tierOf(item);
    const category = categoryOf(item);
    if (!category || !/^T[1-8]_/.test(id) || !item.craftingrequirements) continue;
    if (item['@hidefromplayeroncontext'] === 'all' || Number(item['@requiredaccesslevel'] ?? 0) > 0) {
      excluded.push([id, 'restricted']);
      continue;
    }
    if (!stations.has(id)) {
      excluded.push([id, 'no-public-station']);
      continue;
    }

    const groupId = id.replace(/^T[1-8]_/, '');
    const journalId = accepts.get(id) ?? null;
    const stationCodes = [...stations.get(id)];
    if (journalId && !stationCodes.some((code) => STATIONS[code].journal === journals[journalId].type)) {
      throw new Error(`Estación y diario en conflicto para ${id}`);
    }
    if (groups.get(groupId)?.tiers[tier]) throw new Error(`Objeto duplicado: ${id}`);
    const group = groups.get(groupId) ?? {
      id: groupId, category, kind: itemKind(item),
      slot: item['@twohanded'] === 'true' ? 'twohanded' : item['@slottype'],
      tiers: {},
    };
    const labels = names.get(id);
    if (!labels?.every(Boolean)) throw new Error(`Falta un nombre oficial de ${id}`);
    const levels = {};
    for (const variant of [item, ...list(item.enchantments?.enchantment)]) {
      const level = Number(variant['@enchantmentlevel'] ?? 0);
      const requirements = list(variant.craftingrequirements);
      if (!requirements.some((recipe) => recipe.craftresource)) continue;
      const variantId = level ? `${id}@${level}` : id;
      if (variants.has(variantId) || !names.has(variantId)) throw new Error(`Variante duplicada o desconocida: ${variantId}`);
      variants.add(variantId);
      let fame = getFame(item, variant, requirements);
      if (!journalId) {
        // T1 has no crafting journals. A public recipe with zero fame
        // (e.g. royal armor) is intentionally absent from the valid-item lists.
        fame = tier === 1 || fame === 0 ? 0 : null;
      }
      if (fame === null) unresolved.push(variantId);
      levels[level] = [variantId, fame, recipeIndex(requirements)];
    }
    group.tiers[tier] = { names: labels, stations: stationCodes, journalId, levels };
    groups.set(groupId, group);
  }

  for (const id of Object.keys(materials)) {
    if (!materials[id].every(Boolean)) throw new Error(`Falta un nombre de material: ${id}`);
  }
  if (groups.size < 250) throw new Error('El catálogo parece incompleto');

  return {
    catalog: {
      revision, variantCount: variants.size, excluded, unresolved, stations: STATIONS,
      items: [...groups.values()].sort((left, right) => sortIds(left.id, right.id)),
      materials, recipes,
    },
    journalData: { types: JOURNAL_LABELS, journals },
  };
}

async function readSources(local, revision) {
  return Promise.all(FILES.map(async (name) => {
    if (local) return JSON.parse(await fs.readFile(path.join(local, name.replace('/', '-')), 'utf8'));
    const url = `https://raw.githubusercontent.com/ao-data/ao-bin-dumps/${revision}/${name}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
    if (!response.ok) throw new Error(`${response.status}: ${url}`);
    return response.json();
  }));
}

async function main() {
  const args = process.argv.slice(2);
  const local = args.includes('--local') ? args[args.indexOf('--local') + 1] : null;
  const revision = args.includes('--revision') ? args[args.indexOf('--revision') + 1] : REVISION;
  if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('--revision requiere un SHA completo');
  const { catalog, journalData } = generate(...await readSources(local, revision), revision);
  const output = path.join(ROOT, 'data');
  await fs.mkdir(output, { recursive: true });
  for (const [file, symbol, value] of [
    ['items.js', 'AlbionItemData', catalog], ['journals.js', 'AlbionJournalData', journalData],
  ]) {
    await fs.writeFile(path.join(output, file),
      `// Generado por scripts/generate-catalog.js a partir de ao-bin-dumps.\n` +
      `globalThis.${symbol} = ${JSON.stringify(value)};\n`);
  }
  console.log(`${catalog.items.length} objetos, ${catalog.variantCount} variantes, ${catalog.unresolved.length} sin fama verificada.`);
  if (catalog.unresolved.length) console.log(catalog.unresolved.join(', '));
}

if (require.main === module) main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

module.exports = { generate };
