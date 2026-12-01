import { CELL, COLS, ROWS, CHUNK, AIR, BEDROCK, IRON, COPPER, GOLD, CRYSTAL, RUBY } from './config.js';
import { mulberry32 } from './random.js';
import { isSolid } from './world.js';

export const ENEMY_TYPES = {
  bat: {
    name: 'Murciélago de cueva',
    hp: 25,
    speed: 4.6 * CELL,
    dmg: 12,
    reward: 25,
    fuelDrop: 8,
    lightAggro: true,
    flying: true,
    color: 0x9b5de5,
    w: 0.9 * CELL,
    h: 0.7 * CELL,
  },
  crawler: {
    name: 'Escarabajo blindado',
    hp: 48,
    speed: 3.1 * CELL,
    dmg: 18,
    reward: 45,
    oreDrop: IRON,
    armored: true,
    lightAggro: false,
    flying: false,
    color: 0xf15bb5,
    w: 0.95 * CELL,
    h: 0.75 * CELL,
  },
  wisp: {
    name: 'Espectro de magma',
    hp: 55,
    speed: 4.8 * CELL,
    dmg: 22,
    reward: 70,
    oreDrop: CRYSTAL,
    ranged: true,
    lightAggro: true,
    flying: true,
    color: 0xff6b35,
    w: 0.9 * CELL,
    h: 0.9 * CELL,
  },
  zombie: {
    name: 'Minero zombi',
    hp: 52,
    speed: 3.4 * CELL,
    dmg: 16,
    reward: 50,
    fuelDrop: 10,
    oreDrop: GOLD,
    lightAggro: true,
    flying: false,
    color: 0x52b788,
    w: 0.85 * CELL,
    h: 1.5 * CELL,
  },
  bomber: {
    name: 'Zombi dinamitero',
    hp: 42,
    speed: 3.0 * CELL,
    dmg: 20,
    reward: 65,
    oreDrop: COPPER,
    ranged: true,
    lightAggro: true,
    flying: false,
    color: 0xe76f51,
    w: 0.85 * CELL,
    h: 1.5 * CELL,
  },
  slime: {
    name: 'Babosa cristalina',
    hp: 44,
    speed: 2.9 * CELL,
    dmg: 15,
    reward: 48,
    fuelDrop: 12,
    oreDrop: CRYSTAL,
    lightAggro: false,
    flying: false,
    color: 0x4cc9f0,
    w: 1.0 * CELL,
    h: 0.85 * CELL,
  },
};

let nextEnemyId = 1;

export function createEnemy(kind, col, row) {
  const spec = ENEMY_TYPES[kind] || ENEMY_TYPES.bat;
  return {
    id: nextEnemyId++,
    kind,
    name: spec.name,
    x: (col + 0.5) * CELL - spec.w / 2,
    y: (row + 0.5) * CELL - spec.h / 2,
    w: spec.w,
    h: spec.h,
    vx: 0,
    vy: 0,
    hp: spec.hp,
    maxHp: spec.hp,
    dmg: spec.dmg,
    reward: spec.reward,
    fuelDrop: spec.fuelDrop || 0,
    oreDrop: spec.oreDrop || null,
    flying: spec.flying,
    lightAggro: spec.lightAggro,
    armored: Boolean(spec.armored),
    ranged: Boolean(spec.ranged),
    color: spec.color,
    dir: 1,
    patrolTimer: 1.5,
    alertTimer: 0,
    hitFlash: 0,
    stunTimer: 0,
    chargePrep: 0,
    chargeTimer: 0,
    chargeVx: 0,
    chargeVy: 0,
    shootCooldown: 1.8,
  };
}

/**
 * Crea un nido subterráneo que genera criaturas hasta ser destruido.
 */
export function createNest(col, row, kind = 'bat') {
  return {
    id: nextEnemyId++,
    col,
    row,
    x: (col + 0.5) * CELL,
    y: (row + 0.5) * CELL,
    kind,
    hp: 85,
    maxHp: 85,
    spawnTimer: 4,
    hitFlash: 0,
    reward: 110,
    oreDrop: kind === 'wisp' ? RUBY : IRON,
  };
}

function carveCavePocket(world, col, row, rx = 3, ry = 2) {
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      if ((dx * dx) / (rx * rx + 0.5) + (dy * dy) / (ry * ry + 0.5) > 1.15) continue;
      const wx = col + dx;
      const wy = row + dy;
      if (!world.inBounds(wx, wy)) continue;
      if (world.get(wx, wy) === BEDROCK) continue;
      world.set(wx, wy, AIR);
    }
  }
}

export function spawnEnemiesForWorld(world, seed, startRow) {
  const rand = mulberry32(seed + 888);
  const target = Math.max(14, Math.min(40, Math.floor((COLS * ROWS) / 2000)));
  const enemies = [];
  const minRow = startRow + 10;
  const maxRow = ROWS - 6;
  if (maxRow <= minRow) return enemies;

  let attempts = 0;
  while (enemies.length < target && attempts < target * 15) {
    attempts++;
    const col = 8 + Math.floor(rand() * Math.max(1, COLS - 16));
    const row = minRow + Math.floor(rand() * (maxRow - minRow));
    if (world.get(col, row) === BEDROCK) continue;
    if (enemies.some((e) => Math.hypot(e.x - col * CELL, e.y - row * CELL) < 10 * CELL)) continue;

    carveCavePocket(world, col, row, 3, 2);

    const depthRatio = (row - startRow) / Math.max(1, ROWS - startRow);
    const r = rand();
    let kind = 'bat';
    if (depthRatio > 0.65 && r < 0.45) {
      kind = rand() < 0.55 ? 'wisp' : 'bomber';
    } else if (r < 0.34) {
      kind = 'zombie';
    } else if (r < 0.56) {
      kind = 'crawler';
    } else if (r < 0.75 && depthRatio > 0.3) {
      kind = 'slime';
    } else if (depthRatio > 0.4 && r < 0.88) {
      kind = 'bomber';
    }
    enemies.push(createEnemy(kind, col, row));
  }
  return enemies;
}

export function spawnNestsForWorld(world, seed, startRow) {
  const rand = mulberry32(seed + 1337);
  const target = Math.max(4, Math.min(10, Math.floor((COLS * ROWS) / 10000)));
  const nests = [];
  const minRow = startRow + 16;
  const maxRow = ROWS - 8;
  if (maxRow <= minRow) return nests;

  let attempts = 0;
  while (nests.length < target && attempts < target * 15) {
    attempts++;
    const col = 10 + Math.floor(rand() * Math.max(1, COLS - 20));
    const row = minRow + Math.floor(rand() * (maxRow - minRow));
    if (world.get(col, row) === BEDROCK) continue;
    if (nests.some((n) => Math.hypot(n.col - col, n.row - row) < 20)) continue;

    carveCavePocket(world, col, row, 3, 2);

    const depthRatio = (row - startRow) / Math.max(1, ROWS - startRow);
    const r = rand();
    const kind = depthRatio > 0.65 ? (r < 0.5 ? 'wisp' : 'bomber') : (r < 0.4 ? 'bat' : (r < 0.75 ? 'zombie' : 'crawler'));
    nests.push(createNest(col, row, kind));
  }
  return nests;
}

export function spawnEnemyInChunk(cx, cy, seed, world, startRow) {
  const y0 = cy * CHUNK;
  if (y0 < startRow + 10) return null;
  let h = seed ^ Math.imul(cx, 2654435761) ^ Math.imul(cy, 1597334677);
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  const rand = mulberry32(h);
  if (rand() >= 0.28) return null;

  const col = cx * CHUNK + 4 + Math.floor(rand() * Math.max(1, CHUNK - 8));
  const row = y0 + 4 + Math.floor(rand() * Math.max(1, CHUNK - 8));
  carveCavePocket(world, col, row, 3, 2);

  const d = row - startRow;
  const r = rand();
  const kind = d > 140 && r < 0.4 ? 'wisp' : (r < 0.28 ? 'zombie' : (r < 0.48 ? 'bomber' : (r < 0.68 ? 'slime' : (r < 0.84 ? 'crawler' : 'bat'))));
  return createEnemy(kind, col, row);
}

export function alertEnemies(enemies, x, y, radiusPx, duration = 4) {
  for (const e of enemies) {
    const cx = e.x + e.w / 2;
    const cy = e.y + e.h / 2;
    if (Math.hypot(cx - x, cy - y) <= radiusPx) {
      e.alertTimer = Math.max(e.alertTimer, duration);
    }
  }
}

function enemyCollides(world, x, y, w, h) {
  const x0 = Math.floor(x / CELL);
  const x1 = Math.floor((x + w - 0.001) / CELL);
  const y0 = Math.floor(y / CELL);
  const y1 = Math.floor((y + h - 0.001) / CELL);
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      if (isSolid(world, cx, cy)) return true;
    }
  }
  return false;
}

/**
 * Actualiza nidos subterráneos: generan criaturas si el jugador está cerca.
 */
export function updateNests(nests, enemies, player, dt) {
  const px = player.x + player.w / 2;
  const py = player.y + player.h / 2;
  for (const n of nests) {
    if (n.hitFlash > 0) n.hitFlash = Math.max(0, n.hitFlash - dt);
    const dist = Math.hypot(px - n.x, py - n.y);
    if (dist > 24 * CELL) continue;
    n.spawnTimer -= dt;
    if (n.spawnTimer <= 0) {
      n.spawnTimer = 9;
      const nearby = enemies.filter((e) => Math.hypot(e.x - n.x, e.y - n.y) < 14 * CELL).length;
      if (nearby < 2) {
        const spawned = createEnemy(n.kind, n.col, n.row);
        spawned.alertTimer = 4;
        enemies.push(spawned);
      }
    }
  }
}

/**
 * Actualiza enemigos, patrones de ataque (embestida de murciélago, proyectiles de espectro) y colisiones.
 */
export function updateEnemies(enemies, world, player, dt, options = {}, projectiles = null) {
  const { flashLevel = 0, isHard = false, nearBase = false } = options;
  const px = player.x + player.w / 2;
  const py = player.y + player.h / 2;
  const contacts = [];

  for (const e of enemies) {
    if (e.alertTimer > 0) e.alertTimer = Math.max(0, e.alertTimer - dt);
    if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      e.vx *= 0.85;
      continue;
    }

    const ex = e.x + e.w / 2;
    const ey = e.y + e.h / 2;
    const dist = Math.hypot(px - ex, py - ey);
    const detectRadius = (e.lightAggro && isHard ? (7.5 + flashLevel * 2.5) : 5.5) * CELL;
    const chasing = !nearBase && (e.alertTimer > 0 || dist <= detectRadius) && dist < 24 * CELL;
    const spec = ENEMY_TYPES[e.kind] || ENEMY_TYPES.bat;

    if (e.flying) {
      if (e.kind === 'bat') {
        if (e.chargeTimer > 0) {
          e.chargeTimer -= dt;
          e.vx = e.chargeVx;
          e.vy = e.chargeVy;
        } else if (e.chargePrep > 0) {
          e.chargePrep -= dt;
          e.vx *= 0.85;
          e.vy *= 0.85;
          if (e.chargePrep <= 0 && dist > 1) {
            e.chargeTimer = 0.5;
            e.chargeVx = ((px - ex) / dist) * spec.speed * 2.1;
            e.chargeVy = ((py - ey) / dist) * spec.speed * 2.1;
          }
        } else if (chasing && dist > 1) {
          if (dist < 6 * CELL && Math.random() < dt * 1.4) {
            e.chargePrep = 0.42;
          } else {
            e.vx = ((px - ex) / dist) * spec.speed;
            e.vy = ((py - ey) / dist) * spec.speed;
          }
        } else {
          e.patrolTimer -= dt;
          if (e.patrolTimer <= 0) {
            e.dir *= -1;
            e.patrolTimer = 1.6 + Math.random() * 1.4;
          }
          e.vx = e.dir * spec.speed * 0.45;
          e.vy = Math.sin(e.patrolTimer * 3) * spec.speed * 0.25;
        }
      } else if (e.ranged) {
        // Espectro: mantiene distancia media y dispara bolas de fuego
        if (chasing && dist > 1) {
          const desired = 7.5 * CELL;
          const factor = dist < desired * 0.7 ? -0.6 : (dist > desired ? 0.9 : 0.15);
          e.vx = ((px - ex) / dist) * spec.speed * factor;
          e.vy = ((py - ey) / dist) * spec.speed * factor + Math.sin(e.shootCooldown * 3) * 18;
          if (projectiles) {
            e.shootCooldown -= dt;
            if (e.shootCooldown <= 0 && dist < 15 * CELL) {
              e.shootCooldown = 2.6;
              const spd = 9.5 * CELL;
              projectiles.push({
                x: ex,
                y: ey,
                vx: ((px - ex) / dist) * spd,
                vy: ((py - ey) / dist) * spd,
                r: 4.5,
                dmg: 16,
                color: 0xff6b35,
                life: 3.0,
              });
            }
          }
        } else {
          e.patrolTimer -= dt;
          if (e.patrolTimer <= 0) {
            e.dir *= -1;
            e.patrolTimer = 1.8;
          }
          e.vx = e.dir * spec.speed * 0.4;
          e.vy = Math.cos(e.patrolTimer * 2.5) * spec.speed * 0.25;
        }
      }

      const nx = e.x + e.vx * dt;
      if (!enemyCollides(world, nx, e.y, e.w, e.h)) e.x = nx;
      else {
        e.dir *= -1;
        e.chargeTimer = 0;
      }

      const ny = e.y + e.vy * dt;
      if (!enemyCollides(world, e.x, ny, e.w, e.h)) e.y = ny;
      else e.chargeTimer = 0;
    } else {
      if (chasing) e.dir = px >= ex ? 1 : -1;
      else {
        e.patrolTimer -= dt;
        if (e.patrolTimer <= 0) {
          e.dir *= -1;
          e.patrolTimer = 2 + Math.random() * 1.5;
        }
      }

      // Zombi dinamitero arroja cartuchos en parábola si está a media distancia
      if (e.kind === 'bomber' && chasing && projectiles) {
        e.shootCooldown -= dt;
        if (e.shootCooldown <= 0 && dist < 13 * CELL && dist > 2 * CELL) {
          e.shootCooldown = 3.1;
          projectiles.push({
            x: ex,
            y: ey - 4,
            vx: ((px - ex) / Math.max(1, dist)) * 8.5 * CELL,
            vy: -11 * CELL,
            vyGravity: 26 * CELL,
            r: 4.5,
            dmg: 18,
            color: 0xff3b3b,
            life: 2.6,
          });
        }
      }

      // Babosa cristalina rebota al moverse
      if (e.kind === 'slime' && enemyCollides(world, e.x, e.y + 2, e.w, e.h)) {
        if (chasing || Math.random() < dt * 2.5) e.vy = -14 * CELL;
      }

      e.vx = e.dir * spec.speed * (chasing ? 1 : 0.55);
      e.vy = Math.min(e.vy + 70 * CELL * dt, 28 * CELL);

      const nx = e.x + e.vx * dt;
      if (!enemyCollides(world, nx, e.y, e.w, e.h)) {
        e.x = nx;
      } else if (enemyCollides(world, e.x, e.y + 2, e.w, e.h)) {
        e.vy = -16 * CELL;
      } else if (!chasing) {
        e.dir *= -1;
      }

      const ny = e.y + e.vy * dt;
      if (!enemyCollides(world, e.x, ny, e.w, e.h)) e.y = ny;
      else e.vy = 0;
    }

    if (
      e.x < player.x + player.w &&
      e.x + e.w > player.x &&
      e.y < player.y + player.h &&
      e.y + e.h > player.y
    ) {
      contacts.push({
        enemy: e,
        dmg: e.dmg,
        knockX: px >= ex ? 1 : -1,
      });
    }
  }

  return contacts;
}

/**
 * Actualiza proyectiles enemigos y detecta colisiones con terreno o jugador.
 */
export function updateProjectiles(projectiles, world, player, dt) {
  const hits = [];
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.vyGravity) p.vy += p.vyGravity * dt;

    if (p.life <= 0) {
      projectiles.splice(i, 1);
      continue;
    }

    const cx = Math.floor(p.x / CELL);
    const cy = Math.floor(p.y / CELL);
    if (isSolid(world, cx, cy)) {
      projectiles.splice(i, 1);
      continue;
    }

    if (
      p.x + p.r > player.x &&
      p.x - p.r < player.x + player.w &&
      p.y + p.r > player.y &&
      p.y - p.r < player.y + player.h
    ) {
      hits.push(p);
      projectiles.splice(i, 1);
    }
  }
  return hits;
}

/**
 * Aplica daño en área (dinamita o golpe de pico) a enemigos y nidos, con knockback y ruptura de armadura.
 */
export function damageEnemiesInRadius(
  enemies,
  x,
  y,
  radiusPx,
  dmg,
  { knockFromX = null, isExplosion = false, nests = null, projectiles = null } = {},
) {
  const killed = [];
  const destroyedNests = [];

  if (projectiles) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      if (Math.hypot(p.x - x, p.y - y) <= radiusPx) projectiles.splice(i, 1);
    }
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const ex = e.x + e.w / 2;
    const ey = e.y + e.h / 2;
    if (Math.hypot(ex - x, ey - y) <= radiusPx) {
      let actualDmg = dmg;
      if (e.armored) {
        if (isExplosion) {
          e.armored = false;
          e.stunTimer = 1.8;
        } else if (knockFromX !== null && ((knockFromX < ex && e.dir < 0) || (knockFromX > ex && e.dir > 0))) {
          actualDmg = Math.max(2, Math.round(dmg * 0.4));
        }
      }

      e.hp -= actualDmg;
      e.hitFlash = 0.2;
      e.alertTimer = 5;

      if (knockFromX !== null) {
        const pushDir = ex >= knockFromX ? 1 : -1;
        e.x += pushDir * (isExplosion ? 10 : 6);
        e.vy = -6 * CELL;
      }

      if (e.hp <= 0) {
        killed.push(e);
        enemies.splice(i, 1);
      }
    }
  }

  if (nests) {
    for (let i = nests.length - 1; i >= 0; i--) {
      const n = nests[i];
      if (Math.hypot(n.x - x, n.y - y) <= radiusPx) {
        n.hp -= dmg;
        n.hitFlash = 0.2;
        if (n.hp <= 0) {
          destroyedNests.push(n);
          nests.splice(i, 1);
        }
      }
    }
  }

  if (nests) return { killed, destroyedNests };
  return killed;
}

/**
 * Aplica daño de láser en línea recta a enemigos y nidos.
 */
export function damageEnemiesOnRay(enemies, ox, oy, dx, dy, maxDistPx, dmg, nests = null) {
  const killed = [];
  const destroyedNests = [];

  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const ex = e.x + e.w / 2;
    const ey = e.y + e.h / 2;
    const proj = (ex - ox) * dx + (ey - oy) * dy;
    if (proj < 0 || proj > maxDistPx) continue;
    const perp = Math.abs((ex - ox) * dy - (ey - oy) * dx);
    if (perp <= Math.max(e.w, e.h) * 0.75) {
      const actualDmg = e.armored ? Math.round(dmg * 0.75) : dmg;
      e.hp -= actualDmg;
      e.hitFlash = 0.25;
      e.alertTimer = 5;
      if (e.hp <= 0) {
        killed.push(e);
        enemies.splice(i, 1);
      }
    }
  }

  if (nests) {
    for (let i = nests.length - 1; i >= 0; i--) {
      const n = nests[i];
      const proj = (n.x - ox) * dx + (n.y - oy) * dy;
      if (proj < 0 || proj > maxDistPx) continue;
      const perp = Math.abs((n.x - ox) * dy - (n.y - oy) * dx);
      if (perp <= 1.2 * CELL) {
        n.hp -= dmg;
        n.hitFlash = 0.25;
        if (n.hp <= 0) {
          destroyedNests.push(n);
          nests.splice(i, 1);
        }
      }
    }
    return { killed, destroyedNests };
  }

  return killed;
}
