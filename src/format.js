// SSF v1: data-only, bounded, strict. Factories and asset URLs come from trusted application code.
const own = (obj, key) => Object.hasOwn(obj, key);
const ID = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const WEATHER = new Set(['sunny', 'cloudy']);
const SEASONS = new Set(['spring', 'summer', 'autumn', 'winter']);
const CAMERAS = new Set(['isometric', 'orbit']);
const fail = (where, message) => { throw new TypeError(`SSF ${where}: ${message}`); };
function record(value, keys, where) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail(where, 'expected plain object');
  for (const key of Object.keys(value)) if (!keys.includes(key)) fail(where, 'unexpected field ' + key);
}
function id(value, where) { if (typeof value !== 'string' || !ID.test(value)) fail(where, 'invalid identifier'); return value; }
function choice(value, allowed, where) { if (!allowed.has(value)) fail(where, 'unsupported value'); return value; }
function vec(value, where, limit = 1000) {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= limit)) fail(where, 'expected three finite, bounded numbers');
  return [...value];
}
export function validateEnvironment(value = {}) {
  record(value, ['time', 'weather', 'season'], 'environment');
  const time = own(value, 'time') ? value.time : '15:30';
  if (typeof time !== 'string' || !TIME.test(time)) fail('environment.time', 'expected HH:mm');
  return {
    time,
    weather: choice(own(value, 'weather') ? value.weather : 'sunny', WEATHER, 'environment.weather'),
    season: choice(own(value, 'season') ? value.season : 'spring', SEASONS, 'environment.season')
  };
}
export function validateScene(value) {
  record(value, ['version', 'scene', 'style', 'camera', 'environment', 'objects'], 'root');
  if (value.version !== 1) fail('version', 'expected 1');
  if (!Array.isArray(value.objects) || value.objects.length > 500) fail('objects', 'expected array of at most 500 objects');
  const seen = new Set();
  const objects = value.objects.map((o, i) => {
    const p = `objects[${i}]`;
    record(o, ['id', 'type', 'position', 'rotation', 'scale'], p);
    const key = id(o.id, p + '.id');
    if (seen.has(key)) fail(p, 'duplicate id');
    seen.add(key);
    const scale = own(o, 'scale') ? vec(o.scale, p + '.scale', 100) : [1,1,1];
    if (scale.some(x => x <= 0)) fail(p + '.scale', 'must be positive');
    return {id: key, type: id(o.type, p + '.type'), position: vec(o.position, p + '.position'),
      rotation: own(o, 'rotation') ? vec(o.rotation, p + '.rotation') : [0,0,0], scale};
  });
  return {version:1, scene:id(value.scene, 'scene'), style:id(value.style, 'style'),
    camera:choice(value.camera, CAMERAS, 'camera'), environment:validateEnvironment(value.environment), objects};
}
// Apply only explicitly supported fields to existing objects; never allow arbitrary code, URLs, or object creation.
export function validatePatch(current, patch) {
  record(patch, ['environment', 'objects'], 'patch');
  const next = structuredClone(current);
  if (own(patch, 'environment')) {
    record(patch.environment, ['time','weather','season'], 'patch.environment');
    next.environment = validateEnvironment({...next.environment, ...patch.environment});
  }
  if (own(patch, 'objects')) {
    if (!Array.isArray(patch.objects) || patch.objects.length > 500) fail('patch.objects','invalid array');
    const seen = new Set();
    for (const change of patch.objects) {
      record(change, ['id','position','rotation','scale'], 'patch.object');
      const entry = next.objects.find(o => o.id === change.id);
      if (!entry || seen.has(change.id)) fail('patch.object','unknown or duplicate id');
      seen.add(change.id);
      for (const key of ['position','rotation','scale']) if (own(change,key)) entry[key] = change[key];
    }
  }
  return validateScene(next);
}
