(() => {
  'use strict';

  const key = 'albion-journal-calculator:v1';
  const defaults = { language: 'es', tier: 4, enchantment: 0, crafts: [] };

  function load() {
    try {
      const state = JSON.parse(localStorage.getItem(key)) ?? {};
      return {
        language: state.language === 'en' ? 'en' : 'es',
        tier: Number.isInteger(state.tier) && state.tier >= 1 && state.tier <= 8
          ? state.tier : defaults.tier,
        enchantment: Number.isInteger(state.enchantment) && state.enchantment >= 0 && state.enchantment <= 4
          ? state.enchantment : defaults.enchantment,
        crafts: Array.isArray(state.crafts) ? state.crafts : [],
      };
    } catch {
      return { ...defaults };
    }
  }

  function save(state) {
    try {
      localStorage.setItem(key, JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  globalThis.AlbionStorage = { load, save };
})();
