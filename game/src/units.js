// units.js - unit creation and status effects (Marked, Shielded, Cursed).
(function (AB) {
  'use strict';

  const D = AB.data;
  let counter = 0;

  function resetIds() {
    counter = 0;
  }

  // n is the spawn order; it breaks initiative ties deterministically.
  function create(cls, team, x, y, mods, n) {
    const c = D.CLASSES[cls];
    const hpBonus = team === 'p' ? mods.hp : 0;
    const mvBonus = team === 'p' ? mods.move : 0;
    counter++;
    return {
      id: team + counter, cls, team, name: c.name, x, y,
      hp: c.hp + hpBonus, maxHp: c.hp + hpBonus, move: c.move + mvBonus,
      init: c.init + (30 - n) * 0.001,
      alive: true, moved: false, acted: false, statuses: [],
      vx: x, vy: y, ox: 0, oy: 0, fade: 1, scale: 1, flash: 0, facing: team === 'p' ? 1 : -1
    };
  }

  function statusOf(u, id) {
    for (const s of u.statuses) if (s.id === id) return s;
    return null;
  }

  function has(u, id) {
    return statusOf(u, id) !== null;
  }

  // One status of each kind per source; re-casting refreshes it.
  function addStatus(u, id, srcId, power) {
    u.statuses = u.statuses.filter((s) => !(s.id === id && s.src === srcId));
    u.statuses.push({ id, src: srcId, power: power || 0 });
  }

  // Statuses a caster put on others last until that caster's next turn begins.
  function expireBySource(units, srcId) {
    for (const u of units) u.statuses = u.statuses.filter((s) => s.src !== srcId);
  }

  function list(units, team) {
    return units.filter((u) => u.alive && u.team === team);
  }

  // Heavy units (Brute, Ash Captain) cannot be shoved out of place.
  function isHeavy(u) {
    return !!D.CLASSES[u.cls].heavy;
  }

  function abilitiesOf(u) {
    return D.CLASSES[u.cls].abilities.map((id) => D.ABILITIES[id]);
  }

  AB.units = { resetIds, create, statusOf, has, addStatus, expireBySource, list, isHeavy, abilitiesOf };
})(window.AB = window.AB || {});
