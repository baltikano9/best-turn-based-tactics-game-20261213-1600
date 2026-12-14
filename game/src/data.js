// data.js - every number and table of ASHEN BANNER: layout, palette, terrain, classes, abilities, maps, upgrades.
(function (AB) {
  'use strict';

  const LAYOUT = { W: 1280, H: 720, T: 78, BX: 14, BY: 60, COLS: 11, ROWS: 8, PX: 886, PW: 380 };

  const PAL = {
    ink: '#1d2740', inkSoft: '#4a5878', paper: '#fbf6e6', paper2: '#f1e8cc', line: '#3b4a6b',
    gold: '#f2b705', goldDark: '#a87b00', good: '#1f9d55', bad: '#d6342c', warn: '#e08a00',
    blue: '#2f7bff', playerRing: '#2b66d9', enemyRing: '#d6342c', mark: '#e8452c', shield: '#2f7bff', curse: '#8b2fa8',
    skyTop: '#bfe0f5', skyBot: '#f6efd6'
  };

  // Terrain: cost = move points to enter, cover = % subtracted from enemy hit chance against a unit standing there.
  const TERRAIN = {
    '.': { id: 'plains', name: 'Plains', cost: 1, cover: 0, passable: true, desc: 'Open ground. Move cost 1.' },
    'f': { id: 'forest', name: 'Forest', cost: 2, cover: 20, passable: true, blocksView: true, desc: 'Move cost 2. Cover: -20% to be hit. Blocks ranged view (-15%).' },
    'h': { id: 'hill', name: 'Hill', cost: 2, cover: 0, passable: true, high: true, desc: 'Move cost 2. High ground: ranged +1 range, +15% hit.' },
    'w': { id: 'water', name: 'Water', cost: 99, cover: 0, passable: false, desc: 'Impassable. A Shove into water drowns the victim.' },
    'r': { id: 'ruins', name: 'Ruins', cost: 1, cover: 15, passable: true, desc: 'Move cost 1. Cover: -15% to be hit.' },
    'd': { id: 'road', name: 'Road', cost: 1, cover: 0, passable: true, desc: 'Road. Move cost 1.' }
  };

  const ABILITIES = {
    strike: { id: 'strike', name: 'Sword Strike', kind: 'attack', target: 'enemy', range: [1, 1], hit: 85, dmg: [6, 9], melee: true, hint: 'Melee, 6-9 damage. +10% hit when an ally flanks the target.' },
    shieldwall: { id: 'shieldwall', name: 'Shield Wall', kind: 'shield', target: 'self', range: [0, 0], hint: 'You and adjacent allies take -4 damage until your next turn.' },
    aimed: { id: 'aimed', name: 'Aimed Shot', kind: 'attack', target: 'enemy', range: [2, 5], hit: 75, dmg: [5, 8], ranged: true, hint: 'Range 2-5, 5-8 damage. On a hill: +1 range and +15% hit.' },
    fireball: { id: 'fireball', name: 'Fireball', kind: 'aoe', target: 'tile', range: [2, 5], dmg: [5, 7], splash: [3, 5], ranged: true, hint: 'Never misses. Centre 5-7, adjacent 3-5. Burns forests (+2). Hurts allies!' },
    mark: { id: 'mark', name: "Hunter's Mark", kind: 'mark', target: 'enemy', range: [2, 6], ranged: true, hint: 'Marked foe is hit +25% by everyone until your next turn.' },
    heal: { id: 'heal', name: 'Mend', kind: 'heal', target: 'ally', range: [0, 3], amount: 8, hint: 'Restore 8 HP to a wounded ally within 3 tiles.' },
    shove: { id: 'shove', name: 'Shove', kind: 'push', target: 'enemy', range: [1, 1], dmg: [2, 2], hint: 'Push a foe one tile. Into water: drowned. Into a unit: both hurt.' },
    axe: { id: 'axe', name: 'Axe Swing', kind: 'attack', target: 'enemy', range: [1, 1], hit: 70, dmg: [4, 6], melee: true, hint: 'Melee, 4-6 damage, 70% base hit.' },
    bite: { id: 'bite', name: 'Bite', kind: 'attack', target: 'enemy', range: [1, 1], hit: 75, dmg: [3, 5], melee: true, hint: 'Melee, 3-5 damage. Moves 7 and hunts archers and mages.' },
    smash: { id: 'smash', name: 'Smash', kind: 'attack', target: 'enemy', range: [1, 1], hit: 65, dmg: [7, 10], melee: true, hint: 'Melee, 7-10 damage, 65% base hit. Immune to Shove.' },
    hexbolt: { id: 'hexbolt', name: 'Hex Bolt', kind: 'attack', target: 'enemy', range: [2, 4], hit: 80, dmg: [3, 5], ranged: true, curse: true, hint: 'Range 2-4, 3-5 damage. A hit Curses: -20% to hit.' },
    cleave: { id: 'cleave', name: 'Cleave', kind: 'attack', target: 'enemy', range: [1, 1], hit: 75, dmg: [6, 9], melee: true, hint: 'Melee, 6-9 damage. The war-band leader. Immune to Shove.' }
  };

  const CLASSES = {
    knight: { name: 'Knight', team: 'p', hp: 24, move: 4, init: 4, abilities: ['strike', 'shieldwall'], role: 'Tank. Shield Wall covers adjacent allies.' },
    archer: { name: 'Archer', team: 'p', hp: 16, move: 5, init: 7, abilities: ['aimed'], role: 'Long range. Loves hills.' },
    mage: { name: 'Mage', team: 'p', hp: 14, move: 4, init: 5, abilities: ['fireball', 'mark'], role: 'Area damage and Marks.' },
    cleric: { name: 'Cleric', team: 'p', hp: 18, move: 4, init: 3, abilities: ['heal', 'shove'], role: 'Heals, or shoves foes into water.' },
    raider: { name: 'Raider', team: 'e', hp: 11, move: 4, init: 6, abilities: ['axe'], role: 'Axe-wielding skirmisher.' },
    wolf: { name: 'Wolf', team: 'e', hp: 9, move: 7, init: 9, abilities: ['bite'], role: 'Fast. Hunts the weakest.' },
    hexer: { name: 'Hexer', team: 'e', hp: 9, move: 3, init: 6, abilities: ['hexbolt'], role: 'Ranged. Curses (-20% hit).' },
    brute: { name: 'Brute', team: 'e', hp: 24, move: 3, init: 2, abilities: ['smash'], heavy: true, role: 'Heavy. Cannot be shoved.' },
    captain: { name: 'Ash Captain', team: 'e', hp: 32, move: 3, init: 4, abilities: ['cleave'], heavy: true, boss: true, role: 'Warband leader.' }
  };

  const STATUS = {
    mark: { name: 'Marked', desc: '+25% to be hit' },
    shield: { name: 'Shielded', desc: 'Takes less damage' },
    curse: { name: 'Cursed', desc: '-20% to hit' }
  };

  // Maps: 11 x 8. . plains  f forest  h hill  w water  r ruins  d road
  const MAPS = [
    {
      name: 'Cinder Ford', blurb: 'Hold the bridge, then break the raiders.',
      rows: [
        '..ff..w..hh',
        '.f....ww.f.',
        '....r.w....',
        '.....ddd...',
        '..r..ddd.f.',
        '.f....w...h',
        '.....ww.f..',
        '..f..w.....'
      ],
      players: [['knight', 2, 3], ['archer', 1, 2], ['mage', 1, 4], ['cleric', 0, 3]],
      enemies: [['raider', 8, 2], ['raider', 8, 4], ['raider', 9, 1], ['wolf', 9, 6], ['hexer', 10, 3]]
    },
    {
      name: 'Hollow Ridge', blurb: 'Rivers split the field. Take the high ground.',
      rows: [
        '.hh..f..ff.',
        '.h..ff.....',
        '..r...w.h..',
        'd.dd.www.f.',
        'dddd..w..hh',
        '..f..w..r..',
        '.f...ww....',
        '...f.....ff'
      ],
      players: [['knight', 1, 4], ['archer', 0, 3], ['mage', 1, 2], ['cleric', 0, 5]],
      enemies: [['brute', 9, 4], ['raider', 8, 2], ['raider', 9, 6], ['hexer', 10, 3], ['wolf', 8, 5], ['wolf', 9, 1]]
    },
    {
      name: 'Ashen Keep', blurb: 'Cut down the Ash Captain and end the war.',
      rows: [
        '..f...rr.hh',
        '.h.....r..h',
        '..ww.f..rr.',
        '.dww.dddd..',
        '.d.....ddr.',
        '..ww.f..r..',
        '.h.....r..h',
        '..f...rr.hh'
      ],
      players: [['knight', 1, 3], ['archer', 0, 2], ['mage', 0, 4], ['cleric', 1, 4]],
      enemies: [['captain', 9, 3], ['brute', 8, 4], ['raider', 8, 2], ['hexer', 10, 2], ['hexer', 9, 5], ['wolf', 8, 5]]
    }
  ];

  // Between-map upgrades: apply(mods) edits the campaign's permanent modifiers.
  const UPGRADES = [
    { id: 'whetstone', name: 'Whetstone', icon: '+1', desc: 'Every player attack and spell deals +1 damage.', apply: (m) => { m.dmg += 1; } },
    { id: 'rations', name: 'Hearty Rations', icon: 'HP', desc: 'All heroes gain +4 maximum HP.', apply: (m) => { m.hp += 4; } },
    { id: 'boots', name: 'Swift Boots', icon: 'MV', desc: 'All heroes move 1 tile further.', apply: (m) => { m.move += 1; } },
    { id: 'eagle', name: 'Eagle Eye', icon: '%', desc: 'All player attacks gain +10% hit chance.', apply: (m) => { m.hit += 10; } },
    { id: 'longbow', name: 'Elven Longbow', icon: '->', desc: 'Archer range +1 (stacks with hills).', apply: (m) => { m.archerRange += 1; } },
    { id: 'wideflame', name: 'Wide Flame', icon: '3x3', desc: 'Fireball bursts in a full 3x3 square.', apply: (m) => { m.wide = true; } },
    { id: 'bulwark', name: 'Tower Shield', icon: 'SH', desc: 'Shield Wall absorbs 6 damage instead of 4.', apply: (m) => { m.shield += 2; } },
    { id: 'radiance', name: 'Radiance', icon: '+', desc: 'Mend restores 4 more HP.', apply: (m) => { m.heal += 4; } }
  ];

  function freshMods() {
    return { dmg: 0, hp: 0, move: 0, hit: 0, archerRange: 0, wide: false, shield: 0, heal: 0 };
  }

  AB.data = { LAYOUT, PAL, TERRAIN, ABILITIES, CLASSES, STATUS, MAPS, UPGRADES, freshMods };
})(window.AB = window.AB || {});
