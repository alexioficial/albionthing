((root) => {
  'use strict';

  const labels = {
    all: ['Todo el equipo', 'All equipment'],
    weapons: ['Armas', 'Weapons'],
    sword: ['Espadas', 'Swords'], axe: ['Hachas', 'Axes'], mace: ['Mazas', 'Maces'],
    hammer: ['Martillos', 'Hammers'], crossbow: ['Ballestas', 'Crossbows'],
    knuckles: ['Guanteletes de guerra', 'War Gloves'], bow: ['Arcos', 'Bows'],
    spear: ['Lanzas', 'Spears'], dagger: ['Dagas', 'Daggers'],
    quarterstaff: ['Bastones de combate', 'Quarterstaffs'],
    naturestaff: ['Bastones de naturaleza', 'Nature Staffs'],
    shapeshifterstaff: ['Bastones de cambiaformas', 'Shapeshifter Staffs'],
    firestaff: ['Bastones de fuego', 'Fire Staffs'], froststaff: ['Bastones de hielo', 'Frost Staffs'],
    arcanestaff: ['Bastones arcanos', 'Arcane Staffs'], holystaff: ['Bastones sagrados', 'Holy Staffs'],
    cursestaff: ['Bastones malditos', 'Cursed Staffs'],
    armors: ['Armaduras', 'Armor'],
    plate: ['Placas', 'Plate'], leather: ['Cuero', 'Leather'], cloth: ['Tela', 'Cloth'],
    'plate/head': ['Cascos', 'Helmets'], 'plate/armor': ['Pecheras', 'Armor'], 'plate/shoes': ['Botas', 'Boots'],
    'leather/head': ['Capuchas', 'Hoods'], 'leather/armor': ['Chaquetas', 'Jackets'], 'leather/shoes': ['Zapatos', 'Shoes'],
    'cloth/head': ['Capuchas', 'Cowls'], 'cloth/armor': ['Túnicas', 'Robes'], 'cloth/shoes': ['Sandalias', 'Sandals'],
    offhands: ['Mano secundaria', 'Off-hands'],
    shieldtype: ['Escudos', 'Shields'], torchtype: ['Antorchas', 'Torches'], booktype: ['Tomos', 'Tomes'],
    other: ['Otros equipos', 'Other equipment'], gathering: ['Ropa de recolección', 'Gathering gear'],
    wood: ['Leñador', 'Lumberjack'], rock: ['Cantero', 'Quarrier'], ore: ['Minero', 'Miner'],
    fiber: ['Cosechador', 'Harvester'], hide: ['Desollador', 'Skinner'], fish: ['Pescador', 'Fisherman'],
    capes: ['Capas', 'Capes'], bags: ['Bolsas', 'Bags'],
  };
  const kinds = {
    standard: ['Normal', 'Standard'], artifact: ['Artefacto', 'Artifact'],
    royal: ['Real', 'Royal'], avalonian: ['Avaloniano', 'Avalonian'],
    crystal: ['Cristalino', 'Crystal'], fey: ['Feérico', 'Fey'],
  };
  const slots = {
    mainhand: ['Una mano', 'One-handed'], twohanded: ['Dos manos', 'Two-handed'],
    offhand: ['Mano secundaria', 'Off-hand'], head: ['Cabeza', 'Head'],
    armor: ['Torso', 'Chest'], shoes: ['Pies', 'Feet'], cape: ['Capa', 'Cape'], bag: ['Bolsa', 'Bag'],
  };
  const order = Object.keys(labels);
  const text = (pair, language) => pair?.[language === 'en' ? 1 : 0];
  const normalize = (value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

  function categoryName(path, language) {
    const last = path.at(-1) ?? 'all';
    const pair = labels[path.slice(-2).join('/')] ?? labels[last];
    return text(pair, language) ?? last;
  }

  function create(data, journalData) {
    const items = new Map();
    const variants = new Map();
    const searchNames = new Map();
    const tree = [];
    for (const item of data.items) {
      items.set(item.id, item);
      for (const [tier, entry] of Object.entries(item.tiers)) {
        searchNames.set(entry, normalize(entry.names.join(' ')));
        for (const [level, [id, fame, recipe]] of Object.entries(entry.levels)) {
          variants.set(id, {
            id, item, tier: Number(tier), level: Number(level), fame, names: entry.names,
            journal: journalData.journals[entry.journalId] ?? null,
            stations: entry.stations.map((code) => data.stations[code]), recipes: data.recipes[recipe],
          });
        }
      }
      let branch = tree;
      const path = [];
      for (const key of item.category) {
        path.push(key);
        let node = branch.find((child) => child.key === key);
        if (!node) {
          node = { key, path: [...path], count: 0, children: [] };
          branch.push(node);
          branch.sort((left, right) => order.indexOf(left.key) - order.indexOf(right.key));
        }
        node.count++;
        branch = node.children;
      }
    }

    function within(path) {
      return data.items.filter((item) => path.every((part, index) => item.category[index] === part));
    }

    function variantAt(item, tier, level) {
      return variants.get(item.tiers[tier]?.levels[level]?.[0]);
    }

    function filter(path, tier, level, query, language) {
      const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
      return within(path)
        .filter((item) => {
          const tierEntry = item.tiers[tier];
          return tierEntry?.levels[level] && terms.every((term) => searchNames.get(tierEntry).includes(term));
        })
        .map((item) => variantAt(item, tier, level))
        .sort((left, right) => text(left.names, language).localeCompare(text(right.names, language), language));
    }

    return { items, variants, tree, within, variantAt, filter, materials: data.materials, journalData };
  }

  function iconUrl(id, size = 96) {
    return `https://render.albiononline.com/v1/item/${encodeURIComponent(id).replace('%40', '@')}.png?size=${size}`;
  }

  const catalog = { create, text, categoryName, iconUrl, kinds, slots };
  if (typeof module === 'object' && module.exports) module.exports = catalog;
  else root.AlbionCatalog = catalog;
})(globalThis);
