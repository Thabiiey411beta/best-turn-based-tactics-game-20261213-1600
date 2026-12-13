// Sprite bakery. Every visual in Ashen Banner — terrain, hooded unit
// figures, panels, buttons, overlays, cursor, particles, projectiles
// and the backdrop — is drawn exactly once here with PIXI.Graphics and
// baked into textures via renderer.generateTexture. At runtime the
// game only ever places, tints and tweens PIXI.Sprite objects; no
// entity is ever drawn with primitive shapes during play.
import { Rng } from './rng.js';

const GOLD = 0xc9a44c;
const GOLD_LIGHT = 0xe8cf8a;
const NAVY = 0x0e2238;
const TEAL = 0x14666b;
const CRIMSON = 0x7e2230;

function bake(renderer, g) {
  const tex = renderer.generateTexture(g, { resolution: 1 });
  g.destroy();
  return tex;
}

function speckle(g, rng, w, h, colors, count, size = 2.4) {
  for (let i = 0; i < count; i++) {
    g.beginFill(colors[i % colors.length], 0.35 + rng.float() * 0.4);
    g.drawCircle(rng.range(3, w - 3), rng.range(3, h - 3), rng.range(0.8, size));
    g.endFill();
  }
}

function tileBase(g, top, bottom) {
  g.beginFill(bottom);
  g.drawRect(0, 0, 76, 76);
  g.endFill();
  g.beginFill(top);
  g.drawRect(0, 0, 76, 52);
  g.endFill();
  g.beginFill(0xffffff, 0.05);
  g.drawRect(0, 0, 76, 10);
  g.endFill();
}
function tileBorder(g) {
  g.lineStyle(1, 0x08131f, 0.55);
  g.drawRect(0.5, 0.5, 75, 75);
  g.lineStyle(1, 0xffffff, 0.07);
  g.drawRect(1.5, 1.5, 73, 73);
}

function pine(g, x, y, s, dark, light) {
  g.beginFill(0x4a3421);
  g.drawRect(x - 2 * s, y + 14 * s, 4 * s, 9 * s);
  g.endFill();
  const layers = [[15, 16], [12, 4], [8.5, -8]];
  layers.forEach(([half, dy], i) => {
    g.beginFill(i === 1 ? light : dark);
    g.drawPolygon([x - half * s, y + (dy + 12) * s, x + half * s, y + (dy + 12) * s, x, y + (dy - 8) * s]);
    g.endFill();
  });
  g.beginFill(0xeaf2f2, 0.85);
  g.drawPolygon([x - 3.4 * s, y - 11.5 * s, x + 3.4 * s, y - 11.5 * s, x, y - 16.5 * s]);
  g.endFill();
}

function terrainTile(renderer, ch, variant) {
  const g = new PIXI.Graphics();
  const rng = new Rng(9000 + ch.charCodeAt(0) * 131 + variant * 17);
  if (ch === '.') {
    tileBase(g, variant ? 0x38695a : 0x326354, 0x274e43);
    speckle(g, rng, 76, 76, [0x4a8268, 0x22473c, 0x5d9474], 46);
    g.lineStyle(1.4, 0x57a06e, 0.8);
    for (let i = 0; i < 9; i++) {
      const x = rng.range(6, 70);
      const y = rng.range(14, 72);
      g.moveTo(x, y);
      g.lineTo(x - 2, y - 6);
      g.moveTo(x + 3, y);
      g.lineTo(x + 5, y - 7);
    }
  } else if (ch === 'F') {
    tileBase(g, 0x26503f, 0x1b3d31);
    speckle(g, rng, 76, 76, [0x2f6b4d, 0x143327], 34);
    pine(g, 20 + variant * 5, 30, 1.05, 0x17402f, 0x21604a);
    pine(g, 54 - variant * 4, 24, 0.9, 0x1b4a37, 0x276c51);
    pine(g, 38, 50, 1.2, 0x143a2b, 0x1f5a42);
  } else if (ch === 'H') {
    tileBase(g, 0x5d6a55, 0x49543f);
    speckle(g, rng, 76, 76, [0x77856a, 0x3d4936], 26);
    g.beginFill(0x7a7663);
    g.drawPolygon([4, 68, 24, 30, 40, 16, 58, 34, 73, 68]);
    g.endFill();
    g.beginFill(0x8f8a74);
    g.drawPolygon([24, 30, 40, 16, 50, 28, 38, 44, 26, 46]);
    g.endFill();
    g.beginFill(0xf2f5f4);
    g.drawPolygon([31, 24, 40, 16, 49, 26, 44, 30, 40, 26, 35, 31]);
    g.endFill();
    g.beginFill(0x5d5947);
    g.drawCircle(18, 60, 5);
    g.drawCircle(62, 62, 4);
    g.endFill();
  } else if (ch === '~') {
    tileBase(g, 0x1f567a, 0x173f5e);
    speckle(g, rng, 76, 76, [0x2a6c99, 0x12334e], 22, 3);
    g.lineStyle(2, 0x9fd4e8, 0.75);
    for (let row = 0; row < 4; row++) {
      const y = 13 + row * 17 + variant * 4;
      for (let i = 0; i < 3; i++) {
        const x = 6 + i * 25 + ((row + variant) % 2) * 9;
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 6, y - 4, x + 12, y);
        g.quadraticCurveTo(x + 18, y + 4, x + 23, y);
      }
    }
    g.beginFill(0xffffff, 0.5);
    g.drawCircle(16 + variant * 30, 22, 1.6);
    g.drawCircle(58 - variant * 22, 56, 1.4);
    g.endFill();
  } else if (ch === 'B') {
    tileBase(g, 0x1f567a, 0x173f5e);
    g.lineStyle(2, 0x9fd4e8, 0.6);
    g.moveTo(2, 12); g.quadraticCurveTo(14, 7, 26, 12);
    g.moveTo(48, 66); g.quadraticCurveTo(60, 61, 74, 66);
    for (let i = 0; i < 6; i++) {
      const y = 4 + i * 12;
      g.beginFill(i % 2 ? 0x8a6238 : 0x9a6f40);
      g.drawRoundedRect(9, y, 58, 10, 2);
      g.endFill();
      g.lineStyle(1, 0x5e4020, 0.8);
      g.moveTo(13, y + 5); g.lineTo(63, y + 5);
    }
    g.beginFill(0x6e4c26);
    g.drawRect(7, 0, 5, 76);
    g.drawRect(64, 0, 5, 76);
    g.endFill();
    g.beginFill(0xc9a44c);
    [8, 38, 68].forEach((y) => { g.drawCircle(9.5, y, 1.8); g.drawCircle(66.5, y, 1.8); });
    g.endFill();
  } else if (ch === 'T') {
    tileBase(g, 0x4c5a52, 0x3c4a42);
    speckle(g, rng, 76, 76, [0x5d7062, 0x2f3d35], 20);
    g.beginFill(0x6d7484);
    g.drawRect(13, 22, 50, 46);
    g.endFill();
    g.beginFill(0x828a9c);
    g.drawRect(13, 22, 50, 9);
    g.endFill();
    g.beginFill(0x596273);
    [13, 27, 41, 55].forEach((x) => g.drawRect(x, 12, 9, 12));
    g.endFill();
    g.lineStyle(1, 0x454c5c, 0.9);
    [38, 50, 61].forEach((y) => { g.moveTo(14, y); g.lineTo(62, y); });
    g.moveTo(28, 31); g.lineTo(28, 68);
    g.moveTo(50, 31); g.lineTo(50, 68);
    g.beginFill(0x2c2118);
    g.drawRoundedRect(32, 48, 12, 20, 5);
    g.endFill();
    g.beginFill(0xffd98a);
    g.drawRect(20, 40, 5, 7);
    g.drawRect(52, 40, 5, 7);
    g.endFill();
    g.lineStyle(2.4, 0x3a2c1c);
    g.moveTo(38, 22); g.lineTo(38, 2);
    g.beginFill(TEAL);
    g.drawPolygon([38, 3, 55, 7, 38, 13]);
    g.endFill();
    g.beginFill(GOLD);
    g.drawCircle(43, 8, 2.2);
    g.endFill();
  } else if (ch === 'V') {
    tileBase(g, 0x3d7256, 0x2f5a44);
    speckle(g, rng, 76, 76, [0x4f8a66, 0x264a38], 30);
    const house = (x, y, s, roof) => {
      g.beginFill(0xe3d3ae);
      g.drawRect(x, y, 26 * s, 19 * s);
      g.endFill();
      g.beginFill(roof);
      g.drawPolygon([x - 3 * s, y + 1, x + 29 * s, y + 1, x + 13 * s, y - 13 * s]);
      g.endFill();
      g.beginFill(0x5e4020);
      g.drawRect(x + 10 * s, y + 8 * s, 6 * s, 11 * s);
      g.endFill();
      g.beginFill(0xffd98a);
      g.drawRect(x + 3 * s, y + 5 * s, 5 * s, 5 * s);
      g.drawRect(x + 18 * s, y + 5 * s, 5 * s, 5 * s);
      g.endFill();
    };
    house(6, 34, 1, 0x8a4a2e);
    house(42, 20, 0.82, 0x74402e);
    g.beginFill(0xcbb98f, 0.8);
    g.drawEllipse(38, 66, 16, 4.5);
    g.drawEllipse(20, 58, 9, 3.4);
    g.endFill();
  }
  tileBorder(g);
  return bake(renderer, g);
}

// A hooded figure, 76x84, facing the viewer. Cloak and trim colours
// carry the faction (teal and gold heroes, crimson enemies); the
// weapon, shield, quiver, staff orb or horned helm carry the class.
function unitFigure(renderer, side, weapon) {
  const g = new PIXI.Graphics();
  const hero = side === 'hero';
  const cloak = hero ? TEAL : CRIMSON;
  const cloakDark = hero ? 0x0d474d : 0x571623;
  const trim = hero ? GOLD : 0xd8c9a3;
  const boss = weapon === 'boss';
  const cx = 38;
  // Cloak body: a flared, layered silhouette.
  g.beginFill(cloakDark);
  g.drawPolygon([cx - 17, 82, cx - 13, 34, cx - 8, 24, cx + 8, 24, cx + 13, 34, cx + 17, 82, cx + 8, 77, cx, 82, cx - 8, 77]);
  g.endFill();
  g.beginFill(cloak);
  g.drawPolygon([cx - 14, 80, cx - 10.5, 36, cx - 6, 27, cx + 6, 27, cx + 10.5, 36, cx + 14, 80, cx + 6, 75, cx, 80, cx - 6, 75]);
  g.endFill();
  // Chest panel, belt and trim.
  g.beginFill(hero ? 0x1b7a80 : 0x93303f);
  g.drawPolygon([cx - 8, 34, cx + 8, 34, cx + 6.5, 58, cx - 6.5, 58]);
  g.endFill();
  g.beginFill(trim);
  g.drawRect(cx - 8, 55, 16, 3.4);
  g.drawCircle(cx, 44, 3.2);
  g.endFill();
  g.beginFill(cloakDark);
  g.drawCircle(cx, 44, 1.7);
  g.endFill();
  g.lineStyle(2, trim, 0.9);
  g.moveTo(cx - 13, 78); g.lineTo(cx - 9.5, 38);
  g.moveTo(cx + 13, 78); g.lineTo(cx + 9.5, 38);
  // Arms.
  g.beginFill(cloakDark);
  g.drawEllipse(cx - 13.5, 46, 5, 13);
  g.drawEllipse(cx + 13.5, 46, 5, 13);
  g.endFill();
  g.beginFill(0xd9b48c);
  g.drawCircle(cx - 15, 58, 3.4);
  g.drawCircle(cx + 15, 58, 3.4);
  g.endFill();
  // Hood and shadowed face.
  g.beginFill(cloakDark);
  g.drawCircle(cx, 19, 13.5);
  g.endFill();
  g.beginFill(cloak);
  g.drawCircle(cx, 17.5, 12);
  g.endFill();
  g.beginFill(0x2b1d16);
  g.drawEllipse(cx, 20, 7.6, 8.6);
  g.endFill();
  g.beginFill(0xe8c39a);
  g.drawEllipse(cx, 21.5, 5.6, 6.4);
  g.endFill();
  g.beginFill(0x241a12);
  g.drawCircle(cx - 2.4, 20.5, 1.05);
  g.drawCircle(cx + 2.4, 20.5, 1.05);
  g.endFill();
  g.lineStyle(1.6, 0x8a5f43, 0.9);
  g.moveTo(cx - 2, 25.6); g.lineTo(cx + 2, 25.6);
  g.lineStyle(2.4, trim);
  g.arc(cx, 18, 11.4, Math.PI * 1.12, Math.PI * 1.88);
  if (weapon === 'magic' || weapon === 'staff') {
    // Pointed hat brim over the hood for casters.
    g.beginFill(cloakDark);
    g.drawEllipse(cx, 10, 15, 3.6);
    g.drawPolygon([cx - 8, 10, cx + 8, 10, cx + 2, -8]);
    g.endFill();
    g.beginFill(trim);
    g.drawCircle(cx + 2, -7, 2.2);
    g.endFill();
  }
  if (boss) {
    // Horned helm over a dark hood, fur collar, heavier pauldrons.
    g.beginFill(0x3c414e);
    g.drawEllipse(cx - 15, 33, 8, 6);
    g.drawEllipse(cx + 15, 33, 8, 6);
    g.endFill();
    g.beginFill(0xe6ddc8);
    g.drawPolygon([cx - 11, 12, cx - 24, 2, cx - 25, -6, cx - 13, 4]);
    g.drawPolygon([cx + 11, 12, cx + 24, 2, cx + 25, -6, cx + 13, 4]);
    g.endFill();
    g.beginFill(0x596273);
    g.arc(cx, 19, 12.6, Math.PI, Math.PI * 2);
    g.lineTo(cx + 12.6, 19);
    g.closePath();
    g.endFill();
    g.beginFill(0x828a9c);
    g.drawRect(cx - 12.6, 16.5, 25.2, 3.4);
    g.endFill();
    g.beginFill(GOLD);
    g.drawCircle(cx, 11, 2.6);
    g.endFill();
    g.beginFill(0xd8c9a3, 0.95);
    for (let i = -3; i <= 3; i++) g.drawCircle(cx + i * 4.4, 31 + Math.abs(i), 3.4);
    g.endFill();
  }
  // Weapons, drawn in the right hand (viewer right) unless noted.
  const hx = cx + 16;
  const hy = 56;
  if (weapon === 'sword' || boss) {
    g.lineStyle(4.4, 0xdfe6ee);
    g.moveTo(hx, hy); g.lineTo(hx + 15, hy - 26);
    g.lineStyle(1.6, 0xffffff);
    g.moveTo(hx + 1, hy - 2); g.lineTo(hx + 15, hy - 26);
    g.lineStyle(3.4, GOLD);
    g.moveTo(hx - 5, hy - 3); g.lineTo(hx + 6, hy + 4);
    g.lineStyle(3.6, 0x4a3421);
    g.moveTo(hx, hy); g.lineTo(hx - 4, hy + 8);
    // Shield on the left arm.
    g.beginFill(hero ? 0x175e66 : 0x4a4f5e);
    g.drawPolygon([cx - 24, 38, cx - 10, 38, cx - 10, 56, cx - 17, 66, cx - 24, 56]);
    g.endFill();
    g.lineStyle(2, trim);
    g.drawPolygon([cx - 24, 38, cx - 10, 38, cx - 10, 56, cx - 17, 66, cx - 24, 56]);
    g.beginFill(trim);
    g.drawCircle(cx - 17, 48, 3.4);
    g.endFill();
  } else if (weapon === 'spear') {
    g.lineStyle(3.2, 0x8a6238);
    g.moveTo(hx - 6, hy + 22); g.lineTo(hx + 11, hy - 30);
    g.beginFill(0xdfe6ee);
    g.drawPolygon([hx + 7, hy - 28, hx + 15, hy - 44, hx + 15, hy - 26]);
    g.endFill();
    g.beginFill(GOLD);
    g.drawCircle(hx + 10, hy - 25, 2.4);
    g.endFill();
    g.beginFill(hero ? 0x175e66 : 0x4a4f5e);
    g.drawCircle(cx - 17, 50, 9.5);
    g.endFill();
    g.lineStyle(2, trim);
    g.drawCircle(cx - 17, 50, 9.5);
    g.beginFill(trim);
    g.drawCircle(cx - 17, 50, 2.8);
    g.endFill();
  } else if (weapon === 'bow') {
    // Quiver over the left shoulder.
    g.beginFill(0x6e4c26);
    g.drawRoundedRect(cx - 22, 30, 8, 24, 3);
    g.endFill();
    g.lineStyle(1.8, 0xd8c9a3);
    g.moveTo(cx - 20, 32); g.lineTo(cx - 23, 18);
    g.moveTo(cx - 16.5, 32); g.lineTo(cx - 17.5, 17);
    g.beginFill(0xe8e2d2);
    g.drawPolygon([cx - 25, 22, cx - 21, 16, cx - 20, 23]);
    g.drawPolygon([cx - 19.5, 21, cx - 16.5, 15, cx - 15, 22]);
    g.endFill();
    // Bow stave and string.
    g.lineStyle(3.4, 0x8a6238);
    g.arc(hx + 2, hy - 8, 24, -Math.PI * 0.42, Math.PI * 0.42);
    g.lineStyle(1.3, 0xe8e2d2, 0.9);
    const topX = hx + 2 + 24 * Math.cos(-Math.PI * 0.42);
    const topY = hy - 8 + 24 * Math.sin(-Math.PI * 0.42);
    const botY = hy - 8 + 24 * Math.sin(Math.PI * 0.42);
    g.moveTo(topX, topY); g.lineTo(hx - 3, hy - 8); g.lineTo(topX, botY);
    g.lineStyle(2, 0xd8c9a3);
    g.moveTo(hx - 8, hy - 8); g.lineTo(hx + 14, hy - 8);
    g.beginFill(0xdfe6ee);
    g.drawPolygon([hx + 14, hy - 11, hx + 20, hy - 8, hx + 14, hy - 5]);
    g.endFill();
  } else if (weapon === 'axe') {
    g.lineStyle(3.8, 0x6e4c26);
    g.moveTo(hx - 5, hy + 16); g.lineTo(hx + 10, hy - 24);
    g.beginFill(0xb9c2cf);
    g.drawPolygon([hx + 4, hy - 30, hx + 22, hy - 26, hx + 20, hy - 10, hx + 8, hy - 14]);
    g.endFill();
    g.beginFill(0xe6edf5);
    g.drawPolygon([hx + 18, hy - 25, hx + 22, hy - 26, hx + 20, hy - 10, hx + 17, hy - 13]);
    g.endFill();
  } else if (weapon === 'magic' || weapon === 'staff') {
    g.lineStyle(3.4, 0x5e4020);
    g.moveTo(hx - 4, hy + 22); g.lineTo(hx + 8, hy - 26);
    const orb = weapon === 'magic' ? 0xb678ff : 0xffd98a;
    g.beginFill(orb, 0.28);
    g.drawCircle(hx + 9, hy - 31, 11);
    g.endFill();
    g.beginFill(orb, 0.55);
    g.drawCircle(hx + 9, hy - 31, 7.4);
    g.endFill();
    g.beginFill(0xffffff);
    g.drawCircle(hx + 7, hy - 34, 2.6);
    g.endFill();
    g.lineStyle(2, GOLD);
    g.arc(hx + 9, hy - 31, 9.4, Math.PI * 0.15, Math.PI * 0.85);
    if (weapon === 'staff') {
      g.beginFill(GOLD_LIGHT);
      g.drawRect(hx + 7.6, hy - 47, 2.8, 9);
      g.drawRect(hx + 4.6, hy - 44.4, 8.8, 2.8);
      g.endFill();
    } else {
      g.beginFill(0xe9d8ff, 0.95);
      [[-16, 40], [-11, 62], [12, 70], [-4, 72]].forEach(([dx, y]) => g.drawCircle(cx + dx, y, 1.5));
      g.endFill();
    }
  }
  return bake(renderer, g);
}

function roundedPanel(renderer, w, h, fill, border, radius = 12, alpha = 0.94) {
  const g = new PIXI.Graphics();
  g.beginFill(fill, alpha);
  g.drawRoundedRect(0, 0, w, h, radius);
  g.endFill();
  g.lineStyle(2, border, 0.95);
  g.drawRoundedRect(1, 1, w - 2, h - 2, radius);
  g.lineStyle(1, 0xffffff, 0.14);
  g.drawRoundedRect(4, 4, w - 8, h - 8, radius - 3);
  return bake(renderer, g);
}

function overlayTile(renderer, color) {
  const g = new PIXI.Graphics();
  g.beginFill(color, 0.42);
  g.drawRoundedRect(3, 3, 70, 70, 9);
  g.endFill();
  g.lineStyle(2.6, color, 0.95);
  g.drawRoundedRect(3, 3, 70, 70, 9);
  g.beginFill(0xffffff, 0.85);
  g.drawCircle(38, 38, 2.6);
  g.endFill();
  return bake(renderer, g);
}

export function bakeTextures(renderer) {
  const terrain = {};
  for (const ch of ['.', 'F', 'H', '~', 'B', 'T', 'V']) {
    terrain[ch] = [terrainTile(renderer, ch, 0), terrainTile(renderer, ch, 1)];
  }
  const unit = {};
  for (const side of ['hero', 'enemy']) {
    for (const weapon of ['sword', 'spear', 'bow', 'magic', 'staff', 'axe', 'boss']) {
      unit[side + '_' + weapon] = unitFigure(renderer, side, weapon);
    }
  }

  const backdropG = new PIXI.Graphics();
  const bands = [0x0d2036, 0x0c1d31, 0x0a192b, 0x091625, 0x08131f];
  bands.forEach((c, i) => {
    backdropG.beginFill(c);
    backdropG.drawRect(0, i * 150, 1280, 152);
    backdropG.endFill();
  });
  const starRng = new Rng(4242);
  backdropG.beginFill(0xe8dcc0, 0.7);
  for (let i = 0; i < 130; i++) {
    backdropG.drawCircle(starRng.range(0, 1280), starRng.range(0, 300), starRng.range(0.6, 1.7));
  }
  backdropG.endFill();
  backdropG.beginFill(0x122a42, 0.9);
  backdropG.drawPolygon([0, 150, 180, 62, 340, 150, 520, 78, 700, 150, 900, 58, 1080, 150, 1280, 84, 1280, 170, 0, 170]);
  backdropG.endFill();
  backdropG.beginFill(0xf0e2b8, 0.92);
  backdropG.drawCircle(1196, 42, 17);
  backdropG.endFill();
  backdropG.beginFill(0x0d2036, 0.55);
  backdropG.drawCircle(1188, 36, 14);
  backdropG.endFill();

  const cursorG = new PIXI.Graphics();
  cursorG.lineStyle(3.4, GOLD_LIGHT, 1);
  const c = [[4, 20, 4, 4, 20, 4], [56, 4, 72, 4, 72, 20], [72, 56, 72, 72, 56, 72], [20, 72, 4, 72, 4, 56]];
  c.forEach(([x1, y1, x2, y2, x3, y3]) => {
    cursorG.moveTo(x1, y1); cursorG.lineTo(x2, y2); cursorG.lineTo(x3, y3);
  });

  const particleG = new PIXI.Graphics();
  particleG.beginFill(0xffffff, 0.22); particleG.drawCircle(0, 0, 9); particleG.endFill();
  particleG.beginFill(0xffffff, 0.55); particleG.drawCircle(0, 0, 5.4); particleG.endFill();
  particleG.beginFill(0xffffff, 1); particleG.drawCircle(0, 0, 2.6); particleG.endFill();

  const ringG = new PIXI.Graphics();
  ringG.lineStyle(3.2, 0xffffff, 0.95);
  ringG.drawEllipse(0, 0, 31, 12);
  ringG.lineStyle(1.4, 0xffffff, 0.5);
  ringG.drawEllipse(0, 0, 36, 15);

  const shadowG = new PIXI.Graphics();
  shadowG.beginFill(0x000000, 0.38);
  shadowG.drawEllipse(0, 0, 25, 8);
  shadowG.endFill();

  const arrowG = new PIXI.Graphics();
  arrowG.lineStyle(2.6, 0xd8c9a3);
  arrowG.moveTo(-17, 0); arrowG.lineTo(11, 0);
  arrowG.beginFill(0xe6edf5);
  arrowG.drawPolygon([11, -4.4, 20, 0, 11, 4.4]);
  arrowG.endFill();
  arrowG.beginFill(0xb6783a);
  arrowG.drawPolygon([-17, 0, -23, -5, -20, 0, -23, 5]);
  arrowG.endFill();

  const orbG = new PIXI.Graphics();
  orbG.beginFill(0xffffff, 0.2); orbG.drawCircle(0, 0, 15); orbG.endFill();
  orbG.beginFill(0xffffff, 0.5); orbG.drawCircle(0, 0, 9.5); orbG.endFill();
  orbG.beginFill(0xffffff, 1); orbG.drawCircle(-2.4, -2.8, 4.2); orbG.endFill();

  const hpBgG = new PIXI.Graphics();
  hpBgG.beginFill(0x10151d, 0.88);
  hpBgG.drawRoundedRect(0, 0, 56, 8, 3.5);
  hpBgG.endFill();
  hpBgG.lineStyle(1, 0xc9a44c, 0.75);
  hpBgG.drawRoundedRect(0.5, 0.5, 55, 7, 3.5);

  const hpFgG = new PIXI.Graphics();
  hpFgG.beginFill(0xffffff, 1);
  hpFgG.drawRoundedRect(0, 0, 52, 5, 2.4);
  hpFgG.endFill();

  const starG = new PIXI.Graphics();
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 17 : 7.4;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  starG.beginFill(0xffffff);
  starG.drawPolygon(pts);
  starG.endFill();

  const chipG = new PIXI.Graphics();
  chipG.beginFill(NAVY, 0.92);
  chipG.drawRoundedRect(0, 0, 104, 46, 8);
  chipG.endFill();
  chipG.lineStyle(1.6, GOLD, 0.85);
  chipG.drawRoundedRect(1, 1, 102, 44, 8);

  return {
    terrain,
    unit,
    backdrop: bake(renderer, backdropG),
    panel: roundedPanel(renderer, 400, 240, NAVY, GOLD, 14),
    panelDark: roundedPanel(renderer, 400, 240, 0x0a1828, 0x8a7134, 14, 0.96),
    panelTop: roundedPanel(renderer, 1248, 48, 0x0a1828, 0x8a7134, 10, 0.96),
    panelSide: roundedPanel(renderer, 400, 608, NAVY, GOLD, 14),
    panelBoard: roundedPanel(renderer, 848, 620, 0x0a1828, 0x8a7134, 14, 0.96),
    panelForecast: roundedPanel(renderer, 380, 320, NAVY, GOLD, 14),
    panelBanner: roundedPanel(renderer, 640, 184, NAVY, GOLD, 14),
    panelEnd: roundedPanel(renderer, 560, 368, NAVY, GOLD, 14),
    button: roundedPanel(renderer, 200, 48, 0x14505a, GOLD, 10, 0.97),
    buttonRed: roundedPanel(renderer, 200, 48, 0x6e1f2c, GOLD, 10, 0.97),
    chip: bake(renderer, chipG),
    overlayMove: overlayTile(renderer, 0x3d9be9),
    overlayAttack: overlayTile(renderer, 0xe5484d),
    overlayHeal: overlayTile(renderer, 0x46c46a),
    cursor: bake(renderer, cursorG),
    particle: bake(renderer, particleG),
    ring: bake(renderer, ringG),
    shadow: bake(renderer, shadowG),
    arrow: bake(renderer, arrowG),
    orb: bake(renderer, orbG),
    hpBg: bake(renderer, hpBgG),
    hpFg: bake(renderer, hpFgG),
    star: bake(renderer, starG),
  };
}
