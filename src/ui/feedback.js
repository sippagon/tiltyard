import { state } from '../core/state.js';
import { clang, grunt, hiss, place, thud, tone } from '../audio/sound.js';
import { FOES } from '../combat/foes.js';
import { bearing } from '../combat/hits.js';
import { WEAPONS, severs } from '../combat/weapons.js';
import { T } from '../core/settings.js';
import { $, hypot, max, min, wrap } from '../core/util.js';
import { LESSONS } from '../game/lessons.js';
import { openKit } from './quickkit.js';
import { siegeNews } from './siegehud.js';
import { bleed, pool } from '../render/gore.js';
import { burst } from '../render/scene.js';

/* ---------- Events to feedback ---------- */
export const say = (t, c = '#fff') => {
  const d = document.createElement('div');
  d.textContent = t;
  d.style.color = c;
  $('feed').append(d);
  while ($('feed').children.length > 3) $('feed').firstChild.remove();
  setTimeout(() => d.remove(), 1100);
};
const restart = (e) => {
  e.classList.remove('on');
  void e.offsetWidth;
  e.classList.add('on');
};
const SIGN = {
  open: ['#d9a521', 'M27 5l-9 15 11 6-8 20'],
  ok: ['#d9a521', 'M13 25l7 8 13-15'],
  bad: ['#b3121f', 'M14 17l18 18M32 17L14 35'],
  foe: ['#4a5560', 'M12 26h22'],
};
function icon(kind, text) {
  const [c, d] = SIGN[kind];
  $('ishield').setAttribute('fill', c);
  $('isign').setAttribute('d', d);
  $('ico').lastElementChild.textContent = text;
  restart($('ico'));
}
const from = (o) => {
  state.dirT = 1;
  state.dirA = -wrap(bearing(state.me, o) - state.me.yaw);
};
function killed(e) {
  const d = document.createElement('div');
  for (const [t, c] of [
    [e.by.name, e.by.team ? '#9fd0ff' : '#ffb0b0'],
    [' killed ', '#fff'],
    [e.f.name, e.f.team ? '#9fd0ff' : '#ffb0b0'],
  ]) {
    const x = document.createElement('span');
    x.textContent = t;
    x.style.color = c;
    d.append(x);
  }
  $('kills').append(d);
  while ($('kills').children.length > 5) $('kills').firstChild.remove();
  setTimeout(() => d.remove(), 6000);
}
/* a blocked blow knocks the defender's guard back along the line of the blow; the drawing plays
   it out (Model.draw). Purely visual: nothing in the fight reads it */
function jolt(f, by, amp) {
  if (!f || !by) return;
  const dx = f.x - by.x,
    dz = f.z - by.z,
    l = hypot(dx, dz) || 1;
  for (const m of state.models) if (m.f === f) m.jolt = { t: state.now, x: dx / l, z: dz / l, amp };
}
/* blood where a blow lands. The one that kills with an edge can take off what it hit; blunt weapons
   and points never do */
function wounded(e) {
  const w = WEAPONS[e.w],
    edged = w.dt !== 'blunt',
    dead = e.d.dead;
  if (e.haft || T.gore === 'off') {
    burst(e.p, 6, '#c7ab7c', 3.4, 1.1, e.dir);
    return;
  }
  bleed(e.p, Math.round((edged ? 12 : 5) + e.n * (edged ? 0.22 : 0.1) + (dead ? 16 : 0)), 3.2, e.dir);
  for (const m of state.models) {
    if (m.f === e.d) m.stain(e.p, edged ? 7 : 4);
    if (m.f === e.f && !e.thrown && !e.arrow) m.bloodied(min(1, (m.gory || 0) + (edged ? 0.6 : 0.3)));
  }
  if (!dead) return;
  pool(e.d);
  if (T.gore !== 'full' || !severs(e.w, e.k, e.haft)) return;
  const d = e.d,
    /* which side it struck: 0 the right, 1 the left */
    side = (e.p[0] - d.x) * Math.cos(d.yaw) - (e.p[2] - d.z) * Math.sin(d.yaw) > 0 ? 0 : 1,
    kind = e.zone === 'head' ? 'head' : e.zone === 'legs' ? 'leg' : 'arm',
    i = kind === 'head' ? 0 : kind === 'arm' && d.armless === side ? 1 - side : side;
  /* you have a body for each view; the one seen from outside loses the part */
  for (const m of state.models) if (m.f === d && !m.own) m.sever(kind, i, e.dir);
  hiss(1400, 300, 0.2, 0.5);
  thud(0.6);
}
export function react() {
  if (state.siege) siegeNews();
  for (const e of state.events) {
    const mine = e.f === state.me,
      onme = e.d === state.me,
      us = mine || onme,
      fz = (v) => {
        if (us) state.freeze = max(state.freeze, v * 0.3 * T.freeze);
      };
    if (e.p) place(e.p[0], e.p[2]);
    else if (mine) {
      state.att = 1;
      state.pan = 0;
    } else place(e.f.x, e.f.z);
    if (e.type === 'swing') {
      const s = e.a,
        h = e.f.W.head ? 0.7 : 1;
      hiss(
        (s.k === 'stab' ? 900 : 500) * h,
        (s.k === 'stab' ? 2600 : 1900) * h,
        (0.28 / h) * 0.9,
        0.36 * (s.heavy ? 1.4 : 1),
        1.4,
      );
      if (s.heavy || h < 1) tone(90, 60, 0.2, 0.12);
    }
    if (e.type === 'hit') {
      thud(e.haft ? 0.3 : 0.55);
      hiss(2600, 700, 0.12, 0.25);
      wounded(e);
      fz(e.heavy || e.zone === 'head' ? 0.12 : 0.08);
      if (us) state.cheer = min(1, state.cheer + 0.35);
      if (mine) {
        const g = e.zone === 'head';
        say(
          `${e.around ? 'Around the block ' : e.man === 'accel' ? 'Accel ' : e.man === 'drag' ? 'Drag ' : ''}${e.sp ? 'Special ' : e.counter ? 'Counter ' : e.mode === 'riposte' ? 'Riposte ' : ''}${g ? 'Head hit ' : ''}${e.haft ? 'Haft ' : ''}${e.thrown ? 'Throw ' : ''}${e.arrow ? 'Arrow ' : ''}${e.n}`,
          g ? '#ffcb45' : '#fff',
        );
        $('mark').setAttribute('stroke', g ? '#ffcb45' : '#fff');
        restart($('mark'));
        state.shake = max(state.shake, 0.35);
      } else if (onme) {
        state.hurt = 1;
        state.shake = 1;
        from(e.f);
        say(`-${e.n}`, '#ff9a9a');
        if (e.why) icon('bad', e.why);
        else if (e.cut) icon('bad', 'Your swing was stopped');
      }
    }
    if (e.type === 'parry') {
      jolt(e.f, e.d, e.sp ? 1.4 : 1);
      clang(0.3);
      burst(e.p, 20, '#ffe9a8', 5, 0.8);
      fz(0.055);
      if (us) state.shake = max(state.shake, 0.5);
      if (mine)
        icon(
          'ok',
          e.arrow
            ? 'Arrow stopped'
            : e.thrown
              ? 'Throw blocked'
              : e.sp
                ? 'Special blocked'
                : 'Blocked. Strike now',
        );
      else if (onme) icon('foe', 'They blocked');
    }
    if (e.type === 'counter') {
      jolt(e.f, e.d, 0.6);
      clang(0.42);
      burst(e.p, 34, '#fff2c4', 7, 1);
      fz(0.11);
      if (us) {
        state.shake = max(state.shake, 0.6);
        state.cheer = 1;
      }
      if (mine) icon('ok', 'Counter');
      else if (onme) icon('foe', 'Countered');
    }
    if (e.type === 'kicked') {
      if (e.broke) {
        clang(0.34);
        thud(0.75);
        tone(230, 70, 0.4, 0.3, 'square');
        burst(e.p, 26, '#ffe9a8', 5.5, 1);
        if (us) state.shake = max(state.shake, 0.7);
        if (mine) icon('open', 'Guard broken. Strike now');
        else if (onme) {
          from(e.f);
          icon('bad', 'They kicked through your block');
        }
      } else {
        thud(e.jab ? 0.45 : 0.55);
        if (e.stop) {
          hiss(3200, 1200, 0.1, 0.35);
          burst(e.p, 10, '#fff2c4', 4, 0.8);
        } else burst(e.p, 6, '#c7ab7c', 3, 1);
        if (mine) e.stop ? icon('ok', 'Interrupted') : say(e.jab ? 'Jab 10' : 'Shove 5');
        else if (onme) {
          state.shake = 1;
          from(e.f);
          e.stop ? icon('bad', 'Jabbed out of your swing') : say(e.jab ? 'Jabbed' : 'Shoved', '#ff9a9a');
        }
      }
      fz(0.05);
    }
    if (e.type === 'clash') {
      thud(0.5);
      clang(0.15);
      if (us) say('Clash');
    }
    if (e.type === 'disarm') {
      clang(0.45);
      thud(0.5);
      tone(520, 130, 0.35, 0.2, 'square');
      burst(e.p, 30, '#ffe9a8', 6, 1);
      fz(0.12);
      if (us) state.shake = max(state.shake, 0.8);
      if (mine) {
        icon('open', 'Disarmed them. Strike now');
        state.cheer = 1;
      } else if (onme) {
        state.hurt = 1;
        from(e.f);
        say(`-${e.n}`, '#ff9a9a');
        icon('bad', `Out of stamina. You lost your ${e.w.toLowerCase()}`);
      }
    }
    if (e.type === 'maim') {
      thud(0.7);
      hiss(1400, 300, 0.2, 0.5);
      grunt(e.d);
      fz(0.12);
      if (T.gore === 'full') for (const m of state.models) if (m.f === e.d) m.sever('arm', e.i, e.dir);
      if (us) state.cheer = 1;
      if (mine) say(T.gore === 'full' ? 'You took their arm off' : 'You ruined their arm', '#ffcb45');
      else if (onme)
        icon('bad', T.gore === 'full' ? 'You lost an arm. Fight on' : 'Your arm is useless. Fight on');
    }
    if (e.type === 'wind') {
      tone(330, 660, 0.4, 0.16);
      if (mine) {
        icon('ok', 'Second wind');
        state.cheer = 1;
      } else if (hypot(e.f.x - state.me.x, e.f.z - state.me.z) < 6) say('They got a second wind', '#ff9a9a');
    }
    if (e.type === 'throw') {
      grunt(e.f);
      hiss(420, 1500, 0.3, 0.4, 1.2);
    }
    if (e.type === 'land') {
      hiss(e.stick ? 900 : 500, 250, 0.09, 0.35);
      thud(0.18);
      burst(e.p, 6, '#c7ab7c', 2.2, 0.9);
    }
    if (e.type === 'pickup') {
      hiss(1500, 3200, 0.16, 0.18);
      if (mine) say(`Picked up ${WEAPONS[e.w].n.toLowerCase()}`);
    }
    if (e.type === 'break') {
      clang(0.3);
      if (mine) icon('bad', 'Out of stamina');
    }
    if (e.type === 'feint' || e.type === 'morph') {
      hiss(e.type === 'morph' ? 700 : 1500, e.type === 'morph' ? 2100 : 600, 0.16, 0.2, 1.6);
      if (mine) say(e.type === 'morph' ? 'Feint' : 'Cancelled');
      else if (state.me.state === 'block' && hypot(e.f.x - state.me.x, e.f.z - state.me.z) < 3)
        say('They feinted', '#ffcb45');
    }
    if (e.type === 'riposte') {
      hiss(2400, 5200, 0.14, 0.2, 2);
      if (mine) say('Riposte', '#ffcb45');
    }
    if (e.type === 'windup') {
      hiss(260, 520, 0.22, 0.07, 1.2);
      if (e.f.atk?.sp) {
        tone(70, 150, 0.7, 0.3, 'triangle');
        hiss(200, 900, 0.75, 0.16, 1);
      }
    }
    if (e.type === 'commit') grunt(e.f);
    if (e.type === 'dodge') hiss(400, 200, 0.2, 0.18);
    if (e.type === 'bend') hiss(240, 620, 0.5, 0.12, 3);
    if (e.type === 'dry') {
      hiss(900, 500, 0.08, 0.2);
      if (mine) icon('bad', state.crates.length ? 'Out of arrows: find a supply crate' : 'Out of arrows');
    }
    if (e.type === 'restock') {
      hiss(1500, 3200, 0.2, 0.22);
      thud(0.15);
      if (mine) say('Arrows refilled');
    }
    if (e.type === 'reload') {
      hiss(500, 300, 0.2, 0.2);
      /* the string drawn back, click by click */
      for (let i = 1; i < 7; i++)
        setTimeout(() => {
          if (e.f.state !== 'reload' || state.mode !== 'play') return;
          place(e.f.x, e.f.z);
          tone(620 + 40 * i, 420, 0.04, 0.1, 'square');
        }, i * 270);
    }
    if (e.type === 'loaded') {
      tone(900, 500, 0.06, 0.16, 'square');
      thud(0.12);
      if (mine) say('Loaded');
    }
    if (e.type === 'shoot') {
      if (e.f.W.load) thud(0.45);
      tone(210, 80, 0.18, 0.3, 'triangle');
      hiss(1800, 500, 0.22, 0.3);
    }
    if (e.type === 'stick') hiss(900, 300, 0.06, 0.3);
    if (e.type === 'swap') hiss(1500, 3200, 0.16, 0.14);
    if (e.type === 'foot') hiss(300, 120, 0.07, (mine ? 0.06 : 0.09) * (1 + e.f.an.run), 0.8);
    if (e.type === 'death') {
      thud(0.8);
      if (FOES[T.foe].battle) killed(e);
      if (FOES[T.foe].battle && e.f === state.me && !state.matchOver) openKit();
      if (e.by === state.me) say('Killed ' + e.f.name, '#ffcb45');
      state.att = 1;
      state.pan = 0;
      state.cheer = 1;
      if (e.f === state.me || e.by === state.me || !FOES[T.foe].battle) hiss(700, 900, 1.6, 0.14, 0.5);
    }
    if (T.foe === 'practice' && mine && LESSONS[state.lesson]?.[2](e)) {
      state.lesson++;
      state.att = 1;
      state.pan = 0;
      tone(660, 990, 0.25, 0.14);
      drawLesson();
    }
  }
  state.events = [];
  /* an arrow going past your head */
  for (const o of state.thrown)
    if (o.arrow && !o.heard && o.f !== state.me && hypot(o.x - state.me.x, o.z - state.me.z) < 1.6) {
      o.heard = true;
      place(o.x, o.z);
      hiss(3800, 1300, 0.22, 0.5, 4);
    }
}
export function drawLesson() {
  const l = $('lesson');
  l.hidden = T.foe !== 'practice';
  l.textContent = '';
  const b = document.createElement('b'),
    L = LESSONS[state.lesson];
  b.textContent = L ? L[0] : 'You know the moves';
  l.append(
    b,
    L
      ? `${L[1]}. Step ${state.lesson + 1} of ${LESSONS.length}`
      : 'Press Esc, quit to the main menu and try a duel.',
  );
}
