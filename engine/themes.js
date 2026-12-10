// What a floor *is*. Pure data, no drawing: used by the rules (world.js),
// the renderer (rooms.js) and the site, so they always agree.
//
// Every job maps to a kit. A floor with a plot (RADIO ROOM?, BAKERY?...)
// or with 2+ residents of the same kit becomes that place: it gets a name,
// a sign outside and the whole room in that style. Mixed floors show one
// corner per resident, so you can read who lives there from the room.
export const KITS = {
  radio:     { name: 'RADIO ROOM', match: /radio|signal|telegraph|operator|broadcast/ },
  music:     { name: 'THE CLUB',   match: /\bdj\b|music|sing|guitar|drum|band|piano|rapper|producer|violin|entertain|perform|comedian|clown/ },
  bakery:    { name: 'BAKERY',     match: /bak|pastry|bread|cake|patissier/ },
  kitchen:   { name: 'KITCHEN',    match: /cook|chef|kitchen|food|barista/ },
  fishery:   { name: 'FISHERY',    match: /fish|angler/ },
  dock:      { name: 'SAIL LOFT',  match: /sail|captain|boat|navy|pirate|ship|rower/ },
  clinic:    { name: 'CLINIC',     match: /nurse|doctor|medic|vet|dentist|pharma|surgeon|paramedic|therap|priest|monk|healer/ },
  lookout:   { name: 'LOOKOUT',    match: /lookout|watch|guard|scout|astronom|pilot|explor|army|soldier|security|guardian|knight/ },
  dive:      { name: 'DIVE SHOP',  match: /dive|diver|swim|marine|ocean|surf/ },
  tailor:    { name: 'TAILOR',     match: /tailor|sew|fashion|design|seam|knit|stylist/ },
  school:    { name: 'SCHOOL',     match: /teach|tutor|professor|student|coach/ },
  workshop:  { name: 'WORKSHOP',   match: /mechanic|engineer|electric|plumb|robot|weld|coder|developer|programmer|smith|forge|armor|armour|armory|hacker|net ?runner|water|filtration|inventor|scientist/ },
  garden:    { name: 'GREENHOUSE', match: /garden|farm|botan|florist|plant|grow|pigeon|bird|beekeep/ },
  library:   { name: 'LIBRARY',    match: /librar|writ|author|poet|journal|reader|book|editor|philosoph|thinker|historian|teller/ },
  studio:    { name: 'STUDIO',     match: /paint|artist|illustrat|draw|photo|animat|sculpt|tattoo/ },
  woodshop:  { name: 'WOODSHOP',   match: /carpent|wood|build|joiner|construct|mason/ },
  market:    { name: 'MARKET',     match: /shop|sell|trade|merchant|store|vendor/ },
};
const ALIAS = { baker: 'bakery' };

export function kitOf(job = '') {
  const j = job.toLowerCase();
  for (const [k, v] of Object.entries(KITS)) if (v.match.test(j)) return k;
  return null; // no kit: they bring something personal instead
}

// → { key, themed, name, kits: [kit per resident, in floor order] }
export function floorTheme(floor, tenants) {
  const byId = id => tenants.find(t => t.id === id);
  const kits = floor.tenants.map(id => kitOf(byId(id)?.job));
  const type = ALIAS[floor.type] || floor.type;
  if (type === 'home') return { key: 'home', themed: false, name: floor.name, kits };
  if (KITS[type]) return { key: type, themed: true, name: floor.name || KITS[type].name, kits }; // a plot keeps the name it was given
  const count = {};
  for (const k of kits) if (k) count[k] = (count[k] || 0) + 1;
  const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] >= 2) return { key: top[0], themed: true, name: KITS[top[0]].name, kits };
  return { key: floor.tenants.length ? 'rooms' : 'vacant', themed: false, name: floor.name, kits };
}
