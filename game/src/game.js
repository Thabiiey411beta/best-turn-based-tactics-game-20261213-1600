// game.js — Ashen Banner: a complete turn-based tactics campaign.
// Five heroes, three battles, initiative turn order, terrain that matters,
// combat forecasts, counterattacks, healing, levels, and an enemy AI that
// focus-fires, hunts your cleric and holds the high ground. All entities
// are preloaded PixiJS Sprites (textures baked in textures.js), animated
// with GSAP; every tap fires visual + kinetic + audio feedback together.

import { COLS, ROWS, TERRAIN, CLASSES, HEROES, BATTLES } from './data.js';
import { key, terrainAt, terrainChar, rangeOf, reachable, pathTo, threatTiles, targetsFrom, forecast, healAmount, chooseEnemyMove, initiative } from './board.js';
import { buildTextures, TILE } from './textures.js';
import { GameAudio } from './audio.js';
import { Rng } from './rng.js';

const W = 1280, H = 748;
const BOARD_X = 24, BOARD_Y = 118;
const SIDE_X = BOARD_X + COLS * TILE + 18, SIDE_W = W - SIDE_X - 24;
const tileCX = (x) => BOARD_X + x * TILE + TILE / 2;
const tileCY = (y) => BOARD_Y + y * TILE + TILE / 2;
const tileBottom = (y) => BOARD_Y + y * TILE + TILE - 3;
const GOLD = 0xf3c96b, INK = 0xe8eef6, DIM = 0xa9bdd4;

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

function text(str, size = 16, color = INK, bold = false, align = 'left') {
  const t = new PIXI.Text(str, {
    fontFamily: 'Georgia, "Times New Roman", serif', fontSize: size,
    fill: color, fontWeight: bold ? 'bold' : 'normal', align,
    wordWrap: true, wordWrapWidth: SIDE_W - 36,
  });
  return t;
}

class AshenBanner {
  constructor(app) {
    this.app = app;
    this.T = buildTextures(app.renderer);
    this.audio = new GameAudio();
    this.rng = new Rng(20261213);
    this.battleIndex = 0;
    this.heroes = HEROES.map((h) => this.makeUnit(h, 'player'));
    this.state = 'idle'; // move | act | forecast | anim | enemy | over
    this.cursor = { x: 0, y: 0 };
    this.inspect = null;
    this.logLines = [];
    this.buildScene();
    this.startBattle(0);
    if (SHOT) this.stageShot(Number(SHOT));
    window.__game = this;
  }

  makeUnit(def, side) {
    const c = CLASSES[def.cls];
    return {
      id: def.id || def.name + '-' + Math.random().toString(36).slice(2, 7),
      name: def.name, cls: def.cls, side,
      x: 0, y: 0, hp: c.hp, maxHp: c.hp,
      atk: c.atk, def: c.def, spd: c.spd, skl: c.skl,
      level: 1, xp: 0, acted: false, sprite: null, hpBar: null, hpFill: null, chip: null,
    };
  }

  // ---------- scene scaffolding ----------
  buildScene() {
    const s = this.app.stage;
    const bg = new PIXI.Sprite(this.T.backdrop);
    bg.width = W; bg.height = H; s.addChild(bg);
    this.boardLayer = new PIXI.Container();
    this.overlayLayer = new PIXI.Container();
    this.unitLayer = new PIXI.Container();
    this.fxLayer = new PIXI.Container();
    this.hudLayer = new PIXI.Container();
    s.addChild(this.boardLayer, this.overlayLayer, this.unitLayer, this.fxLayer, this.hudLayer);
    // Board frame
    const frame = new PIXI.Sprite(this.T.panel);
    frame.position.set(BOARD_X - 8, BOARD_Y - 8);
    frame.width = COLS * TILE + 16; frame.height = ROWS * TILE + 16;
    this.boardLayer.addChild(frame);
    this.cursorSprite = new PIXI.Sprite(this.T.cursor);
    this.cursorSprite.visible = false;
    this.overlayLayer.addChild(this.cursorSprite);
    this.buildHud();
    this.bindInput();
  }

  panel(x, y, w, h, parent = this.hudLayer) {
    const p = new PIXI.NineSlicePlane(this.T.panel, 16, 16, 16, 16);
    p.position.set(x, y); p.width = w; p.height = h;
    parent.addChild(p);
    return p;
  }

  button(label, x, y, w, onTap, red = false, parent = this.hudLayer) {
    const c = new PIXI.Container();
    const bg = new PIXI.NineSlicePlane(red ? this.T.buttonRed : this.T.button, 14, 14, 14, 14);
    bg.width = w; bg.height = 44;
    const t = text(label, 17, 0xffffff, true, 'center');
    t.anchor.set(0.5); t.position.set(w / 2, 22);
    c.addChild(bg, t); c.position.set(x, y);
    c.eventMode = 'static'; c.cursor = 'pointer';
    c.on('pointertap', (e) => { this.tapFeedback(e.global.x, e.global.y, red ? 0xff8a7a : GOLD); onTap(); });
    c.on('pointerover', () => { gsap.to(c.scale, { x: 1.04, y: 1.04, duration: 0.12 }); this.audio.hover(); });
    c.on('pointerout', () => gsap.to(c.scale, { x: 1, y: 1, duration: 0.12 }));
    parent.addChild(c);
    return c;
  }

  buildHud() {
    // Top bar: battle name, objective, round.
    this.panel(16, 12, W - 32, 50);
    this.battleTitle = text('', 22, GOLD, true); this.battleTitle.position.set(34, 24);
    this.objectiveText = text('', 16, DIM); this.objectiveText.position.set(470, 28);
    this.roundText = text('', 18, INK, true); this.roundText.anchor.set(1, 0); this.roundText.position.set(W - 120, 26);
    this.muteBtn = this.button('Sound: On', W - 108, 16, 92, () => {
      this.audio.ensure();
      const m = this.audio.toggleMute();
      this.muteBtn.children[1].text = m ? 'Sound: Off' : 'Sound: On';
    });
    this.muteBtn.scale.set(0.82);
    this.hudLayer.addChild(this.battleTitle, this.objectiveText, this.roundText);
    // Turn-order bar
    this.panel(16, 68, W - 32, 44);
    const label = text('TURN ORDER', 13, GOLD, true); label.position.set(32, 82);
    this.hudLayer.addChild(label);
    this.chipLayer = new PIXI.Container(); this.hudLayer.addChild(this.chipLayer);
    // Sidebar card + log
    this.panel(SIDE_X, BOARD_Y, SIDE_W, 452);
    this.cardLayer = new PIXI.Container(); this.hudLayer.addChild(this.cardLayer);
    this.panel(SIDE_X, BOARD_Y + 464, SIDE_W, ROWS * TILE - 464);
    const logLabel = text('BATTLE LOG', 13, GOLD, true); logLabel.position.set(SIDE_X + 18, BOARD_Y + 476);
    this.logText = text('', 14.5, DIM); this.logText.position.set(SIDE_X + 18, BOARD_Y + 500);
    this.hudLayer.addChild(logLabel, this.logText);
    // Phase banner (centre of board)
    this.banner = new PIXI.Container();
    const bp = new PIXI.NineSlicePlane(this.T.panel, 16, 16, 16, 16);
    bp.width = 460; bp.height = 74; bp.position.set(-230, -37);
    this.bannerText = text('', 30, GOLD, true, 'center'); this.bannerText.anchor.set(0.5);
    this.banner.addChild(bp, this.bannerText);
    this.banner.position.set(BOARD_X + COLS * TILE / 2, BOARD_Y + ROWS * TILE / 2);
    this.banner.visible = false;
    this.hudLayer.addChild(this.banner);
  }

  killDeep(c) {
    gsap.killTweensOf(c);
    if (c.scale) gsap.killTweensOf(c.scale);
    if (c.children) for (const child of c.children) this.killDeep(child);
  }

  // ---------- battle setup ----------
  startBattle(index) {
    this.battleIndex = index;
    this.battle = BATTLES[index];
    this.rng = new Rng(this.battle.seed);
    this.round = 1;
    this.logLines = [];
    // Heroes keep HP/levels between battles; the fallen return at half HP.
    this.heroes.forEach((h, i) => {
      if (h.hp <= 0) h.hp = Math.ceil(h.maxHp / 2);
      if (index > 0) h.hp = Math.min(h.maxHp, h.hp + 6);
      [h.x, h.y] = this.battle.deploy[i];
      h.acted = false;
    });
    this.enemies = this.battle.enemies.map((e) => {
      const u = this.makeUnit(e, 'enemy');
      [u.x, u.y] = e.at;
      return u;
    });
    this.units = [...this.heroes, ...this.enemies];
    this.order = initiative(this.units);
    this.turnIndex = 0;
    this.drawBoard();
    this.drawUnits();
    this.battleTitle.text = this.battle.name;
    this.objectiveText.text = this.battle.objective;
    this.log(this.battle.name + ' — ' + this.battle.objective + '.');
    this.beginTurn();
  }

  drawBoard() {
    for (const c of [...this.boardLayer.children]) if (c !== this.boardLayer.children[0]) { this.killDeep(c); c.destroy(); }
    const rng = new Rng(this.battle.seed);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const ch = terrainChar(this.battle, x, y);
      const variants = this.T.tiles[ch];
      const spr = new PIXI.Sprite(variants[Math.floor(rng.float() * variants.length)]);
      spr.position.set(BOARD_X + x * TILE, BOARD_Y + y * TILE);
      spr.width = TILE; spr.height = TILE;
      this.boardLayer.addChild(spr);
      if (ch === '~') { // drifting foam sprite over rivers
        const foam = new PIXI.Sprite(this.T.dot);
        foam.anchor.set(0.5); foam.tint = 0xbdeffb; foam.alpha = 0.35;
        foam.position.set(tileCX(x) + rng.range(-18, 18), tileCY(y) + rng.range(-16, 16));
        foam.scale.set(rng.range(0.7, 1.4), 0.4);
        this.boardLayer.addChild(foam);
        gsap.to(foam, { x: foam.x + 14, alpha: 0.12, duration: rng.range(1.6, 2.6), yoyo: true, repeat: -1, ease: 'sine.inOut' });
      }
    }
  }

  unitTexture(unit) {
    if (unit.cls === 'warlord') return this.T.units.enemy.boss;
    return this.T.units[unit.side][CLASSES[unit.cls].kind];
  }

  drawUnits() {
    this.unitLayer.removeChildren().forEach((c) => { this.killDeep(c); c.destroy(); });
    for (const u of this.units) {
      const c = new PIXI.Container();
      const ring = new PIXI.Sprite(this.T.ring);
      ring.anchor.set(0.5); ring.position.set(0, -4);
      ring.tint = u.side === 'player' ? 0x2ee6c8 : 0xff5a4e;
      ring.scale.set(0.82, 0.82); ring.alpha = 0.85;
      const spr = new PIXI.Sprite(this.unitTexture(u));
      spr.anchor.set(0.5, 1);
      if (u.side === 'enemy') spr.scale.x = -1;
      if (u.cls === 'warlord' || u.cls === 'brute') spr.scale.set(u.side === 'enemy' ? -1.14 : 1.14, 1.14);
      const barBg = new PIXI.Sprite(this.T.barBg);
      barBg.anchor.set(0.5, 0); barBg.position.set(0, 2); barBg.scale.set(0.92, 0.9);
      const barFill = new PIXI.Sprite(this.T.barFill);
      barFill.anchor.set(0, 0); barFill.position.set(-29.5, 3); barFill.scale.set(0.92, 0.72);
      const nameTag = text(u.name, 13, u.side === 'player' ? 0xbdeffb : 0xffc9bd, true, 'center');
      nameTag.anchor.set(0.5, 1); nameTag.position.set(0, -88);
      nameTag.style.stroke = 0x0a121e; nameTag.style.strokeThickness = 3;
      c.addChild(ring, spr, barBg, barFill, nameTag);
      c.position.set(tileCX(u.x), tileBottom(u.y));
      c.zIndex = u.y;
      this.unitLayer.addChild(c);
      u.sprite = spr; u.container = c; u.ring = ring; u.hpFill = barFill; u.nameTag = nameTag;
      // Idle breathing bob — GSAP tween on the sprite, anchor at feet.
      gsap.to(spr.scale, { y: spr.scale.y * 1.025, duration: 1.1 + this.rng.float() * 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      this.refreshHp(u);
    }
    this.unitLayer.sortableChildren = true;
  }

  refreshHp(u) {
    const frac = Math.max(0, u.hp / u.maxHp);
    u.hpFill.scale.x = 0.92 * frac;
    u.hpFill.tint = frac > 0.5 ? 0x3fae6a : frac > 0.25 ? 0xf3c96b : 0xd93b3b;
    if (u.chipHp) u.chipHp.text = Math.max(0, u.hp) + '';
  }

  // ---------- turn flow ----------
  active() { return this.order[this.turnIndex]; }

  beginTurn() {
    // Skip the fallen; wrap into a new round when the order is spent.
    while (this.turnIndex < this.order.length && this.order[this.turnIndex].hp <= 0) this.turnIndex++;
    if (this.turnIndex >= this.order.length) {
      this.round++;
      this.order = initiative(this.units);
      this.turnIndex = 0;
      this.log('Round ' + this.round + ' begins.');
      while (this.turnIndex < this.order.length && this.order[this.turnIndex].hp <= 0) this.turnIndex++;
    }
    const u = this.active();
    if (!u || this.checkEnd()) return;
    this.roundText.text = 'Round ' + this.round;
    const terr = terrainAt(this.battle, u.x, u.y);
    if (terr.heal > 0 && u.hp < u.maxHp) {
      const healed = Math.min(terr.heal, u.maxHp - u.hp);
      u.hp += healed; this.refreshHp(u);
      this.floatText(u, '+' + healed, 0x9fe8b8);
      this.log(u.name + ' recovers ' + healed + ' HP on the ' + terr.name.toLowerCase() + '.');
    }
    this.drawChips();
    this.inspect = u;
    this.drawCard();
    this.pulseRing(u);
    if (u.side === 'player') {
      this.state = 'move';
      this.moved = false;
      this.showMoveOverlay(u);
      this.audio.turnBell();
    } else {
      this.state = 'enemy';
      this.clearOverlay();
      this.drawCard();
      if (!SHOT) gsap.delayedCall(0.65, () => this.enemyAct(u));
    }
  }

  endTurn() {
    this.clearOverlay();
    this.turnIndex++;
    this.beginTurn();
  }

  checkEnd() {
    const heroesAlive = this.heroes.some((h) => h.hp > 0);
    const enemiesAlive = this.enemies.some((e) => e.hp > 0);
    if (heroesAlive && enemiesAlive) return false;
    this.state = 'over';
    this.clearOverlay();
    if (!heroesAlive) { this.showEnd(false); return true; }
    const last = this.battleIndex >= BATTLES.length - 1;
    this.showEnd(true, last);
    return true;
  }

  showEnd(won, campaignDone = false) {
    if (won) this.audio.victory(); else this.audio.defeat();
    const overlay = new PIXI.Container();
    const veil = new PIXI.Sprite(this.T.barFill);
    veil.width = W; veil.height = H; veil.tint = 0x0a121e; veil.alpha = 0.72;
    const panel = new PIXI.NineSlicePlane(this.T.panel, 16, 16, 16, 16);
    panel.width = 560; panel.height = 330; panel.position.set(W / 2 - 280, H / 2 - 165);
    const title = text(won ? (campaignDone ? 'THE BANNER STANDS' : 'VICTORY') : 'THE BANNER FALLS', 40, won ? GOLD : 0xff8a7a, true, 'center');
    title.anchor.set(0.5, 0); title.position.set(W / 2, H / 2 - 140);
    const alive = this.heroes.filter((h) => h.hp > 0).length;
    const stars = won ? (alive === 5 && this.round <= 6 ? 3 : alive >= 4 ? 2 : 1) : 0;
    const body = text(
      won
        ? this.battle.name + ' is won in ' + this.round + ' rounds with ' + alive + ' of 5 heroes standing.\n' +
          'Rating: ' + '* '.repeat(stars).trim() + (campaignDone ? '\nVex the Ashen is broken. The ford, the pines and the keep are free.' : '\nHP and levels carry into the next battle.')
        : 'The ash takes the field. Re-form the line and try the battle again — terrain and the forecast are your friends.',
      18, INK, false, 'center');
    body.anchor.set(0.5, 0); body.position.set(W / 2, H / 2 - 70);
    overlay.addChild(veil, panel, title, body);
    this.hudLayer.addChild(overlay);
    this.endOverlay = overlay;
    const label = won ? (campaignDone ? 'Play the campaign again' : 'Next battle') : 'Retry this battle';
    this.button(label, W / 2 - 150, H / 2 + 78, 300, () => {
      overlay.destroy(); this.endOverlay = null;
      if (!won) { this.heroes.forEach((h) => { h.hp = h.maxHp; }); this.startBattle(this.battleIndex); }
      else if (campaignDone) { this.heroes = HEROES.map((h) => this.makeUnit(h, 'player')); this.startBattle(0); }
      else this.startBattle(this.battleIndex + 1);
    }, false, overlay);
    gsap.from(panel.scale, { x: 0.9, y: 0.9, duration: 0.35, ease: 'back.out(1.6)' });
    gsap.from(title, { y: title.y - 16, alpha: 0, duration: 0.4 });
    if (won) for (let i = 0; i < 60; i++) {
      gsap.delayedCall(i * 0.03, () => this.burst(this.rng.range(200, W - 200), this.rng.range(80, 320), [GOLD, 0x2ee6c8, 0x7fc4ff][i % 3], 1));
    }
  }

  // ---------- overlays & HUD ----------
  clearOverlay() {
    for (const c of [...this.overlayLayer.children]) if (c !== this.cursorSprite) { gsap.killTweensOf(c); c.destroy(); }
    this.overlayTiles = new Map();
  }

  addOverlayTile(x, y, tex, tintPulse = true) {
    const spr = new PIXI.Sprite(tex);
    spr.position.set(BOARD_X + x * TILE, BOARD_Y + y * TILE);
    spr.width = TILE; spr.height = TILE;
    this.overlayLayer.addChild(spr);
    if (tintPulse) gsap.to(spr, { alpha: 0.55, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    return spr;
  }

  showMoveOverlay(u) {
    this.clearOverlay();
    this.reach = reachable(this.battle, this.units, u);
    this.overlayTiles = new Map();
    for (const t of this.reach.values()) {
      if (t.x === u.x && t.y === u.y) continue;
      this.overlayTiles.set(key(t.x, t.y), this.addOverlayTile(t.x, t.y, this.T.moveTile));
    }
    // Foes already in range from here glow red; allies green for the cleric.
    this.markTargets(u, u);
    this.drawCard();
  }

  markTargets(u, from) {
    const foes = targetsFrom(this.battle, this.units, u, from);
    for (const f of foes) this.addOverlayTile(f.x, f.y, this.T.attackTile);
    if (CLASSES[u.cls].kind === 'staff') {
      for (const a of this.heroes) {
        if (a.hp > 0 && a.hp < a.maxHp && a !== u) {
          const d = Math.abs(a.x - from.x) + Math.abs(a.y - from.y);
          if (d >= 1 && d <= 2) this.addOverlayTile(a.x, a.y, this.T.healTile);
        }
      }
    }
    return foes;
  }

  showActOverlay(u) {
    this.clearOverlay();
    this.markTargets(u, u);
    this.drawCard();
  }

  drawChips() {
    this.chipLayer.removeChildren().forEach((c) => { gsap.killTweensOf(c); gsap.killTweensOf(c.scale); c.destroy(); });
    const order = this.order.filter((u) => u.hp > 0);
    const startIdx = Math.max(0, order.indexOf(this.active()));
    const shown = [...order.slice(startIdx), ...order.slice(0, startIdx)].slice(0, 12);
    shown.forEach((u, i) => {
      const chip = new PIXI.Container();
      const bg = new PIXI.NineSlicePlane(this.T.panel, 16, 16, 16, 16);
      bg.width = 92; bg.height = 36;
      if (i === 0) bg.tint = 0xffffff;
      else if (u.side === 'enemy') bg.tint = 0x8a5a5e;
      const spr = new PIXI.Sprite(this.unitTexture(u));
      spr.anchor.set(0.5, 1); spr.scale.set(u.side === 'enemy' ? -0.34 : 0.34, 0.34);
      spr.position.set(18, 35);
      const nm = text(u.name, 13, i === 0 ? GOLD : INK, true);
      nm.position.set(34, 3);
      const hp = text(u.hp + ' HP', 11.5, i === 0 ? 0xffe9a8 : DIM);
      hp.position.set(34, 19);
      chip.addChild(bg, spr, nm, hp);
      chip.position.set(128 + i * 96, 72);
      chip.eventMode = 'static'; chip.cursor = 'pointer';
      chip.on('pointertap', (e) => { this.tapFeedback(e.global.x, e.global.y, GOLD); this.inspect = u; this.audio.select(); this.drawCard(); this.flashUnit(u); });
      this.chipLayer.addChild(chip);
      u.chipHp = hp;
      if (i === 0) gsap.from(chip.scale, { x: 1.12, y: 1.12, duration: 0.3, ease: 'back.out(2)' });
    });
  }

  drawCard() {
    this.cardLayer.removeChildren().forEach((c) => { gsap.killTweensOf(c); gsap.killTweensOf(c.scale); c.destroy(); });
    const u = this.inspect || this.active();
    if (!u) return;
    const x = SIDE_X + 18; let y = BOARD_Y + 16;
    const portrait = new PIXI.Sprite(this.unitTexture(u));
    portrait.anchor.set(0.5, 1); portrait.scale.set(u.side === 'enemy' ? -1.25 : 1.25, 1.25);
    portrait.position.set(x + 52, y + 112);
    const glow = new PIXI.Sprite(this.T.orb);
    glow.anchor.set(0.5); glow.scale.set(6.5); glow.alpha = 0.22;
    glow.tint = u.side === 'player' ? 0x2ee6c8 : 0xff5a4e;
    glow.position.set(x + 52, y + 58);
    this.cardLayer.addChild(glow, portrait);
    const name = text(u.name, 27, u.side === 'player' ? GOLD : 0xffb3a0, true);
    name.position.set(x + 116, y);
    const sub = text(CLASSES[u.cls].label + (u.side === 'player' ? '  ·  Level ' + u.level : '  ·  Ashen force'), 15, DIM);
    sub.position.set(x + 116, y + 36);
    const blurb = text(CLASSES[u.cls].blurb, 14, DIM);
    blurb.style.wordWrapWidth = SIDE_W - 150;
    blurb.position.set(x + 116, y + 60);
    this.cardLayer.addChild(name, sub, blurb);
    y += 122;
    // HP bar
    const hpLabel = text('HP  ' + Math.max(0, u.hp) + ' / ' + u.maxHp, 16, INK, true);
    hpLabel.position.set(x, y);
    const barBg = new PIXI.Sprite(this.T.barBg); barBg.position.set(x + 128, y + 2); barBg.scale.set(3.4, 1.5);
    const barFill = new PIXI.Sprite(this.T.barFill); barFill.position.set(x + 130, y + 4);
    const frac = Math.max(0, u.hp / u.maxHp);
    barFill.scale.set(3.34 * frac, 1.1);
    barFill.tint = frac > 0.5 ? 0x3fae6a : frac > 0.25 ? GOLD : 0xd93b3b;
    this.cardLayer.addChild(hpLabel, barBg, barFill);
    y += 34;
    const [lo, hi] = rangeOf(this.battle, u);
    const stats = [
      ['ATK', u.atk], ['DEF', u.def], ['SPD', u.spd],
      ['SKL', u.skl], ['MOV', CLASSES[u.cls].mov], ['RNG', lo === hi ? lo : lo + '-' + hi],
    ];
    stats.forEach(([label, val], i) => {
      const sx = x + (i % 3) * 112, sy = y + Math.floor(i / 3) * 52;
      const box = new PIXI.NineSlicePlane(this.T.panel, 16, 16, 16, 16);
      box.width = 102; box.height = 44; box.position.set(sx, sy); box.tint = 0x9fb6cc;
      const l = text(label, 12, DIM, true); l.position.set(sx + 10, sy + 5);
      const v = text(String(val), 20, INK, true); v.position.set(sx + 10, sy + 19);
      this.cardLayer.addChild(box, l, v);
    });
    y += 112;
    const terr = terrainAt(this.battle, u.x, u.y);
    const terrLine = text('Standing on: ' + terr.name +
      (terr.def ? '  ·  +' + terr.def + ' DEF' : '') +
      (terr.avoid ? '  ·  +' + terr.avoid + ' avoid' : '') +
      (terr.heal ? '  ·  heals ' + terr.heal + '/turn' : '') +
      (terr.rangeBonus ? '  ·  +1 range' : ''), 14.5, 0x9fe8b8);
    terrLine.position.set(x, y);
    this.cardLayer.addChild(terrLine);
    y += 30;
    // Context area: forecast, or action buttons, or a hint.
    if (this.pending && this.state === 'forecast') this.drawForecast(x, y);
    else if (this.active() && this.active().side === 'player' && (this.state === 'move' || this.state === 'act')) {
      const hint = text(this.state === 'move'
        ? this.active().name + ' to move — blue tiles are reachable, red foes are in range.'
        : this.active().name + ' — click a red foe to strike' + (CLASSES[this.active().cls].kind === 'staff' ? ', a green ally to heal,' : '') + ' or Wait.', 15, DIM);
      hint.position.set(x, y);
      this.cardLayer.addChild(hint);
      this.button('Wait', x, y + 52, 150, () => this.playerWait(), false, this.cardLayer);
      if (this.state === 'act' && this.movedFrom) {
        this.button('Undo move', x + 162, y + 52, 150, () => this.undoMove(), false, this.cardLayer);
      }
    } else if (this.state === 'enemy' && this.active()) {
      const hint = text(this.active().name + ' is moving… watch the red threat.', 15, 0xffb3a0);
      hint.position.set(x, y);
      this.cardLayer.addChild(hint);
    }
  }

  drawForecast(x, y) {
    const { attacker, defender, heal } = this.pending;
    const title = text(heal ? 'HEAL FORECAST' : 'COMBAT FORECAST', 14, GOLD, true);
    title.position.set(x, y);
    this.cardLayer.addChild(title);
    let line1, line2 = '';
    if (heal) {
      line1 = attacker.name + ' mends ' + defender.name + ' for ' + Math.min(healAmount(), defender.maxHp - defender.hp) + ' HP';
    } else {
      const f = forecast(this.battle, attacker, defender);
      line1 = attacker.name + ' hits ' + defender.name + ': ' + f.dmg + ' dmg x' + f.strikes + ', ' + f.hit + '% hit, ' + f.crit + '% crit';
      if (f.dmg * f.strikes >= defender.hp) line1 += '  ·  LETHAL';
      const back = targetsFrom(this.battle, [attacker], defender, defender).length > 0;
      if (back && defender.hp > f.dmg * f.strikes) {
        const bf = forecast(this.battle, defender, attacker);
        line2 = 'Counter: ' + bf.dmg + ' dmg x' + bf.strikes + '  ·  ' + bf.hit + '% hit';
      } else line2 = 'No counterattack.';
    }
    const t1 = text(line1, 16, INK, true); t1.position.set(x, y + 24);
    const t2 = text(line2, 15, 0xffb3a0); t2.position.set(x, y + 50);
    this.cardLayer.addChild(t1, t2);
    this.button(heal ? 'Heal' : 'Attack', x, y + 82, 150, () => this.confirmPending(), !heal, this.cardLayer);
    this.button('Cancel', x + 162, y + 82, 150, () => this.cancelPending(), false, this.cardLayer);
  }

  log(msg) {
    this.logLines.push(msg);
    if (this.logLines.length > 5) this.logLines.shift();
    if (this.logText) this.logText.text = this.logLines.join('\n');
  }

  // ---------- feedback: visual + kinetic + audio on every tap ----------
  tapFeedback(x, y, color = GOLD) {
    this.burst(x, y, color, 8);
    const ring = new PIXI.Sprite(this.T.ring);
    ring.anchor.set(0.5); ring.position.set(x, y); ring.tint = color; ring.scale.set(0.3);
    this.fxLayer.addChild(ring);
    gsap.to(ring.scale, { x: 1.1, y: 1.1, duration: 0.35, ease: 'power2.out' });
    gsap.to(ring, { alpha: 0, duration: 0.35, onComplete: () => ring.destroy() });
    gsap.fromTo(this.app.stage, { x: 0 }, { x: 1.6, duration: 0.03, yoyo: true, repeat: 1, onComplete: () => { this.app.stage.x = 0; } });
  }

  burst(x, y, color, count = 14, speed = 130) {
    for (let i = 0; i < count; i++) {
      const p = new PIXI.Sprite(this.rng.chance(0.4) ? this.T.spark : this.T.dot);
      p.anchor.set(0.5); p.position.set(x, y); p.tint = color;
      p.scale.set(this.rng.range(0.5, 1.3));
      this.fxLayer.addChild(p);
      const ang = this.rng.range(0, Math.PI * 2), dist = this.rng.range(speed * 0.3, speed);
      gsap.to(p, {
        x: x + Math.cos(ang) * dist, y: y + Math.sin(ang) * dist + 26,
        alpha: 0, rotation: this.rng.range(-2, 2),
        duration: this.rng.range(0.35, 0.7), ease: 'power2.out',
        onComplete: () => p.destroy(),
      });
    }
  }

  floatText(unit, str, color = 0xffffff, big = false) {
    const t = text(str, big ? 34 : 24, color, true, 'center');
    t.anchor.set(0.5); t.style.stroke = 0x0a121e; t.style.strokeThickness = 4;
    t.position.set(tileCX(unit.x), tileCY(unit.y) - 46);
    this.fxLayer.addChild(t);
    gsap.to(t, { y: t.y - 44, alpha: 0, duration: 1.05, ease: 'power1.out', onComplete: () => t.destroy() });
    gsap.from(t.scale, { x: 1.5, y: 1.5, duration: 0.22, ease: 'back.out(2)' });
  }

  squash(unit, amount = 0.22) {
    const baseY = Math.abs(unit.sprite.scale.y);
    gsap.timeline()
      .to(unit.sprite.scale, { y: baseY * (1 - amount), duration: 0.09, ease: 'power2.out' })
      .to(unit.sprite.scale, { y: baseY * (1 + amount * 0.6), duration: 0.13, ease: 'power2.out' })
      .to(unit.sprite.scale, { y: baseY, duration: 0.16, ease: 'sine.out' });
  }

  flashUnit(u) {
    gsap.fromTo(u.sprite, { tint: 0xffffff }, { tint: 0xf3c96b, duration: 0.12, yoyo: true, repeat: 3, onComplete: () => { u.sprite.tint = 0xffffff; } });
    this.pulseRing(u);
  }

  pulseRing(u) {
    if (!u.ring) return;
    gsap.fromTo(u.ring.scale, { x: 0.82, y: 0.82 }, { x: 1.05, y: 1.05, duration: 0.45, yoyo: true, repeat: 3, ease: 'sine.inOut' });
  }

  showBanner(str, color = GOLD) {
    this.bannerText.text = str; this.bannerText.style.fill = color;
    this.banner.visible = true; this.banner.alpha = 0;
    gsap.timeline()
      .to(this.banner, { alpha: 1, duration: 0.22 })
      .from(this.banner.scale, { x: 0.85, y: 0.85, duration: 0.3, ease: 'back.out(1.8)' }, 0)
      .to(this.banner, { alpha: 0, duration: 0.3, delay: 0.75, onComplete: () => { this.banner.visible = false; } });
  }

  // ---------- input ----------
  bindInput() {
    const stage = this.app.stage;
    stage.eventMode = 'static';
    stage.hitArea = new PIXI.Rectangle(0, 0, W, H);
    stage.on('pointertap', (e) => this.onTap(e.global.x, e.global.y));
    stage.on('pointermove', (e) => this.onHover(e.global.x, e.global.y));
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  tileAt(px, py) {
    const x = Math.floor((px - BOARD_X) / TILE), y = Math.floor((py - BOARD_Y) / TILE);
    return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
  }

  unitAt(x, y) { return this.units.find((u) => u.hp > 0 && u.x === x && u.y === y); }

  onHover(px, py) {
    const t = this.tileAt(px, py);
    if (!t) { this.cursorSprite.visible = false; return; }
    this.cursor = t;
    this.cursorSprite.visible = true;
    this.cursorSprite.position.set(BOARD_X + t.x * TILE, BOARD_Y + t.y * TILE);
  }

  onTap(px, py) {
    this.audio.ensure();
    const t = this.tileAt(px, py);
    if (!t) return;
    this.tapFeedback(px, py, GOLD);
    if (SHOT || this.state === 'anim' || this.state === 'enemy' || this.state === 'over') {
      const u = this.unitAt(t.x, t.y);
      if (u) { this.inspect = u; this.audio.select(); this.drawCard(); this.flashUnit(u); }
      return;
    }
    this.handleTile(t.x, t.y);
  }

  handleTile(x, y) {
    const active = this.active();
    const clicked = this.unitAt(x, y);
    if (this.state === 'forecast') { this.audio.cancel(); return; }
    if (clicked && clicked !== active) {
      const canAct = (this.state === 'move' || this.state === 'act');
      if (canAct && clicked.side === 'enemy' && targetsFrom(this.battle, this.units, active, active).includes(clicked)) {
        this.pending = { attacker: active, defender: clicked, heal: false };
        this.state = 'forecast'; this.inspect = clicked;
        this.audio.select(); this.drawCard(); this.flashUnit(clicked);
        return;
      }
      if (canAct && clicked.side === 'player' && CLASSES[active.cls].kind === 'staff' && clicked.hp < clicked.maxHp) {
        const d = Math.abs(clicked.x - active.x) + Math.abs(clicked.y - active.y);
        if (d >= 1 && d <= 2) {
          this.pending = { attacker: active, defender: clicked, heal: true };
          this.state = 'forecast'; this.inspect = clicked;
          this.audio.select(); this.drawCard(); this.flashUnit(clicked);
          return;
        }
      }
      this.inspect = clicked; this.audio.select(); this.drawCard(); this.flashUnit(clicked);
      return;
    }
    if (this.state === 'move' && this.reach && this.reach.has(key(x, y)) && !(x === active.x && y === active.y)) {
      this.moveUnit(active, pathTo(this.reach, x, y), () => {
        this.state = 'act'; this.moved = true;
        this.showActOverlay(active);
        this.inspect = active; this.drawCard();
      });
      this.movedFrom = { x: active.x, y: active.y };
      return;
    }
    if (clicked === active) { this.audio.select(); this.squash(active, 0.15); this.inspect = active; this.drawCard(); return; }
    this.audio.cancel();
  }

  onKey(e) {
    if (e.key === 'm' || e.key === 'M') { this.audio.ensure(); this.audio.toggleMute(); return; }
    if (SHOT) return;
    const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (dirs[e.key]) {
      e.preventDefault();
      this.cursor.x = Math.max(0, Math.min(COLS - 1, this.cursor.x + dirs[e.key][0]));
      this.cursor.y = Math.max(0, Math.min(ROWS - 1, this.cursor.y + dirs[e.key][1]));
      this.cursorSprite.visible = true;
      this.cursorSprite.position.set(BOARD_X + this.cursor.x * TILE, BOARD_Y + this.cursor.y * TILE);
      this.audio.hover();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); this.audio.ensure();
      this.tapFeedback(tileCX(this.cursor.x), tileCY(this.cursor.y), GOLD);
      if (this.state === 'move' || this.state === 'act') this.handleTile(this.cursor.x, this.cursor.y);
    } else if (e.key === 'w' || e.key === 'W') {
      if (this.state === 'move' || this.state === 'act') this.playerWait();
    } else if (e.key === 'Escape') {
      if (this.state === 'forecast') this.cancelPending();
      else if (this.state === 'act' && this.movedFrom) this.undoMove();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const alive = this.units.filter((u) => u.hp > 0);
      const i = alive.indexOf(this.inspect);
      this.inspect = alive[(i + 1) % alive.length];
      this.audio.select(); this.drawCard(); this.flashUnit(this.inspect);
    } else if (e.key === 'r' || e.key === 'R') {
      if (this.state !== 'anim') { this.heroes.forEach((h) => { h.hp = h.maxHp; }); this.startBattle(this.battleIndex); }
    }
  }

  playerWait() {
    const u = this.active();
    this.audio.confirm();
    this.squash(u, 0.15);
    this.floatText(u, 'Wait', DIM);
    this.log(u.name + ' waits.');
    this.movedFrom = null;
    this.endTurn();
  }

  undoMove() {
    const u = this.active();
    if (!this.movedFrom) return;
    u.x = this.movedFrom.x; u.y = this.movedFrom.y;
    u.container.position.set(tileCX(u.x), tileBottom(u.y));
    u.container.zIndex = u.y;
    this.movedFrom = null; this.moved = false;
    this.state = 'move';
    this.audio.cancel();
    this.showMoveOverlay(u);
  }

  cancelPending() {
    this.pending = null;
    this.state = this.moved ? 'act' : 'move';
    this.audio.cancel();
    if (this.state === 'move') this.showMoveOverlay(this.active());
    else this.showActOverlay(this.active());
    this.inspect = this.active(); this.drawCard();
  }

  confirmPending() {
    const { attacker, defender, heal } = this.pending;
    this.pending = null;
    this.state = 'anim';
    this.clearOverlay();
    if (heal) {
      this.audio.heal();
      const amount = Math.min(healAmount(), defender.maxHp - defender.hp);
      defender.hp += amount; this.refreshHp(defender);
      this.burst(tileCX(defender.x), tileCY(defender.y) - 20, 0x9fe8b8, 20, 90);
      this.floatText(defender, '+' + amount, 0x9fe8b8, true);
      this.squash(attacker, 0.18); this.squash(defender, 0.12);
      this.log(attacker.name + ' mends ' + defender.name + ' for ' + amount + ' HP.');
      this.gainXp(attacker, 15);
      gsap.delayedCall(0.8, () => { this.movedFrom = null; this.endTurn(); });
    } else {
      this.resolveCombat(attacker, defender, () => { this.movedFrom = null; this.endTurn(); });
    }
  }

  // ---------- movement & combat animation ----------
  moveUnit(u, path, done) {
    this.state = 'anim';
    this.clearOverlay();
    let i = 1;
    const step = () => {
      if (i >= path.length) { done(); return; }
      const p = path[i++];
      u.x = p.x; u.y = p.y; u.container.zIndex = p.y;
      this.audio.moveStep(i);
      gsap.to(u.container, {
        x: tileCX(p.x), y: tileBottom(p.y), duration: 0.16, ease: 'power1.inOut',
        onComplete: step,
      });
      gsap.to(u.sprite.scale, { y: Math.abs(u.sprite.scale.y) * 1.06, duration: 0.08, yoyo: true, repeat: 1 });
      this.burst(tileCX(p.x), tileBottom(p.y) - 4, 0xd8c8a8, 3, 46);
    };
    step();
  }

  projectile(from, to, kind, done) {
    const tex = kind === 'bow' ? this.T.arrow : this.T.orb;
    const p = new PIXI.Sprite(tex);
    p.anchor.set(0.5);
    p.position.set(tileCX(from.x), tileCY(from.y) - 34);
    if (kind === 'magic') p.tint = from.side === 'player' ? 0x7fd4e8 : 0xff8a7a;
    if (kind === 'bow') p.rotation = Math.atan2(tileCY(to.y) - p.y, tileCX(to.x) - p.x);
    this.fxLayer.addChild(p);
    const tx = tileCX(to.x), ty = tileCY(to.y) - 30;
    gsap.to(p, {
      x: tx, duration: 0.34, ease: 'power1.in',
      onUpdate: () => { p.y = tileCY(from.y) - 34 + (ty - (tileCY(from.y) - 34)) * (p.x - tileCX(from.x)) / Math.max(1, tx - tileCX(from.x)) - Math.sin(Math.PI * Math.min(1, Math.abs(p.x - tileCX(from.x)) / Math.max(1, Math.abs(tx - tileCX(from.x))))) * 42; },
      onComplete: () => { p.destroy(); done(); },
    });
    if (kind === 'magic') {
      const trail = gsap.timeline({ repeat: 5 });
      trail.call(() => { if (!p.destroyed) this.burst(p.x, p.y, p.tint, 2, 30); }).to({}, { duration: 0.055 });
    }
  }

  strikeOnce(attacker, defender, done) {
    const kind = CLASSES[attacker.cls].kind;
    const f = forecast(this.battle, attacker, defender);
    const ranged = kind === 'bow' || kind === 'magic';
    const impact = () => {
      const roll = this.rng.float() * 100;
      if (roll >= f.hit) {
        this.audio.miss();
        this.floatText(defender, 'Miss', DIM, true);
        gsap.to(defender.container, { x: defender.container.x + (defender.side === 'player' ? -16 : 16), duration: 0.12, yoyo: true, repeat: 1 });
        gsap.delayedCall(0.45, done);
        return;
      }
      const crit = this.rng.float() * 100 < f.crit;
      const dmg = crit ? f.dmg * 3 : f.dmg;
      defender.hp -= dmg;
      this.refreshHp(defender);
      if (crit) this.audio.crit(); else if (kind === 'bow') this.audio.arrow();
      else if (kind === 'magic') this.audio.magic(); else this.audio.sword();
      this.audio.hurt();
      this.burst(tileCX(defender.x), tileCY(defender.y) - 26, crit ? GOLD : 0xff8a7a, crit ? 30 : 18, crit ? 190 : 140);
      this.floatText(defender, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? GOLD : 0xffb3a0, true);
      this.squash(defender, 0.3);
      gsap.fromTo(defender.sprite, { tint: 0xff5a4e }, { tint: 0xffffff, duration: 0.35 });
      gsap.fromTo(this.app.stage, { x: 0 }, { x: crit ? 5 : 3, duration: 0.04, yoyo: true, repeat: 3, onComplete: () => { this.app.stage.x = 0; } });
      this.log(attacker.name + (crit ? ' crits ' : ' hits ') + defender.name + ' for ' + dmg + '.');
      if (attacker.side === 'player') this.gainXp(attacker, defender.hp <= 0 ? 40 : 12);
      if (defender.hp <= 0) this.killUnit(defender, done);
      else gsap.delayedCall(0.55, done);
    };
    if (ranged) {
      if (kind === 'bow') this.audio.arrow(); else this.audio.magic();
      this.squash(attacker, 0.2);
      this.projectile(attacker, defender, kind, impact);
    } else {
      // Lunge toward the defender and back.
      const ox = attacker.container.x, oy = attacker.container.y;
      const dx = (tileCX(defender.x) - ox) * 0.42, dy = (tileBottom(defender.y) - oy) * 0.42;
      gsap.timeline()
        .to(attacker.container, { x: ox + dx, y: oy + dy, duration: 0.16, ease: 'power2.in', onComplete: impact })
        .to(attacker.container, { x: ox, y: oy, duration: 0.24, ease: 'power2.out' }, '+=0.18');
      this.squash(attacker, 0.18);
    }
  }

  resolveCombat(attacker, defender, done) {
    const f = forecast(this.battle, attacker, defender);
    let strikesLeft = f.strikes;
    const afterAttack = () => {
      if (defender.hp > 0 && attacker.hp > 0 &&
          targetsFrom(this.battle, [attacker], defender, defender).length > 0) {
        this.log(defender.name + ' counterattacks!');
        this.strikeOnce(defender, attacker, () => gsap.delayedCall(0.3, done));
      } else done();
    };
    const nextStrike = () => {
      if (defender.hp <= 0 || strikesLeft-- <= 0) { afterAttack(); return; }
      this.strikeOnce(attacker, defender, nextStrike);
    };
    nextStrike();
  }

  killUnit(u, done) {
    this.audio.fall();
    this.log(u.name + ' falls!');
    this.burst(tileCX(u.x), tileCY(u.y) - 20, u.side === 'player' ? 0x7fc4ff : 0xff8a7a, 34, 170);
    this.floatText(u, 'Fallen', u.side === 'player' ? 0x7fc4ff : GOLD, true);
    gsap.to(u.container, { alpha: 0, y: u.container.y + 14, duration: 0.7, ease: 'power1.in', onComplete: () => { u.container.visible = false; } });
    gsap.to(u.sprite.scale, { y: Math.abs(u.sprite.scale.y) * 0.4, duration: 0.6 });
    gsap.delayedCall(0.8, done);
  }

  gainXp(u, amount) {
    if (u.side !== 'player') return;
    u.xp += amount;
    if (u.xp >= 100) {
      u.xp -= 100; u.level++;
      u.maxHp += 3; u.hp = Math.min(u.maxHp, u.hp + 6);
      u.atk += 1; if (u.level % 2 === 0) u.def += 1; u.skl += 1;
      this.refreshHp(u);
      this.floatText(u, 'LEVEL ' + u.level, GOLD, true);
      this.burst(tileCX(u.x), tileCY(u.y) - 30, GOLD, 36, 160);
      this.audio.confirm();
      this.log(u.name + ' reaches level ' + u.level + '!');
    }
  }

  enemyAct(u) {
    if (u.hp <= 0 || this.state === 'over') { this.endTurn(); return; }
    const plan = chooseEnemyMove(this.battle, this.units, u, this.rng);
    const reach = reachable(this.battle, this.units, u);
    const path = pathTo(reach, plan.to.x, plan.to.y) || [{ x: u.x, y: u.y }];
    const finish = () => {
      if (plan.target && plan.target.hp > 0) {
        this.inspect = u; this.drawCard();
        this.resolveCombat(u, plan.target, () => this.endTurn());
      } else {
        this.log(u.name + ' advances.');
        gsap.delayedCall(0.35, () => this.endTurn());
      }
    };
    if (path.length > 1) this.moveUnit(u, path, finish);
    else finish();
  }

  // ---------- screenshot staging (?shot=1..4) ----------
  stageShot(n) {
    // Deterministic staged scenes for the entry screenshots: real game
    // state, posed mid-action. Input is locked while staging.
    if (n === 1) {
      // Opening: fastest hero to move, blue reach + red threat visible.
      const sella = this.heroes[1];
      this.order = [sella, ...this.order.filter((u) => u !== sella)];
      this.turnIndex = 0; this.beginTurn();
      this.cursorSprite.visible = true;
      this.cursorSprite.position.set(BOARD_X + 5 * TILE, BOARD_Y + 4 * TILE);
    } else if (n === 2) {
      // Mid-battle forecast: Rowan faces the brute across the bridge.
      const rowan = this.heroes[0], brute = this.enemies[3];
      rowan.x = 5; rowan.y = 4; brute.x = 6; brute.y = 4; brute.hp = 24;
      const wren = this.heroes[2]; wren.x = 3; wren.y = 3;
      const mira = this.heroes[4]; mira.x = 3; mira.y = 5; mira.hp = 15;
      const odo = this.heroes[3]; odo.x = 2; odo.y = 2;
      this.syncContainers(); this.units.forEach((u) => this.refreshHp(u));
      this.order = [rowan, ...this.order.filter((u) => u !== rowan)];
      this.turnIndex = 0; this.state = 'forecast'; this.moved = true;
      this.pending = { attacker: rowan, defender: brute, heal: false };
      this.inspect = brute; this.round = 3; this.roundText.text = 'Round 3';
      this.clearOverlay(); this.markTargets(rowan, rowan);
      this.drawChips(); this.drawCard();
      this.log('Wren hits Raider for 8.'); this.log('Mira mends Sella for 12 HP.');
    } else if (n === 3) {
      // Battle II ambush: mage orb mid-flight, particles bursting.
      this.startBattle(1);
      const odo = this.heroes[3], hexer = this.enemies[2];
      odo.x = 4; odo.y = 4; hexer.x = 6; hexer.y = 4; hexer.hp = 9;
      const sella = this.heroes[1]; sella.x = 5; sella.y = 3;
      const rowan = this.heroes[0]; rowan.x = 5; rowan.y = 5;
      this.syncContainers(); this.units.forEach((u) => this.refreshHp(u));
      this.order = [odo, ...this.order.filter((u) => u !== odo)];
      this.turnIndex = 0; this.state = 'anim'; this.round = 4; this.roundText.text = 'Round 4';
      this.clearOverlay();
      this.addOverlayTile(hexer.x, hexer.y, this.T.attackTile);
      this.inspect = odo; this.drawChips(); this.drawCard();
      this.projectile(odo, hexer, 'magic', () => {});
      this.burst(tileCX(hexer.x), tileCY(hexer.y) - 26, 0x7fd4e8, 22, 150);
      this.floatText(hexer, '-13', 0xffb3a0, true);
      gsap.timeline({ repeat: -1, repeatDelay: 0.9 })
        .call(() => { this.projectile(odo, hexer, 'magic', () => this.burst(tileCX(hexer.x), tileCY(hexer.y) - 26, 0x7fd4e8, 18, 140)); })
        .to({}, { duration: 0.5 });
      this.showBanner('Battle II — Pines of the Fallen');
      this.log('Odo hits Hexer for 13.'); this.log('Sella crits Raider for 21.');
    } else if (n === 4) {
      // The Ashen Keep, warlord cornered, victory moments away.
      this.startBattle(2);
      const vex = this.enemies[0]; vex.hp = 11;
      this.enemies.forEach((e, i) => { if (i > 0) { e.hp = 0; e.container.visible = false; } });
      const rowan = this.heroes[0]; rowan.x = 5; rowan.y = 2; rowan.level = 3; rowan.atk = 14; rowan.skl = 9;
      const sella = this.heroes[1]; sella.x = 4; sella.y = 1;
      const wren = this.heroes[2]; wren.x = 3; wren.y = 4;
      const odo = this.heroes[3]; odo.x = 6; odo.y = 3;
      const mira = this.heroes[4]; mira.x = 5; mira.y = 4;
      this.syncContainers(); this.units.forEach((u) => this.refreshHp(u));
      this.order = [rowan, ...this.order.filter((u) => u !== rowan && u.hp > 0)];
      this.turnIndex = 0; this.state = 'forecast'; this.moved = true;
      this.pending = { attacker: rowan, defender: vex, heal: false };
      this.inspect = vex; this.round = 6; this.roundText.text = 'Round 6';
      this.clearOverlay(); this.markTargets(rowan, rowan);
      this.drawChips(); this.drawCard();
      this.log('Wren hits Vex for 7.'); this.log('Rowan reaches level 3!');
    }
  }

  syncContainers() {
    for (const u of this.units) {
      u.container.position.set(tileCX(u.x), tileBottom(u.y));
      u.container.zIndex = u.y;
    }
  }
}

const app = new PIXI.Application({
  width: W, height: H, backgroundColor: 0x0d1826, antialias: true, resolution: 1,
});
document.getElementById('stage').appendChild(app.view);
new AshenBanner(app);
