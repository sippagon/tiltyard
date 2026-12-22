/* Shared mutable game state. Everything that more than one module reads and writes lives here. */
export const state = {
  ARENA: 10.6, // core/state: radius of the round yard
  siege: null, // game/siege: the state of the castle siege, or null in other modes
  said: [], // game/siege: what happened to the objectives, for ui/siegehud
  map: null, // game/match: the map being fought over (game/maps), or null for the round yard
  arrows: [],
  crates: [], // core/state
  thrown: [], // core/state: weapons in the air (combat/throw.js)
  kit: false, // ui/quickkit: the loadout panel is open over the fight
  drops: [], // core/state: weapons on the ground, { f, slot, w, x0, z0, x, z, yaw, at }
  score: [0, 0], // core/state
  rounds: [0, 0], // core/state
  matchOver: 0, // core/state
  now: 0, // core/state
  freeze: 0, // core/state
  fighters: [], // core/state
  events: [], // core/state
  lesson: 0, // game/lessons
  mode: 'menu', // game/match
  me: undefined, // game/match
  brains: [], // game/match
  pend: [0, 0], // game/match
  att: 1, // audio/sound
  pan: 0, // audio/sound
  R: undefined, // render/scene
  scene: undefined, // render/scene
  cam: undefined, // render/scene
  models: [], // render/scene
  sparks: [], // render/scene
  shake: 0, // render/scene
  crowd: undefined, // render/scene
  cheer: 0, // render/scene
  hurt: 0, // ui/feedback
  dirT: 0, // ui/feedback
  dirA: 0, // ui/feedback
  acc: 0, // game/loop
  pvWant: null, // render/renderer
  BIND: undefined, // input/bindings
  held: null, // input/input
  capturing: null, // ui/controls
  screen: 'main', // ui/menu
};

export const emit = (type, o = {}) =>
  state.events.push({
    type,
    ...o,
  });
