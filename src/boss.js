import {
  CELL, COLS, AIR, GRANITE, DEEPROCK, OBSIDIAN, MAGMA_ROCK, BEDROCK, PLATFORM,
  DIAMOND, EMERALD, RUBY, HARDNESS,
} from './config.js';
import { createEnemy } from './enemies.js';

const HARD_STOP_BLOCKS = new Set([GRANITE, DEEPROCK, OBSIDIAN, MAGMA_ROCK, BEDROCK]);

/**
 * Excava una cámara amplia para que el jefe no quede atrapado dentro de la roca al aparecer.
 */
export function carveBossArena(world, col, row) {
  for (let dy = -4; dy <= 3; dy++) {
    for (let dx = -7; dx <= 7; dx++) {
      const wx = col + dx;
      const wy = row + dy;
      if (!world.inBounds(wx, wy)) continue;
      if (world.get(wx, wy) === BEDROCK) continue;
      world.set(wx, wy, dy === 3 && Math.abs(dx) <= 4 ? PLATFORM : AIR);
    }
  }
}

/**
 * Crea al jefe "Guardián del Núcleo" cerca de la profundidad meta.
 */
export function createBoss(col, row, sizeKey = 'medium') {
  const hpBySize = { small: 340, medium: 450, large: 560, infinite: 520 };
  const maxHp = hpBySize[sizeKey] || 450;
  const w = 2.8 * CELL;
  const h = 2.4 * CELL;
  return {
    name: 'Guardián del Núcleo',
    x: (col + 0.5) * CELL - w / 2,
    y: (row + 0.5) * CELL - h / 2,
    w,
    h,
    vx: 0,
    vy: 0,
    hp: maxHp,
    maxHp,
    phase: 1,
    awake: false,
    defeated: false,
    state: 'idle',
    stateTimer: 1.8,
    aimX: 0,
    aimY: 0,
    hitFlash: 0,
    summonedPhase2: false,
    dmg: 26,
    rewardMoney: 550,
    rewardDynamite: 3,
    rewardOres: { [DIAMOND]: 3, [EMERALD]: 2, [RUBY]: 3 },
  };
}

/**
 * Actualiza la IA del jefe, sus ataques telegrafiados y la destrucción de terreno en embestida.
 */
export function updateBoss(boss, world, player, dt, { enemies = [], projectiles = [], digAreaFn = null } = {}) {
  if (!boss || boss.defeated) return { hitPlayer: false, events: [] };

  const events = [];
  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);

  const px = player.x + player.w / 2;
  const py = player.y + player.h / 2;
  const bx = boss.x + boss.w / 2;
  const by = boss.y + boss.h / 2;
  const dist = Math.hypot(px - bx, py - by);

  if (!boss.awake) {
    if (dist <= 20 * CELL) {
      boss.awake = true;
      boss.state = 'idle';
      boss.stateTimer = 1.4;
      events.push({ type: 'wake' });
    } else {
      return { hitPlayer: false, events };
    }
  }

  // Transición a Fase 2 al 50% de vida
  if (boss.phase === 1 && boss.hp <= boss.maxHp * 0.5) {
    boss.phase = 2;
    if (!boss.summonedPhase2) {
      boss.summonedPhase2 = true;
      const bCol = Math.floor(bx / CELL);
      const bRow = Math.floor(by / CELL);
      enemies.push(createEnemy('bat', bCol - 2, bRow - 1));
      enemies.push(createEnemy('bat', bCol + 2, bRow - 1));
      events.push({ type: 'phase2' });
    }
  }

  const speedMult = boss.phase === 2 ? 1.32 : 1;
  boss.stateTimer -= dt;

  if (boss.state === 'idle') {
    if (dist > 1) {
      const hoverSpd = 3.2 * CELL * speedMult;
      boss.vx = ((px - bx) / dist) * hoverSpd;
      boss.vy = ((py - by) / dist) * hoverSpd;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
    }
    if (boss.stateTimer <= 0) {
      const roll = Math.random();
      if (roll < 0.48) {
        boss.state = 'telegraph_dash';
        boss.stateTimer = boss.phase === 2 ? 0.72 : 0.95;
        const d = Math.max(1, dist);
        boss.aimX = (px - bx) / d;
        boss.aimY = (py - by) / d;
      } else if (roll < 0.78) {
        boss.state = 'telegraph_barrage';
        boss.stateTimer = 0.65;
      } else {
        boss.state = 'telegraph_quake';
        boss.stateTimer = 0.75;
      }
    }
  } else if (boss.state === 'telegraph_dash') {
    if (boss.stateTimer <= 0) {
      boss.state = 'dash';
      boss.stateTimer = 0.85;
      const dashSpd = 17.5 * CELL * speedMult;
      boss.vx = boss.aimX * dashSpd;
      boss.vy = boss.aimY * dashSpd;
      events.push({ type: 'dash_start' });
    }
  } else if (boss.state === 'dash') {
    boss.x += boss.vx * dt;
    boss.y += boss.vy * dt;

    // Romper bloques blandos o estamparse contra roca dura
    const x0 = Math.floor(boss.x / CELL);
    const x1 = Math.floor((boss.x + boss.w) / CELL);
    const y0 = Math.floor(boss.y / CELL);
    const y1 = Math.floor((boss.y + boss.h) / CELL);
    let hitHardRock = false;
    const softCells = [];

    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        if (!world.inBounds(cx, cy)) {
          hitHardRock = true;
          continue;
        }
        const t = world.get(cx, cy);
        if (t === AIR) continue;
        if (HARD_STOP_BLOCKS.has(t) || (HARDNESS[t] ?? 0) >= 3) {
          hitHardRock = true;
        } else {
          softCells.push([cx, cy]);
        }
      }
    }

    if (softCells.length > 0 && digAreaFn) {
      digAreaFn(softCells, 2);
    }

    if (hitHardRock) {
      boss.x -= boss.vx * dt * 1.2;
      boss.y -= boss.vy * dt * 1.2;
      boss.state = 'stunned';
      boss.stateTimer = 2.1;
      boss.vx = 0;
      boss.vy = 0;
      events.push({ type: 'stunned' });
    } else if (boss.stateTimer <= 0) {
      boss.state = 'idle';
      boss.stateTimer = boss.phase === 2 ? 1.1 : 1.5;
    }
  } else if (boss.state === 'stunned') {
    if (boss.stateTimer <= 0) {
      boss.state = 'idle';
      boss.stateTimer = 1.2;
    }
  } else if (boss.state === 'telegraph_barrage') {
    if (boss.stateTimer <= 0) {
      const count = boss.phase === 2 ? 5 : 3;
      const baseAng = Math.atan2(py - by, px - bx);
      const spd = 10.5 * CELL * speedMult;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * 0.24;
        const ang = baseAng + offset;
        projectiles.push({
          x: bx,
          y: by,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 5.5,
          dmg: 18,
          color: 0xff3b3b,
          life: 3.2,
        });
      }
      events.push({ type: 'barrage' });
      boss.state = 'idle';
      boss.stateTimer = boss.phase === 2 ? 1.2 : 1.7;
    }
  } else if (boss.state === 'telegraph_quake') {
    if (boss.stateTimer <= 0) {
      // Lluvia de piedras sobre la zona del jugador
      const rockCount = boss.phase === 2 ? 6 : 4;
      for (let i = 0; i < rockCount; i++) {
        const rx = px + (i - (rockCount - 1) / 2) * 2.5 * CELL;
        const ry = py - 8 * CELL;
        projectiles.push({
          x: rx,
          y: ry,
          vx: (Math.random() - 0.5) * 2 * CELL,
          vy: 8 * CELL,
          vyGravity: 24 * CELL,
          r: 6,
          dmg: 20,
          color: 0x9a9486,
          life: 2.5,
        });
      }
      events.push({ type: 'quake' });
      boss.state = 'idle';
      boss.stateTimer = boss.phase === 2 ? 1.2 : 1.7;
    }
  }

  // Mantener dentro de límites horizontales en mundos finitos
  if (!world.infinite) {
    boss.x = Math.max(2 * CELL, Math.min((COLS - 2) * CELL - boss.w, boss.x));
  }

  const hitPlayer =
    boss.x < player.x + player.w &&
    boss.x + boss.w > player.x &&
    boss.y < player.y + player.h &&
    boss.y + boss.h > player.y;

  return { hitPlayer, events };
}

/**
 * Daña al jefe (bonifica daño x1.5 si está aturdido tras chocar con roca dura).
 */
export function damageBoss(boss, amount, isExplosion = false) {
  if (!boss || boss.defeated || !boss.awake) return false;
  const mult = boss.state === 'stunned' ? 1.5 : 1;
  boss.hp = Math.max(0, boss.hp - Math.round(amount * mult));
  boss.hitFlash = 0.18;
  if (isExplosion && boss.state === 'idle') {
    boss.state = 'stunned';
    boss.stateTimer = 1.1;
  }
  if (boss.hp <= 0) {
    boss.defeated = true;
    return true;
  }
  return false;
}
