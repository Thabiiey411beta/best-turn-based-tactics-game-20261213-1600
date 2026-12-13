// Ashen Banner — a single-player, initiative-order tactics campaign.
// Five heroes persist across three battles against an AI that scores
// every reachable tile. All entities are pre-baked PixiJS Sprites
// (see textures.js) animated with GSAP; every tap answers with
// particles and floating text, a squash or shake, and a pitched
// Web Audio cue. No network, no assets beyond the vendored libraries.
import { BATTLES, COLS, ROWS, TILE, TERRAIN, HEROES, ENEMY_TYPES } from './data.js';
import {
  key, manhattan, terrainAt, terrainChar, unitAt, reachableTiles,
  targetsFrom, healTargetsFrom, combatForecast, strikeForecast,
  chooseEnemyAction,
} from './board.js';
import { bakeTextures } from './textures.js';
import { SoundBank } from './audio.js';
import { Rng } from './rng.js';

const W = 1280;
const H = 748;
const BOARD_X = 16;
const BOARD_Y = 116;
const SIDE_X = 864;
const GOLD = 0xc9a44c;
const CREAM = '#f0e6cc';
const MUTED = '#b9c6d4';

const params = new URLSearchParams(window.location.search);
const shotMode = Number(params.get('shot') || 0);

const app = new PIXI.Application({
  width: W, height: H, backgroundColor: 0x08131f, antialias: true,
  resolution: 1, autoDensity: true,
});
// Keep tweens on wall-clock time even on slow frames, so a turn never
// appears to hang waiting for animation catch-up.
gsap.ticker.lagSmoothing(0);
document.getElementById('stage').appendChild(app.view);
app.stage.eventMode = 'static';
app.stage.hitArea = new PIXI.Rectangle(0, 0, W, H);

const tex = bakeTextures(app.renderer);
const sound = new SoundBank();
const visualRng = new Rng(777);

const bgLayer = new PIXI.Container();
const boardLayer = new PIXI.Container();
const overlayLayer = new PIXI.Container();
const unitLayer = new PIXI.Container();
const fxLayer = new PIXI.Container();
const hudLayer = new PIXI.Container();
const modalLayer = new PIXI.Container();
unitLayer.sortableChildren = true;
app.stage.addChild(bgLayer, boardLayer, overlayLayer, unitLayer, fxLayer, hudLayer, modalLayer);

// ---------------------------------------------------------------- state
let heroesState = [];
let snapshot = null;
let units = [];
let order = [];
let turnIdx = 0;
let round = 1;
let battleIndex = 0;
let battle = BATTLES[0];
let phase = 'banner'; // banner | move | act | forecast | anim | enemy | over
let active = null;
let inspect = null;
let reachable = new Map();
let preMove = null;
let pending = null;
let returnPhase = 'move';
let cursor = { x: 0, y: 0 };
let logLines = [];
let acted = new Set();
let battleToken = 0;
let rng = new Rng(battle.seed);
let campaignRounds = 0;

const tileCenter = (x, y) => ({ x: BOARD_X + x * TILE + TILE / 2, y: BOARD_Y + y * TILE + TILE / 2 });
const unitPos = (u) => ({ x: BOARD_X + u.x * TILE + TILE / 2, y: BOARD_Y + u.y * TILE + TILE - 6 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const aliveHeroes = () => units.filter((u) => u.side === 'hero' && u.alive);
const aliveEnemies = () => units.filter((u) => u.side === 'enemy' && u.alive);

function tween(target, vars) {
  return new Promise((resolve) => {
    gsap.to(target, { ...vars, onComplete: resolve });
  });
}
function killTree(obj) {
  if (!obj) return;
  gsap.killTweensOf(obj);
  if (obj.scale) gsap.killTweensOf(obj.scale);
  if (obj.position) gsap.killTweensOf(obj.position);
  (obj.children || []).forEach(killTree);
}
function clearContainer(container) {
  [...container.children].forEach((child) => {
    killTree(child);
    container.removeChild(child);
    child.destroy({ children: true });
  });
}

// ------------------------------------------------------------------ text
function makeText(str, size = 15, color = CREAM, opts = {}) {
  const text = new PIXI.Text(str, {
    fontFamily: 'Georgia, "Times New Roman", serif',
    fontSize: size,
    fill: color,
    fontWeight: opts.bold ? 'bold' : 'normal',
    fontStyle: opts.italic ? 'italic' : 'normal',
    align: opts.align || 'left',
    wordWrap: !!opts.wrap,
    wordWrapWidth: opts.wrap || 0,
    lineHeight: opts.lineHeight || Math.round(size * 1.32),
    ...(opts.stroke ? { stroke: opts.stroke, strokeThickness: 3 } : {}),
  });
  text.resolution = 2;
  if (opts.anchor) text.anchor.set(opts.anchor[0], opts.anchor[1]);
  if (opts.x !== undefined) text.position.set(opts.x, opts.y || 0);
  return text;
}
function sprite(texture, x = 0, y = 0, w = null, h = null) {
  const s = new PIXI.Sprite(texture);
  s.position.set(x, y);
  if (w !== null) s.width = w;
  if (h !== null) s.height = h;
  return s;
}

// ------------------------------------------------------- tap feedback
// Every player tap fires all three channels: particles plus floating
// text (visual), a squash or micro-shake (kinetic), and a pitched
// synth cue (audio, played by the calling action).
function burst(x, y, color = 0xe8cf8a, count = 10, life = 0.65, power = 70) {
  for (let i = 0; i < count; i++) {
    const p = sprite(tex.particle, x, y);
    p.anchor.set(0.5);
    p.tint = color;
    const scale = visualRng.range(0.5, 1.25);
    p.scale.set(scale);
    fxLayer.addChild(p);
    const angle = visualRng.range(0, Math.PI * 2);
    const dist = visualRng.range(power * 0.3, power);
    gsap.to(p, {
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist - 14,
      alpha: 0,
      duration: life * visualRng.range(0.7, 1.2),
      ease: 'power2.out',
      onComplete: () => { killTree(p); p.destroy(); },
    });
    gsap.to(p.scale, { x: scale * 0.25, y: scale * 0.25, duration: life, ease: 'power2.out' });
  }
}
function floatText(x, y, str, color = '#f0e6cc', size = 17, life = 1.05) {
  const t = makeText(str, size, color, { bold: true, anchor: [0.5, 0.5], stroke: '#08131f' });
  t.position.set(x, y);
  fxLayer.addChild(t);
  gsap.fromTo(t.scale, { x: 0.6, y: 0.6 }, { x: 1, y: 1, duration: 0.16, ease: 'back.out(2.4)' });
  gsap.to(t, {
    y: y - 42, alpha: 0, duration: life, delay: 0.12, ease: 'power1.out',
    onComplete: () => { killTree(t); t.destroy(); },
  });
  return t;
}
function squash(obj, amount = 0.14) {
  if (!obj) return;
  const baseX = obj.scale.x;
  const baseY = obj.scale.y;
  gsap.timeline()
    .to(obj.scale, { x: baseX * (1 + amount), y: baseY * (1 - amount), duration: 0.08, ease: 'power2.out' })
    .to(obj.scale, { x: baseX, y: baseY, duration: 0.2, ease: 'elastic.out(1, 0.45)' });
}
function microShake() {
  gsap.timeline()
    .to(app.stage, { x: -4, duration: 0.04 })
    .to(app.stage, { x: 4, duration: 0.05 })
    .to(app.stage, { x: 0, duration: 0.05 });
}
function tapFeedback(x, y, label, color = 0xe8cf8a) {
  burst(x, y, color, 9, 0.55, 56);
  if (label) floatText(x, y - 26, label, '#f0e6cc', 14, 0.8);
}

// ---------------------------------------------------------------- buttons
function makeButton(label, x, y, w, h, onTap, red = false) {
  const box = new PIXI.Container();
  box.position.set(x, y);
  const bg = sprite(red ? tex.buttonRed : tex.button, 0, 0, w, h);
  const text = makeText(label, 17, CREAM, { bold: true, anchor: [0.5, 0.5] });
  text.position.set(w / 2, h / 2);
  box.addChild(bg, text);
  box.eventMode = 'static';
  box.cursor = 'pointer';
  box.hitArea = new PIXI.Rectangle(0, 0, w, h);
  box.userData = { bg, text, enabled: true, label };
  box.on('pointerdown', (event) => {
    event.stopPropagation();
    sound.ensure();
    if (!box.userData.enabled) {
      sound.play('invalid');
      microShake();
      tapFeedback(x + w / 2, y + h / 2, 'Not now', 0x9aa3ad);
      return;
    }
    tapFeedback(x + w / 2, y + h / 2, label);
    squash(box, 0.07);
    onTap();
  });
  box.on('pointerover', () => { if (box.userData.enabled) bg.tint = 0xfff2cf; });
  box.on('pointerout', () => { bg.tint = 0xffffff; });
  return box;
}
function setButtonEnabled(box, enabled, label = null) {
  box.userData.enabled = enabled;
  box.alpha = enabled ? 1 : 0.45;
  box.userData.bg.tint = enabled ? 0xffffff : 0x8b95a1;
  if (label !== null) box.userData.text.text = label;
}

// ------------------------------------------------------------------- HUD
const ui = {};
function buildHud() {
  bgLayer.addChild(sprite(tex.backdrop, 0, 0, W, H));

  const topBar = sprite(tex.panelTop, 16, 8, 1248, 48);
  hudLayer.addChild(topBar);
  ui.battleTitle = makeText('', 21, '#e8cf8a', { bold: true, x: 34, y: 19 });
  ui.objective = makeText('', 15, MUTED, { italic: true, anchor: [0.5, 0], x: 640, y: 23 });
  ui.round = makeText('', 17, CREAM, { bold: true, anchor: [1, 0], x: 1086, y: 21 });
  hudLayer.addChild(ui.battleTitle, ui.objective, ui.round);
  ui.soundBtn = makeButton('Sound: On', 1106, 14, 142, 36, () => {
    const muted = sound.toggleMute();
    setButtonEnabled(ui.soundBtn, true, muted ? 'Sound: Off' : 'Sound: On');
    if (!muted) sound.play('confirm');
  });
  ui.soundBtn.userData.text.style.fontSize = 15;
  hudLayer.addChild(ui.soundBtn);

  ui.chips = new PIXI.Container();
  ui.chips.position.set(16, 62);
  hudLayer.addChild(ui.chips);

  const boardFrame = sprite(tex.panelBoard, BOARD_X - 6, BOARD_Y - 6, COLS * TILE + 12, ROWS * TILE + 12);
  boardLayer.addChild(boardFrame);

  const side = sprite(tex.panelSide, SIDE_X, BOARD_Y, 400, 608);
  hudLayer.addChild(side);
  ui.portrait = sprite(tex.unit.hero_sword, SIDE_X + 18, BOARD_Y + 14, 72, 80);
  ui.sideName = makeText('', 27, '#e8cf8a', { bold: true, x: SIDE_X + 104, y: BOARD_Y + 14 });
  ui.sideClass = makeText('', 15, MUTED, { italic: true, x: SIDE_X + 105, y: BOARD_Y + 48 });
  ui.sideHpText = makeText('', 15, CREAM, { bold: true, x: SIDE_X + 105, y: BOARD_Y + 70 });
  ui.blurb = makeText('', 13.5, MUTED, { wrap: 362, x: SIDE_X + 19, y: BOARD_Y + 100, lineHeight: 18 });
  hudLayer.addChild(ui.portrait, ui.sideName, ui.sideClass, ui.sideHpText, ui.blurb);

  ui.hpBg = sprite(tex.hpBg, SIDE_X + 19, BOARD_Y + 152, 362, 15);
  ui.hpFg = sprite(tex.hpFg, SIDE_X + 21, BOARD_Y + 154.5, 358, 10);
  hudLayer.addChild(ui.hpBg, ui.hpFg);

  ui.statBoxes = [];
  const labels = ['ATK', 'DEF', 'SPD', 'SKL', 'MOV', 'RNG'];
  labels.forEach((label, i) => {
    const x = SIDE_X + 19 + i * 61.5;
    const box = sprite(tex.chip, x, BOARD_Y + 178, 56, 52);
    const lab = makeText(label, 10.5, MUTED, { bold: true, anchor: [0.5, 0], x: x + 28, y: BOARD_Y + 183 });
    const val = makeText('-', 20, CREAM, { bold: true, anchor: [0.5, 0], x: x + 28, y: BOARD_Y + 199 });
    hudLayer.addChild(box, lab, val);
    ui.statBoxes.push(val);
  });

  ui.terrainLine = makeText('', 13.5, '#9fd4c8', { wrap: 362, x: SIDE_X + 19, y: BOARD_Y + 240, lineHeight: 18 });
  ui.hint = makeText('', 14.5, CREAM, { wrap: 362, x: SIDE_X + 19, y: BOARD_Y + 282, lineHeight: 20 });
  hudLayer.addChild(ui.terrainLine, ui.hint);

  ui.waitBtn = makeButton('Wait', SIDE_X + 19, BOARD_Y + 356, 174, 46, () => playerWait());
  ui.undoBtn = makeButton('Undo move', SIDE_X + 188, BOARD_Y + 356, 174, 46, () => undoMove());
  hudLayer.addChild(ui.waitBtn, ui.undoBtn);

  const logTitle = makeText('Battle log', 14, '#e8cf8a', { bold: true, x: SIDE_X + 19, y: BOARD_Y + 416 });
  ui.log = makeText('', 13, MUTED, { wrap: 362, x: SIDE_X + 19, y: BOARD_Y + 440, lineHeight: 18.5 });
  hudLayer.addChild(logTitle, ui.log);

  buildForecast();
  buildBanner();
  buildEndModal();
}

function buildForecast() {
  const box = new PIXI.Container();
  box.position.set(472, 392);
  box.visible = false;
  box.addChild(sprite(tex.panelForecast, 0, 0, 380, 320));
  ui.fcTitle = makeText('Combat forecast', 20, '#e8cf8a', { bold: true, anchor: [0.5, 0], x: 190, y: 14 });
  ui.fcBody = makeText('', 16.5, CREAM, { x: 30, y: 54, lineHeight: 26 });
  box.addChild(ui.fcTitle, ui.fcBody);
  ui.fcConfirm = makeButton('Attack', 26, 252, 156, 48, () => confirmForecast(), true);
  ui.fcCancel = makeButton('Cancel', 198, 252, 156, 48, () => cancelForecast());
  box.addChild(ui.fcConfirm, ui.fcCancel);
  modalLayer.addChild(box);
  ui.forecast = box;
}

function buildBanner() {
  const box = new PIXI.Container();
  box.position.set(320, 268);
  box.visible = false;
  box.addChild(sprite(tex.panelBanner, 0, 0, 640, 184));
  ui.bannerTitle = makeText('', 34, '#e8cf8a', { bold: true, anchor: [0.5, 0], x: 320, y: 26 });
  ui.bannerBody = makeText('', 16.5, CREAM, { italic: true, align: 'center', wrap: 560, anchor: [0.5, 0], x: 320, y: 84, lineHeight: 23 });
  box.addChild(ui.bannerTitle, ui.bannerBody);
  modalLayer.addChild(box);
  ui.banner = box;
}

function buildEndModal() {
  const box = new PIXI.Container();
  box.position.set(360, 196);
  box.visible = false;
  box.addChild(sprite(tex.panelEnd, 0, 0, 560, 368));
  ui.endTitle = makeText('', 38, '#e8cf8a', { bold: true, anchor: [0.5, 0], x: 280, y: 30 });
  ui.endStars = [0, 1, 2].map((i) => {
    const s = sprite(tex.star, 216 + i * 64, 118);
    s.anchor.set(0.5);
    s.scale.set(1.5);
    box.addChild(s);
    return s;
  });
  ui.endBody = makeText('', 17, CREAM, { align: 'center', wrap: 470, anchor: [0.5, 0], x: 280, y: 152, lineHeight: 25 });
  ui.endBtn = makeButton('Continue', 170, 288, 220, 52, () => endModalAction());
  box.addChild(ui.endTitle, ui.endBody, ui.endBtn);
  modalLayer.addChild(box);
  ui.endModal = box;
  ui.endAction = null;
}
function endModalAction() {
  if (ui.endAction) ui.endAction();
}

// ------------------------------------------------------------- unit views
function createUnitView(unit) {
  const pos = unitPos(unit);
  const container = new PIXI.Container();
  container.position.set(pos.x, pos.y);
  container.zIndex = unit.y * 10 + 5;
  const shadow = sprite(tex.shadow, 0, 1);
  shadow.anchor.set(0.5);
  const ring = sprite(tex.ring, 0, -1);
  ring.anchor.set(0.5);
  ring.visible = false;
  const bob = new PIXI.Container();
  const body = sprite(tex.unit[unit.side + '_' + unit.weapon], 0, 0);
  body.anchor.set(0.5, 1);
  body.scale.set(unit.weapon === 'boss' ? 0.96 : 0.84);
  bob.addChild(body);
  const name = makeText(unit.name, 11.5, unit.side === 'hero' ? '#bfe8e2' : '#f2c4c4',
    { bold: true, anchor: [0.5, 0.5], stroke: '#08131f' });
  name.position.set(0, -88);
  const hpBg = sprite(tex.hpBg, -28, -79, 56, 8);
  const hpFg = sprite(tex.hpFg, -26, -77.5, 52, 5);
  container.addChild(shadow, ring, bob, name, hpBg, hpFg);
  unitLayer.addChild(container);
  unit.view = { container, bob, body, ring, hpBg, hpFg, name };
  gsap.to(bob, {
    y: -3, duration: visualRng.range(0.9, 1.4), yoyo: true, repeat: -1, ease: 'sine.inOut',
  });
  updateUnitView(unit);
}
function updateUnitView(unit) {
  if (!unit.view) return;
  const frac = Math.max(0, unit.hp / unit.maxHp);
  unit.view.hpFg.width = 52 * frac;
  unit.view.hpFg.tint = frac > 0.5 ? 0x46c46a : frac > 0.25 ? 0xe8b13d : 0xe5484d;
  unit.view.container.visible = unit.alive;
  // Top-row units keep their name and HP bar inside the board.
  const labelY = unit.y === 0 ? -64 : -88;
  unit.view.name.y = labelY;
  unit.view.hpBg.y = labelY + 9;
  unit.view.hpFg.y = labelY + 10.5;
  const isActive = active === unit && phase !== 'over';
  unit.view.ring.visible = isActive;
  unit.view.ring.tint = unit.side === 'hero' ? GOLD : 0xe5484d;
  unit.view.body.tint = acted.has(unit.id) && !isActive ? 0x8b95a1 : 0xffffff;
  unit.view.container.zIndex = unit.y * 10 + 5;
}
function refreshUnitViews() {
  units.forEach(updateUnitView);
  const u = active;
  if (u && u.view && u.alive) {
    gsap.killTweensOf(u.view.ring.scale);
    gsap.fromTo(u.view.ring.scale, { x: 0.92, y: 0.92 },
      { x: 1.12, y: 1.12, duration: 0.55, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }
}
function placeUnit(unit, x, y) {
  unit.x = x;
  unit.y = y;
  const pos = unitPos(unit);
  unit.view.container.position.set(pos.x, pos.y);
  updateUnitView(unit);
}

// ------------------------------------------------------------------- log
function pushLog(line) {
  logLines.push(line);
  if (logLines.length > 8) logLines = logLines.slice(-8);
  if (ui.log) ui.log.text = logLines.join('\n');
}

// ------------------------------------------------------------------ HUD
function refreshChips() {
  clearContainer(ui.chips);
  const living = order.filter((u) => u.alive);
  const w = Math.min(104, Math.floor(1248 / Math.max(1, living.length)) - 4);
  living.forEach((unit, i) => {
    const chip = new PIXI.Container();
    chip.position.set(i * (w + 4), 0);
    const bg = sprite(tex.chip, 0, 0, w, 46);
    if (unit === active) bg.tint = 0xffe9a8;
    else if (acted.has(unit.id)) bg.tint = 0x6d7682;
    const mini = sprite(tex.unit[unit.side + '_' + unit.weapon], 3, 4, 30, 38);
    const name = makeText(unit.name, 11, unit.side === 'hero' ? '#bfe8e2' : '#f2c4c4', { bold: true, x: 36, y: 5 });
    const hp = makeText('HP ' + unit.hp + '/' + unit.maxHp, 10.5, MUTED, { x: 36, y: 23 });
    chip.addChild(bg, mini, name, hp);
    chip.alpha = acted.has(unit.id) && unit !== active ? 0.55 : 1;
    if (unit === active) {
      gsap.fromTo(chip.scale, { x: 1, y: 1 }, { x: 1.045, y: 1.045, duration: 0.5, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    }
    ui.chips.addChild(chip);
  });
}

function hintForPhase() {
  if (!active) return '';
  if (phase === 'move') {
    return active.name + ' to move. Click a blue tile, or strike a red foe from here.' +
      (active.heal ? ' Green allies can be healed.' : '') + ' Click Wait to hold position.';
  }
  if (phase === 'act') {
    const foes = targetsFrom(active, units, battle.map);
    const wounded = healTargetsFrom(active, units, battle.map);
    if (foes.length) return active.name + ' can strike ' + foes.map((f) => f.name).join(', ') + '. Click a red foe for the forecast, or Wait.';
    if (wounded.length) return active.name + ' can heal ' + wounded.map((f) => f.name).join(', ') + '. Click a green ally, or Wait.';
    return 'No target in reach. Click Wait to end ' + active.name + '\u2019s turn, or Undo move to reposition.';
  }
  if (phase === 'forecast') return 'Review the forecast, then confirm or cancel.';
  if (phase === 'enemy') return 'The enemy is moving\u2026';
  if (phase === 'anim') return 'Steel is flying\u2026';
  if (phase === 'over') return 'The battle is decided.';
  return battle.intro;
}

function refreshHud() {
  ui.battleTitle.text = battle.name;
  ui.objective.text = battle.objective;
  ui.round.text = 'Round ' + round;
  refreshChips();
  const u = inspect || active;
  if (u) {
    ui.portrait.texture = tex.unit[u.side + '_' + u.weapon];
    ui.sideName.text = u.name;
    ui.sideClass.text = u.cls + (u.side === 'hero' ? '  ·  Level ' + u.level + '  ·  XP ' + u.xp : '');
    ui.sideHpText.text = 'HP ' + Math.max(0, u.hp) + ' / ' + u.maxHp + (u.alive ? '' : '  (fallen)');
    ui.blurb.text = u.blurb;
    const frac = Math.max(0, u.hp / u.maxHp);
    ui.hpFg.width = 358 * frac;
    ui.hpFg.tint = frac > 0.5 ? 0x46c46a : frac > 0.25 ? 0xe8b13d : 0xe5484d;
    const range = u.minRange === u.maxRange ? String(u.maxRange) : u.minRange + '-' + u.maxRange;
    const values = [u.atk, u.def, u.spd, u.skl, u.mov, range];
    ui.statBoxes.forEach((box, i) => { box.text = String(values[i]); });
    const terr = terrainAt(battle.map, u.x, u.y);
    ui.terrainLine.text = 'Terrain: ' + terr.name + ' — ' + terr.blurb;
  }
  ui.hint.text = hintForPhase();
  const playerTurn = active && active.side === 'hero' && (phase === 'move' || phase === 'act');
  setButtonEnabled(ui.waitBtn, !!playerTurn);
  setButtonEnabled(ui.undoBtn, !!(playerTurn && phase === 'act' && preMove &&
    (preMove.x !== active.x || preMove.y !== active.y)));
  refreshUnitViews();
}

// --------------------------------------------------------------- overlays
function refreshOverlays() {
  clearContainer(overlayLayer);
  if (!active || !active.alive || phase === 'over' || phase === 'banner') return;
  const add = (texture, x, y) => {
    const c = tileCenter(x, y);
    const s = sprite(texture, c.x - TILE / 2, c.y - TILE / 2, TILE, TILE);
    overlayLayer.addChild(s);
    return s;
  };
  if (phase === 'move' && active.side === 'hero') {
    for (const node of reachable.values()) {
      if (node.x === active.x && node.y === active.y) continue;
      add(tex.overlayMove, node.x, node.y);
    }
  }
  if ((phase === 'move' || phase === 'act') && active.side === 'hero') {
    targetsFrom(active, units, battle.map).forEach((t) => add(tex.overlayAttack, t.x, t.y));
    healTargetsFrom(active, units, battle.map).forEach((t) => add(tex.overlayHeal, t.x, t.y));
  }
  if (phase === 'forecast' && pending) {
    add(pending.type === 'heal' ? tex.overlayHeal : tex.overlayAttack, pending.target.x, pending.target.y);
  }
  const cc = tileCenter(cursor.x, cursor.y);
  const cur = sprite(tex.cursor, cc.x - TILE / 2, cc.y - TILE / 2, TILE, TILE);
  cur.tint = GOLD;
  overlayLayer.addChild(cur);
  gsap.fromTo(overlayLayer, { alpha: 0.82 }, { alpha: 1, duration: 0.55, yoyo: true, repeat: -1, ease: 'sine.inOut' });
}
function refreshAll() {
  refreshHud();
  refreshOverlays();
}

// ------------------------------------------------------------ battle setup
function freshHeroes() {
  return HEROES.map((h) => ({ ...h, side: 'hero', hp: h.maxHp, level: 1, xp: 0, alive: true }));
}
function cloneHeroes(list) {
  return list.map((h) => {
    const { view, ...rest } = h;
    return { ...rest };
  });
}

function startBattle(index, opts = {}) {
  battleToken++;
  battleIndex = index;
  battle = BATTLES[index];
  rng = new Rng(battle.seed);
  round = 1;
  turnIdx = 0;
  acted = new Set();
  pending = null;
  preMove = null;
  logLines = [];
  if (ui.log) ui.log.text = '';
  ui.forecast.visible = false;
  ui.endModal.visible = false;
  if (!opts.keepSnapshot) snapshot = cloneHeroes(heroesState);

  clearContainer(boardLayer);
  clearContainer(unitLayer);
  clearContainer(overlayLayer);
  clearContainer(fxLayer);
  const frame = sprite(tex.panelBoard, BOARD_X - 6, BOARD_Y - 6, COLS * TILE + 12, ROWS * TILE + 12);
  boardLayer.addChild(frame);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const ch = battle.map[y][x];
      const variant = (x * 7 + y * 13) % 2;
      boardLayer.addChild(sprite(tex.terrain[ch][variant], BOARD_X + x * TILE, BOARD_Y + y * TILE, TILE, TILE));
    }
  }

  units = [];
  heroesState.forEach((hero) => {
    const [x, y] = battle.heroes[hero.id];
    hero.x = x;
    hero.y = y;
    hero.alive = hero.hp > 0;
    units.push(hero);
  });
  const counters = {};
  battle.enemies.forEach((e) => {
    counters[e.type] = (counters[e.type] || 0) + 1;
    const def = ENEMY_TYPES[e.type];
    units.push({
      ...def, id: e.type + counters[e.type], type: e.type, side: 'enemy',
      x: e.x, y: e.y, hp: def.maxHp, level: 1, xp: 0, alive: true,
    });
  });
  order = [...units].sort((a, b) =>
    b.spd - a.spd ||
    (a.side === b.side ? a.name.localeCompare(b.name) : a.side === 'hero' ? -1 : 1));
  units.forEach(createUnitView);
  active = order[0];
  inspect = active;
  cursor = { x: active.x, y: active.y };
  phase = 'banner';
  pushLog(battle.name + ' begins.');
  refreshAll();

  if (opts.skipBanner) {
    ui.banner.visible = false;
    return;
  }
  ui.bannerTitle.text = battle.name;
  ui.bannerBody.text = battle.intro + '\n' + battle.objective + '.';
  ui.banner.visible = true;
  ui.banner.alpha = 0;
  gsap.fromTo(ui.banner.scale, { x: 0.92, y: 0.92 }, { x: 1, y: 1, duration: 0.4, ease: 'back.out(1.6)' });
  gsap.to(ui.banner, { alpha: 1, duration: 0.3 });
  sound.play('bell');
  const token = battleToken;
  sleep(1900).then(() => {
    if (token !== battleToken) return;
    gsap.to(ui.banner, {
      alpha: 0, duration: 0.35,
      onComplete: () => { ui.banner.visible = false; nextTurn(); },
    });
  });
}

function syncHeroes() {
  // heroesState objects are the hero units themselves, so HP, XP and
  // levels are already carried. Fallen heroes keep hp <= 0 until the
  // between-battle recovery revives them.
  heroesState.forEach((h) => { if (h.hp < 0) h.hp = 0; });
}
function recoverBetweenBattles() {
  heroesState.forEach((h) => {
    if (h.hp <= 0) h.hp = Math.ceil(h.maxHp / 2);
    else h.hp = Math.min(h.maxHp, h.hp + 6);
    h.alive = true;
  });
}

// ------------------------------------------------------------------- turns
function terrainHeal(unit) {
  const terr = terrainAt(battle.map, unit.x, unit.y);
  if (terr.heal > 0 && unit.hp < unit.maxHp) {
    const amount = Math.min(terr.heal, unit.maxHp - unit.hp);
    unit.hp += amount;
    const pos = unitPos(unit);
    floatText(pos.x, pos.y - 96, '+' + amount, '#7fe8a8', 16);
    burst(pos.x, pos.y - 40, 0x46c46a, 8, 0.7, 44);
    pushLog(unit.name + ' recovers ' + amount + ' HP on the ' + terr.name.toLowerCase() + '.');
    sound.play('heal');
  }
}

function nextTurn() {
  if (phase === 'over') return;
  let guard = 0;
  while (guard++ < 100) {
    if (turnIdx >= order.length) {
      turnIdx = 0;
      round++;
      acted.clear();
      pushLog('— Round ' + round + ' —');
      sound.play('bell');
    }
    const unit = order[turnIdx];
    if (unit && unit.alive) break;
    turnIdx++;
  }
  active = order[turnIdx];
  if (!active) return;
  inspect = active;
  cursor = { x: active.x, y: active.y };
  preMove = null;
  pending = null;
  terrainHeal(active);
  if (active.side === 'hero') {
    phase = 'move';
    reachable = reachableTiles(active, units, battle.map);
    refreshAll();
    const pos = unitPos(active);
    burst(pos.x, pos.y - 44, GOLD, 7, 0.55, 46);
    squash(active.view.body, 0.1);
  } else {
    phase = 'enemy';
    refreshAll();
    enemyTurn(active, battleToken);
  }
}

function endTurn() {
  if (checkBattleEnd()) return;
  acted.add(active.id);
  turnIdx++;
  phase = 'anim';
  refreshAll();
  const token = battleToken;
  sleep(240).then(() => { if (token === battleToken && phase !== 'over') nextTurn(); });
}

function checkBattleEnd() {
  if (phase === 'over') return true;
  if (aliveEnemies().length === 0) { victory(); return true; }
  if (aliveHeroes().length === 0) { defeat(); return true; }
  return false;
}

function showEnd(title, body, stars, buttonLabel, action) {
  phase = 'over';
  ui.forecast.visible = false;
  ui.endTitle.text = title;
  ui.endBody.text = body;
  ui.endStars.forEach((s, i) => {
    s.tint = i < stars ? GOLD : 0x46505e;
    s.visible = stars > 0;
    if (i < stars) {
      gsap.fromTo(s.scale, { x: 0.2, y: 0.2 },
        { x: 1.5, y: 1.5, duration: 0.45, delay: 0.25 + i * 0.22, ease: 'back.out(2.2)' });
    }
  });
  setButtonEnabled(ui.endBtn, true, buttonLabel);
  ui.endAction = action;
  ui.endModal.visible = true;
  ui.endModal.alpha = 0;
  gsap.fromTo(ui.endModal.scale, { x: 0.94, y: 0.94 }, { x: 1, y: 1, duration: 0.4, ease: 'back.out(1.5)' });
  gsap.to(ui.endModal, { alpha: 1, duration: 0.3 });
  refreshAll();
}

function victory() {
  syncHeroes();
  campaignRounds += round;
  const survivors = aliveHeroes().length;
  let stars = 1;
  if (survivors >= 4) stars++;
  if (round <= battle.par) stars++;
  sound.play('victory');
  burst(640, 320, GOLD, 42, 1.2, 190);
  pushLog('Victory in ' + round + ' rounds. ' + survivors + ' heroes standing.');
  const last = battleIndex >= BATTLES.length - 1;
  if (last) {
    showEnd('Campaign Complete',
      'Vex has fallen and the Ashen Banner flies over the keep once more.\n' +
      survivors + ' of 5 heroes standing · ' + campaignRounds + ' rounds across three battles.',
      stars, 'Play again', () => {
        heroesState = freshHeroes();
        campaignRounds = 0;
        startBattle(0);
      });
  } else {
    showEnd('Victory — ' + battle.short,
      'The field is yours in ' + round + ' rounds (par ' + battle.par + ') with ' +
      survivors + ' of 5 heroes standing.\nThe company recovers +6 HP; the fallen return at half strength.',
      stars, 'Next battle', () => {
        recoverBetweenBattles();
        startBattle(battleIndex + 1);
      });
  }
}

function defeat() {
  sound.play('defeat');
  pushLog('The company has fallen at ' + battle.short + '.');
  showEnd('Defeat — ' + battle.short,
    'The banner falls in round ' + round + '. Regroup and try the battle again — ' +
    'your heroes return exactly as they entered it.',
    0, 'Retry battle', () => {
      heroesState = cloneHeroes(snapshot);
      startBattle(battleIndex, { keepSnapshot: true });
    });
}

// --------------------------------------------------------------- movement
let lastPath = null;
async function moveAlong(unit, path, token, stepMs = 140) {
  for (const step of path.slice(1)) {
    if (token !== battleToken) return false;
    const pos = unitPos({ x: step.x, y: step.y });
    squash(unit.view.body, 0.12);
    sound.play('step');
    burst(unit.view.container.x, unit.view.container.y, 0x9fd4c8, 3, 0.4, 30);
    await tween(unit.view.container, { x: pos.x, y: pos.y, duration: stepMs / 1000, ease: 'power1.inOut' });
    unit.x = step.x;
    unit.y = step.y;
    unit.view.container.zIndex = unit.y * 10 + 5;
  }
  return token === battleToken;
}

// --------------------------------------------------------------------- XP
function gainXp(unit, amount) {
  if (!unit || unit.side !== 'hero' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level++;
    unit.maxHp += 3;
    unit.hp += 3;
    unit.atk += 1;
    unit.skl += 1;
    if (unit.level % 2 === 0) unit.def += 1;
    const pos = unitPos(unit);
    floatText(pos.x, pos.y - 108, 'LEVEL UP ' + unit.level, '#e8cf8a', 19, 1.5);
    burst(pos.x, pos.y - 46, GOLD, 26, 1, 110);
    squash(unit.view.body, 0.2);
    sound.play('levelup');
    pushLog(unit.name + ' reaches level ' + unit.level + '!');
  }
}

// ----------------------------------------------------------------- combat
async function projectile(from, to, kind) {
  const a = unitPos(from);
  const b = unitPos(to);
  const start = { x: a.x, y: a.y - 54 };
  const end = { x: b.x, y: b.y - 46 };
  const p = sprite(kind === 'arrow' ? tex.arrow : tex.orb, start.x, start.y);
  p.anchor.set(0.5);
  if (kind === 'magic') p.tint = 0xb678ff;
  if (kind === 'heal') p.tint = 0x7fe8a8;
  fxLayer.addChild(p);
  const state = { t: 0 };
  let trail = 0;
  await tween(state, {
    t: 1, duration: 0.4, ease: 'power1.in',
    onUpdate: () => {
      const t = state.t;
      const lift = Math.sin(t * Math.PI) * 52;
      p.x = start.x + (end.x - start.x) * t;
      p.y = start.y + (end.y - start.y) * t - lift;
      const dx = end.x - start.x;
      const dy = (end.y - start.y) - Math.cos(t * Math.PI) * Math.PI * 52;
      p.rotation = Math.atan2(dy, dx);
      if (++trail % 3 === 0) burst(p.x, p.y, kind === 'magic' ? 0xb678ff : kind === 'heal' ? 0x7fe8a8 : 0xe8cf8a, 2, 0.4, 18);
    },
  });
  killTree(p);
  p.destroy();
}

async function strikeAnimation(attacker, defender) {
  const ranged = attacker.maxRange > 1;
  if (ranged) {
    sound.play(attacker.weapon === 'bow' ? 'arrow' : 'magic');
    squash(attacker.view.body, 0.12);
    await projectile(attacker, defender, attacker.weapon === 'bow' ? 'arrow' : 'magic');
  } else {
    sound.play('sword');
    const home = unitPos(attacker);
    const target = unitPos(defender);
    const dx = Math.sign(target.x - home.x) * 22;
    const dy = Math.sign(target.y - home.y) * 12 - 4;
    squash(attacker.view.body, 0.16);
    await tween(attacker.view.container, { x: home.x + dx, y: home.y + dy, duration: 0.13, ease: 'power3.out' });
    burst(target.x, target.y - 46, 0xffffff, 6, 0.4, 60);
    await tween(attacker.view.container, { x: home.x, y: home.y, duration: 0.2, ease: 'power2.out' });
  }
}

async function doStrike(attacker, defender) {
  const f = strikeForecast(attacker, defender, battle.map);
  await strikeAnimation(attacker, defender);
  const pos = unitPos(defender);
  if (!rng.chance(f.hit)) {
    floatText(pos.x, pos.y - 96, 'MISS', '#b9c6d4', 17);
    sound.play('miss');
    squash(defender.view.body, 0.18);
    pushLog(attacker.name + ' misses ' + defender.name + ' (' + f.hit + '% to hit).');
    await sleep(260);
    return { hit: false, killed: false };
  }
  const crit = rng.chance(f.crit);
  const damage = crit ? f.damage * 3 : f.damage;
  defender.hp -= damage;
  burst(pos.x, pos.y - 46, crit ? GOLD : 0xe5484d, crit ? 30 : 16, 0.8, crit ? 130 : 90);
  floatText(pos.x, pos.y - 98, (crit ? 'CRIT ' : '') + '-' + damage, crit ? '#e8cf8a' : '#ff9a9a', crit ? 23 : 19, 1.2);
  squash(defender.view.body, 0.22);
  sound.play(crit ? 'crit' : 'hurt');
  if (crit) microShake();
  pushLog(attacker.name + (crit ? ' crits ' : ' hits ') + defender.name + ' for ' + damage + '.');
  updateUnitView(defender);
  refreshHud();
  await sleep(340);
  let killed = false;
  if (defender.hp <= 0 && defender.alive) {
    killed = true;
    defender.hp = 0;
    defender.alive = false;
    sound.play('fall');
    floatText(pos.x, pos.y - 70, defender.name + ' falls', '#f2c4c4', 17, 1.4);
    burst(pos.x, pos.y - 40, 0x9aa3ad, 22, 1, 100);
    pushLog(defender.name + ' has fallen.');
    await tween(defender.view.container, { alpha: 0, y: pos.y + 14, duration: 0.55, ease: 'power2.in' });
    defender.view.container.visible = false;
    defender.view.container.alpha = 1;
    defender.view.container.y = pos.y;
  }
  refreshHud();
  return { hit: true, killed, damage };
}

async function resolveCombat(attacker, defender) {
  const f = combatForecast(attacker, defender, battle.map);
  await doStrike(attacker, defender);
  if (defender.alive && f.counter && attacker.alive) {
    pushLog(defender.name + ' counterattacks.');
    await doStrike(defender, attacker);
  }
  if (attacker.alive && defender.alive && f.atk.strikes > 1) {
    pushLog(attacker.name + ' strikes again (speed lead).');
    await doStrike(attacker, defender);
  }
  if (attacker.side === 'hero' && attacker.alive) {
    gainXp(attacker, 12 + (defender.alive ? 0 : 18));
  }
  if (defender.side === 'hero' && defender.alive) gainXp(defender, 8);
  refreshAll();
}

async function resolveHeal(healer, target) {
  sound.play('heal');
  squash(healer.view.body, 0.14);
  await projectile(healer, target, 'heal');
  const amount = Math.min(healer.heal, target.maxHp - target.hp);
  target.hp += amount;
  const pos = unitPos(target);
  burst(pos.x, pos.y - 46, 0x7fe8a8, 24, 0.95, 90);
  floatText(pos.x, pos.y - 98, '+' + amount, '#7fe8a8', 20, 1.25);
  squash(target.view.body, 0.16);
  pushLog(healer.name + ' heals ' + target.name + ' for ' + amount + ' HP.');
  gainXp(healer, 15);
  refreshAll();
  await sleep(320);
}

// --------------------------------------------------------------- forecast
function openForecast(target, type) {
  pending = { target, type };
  returnPhase = phase;
  phase = 'forecast';
  inspect = target;
  if (type === 'heal') {
    const amount = Math.min(active.heal, target.maxHp - target.hp);
    ui.fcTitle.text = 'Healing forecast';
    ui.fcBody.text =
      active.name + ' (' + active.cls + ')  HP ' + active.hp + '\n' +
      'heals  ' + target.name + ' (' + target.cls + ')  HP ' + target.hp + '/' + target.maxHp + '\n\n' +
      'Restores ' + amount + ' HP\n' +
      target.name + ': ' + target.hp + ' -> ' + (target.hp + amount) + ' HP\n\n' +
      'Staff range 1-2 · no counterattack\n' +
      'Mira earns 15 XP for the mend.';
    setButtonEnabled(ui.fcConfirm, true, 'Heal');
  } else {
    const f = combatForecast(active, target, battle.map);
    const counterLine = f.counter
      ? 'Counter: ' + f.counter.damage + ' dmg x' + f.counter.strikes +
        '   Hit ' + f.counter.hit + '%   Crit ' + f.counter.crit + '%' +
        (f.counter.lethal ? '   LETHAL' : '')
      : 'No counterattack — ' + target.name + ' cannot reach ' + active.name + '.';
    ui.fcTitle.text = 'Combat forecast';
    ui.fcBody.text =
      active.name + ' (' + active.cls + ')  HP ' + active.hp + '/' + active.maxHp + '\n' +
      'vs  ' + target.name + ' (' + target.cls + ')  HP ' + target.hp + '/' + target.maxHp + '\n\n' +
      'Damage ' + f.atk.damage + ' x' + f.atk.strikes +
      '   Hit ' + f.atk.hit + '%   Crit ' + f.atk.crit + '%' +
      (f.atk.lethal ? '\nLETHAL — this can finish ' + target.name + '.' : '') + '\n' +
      counterLine + '\n' +
      (active.weapon === 'magic' ? 'Ember magic ignores armour.' :
        'Terrain: ' + terrainAt(battle.map, target.x, target.y).name + ' shields ' + target.name + '.') + '\n' +
      'Expected damage ' + f.atk.expected.toFixed(1) + ' (crits included)\n' +
      (f.atk.strikes > 1 ? active.name + ' strikes twice — speed lead of 4 or more.'
        : 'Speed ' + active.spd + ' vs ' + target.spd + ' — one strike each.');
    setButtonEnabled(ui.fcConfirm, true, 'Attack');
  }
  ui.forecast.visible = true;
  ui.forecast.alpha = 0;
  gsap.fromTo(ui.forecast.scale, { x: 0.94, y: 0.94 }, { x: 1, y: 1, duration: 0.24, ease: 'back.out(1.8)' });
  gsap.to(ui.forecast, { alpha: 1, duration: 0.18 });
  sound.play('confirm');
  refreshAll();
}
function cancelForecast() {
  if (phase !== 'forecast') return;
  ui.forecast.visible = false;
  pending = null;
  phase = returnPhase;
  inspect = active;
  sound.play('cancel');
  refreshAll();
}
async function confirmForecast() {
  if (phase !== 'forecast' || !pending) return;
  const { target, type } = pending;
  pending = null;
  ui.forecast.visible = false;
  phase = 'anim';
  refreshAll();
  if (type === 'heal') await resolveHeal(active, target);
  else await resolveCombat(active, target);
  endTurn();
}

// ------------------------------------------------------------ player flow
async function playerMoveTo(node) {
  const token = battleToken;
  preMove = { x: active.x, y: active.y };
  lastPath = node.path;
  phase = 'anim';
  refreshAll();
  sound.play('move');
  const ok = await moveAlong(active, node.path, token, 135);
  if (!ok || phase === 'over') return;
  phase = 'act';
  cursor = { x: active.x, y: active.y };
  const pos = unitPos(active);
  burst(pos.x, pos.y - 40, GOLD, 8, 0.55, 52);
  refreshAll();
}
async function undoMove() {
  if (!active || active.side !== 'hero' || phase !== 'act' || !preMove) return;
  if (preMove.x === active.x && preMove.y === active.y) return;
  const token = battleToken;
  phase = 'anim';
  refreshAll();
  sound.play('cancel');
  const back = [...(lastPath || [{ x: active.x, y: active.y }, preMove])].reverse();
  const ok = await moveAlong(active, back, token, 110);
  if (!ok) return;
  preMove = null;
  lastPath = null;
  phase = 'move';
  reachable = reachableTiles(active, units, battle.map);
  cursor = { x: active.x, y: active.y };
  refreshAll();
}
function playerWait() {
  if (!active || active.side !== 'hero' || (phase !== 'move' && phase !== 'act')) return;
  const pos = unitPos(active);
  floatText(pos.x, pos.y - 96, 'Wait', '#b9c6d4', 15);
  pushLog(active.name + ' waits.');
  sound.play('confirm');
  endTurn();
}

function onTileTap(x, y) {
  cursor = { x, y };
  const c = tileCenter(x, y);
  if (phase !== 'move' && phase !== 'act') {
    tapFeedback(c.x, c.y, phase === 'forecast' ? 'Forecast' : 'Hold', 0x9aa3ad);
    sound.play('invalid');
    microShake();
    return;
  }
  const occupant = unitAt(units, x, y);
  const foes = targetsFrom(active, units, battle.map);
  const wounded = healTargetsFrom(active, units, battle.map);
  if (occupant && occupant.side === 'enemy' && foes.includes(occupant)) {
    tapFeedback(c.x, c.y, 'Strike', 0xe5484d);
    squash(occupant.view.body, 0.14);
    openForecast(occupant, 'attack');
    return;
  }
  if (occupant && occupant.side === 'hero' && wounded.includes(occupant)) {
    tapFeedback(c.x, c.y, 'Heal', 0x46c46a);
    squash(occupant.view.body, 0.14);
    openForecast(occupant, 'heal');
    return;
  }
  if (phase === 'move') {
    const node = reachable.get(key(x, y));
    if (node && (x !== active.x || y !== active.y)) {
      tapFeedback(c.x, c.y, 'Move', 0x3d9be9);
      playerMoveTo(node);
      return;
    }
    if (x === active.x && y === active.y) {
      tapFeedback(c.x, c.y, 'Act');
      preMove = { x, y };
      lastPath = [{ x, y }];
      phase = 'act';
      sound.play('select');
      refreshAll();
      return;
    }
  }
  if (occupant) {
    inspect = occupant;
    tapFeedback(c.x, c.y, occupant.name);
    squash(occupant.view.body, 0.12);
    sound.play('select');
    refreshAll();
    return;
  }
  tapFeedback(c.x, c.y, 'Blocked', 0x9aa3ad);
  sound.play('invalid');
  microShake();
  refreshOverlays();
}

// ---------------------------------------------------------------- enemy AI
async function enemyTurn(unit, token) {
  await sleep(640);
  if (token !== battleToken || phase === 'over' || !unit.alive) return;
  const action = chooseEnemyAction(unit, units, battle.map, rng);
  if (action.hold) {
    pushLog(unit.name + ' holds the throne, watching.');
    const pos = unitPos(unit);
    floatText(pos.x, pos.y - 96, 'Waiting', '#f2c4c4', 15);
    sound.play('select');
    await sleep(520);
  } else {
    if (action.node && (action.node.x !== unit.x || action.node.y !== unit.y)) {
      await moveAlong(unit, action.node.path, token, 150);
      if (token !== battleToken || phase === 'over') return;
      await sleep(240);
    }
    if (action.type === 'attack') {
      const target = units.find((u) => u.id === action.targetId && u.alive);
      if (target) {
        inspect = unit;
        refreshAll();
        await resolveCombat(unit, target);
        await sleep(300);
      }
    } else {
      const pos = unitPos(unit);
      floatText(pos.x, pos.y - 96, 'Wait', '#b9c6d4', 15);
      pushLog(unit.name + ' waits.');
      await sleep(360);
    }
  }
  if (token === battleToken && phase !== 'over') endTurn();
}

// ------------------------------------------------------------------- input
app.stage.on('pointerdown', (event) => {
  sound.ensure();
  const { x, y } = event.global;
  if (ui.endModal.visible || ui.banner.visible) {
    tapFeedback(x, y, 'Ashen Banner');
    sound.play('select');
    return;
  }
  if (ui.forecast.visible) {
    tapFeedback(x, y, 'Forecast', 0x9aa3ad);
    sound.play('invalid');
    microShake();
    return;
  }
  const tx = Math.floor((x - BOARD_X) / TILE);
  const ty = Math.floor((y - BOARD_Y) / TILE);
  if (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS) {
    onTileTap(tx, ty);
  } else {
    tapFeedback(x, y, inspect ? inspect.name : 'Ashen Banner');
    sound.play('select');
    if (inspect) squash(inspect.view.body, 0.1);
  }
});

window.addEventListener('keydown', (event) => {
  const k = event.key;
  if (k === 'Tab') {
    event.preventDefault();
    const living = order.filter((u) => u.alive);
    if (!living.length) return;
    const idx = living.indexOf(inspect);
    inspect = living[(idx + 1) % living.length];
    cursor = { x: inspect.x, y: inspect.y };
    const pos = unitPos(inspect);
    tapFeedback(pos.x, pos.y - 40, inspect.name);
    squash(inspect.view.body, 0.12);
    sound.play('select');
    refreshAll();
    return;
  }
  const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (dirs[k]) {
    event.preventDefault();
    cursor = {
      x: Math.max(0, Math.min(COLS - 1, cursor.x + dirs[k][0])),
      y: Math.max(0, Math.min(ROWS - 1, cursor.y + dirs[k][1])),
    };
    const c = tileCenter(cursor.x, cursor.y);
    burst(c.x, c.y, GOLD, 4, 0.4, 34);
    sound.play('select');
    refreshOverlays();
    return;
  }
  if (k === 'Enter') { sound.ensure(); onTileTap(cursor.x, cursor.y); }
  else if (k === 'w' || k === 'W') playerWait();
  else if (k === 'Escape') {
    if (phase === 'forecast') cancelForecast();
    else undoMove();
  } else if (k === 'm' || k === 'M') {
    const muted = sound.toggleMute();
    setButtonEnabled(ui.soundBtn, true, muted ? 'Sound: Off' : 'Sound: On');
  } else if (k === 'r' || k === 'R') {
    if (phase !== 'banner') {
      heroesState = cloneHeroes(snapshot);
      startBattle(battleIndex, { keepSnapshot: true });
    }
  }
});

// ------------------------------------------------------- screenshot staging
// ?shot=1..4 poses deterministic scenes for the entry screenshots. It
// only repositions units and opens the same forecast a player would;
// normal play (no parameter) is untouched.
function byId(id) { return units.find((u) => u.id === id); }
function pose(id, x, y, hp = null) {
  const u = byId(id);
  if (!u) return null;
  placeUnit(u, x, y);
  if (hp !== null) u.hp = hp;
  updateUnitView(u);
  return u;
}
function setActiveUnit(unit, phaseName) {
  turnIdx = order.indexOf(unit);
  active = unit;
  inspect = unit;
  cursor = { x: unit.x, y: unit.y };
  phase = phaseName;
  if (phaseName === 'move') reachable = reachableTiles(unit, units, battle.map);
}
function stageShot(n) {
  if (n === 1) {
    startBattle(0, { skipBanner: true });
    pushLog('Wren scouts the ford. The raiders hold the far bank.');
    nextTurn();
    return;
  }
  if (n === 2) {
    startBattle(0, { skipBanner: true });
    round = 3;
    pose('rowan', 5, 3, 26);
    pose('sella', 4, 4, 20);
    pose('wren', 3, 2, 21);
    pose('odo', 3, 5, 19);
    pose('mira', 3, 3, 22);
    pose('brute1', 6, 3, 24);
    pose('raider1', 7, 2, 18);
    pose('raider2', 7, 5, 24);
    pose('crossbow1', 9, 1, 22);
    pose('raider3', 8, 6, 24);
    acted = new Set(['wren', 'raider1', 'sella']);
    pushLog('Rowan holds the bridge against the brute.');
    pushLog('Wren hits Raider for 6.');
    setActiveUnit(byId('rowan'), 'act');
    preMove = { x: 4, y: 3 };
    lastPath = [{ x: 4, y: 3 }, { x: 5, y: 3 }];
    refreshAll();
    openForecast(byId('brute1'), 'attack');
    return;
  }
  if (n === 3) {
    startBattle(1, { skipBanner: true });
    round = 4;
    pose('rowan', 4, 5, 24);
    pose('sella', 5, 5, 19);
    pose('wren', 3, 6, 21);
    pose('odo', 6, 4, 17);
    pose('mira', 4, 6, 22);
    pose('raider1', 7, 3, 13);
    pose('raider2', 8, 5, 24);
    pose('brute1', 8, 2, 31);
    pose('hexer1', 9, 4, 20);
    pose('crossbow1', 10, 1, 22);
    pose('raider3', 6, 1, 18);
    acted = new Set(['wren', 'sella']);
    pushLog('An ambush among the pines.');
    pushLog('Odo looses ember magic at the raider.');
    setActiveUnit(byId('odo'), 'act');
    preMove = { x: 4, y: 4 };
    refreshAll();
    const odo = byId('odo');
    const target = byId('raider1');
    const a = unitPos(odo);
    const b = unitPos(target);
    const orb = sprite(tex.orb, (a.x + b.x) / 2, (a.y + b.y) / 2 - 92);
    orb.anchor.set(0.5);
    orb.tint = 0xb678ff;
    orb.scale.set(1.5);
    fxLayer.addChild(orb);
    gsap.to(orb.scale, { x: 1.8, y: 1.8, duration: 0.5, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    for (let i = 0; i < 5; i++) {
      const t = 0.15 + i * 0.17;
      burst(a.x + (b.x - a.x) * t, a.y - 54 + (b.y - a.y) * t - Math.sin(t * Math.PI) * 52,
        0xb678ff, 7, 2.6, 34);
    }
    burst(b.x, b.y - 46, 0xb678ff, 24, 2.6, 92);
    floatText(b.x, b.y - 98, '-9', '#d9b8ff', 21, 4.5);
    squash(odo.view.body, 0.14);
    return;
  }
  if (n === 4) {
    startBattle(2, { skipBanner: true });
    round = 6;
    pose('rowan', 5, 2, 22);
    pose('sella', 4, 3, 18);
    pose('wren', 3, 4, 15);
    pose('odo', 7, 4, 14);
    pose('mira', 6, 3, 20);
    pose('vex1', 5, 1, 34);
    pose('brute1', 4, 2, 27);
    pose('brute2', 6, 2, 38);
    pose('hexer1', 3, 1, 12);
    pose('hexer2', 7, 1, 20);
    pose('crossbow1', 2, 0, 22);
    pose('crossbow2', 8, 0, 16);
    heroesState.forEach((h) => { h.level = 3; h.xp = 40; });
    acted = new Set(['wren', 'hexer1', 'sella']);
    pushLog('Rowan climbs the fort to face Vex.');
    pushLog('Mira heals Sella for 8 HP.');
    setActiveUnit(byId('rowan'), 'act');
    preMove = { x: 5, y: 3 };
    lastPath = [{ x: 5, y: 3 }, { x: 5, y: 2 }];
    refreshAll();
    openForecast(byId('vex1'), 'attack');
  }
}

// --------------------------------------------------------------------- init
heroesState = freshHeroes();
buildHud();
if (shotMode >= 1 && shotMode <= 4) stageShot(shotMode);
else startBattle(0);

window.__game = {
  app,
  clickTile: (x, y) => onTileTap(x, y),
  getState: () => ({
    battle: battleIndex,
    battleName: battle.name,
    round,
    phase,
    activeId: active ? active.id : null,
    inspectId: inspect ? inspect.id : null,
    cursor: { ...cursor },
    reachable: [...reachable.keys()],
    targets: active ? targetsFrom(active, units, battle.map).map((u) => u.id) : [],
    healTargets: active ? healTargetsFrom(active, units, battle.map).map((u) => u.id) : [],
    forecast: pending ? { targetId: pending.target.id, type: pending.type } : null,
    log: [...logLines],
    units: units.map((u) => ({
      id: u.id, name: u.name, side: u.side, x: u.x, y: u.y,
      hp: u.hp, maxHp: u.maxHp, alive: u.alive, level: u.level || 1,
    })),
  }),
};
