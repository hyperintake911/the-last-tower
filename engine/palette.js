// The one palette everything is drawn from. Change a colour here and the
// whole world (site + every video) changes with it.
export const P = {
  ink: '#1a1420', paper: '#fbf1dc', paperD: '#e2cfa8', gold: '#ffcc4d', goldD: '#c98a1f', white: '#f4f1e8',
  // sky, horizon (0) → zenith (6)
  sky: ['#f5c27e', '#e0907a', '#9a7392', '#5a5a86', '#33406e', '#1f2a4f', '#141a33'],
  silhouette: '#6a5470',
  // sea, surface (0) → deep (4)
  sea: ['#3f8f8c', '#1f6673', '#164a5e', '#103247', '#0b2236'], foam: '#cfeee2',
  rock: ['#1e1c26', '#2e2b38', '#45404f', '#615a6a'], moss: ['#2f4f37', '#4a7a48'],
  stone: ['#3b3038', '#5a4a52', '#7a6468', '#9c8478'], mortar: '#2a2228',
  wall: ['#2c2430', '#3a3038', '#46383e'],
  wood: ['#4a2e22', '#7a4a2c', '#a8703e', '#d4a05a'],
  red: ['#7a2a2a', '#b8453a', '#e06a4a'],
  lamp: '#ffd36b', lampHi: '#fff2b0',
  leaf: ['#2f5d3a', '#4f8f4a', '#8cc26a'],
  blue: ['#26457a', '#3d6fb6'], grey: ['#5d6670', '#9aa3a8'],
  ghost: '#dfe9f5', ghostD: '#8fa3c0',
};

// Colours a tenant can be dressed in (picked from their handle, so the same
// person always looks the same).
export const LOOKS = {
  skin: [['#f0c2a0', '#c98a68'], ['#d9a27a', '#a8704e'], ['#a86e4a', '#7a4a30'], ['#7a4a30', '#553020']],
  hair: [['#2a1d18', '#140c0a'], ['#6b3a22', '#43220f'], ['#d9a441', '#a8741e'], ['#b8453a', '#7a2a2a'], ['#d8d4cc', '#9a958c']],
  shirt: [['#3d6fb6', '#26457a'], ['#c94f6d', '#8a2f48'], ['#5aa06a', '#36704a'], ['#e8b04a', '#b07a22'], ['#8a6ac0', '#5a4490'], ['#e06a4a', '#a8452a'], ['#4ab0b0', '#2a7878']],
  pants: ['#33405a', '#4a3a2a', '#2a2a30', '#5a4a3a'],
  hairStyle: ['short', 'long', 'beanie', 'short', 'bald'],
};
