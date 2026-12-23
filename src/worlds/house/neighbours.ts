import * as THREE from 'three';
import { Geo } from '../../engine/geo';
import { rng } from '../../engine/noise';
import { FRAME, GARDEN, MAPS, READING } from './shell';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Far out in the night hang other houses of the same kind, each lived in on three floors, with its open corner turned to this one. */
export function neighbours(heart: THREE.Vector3, count = 26): THREE.BufferGeometry {
  const g = new Geo(41), r = rng(41), one = V(1, 1, 1).normalize(), pick = <T>(a: readonly T[]) => a[(r() * a.length) | 0]; g.paint({ color: '#4d3f49', collide: false, vary: .05 });
  const lamp = (x: number, y: number, z: number, c: string, s = .05) => g.with({ color: c, glow: 5, vary: .1 }, () => g.sphere(s, x, y, z, 6));
  const spots = (n: number, f: (x: number, z: number) => void) => { for (let i = 0; i < n; i++) f(.55 + r() * 2.9, .55 + r() * 2.9); };
  const furnish: Record<number, () => void> = {
    [READING]: () => {
      g.with({ color: '#8a4f30', glow: .14 }, () => g.box(4, .3, 4, 2, -.3, 2, .02)); g.with({ color: '#a3321f', glow: .16 }, () => g.box(1.7, .02, 1.1, 2.1, 0, 2.3, .01)); g.with({ color: '#e0c48a', glow: .14 }, () => g.box(1.5, .024, .9, 2.1, 0, 2.3, .01)); g.with({ color: '#8a2f22', glow: .14 }, () => g.box(1.3, .028, .7, 2.1, 0, 2.3, .01));
      for (let i = 0; i < 4; i++) { const z = .7 + i * .8; g.with({ color: '#5a3322', glow: .1 }, () => g.box(.16, .7, .6, .12, 0, z, .02)); for (let k = 0; k < 3; k++) g.with({ color: pick(['#c98a4a', '#7d8a5a', '#a04a3a', '#d9c69a']), glow: .16 }, () => g.box(.05, .14, .52, .22, .08 + k * .21, z, .01)); }
      spots(3, (x, z) => { g.at(x, 0, z, () => g.with({ color: '#6a3c26', glow: .1 }, () => g.lathe([[.04, 0], [.04, .17], [.2, .18], [.2, .22], [0, .22]], 10))); lamp(x, .33, z, '#ffb050'); });
    },
    [GARDEN]: () => {
      g.with({ color: '#b7bd9b', glow: .13 }, () => g.box(4, .3, 4, 2, -.3, 2, .02)); g.with({ color: '#5f8a52', glow: .13 }, () => { for (const o of [1.1, 2.9]) g.box(.62, .03, 3.1, o, 0, 2, .02); });
      spots(6, (x, z) => { const h = .45 + r() * .5; g.at(x, 0, z, () => { g.with({ color: '#5a4030', glow: .08 }, () => g.lathe([[.05, 0], [.035, h * .6], [0, h * .6]], 6)); g.with({ color: pick(['#7f9a3e', '#a4a03a', '#c98a2e', '#58803c']), glow: .15, vary: .14 }, () => { for (let i = 0; i < 4; i++) g.sphere(.15 + r() * .1, (r() - .5) * .26, h * .8 + r() * .16, (r() - .5) * .26, 6); }); }); });
      spots(4, (x, z) => lamp(x, .4, z, '#dcf07a')); g.at(2, 0, 2, () => g.with({ color: '#d8ddc8', glow: .14 }, () => g.lathe([[.46, 0], [.46, .12], [.4, .12], [.4, .06], [.06, .06], [.05, .4], [.2, .44], [0, .44]], 14)));
    },
    [MAPS]: () => {
      g.with({ color: '#33466a', glow: .16 }, () => g.box(4, .3, 4, 2, -.3, 2, .02)); g.with({ color: '#c3a45a', glow: .2 }, () => { for (let i = 1; i < 4; i++) { g.box(3.8, .014, .035, 2, 0, i, .004); g.box(.035, .014, 3.8, i, 0, 2, .004); } });
      g.at(2, 0, 2, () => { g.with({ color: '#c3a45a', glow: .2 }, () => { g.lathe([[.34, 0], [.3, .06], [.05, .1], [.04, .34], [0, .34]], 12); for (const a of [0, 1.05, 2.1]) g.tube(Array.from({ length: 17 }, (_, i) => { const t = i / 16 * 6.2832; return V(Math.cos(t) * .5, .78 + Math.sin(t) * .5, 0).applyAxisAngle(V(0, 1, 0), a); }), .018, 5); }); lamp(0, .78, 0, '#ffd98a', .16); });
      spots(4, (x, z) => { g.at(x, 0, z, () => g.with({ color: '#6a4a38', glow: .1 }, () => g.box(.5, .18, .32, 0, 0, 0, .02)), r() * 3); lamp(x, .36, z, '#8ccaff'); });
    },
  };
  for (let i = 0; i < count; i++) {
    const d = V(r() - .5, r() - .5, r() - .5).normalize().multiplyScalar(165 + r() * 150).add(heart), s = 4 + r() * 9, turn = new THREE.Quaternion().setFromUnitVectors(one, heart.clone().sub(d).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(one, r() * 6));
    g.mat4(new THREE.Matrix4().compose(d, turn, V(s, s, s)), () => { for (const k of [READING, GARDEN, MAPS]) g.mat4(FRAME[k], () => {
      furnish[k](); const wood = pick(['#8a4a2c', '#7a3f2a', '#6a4a3a']);
      // the same rolled rim as here, with a lamp every so often, and lit windows in the walls outside
      g.with({ color: wood, glow: .1 }, () => { g.tube([V(-.2, 0, 4), V(2, 0, 4), V(3.86, 0, 4), V(4, 0, 3.86), V(4, 0, 2), V(4, 0, -.2)], .17, 8); });
      for (let j = 0; j < 4; j++) { const t = .5 + j; lamp(4, .22, t, '#ffcf8a', .045); lamp(t, .22, 4, '#ffcf8a', .045); }
      g.with({ color: pick(['#2f5a62', '#4a3a72', '#74443a', '#5a6a7a']), glow: .08 }, () => g.box(4.05, .12, 4.05, 2, -.42, 2, .03));
      for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const on = r() < .55; g.with({ color: on ? pick(['#ffb457', '#ffd48a', '#ff9a4a']) : '#2a2233', glow: on ? 3 : 0 }, () => g.box(.24, .03, .36, .6 + a * .93, -.45, .6 + b * .93, .01)); }
      if (r() < .5) g.at(1 + r() * 2, -.42, 1 + r() * 2, () => g.with({ color: '#9a5a44', glow: .1 }, () => g.box(.24, .6, .24, 0, -.6, 0, .02)));
    }); });
  }
  return g.build();
}
