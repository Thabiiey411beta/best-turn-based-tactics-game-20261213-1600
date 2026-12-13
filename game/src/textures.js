// textures.js — every visual in Ashen Banner is baked ONCE at load: Pixi
// Graphics shapes are drawn into textures with generateTexture, and from
// then on the game renders preloaded Sprites only (anchor points, tinting
// and GSAP tweens do the animation). No entity is ever drawn with
// primitive canvas shapes at runtime.

import { Rng } from './rng.js';

export const TILE = 76;

const PAL = {
  player: { cloak: 0x1f6f78, cloakDark: 0x14494f, trim: 0xf3c96b, skin: 0xf2c9a0 },
  enemy:  { cloak: 0x8e2f35, cloakDark: 0x5c1d22, trim: 0xd8d3c3, skin: 0xd9b48c },
};

function bake(renderer, draw) {
  const g = new PIXI.Graphics();
  draw(g);
  const tex = renderer.generateTexture(g);
  g.destroy();
  return tex;
}
const poly = (g, pts, color, alpha = 1) => { g.beginFill(color, alpha); g.drawPolygon(pts); g.endFill(); };
const circ = (g, x, y, r, color, alpha = 1) => { g.beginFill(color, alpha); g.drawCircle(x, y, r); g.endFill(); };
const ell = (g, x, y, rx, ry, color, alpha = 1) => { g.beginFill(color, alpha); g.drawEllipse(x, y, rx, ry); g.endFill(); };
const rect = (g, x, y, w, h, color, alpha = 1) => { g.beginFill(color, alpha); g.drawRect(x, y, w, h); g.endFill(); };
const rrect = (g, x, y, w, h, r, color, alpha = 1) => { g.beginFill(color, alpha); g.drawRoundedRect(x, y, w, h, r); g.endFill(); };
const line = (g, x1, y1, x2, y2, w, color, alpha = 1) => {
  g.lineStyle(w, color, alpha); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineStyle(0);
};

// --- Terrain tiles (76x76, drawn at 2x detail then scaled by sprite) -----
function tileBase(g, c1, c2, rng, speckles = 26) {
  rect(g, 0, 0, TILE, TILE, c1);
  poly(g, [0, TILE, TILE, TILE, TILE, TILE * 0.45], c2, 0.55);
  for (let i = 0; i < speckles; i++) {
    circ(g, rng.range(4, TILE - 4), rng.range(4, TILE - 4), rng.range(1, 2.6), c2, rng.range(0.25, 0.6));
  }
  g.lineStyle(1, 0x0a121e, 0.35); g.drawRect(0.5, 0.5, TILE - 1, TILE - 1); g.lineStyle(0);
}

function pineTree(g, x, y, s, rng) {
  rect(g, x - 2 * s, y + 10 * s, 4 * s, 8 * s, 0x4a3220);
  for (let i = 0; i < 3; i++) {
    const w = (15 - i * 3.6) * s, top = y - (16 - i * 9) * s, bot = y + (8 - i * 8) * s;
    poly(g, [x - w, bot, x + w, bot, x, top], i === 2 ? 0x2e7d5b : 0x1e5c42);
    poly(g, [x, top, x + w, bot, x, bot], 0x17452f, 0.65);
  }
  circ(g, x + rng.range(-4, 4) * s, y - 4 * s, 1.6 * s, 0xf3c96b, 0.8);
}

function makeTiles(renderer) {
  const rng = new Rng(777);
  const tiles = {};
  tiles['.'] = [0, 1].map((v) => bake(renderer, (g) => {
    tileBase(g, v ? 0x3d6b4f : 0x427354, 0x2f563e, rng);
    for (let i = 0; i < 7; i++) { // grass blades
      const x = rng.range(6, TILE - 6), y = rng.range(10, TILE - 4);
      line(g, x, y, x + rng.range(-3, 3), y - rng.range(5, 9), 1.6, 0x5da271, 0.8);
    }
  }));
  tiles.F = [bake(renderer, (g) => {
    tileBase(g, 0x2c5a3e, 0x1f4630, rng);
    pineTree(g, 24, 34, 1.05, rng); pineTree(g, 54, 28, 0.9, rng); pineTree(g, 40, 54, 1.15, rng);
    ell(g, 38, 70, 30, 5, 0x0a121e, 0.25);
  })];
  tiles.H = [bake(renderer, (g) => {
    tileBase(g, 0x7a7f5e, 0x5d6247, rng);
    poly(g, [8, 62, 38, 18, 68, 62], 0x8a8f6d);
    poly(g, [38, 18, 68, 62, 38, 62], 0x6b7052);
    poly(g, [30, 32, 38, 18, 47, 32, 42, 38, 38, 33, 34, 38], 0xe8eef6, 0.9); // snow cap
    line(g, 20, 52, 30, 40, 2, 0x565b40, 0.7); line(g, 52, 54, 46, 42, 2, 0x565b40, 0.7);
  })];
  tiles['~'] = [bake(renderer, (g) => {
    rect(g, 0, 0, TILE, TILE, 0x1d5f7a);
    poly(g, [0, TILE, TILE, TILE, TILE, 30], 0x174c63, 0.8);
    for (let i = 0; i < 5; i++) {
      const y = 12 + i * 13, x = rng.range(4, 30);
      g.lineStyle(2.4, 0x7fd4e8, 0.55);
      g.moveTo(x, y); g.quadraticCurveTo(x + 12, y - 5, x + 24, y);
      g.quadraticCurveTo(x + 36, y + 5, x + 48, y); g.lineStyle(0);
    }
    g.lineStyle(1, 0x0a121e, 0.35); g.drawRect(0.5, 0.5, TILE - 1, TILE - 1); g.lineStyle(0);
  })];
  tiles.B = [bake(renderer, (g) => {
    rect(g, 0, 0, TILE, TILE, 0x1d5f7a);
    for (let i = 0; i < 6; i++) rect(g, 2, 6 + i * 12, TILE - 4, 9, i % 2 ? 0x8a6238 : 0x9c7040);
    rect(g, 2, 2, TILE - 4, 5, 0x6e4c28); rect(g, 2, TILE - 7, TILE - 4, 5, 0x6e4c28);
    for (const x of [8, 38, 68]) { circ(g, x, 4, 2.4, 0x3d2c17); circ(g, x, TILE - 4, 2.4, 0x3d2c17); }
  })];
  tiles.T = [bake(renderer, (g) => {
    tileBase(g, 0x6b6f78, 0x4e525c, rng, 14);
    rect(g, 14, 26, 48, 40, 0x9aa0ab); rect(g, 14, 26, 24, 40, 0x848b97);
    for (let i = 0; i < 4; i++) rect(g, 14 + i * 13, 14, 9, 14, 0x9aa0ab); // crenellations
    rect(g, 14, 24, 48, 5, 0x767d89);
    rrect(g, 31, 42, 14, 24, 6, 0x2c2118); // gate
    rect(g, 36, 6, 3, 14, 0x4a3220);
    poly(g, [39, 6, 56, 10, 39, 15], 0xf3c96b); // banner
    line(g, 18, 38, 58, 38, 1.6, 0x767d89, 0.8); line(g, 18, 52, 58, 52, 1.6, 0x767d89, 0.8);
  })];
  tiles.V = [bake(renderer, (g) => {
    tileBase(g, 0x4a7a52, 0x38603f, rng);
    rect(g, 16, 38, 30, 26, 0xe8dcc0); rect(g, 16, 38, 15, 26, 0xd8c8a8);
    poly(g, [11, 40, 31, 22, 51, 40], 0xa8542f); poly(g, [31, 22, 51, 40, 31, 40], 0x8e4526);
    rrect(g, 26, 48, 10, 16, 4, 0x4a3220);
    rect(g, 19, 44, 7, 7, 0xffd98a); rect(g, 37, 44, 7, 7, 0xffd98a);
    rect(g, 52, 46, 16, 18, 0xe0d2b2); poly(g, [49, 48, 60, 36, 71, 48], 0x96502e);
    circ(g, 62, 30, 3, 0xffffff, 0.35); circ(g, 66, 22, 4, 0xffffff, 0.25); // chimney smoke
  })];
  return tiles;
}

// --- Unit sprites: hooded figure, cloak, weapon per class kind -----------
// Drawn facing right in a 76x88 box; enemy sprites are flipped by scale.
function unitTexture(renderer, kind, side, boss = false) {
  const p = PAL[side];
  return bake(renderer, (g) => {
    const cx = 38;
    ell(g, cx, 84, 20, 5, 0x000000, 0.35);                       // ground shadow
    // cloak: layered teardrop with a darker back panel
    poly(g, [cx - 17, 84, cx - 13, 34, cx, 20, cx + 13, 34, cx + 17, 84, cx + 7, 78, cx, 84, cx - 7, 78], p.cloak);
    poly(g, [cx, 20, cx + 13, 34, cx + 17, 84, cx, 84], p.cloakDark, 0.75);
    poly(g, [cx - 17, 84, cx - 13, 34, cx - 6, 30, cx - 8, 84], 0xffffff, 0.10);
    line(g, cx - 12, 66, cx + 13, 66, 3, p.trim, 0.9);           // belt sash
    circ(g, cx + 1, 66, 3.4, p.trim);                            // buckle
    // hood + face
    circ(g, cx, 24, 13, p.cloakDark);
    circ(g, cx + 2, 26, 9.5, p.skin);
    poly(g, [cx - 12, 20, cx + 2, 10, cx + 14, 20, cx + 6, 17, cx - 4, 17], p.cloak); // hood peak
    circ(g, cx + 6, 25, 1.7, 0x1c2430);                          // eye
    if (boss) { // horned helm for the warlord
      poly(g, [cx - 11, 16, cx - 22, 2, cx - 6, 8], 0xd8d3c3);
      poly(g, [cx + 11, 16, cx + 22, 2, cx + 6, 8], 0xd8d3c3);
      rrect(g, cx - 12, 12, 24, 8, 3, 0x3d4450);
      circ(g, cx, 16, 3, 0xc23b3b);
    }
    // arms + weapon by kind
    const handX = cx + 15, handY = 48;
    line(g, cx + 8, 42, handX, handY, 7, p.cloakDark);
    circ(g, handX, handY, 4, p.skin);
    if (kind === 'sword') {
      line(g, handX, handY, handX + 20, handY - 26, 5, 0xdfe7f2);
      line(g, handX + 20, handY - 26, handX + 25, handY - 33, 3, 0xffffff);
      line(g, handX - 3, handY + 4, handX + 6, handY - 5, 4, p.trim);
      // shield on the other arm
      poly(g, [cx - 22, 38, cx - 8, 34, cx - 8, 58, cx - 15, 68, cx - 22, 58], 0x9aa0ab);
      poly(g, [cx - 22, 38, cx - 15, 36, cx - 15, 68, cx - 22, 58], 0x767d89);
      circ(g, cx - 15, 48, 4, p.trim);
    } else if (kind === 'spear') {
      line(g, handX - 6, handY + 30, handX + 14, handY - 38, 4, 0x8a6238);
      poly(g, [handX + 11, handY - 34, handX + 20, handY - 48, handX + 17, handY - 30], 0xdfe7f2);
      poly(g, [handX + 8, handY - 26, handX + 18, handY - 22, handX + 10, handY - 16], p.trim); // pennant
    } else if (kind === 'bow') {
      g.lineStyle(4, 0x8a6238); g.arc(handX + 4, handY - 6, 24, -1.25, 1.25); g.lineStyle(0);
      line(g, handX + 11, handY - 28, handX + 11, handY + 16, 1.6, 0xe8eef6, 0.9);
      line(g, handX - 8, handY - 6, handX + 18, handY - 6, 2.6, 0xd8c8a8);
      poly(g, [handX + 18, handY - 10, handX + 26, handY - 6, handX + 18, handY - 2], 0xdfe7f2);
      rect(g, cx - 20, 34, 7, 22, 0x6e4c28); // quiver
      line(g, cx - 18, 34, cx - 20, 24, 2, 0xd8c8a8); line(g, cx - 14, 34, cx - 13, 23, 2, 0xd8c8a8);
    } else if (kind === 'axe') {
      line(g, handX - 4, handY + 18, handX + 12, handY - 22, 5, 0x6e4c28);
      poly(g, [handX + 8, handY - 30, handX + 28, handY - 20, handX + 24, handY - 4, handX + 10, handY - 12], 0xb9c2cf);
      poly(g, [handX + 24, handY - 20, handX + 28, handY - 20, handX + 24, handY - 4], 0xe8eef6);
    } else if (kind === 'magic') {
      line(g, handX - 2, handY + 28, handX + 8, handY - 30, 4, 0x4a3220);
      circ(g, handX + 9, handY - 36, 8, side === 'player' ? 0x7fd4e8 : 0xc23b3b, 0.35);
      circ(g, handX + 9, handY - 36, 5, side === 'player' ? 0xbdeffb : 0xff8a7a);
      circ(g, handX + 7, handY - 38, 2, 0xffffff);
    } else if (kind === 'staff') {
      line(g, handX - 2, handY + 28, handX + 8, handY - 30, 4, 0xd8c8a8);
      circ(g, handX + 9, handY - 36, 8, 0xf3c96b, 0.35);
      circ(g, handX + 9, handY - 36, 5, 0xffe9a8);
      line(g, handX + 9, handY - 44, handX + 9, handY - 28, 3, 0xfff6d8);
      line(g, handX + 3, handY - 37, handX + 15, handY - 37, 3, 0xfff6d8);
    }
    // banner tabard stripe
    poly(g, [cx - 4, 36, cx + 5, 36, cx + 3, 62, cx - 2, 62], p.trim, 0.85);
  });
}

// --- UI textures ------------------------------------------------------------
function uiTextures(renderer) {
  const T = {};
  T.panel = bake(renderer, (g) => {
    rrect(g, 0, 0, 96, 96, 14, 0x14253a, 0.96);
    g.lineStyle(2, 0x35506e, 1); g.drawRoundedRect(1, 1, 94, 94, 13); g.lineStyle(0);
    rrect(g, 4, 4, 88, 30, 10, 0xffffff, 0.05);
  });
  T.button = bake(renderer, (g) => {
    rrect(g, 0, 0, 96, 48, 10, 0x1f6f78, 1);
    rrect(g, 0, 0, 96, 22, 10, 0xffffff, 0.14);
    g.lineStyle(2, 0xf3c96b, 0.85); g.drawRoundedRect(1, 1, 94, 46, 9); g.lineStyle(0);
  });
  T.buttonRed = bake(renderer, (g) => {
    rrect(g, 0, 0, 96, 48, 10, 0x8e2f35, 1);
    rrect(g, 0, 0, 96, 22, 10, 0xffffff, 0.14);
    g.lineStyle(2, 0xffb3a0, 0.85); g.drawRoundedRect(1, 1, 94, 46, 9); g.lineStyle(0);
  });
  const overlay = (color, alpha, border) => bake(renderer, (g) => {
    rrect(g, 3, 3, TILE - 6, TILE - 6, 10, color, alpha);
    g.lineStyle(3, border, 0.95); g.drawRoundedRect(3, 3, TILE - 6, TILE - 6, 10); g.lineStyle(0);
  });
  T.moveTile = overlay(0x2e7fd9, 0.34, 0x7fc4ff);
  T.attackTile = overlay(0xd93b3b, 0.36, 0xff8a7a);
  T.healTile = overlay(0x3fae6a, 0.36, 0x9fe8b8);
  T.cursor = bake(renderer, (g) => {
    g.lineStyle(4, 0xf3c96b, 1);
    for (const [x, y, dx, dy] of [[4, 4, 1, 1], [TILE - 4, 4, -1, 1], [4, TILE - 4, 1, -1], [TILE - 4, TILE - 4, -1, -1]]) {
      g.moveTo(x + dx * 16, y); g.lineTo(x, y); g.lineTo(x, y + dy * 16);
    }
    g.lineStyle(0);
  });
  T.dot = bake(renderer, (g) => { circ(g, 8, 8, 7, 0xffffff, 0.35); circ(g, 8, 8, 4, 0xffffff); });
  T.spark = bake(renderer, (g) => {
    poly(g, [10, 0, 13, 7, 20, 10, 13, 13, 10, 20, 7, 13, 0, 10, 7, 7], 0xffffff);
  });
  T.barBg = bake(renderer, (g) => { rrect(g, 0, 0, 64, 10, 5, 0x0a121e, 0.85); g.lineStyle(1.4, 0xe8eef6, 0.7); g.drawRoundedRect(0.7, 0.7, 62.6, 8.6, 4); g.lineStyle(0); });
  T.barFill = bake(renderer, (g) => { rrect(g, 0, 0, 64, 10, 5, 0xffffff); rrect(g, 0, 0, 64, 4.5, 2, 0xffffff, 0.45); });
  T.ring = bake(renderer, (g) => {
    g.lineStyle(5, 0xffffff, 0.9); g.drawEllipse(40, 16, 36, 13); g.lineStyle(0);
  });
  T.arrow = bake(renderer, (g) => {
    line(g, 0, 4, 34, 4, 3, 0xd8c8a8);
    poly(g, [34, 0, 44, 4, 34, 8], 0xdfe7f2);
    poly(g, [0, 4, 8, 0, 8, 8], 0xc23b3b);
  });
  T.orb = bake(renderer, (g) => {
    circ(g, 14, 14, 13, 0xffffff, 0.3); circ(g, 14, 14, 8, 0xffffff, 0.85); circ(g, 11, 11, 3, 0xffffff);
  });
  return T;
}

export function buildTextures(renderer) {
  const T = uiTextures(renderer);
  T.tiles = makeTiles(renderer);
  T.units = {};
  for (const side of ['player', 'enemy']) {
    T.units[side] = {};
    for (const kind of ['sword', 'spear', 'bow', 'axe', 'magic', 'staff']) {
      T.units[side][kind] = unitTexture(renderer, kind, side);
    }
  }
  T.units.enemy.boss = unitTexture(renderer, 'sword', 'enemy', true);
  // Dusk backdrop gradient baked as one tall sprite.
  T.backdrop = bake(renderer, (g) => {
    for (let i = 0; i < 48; i++) {
      const t = i / 47;
      const r = Math.round(16 + t * 10), gg = Math.round(32 + t * 6), b = Math.round(52 - t * 14);
      rect(g, 0, i * 16, 64, 16, (r << 16) | (gg << 8) | b);
    }
    const rng = new Rng(42);
    for (let i = 0; i < 90; i++) circ(g, rng.range(0, 64), rng.range(0, 300), rng.range(0.5, 1.4), 0xffffff, rng.range(0.15, 0.6));
  });
  return T;
}
