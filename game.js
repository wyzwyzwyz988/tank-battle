// ============================================================
//  坦克大战 — Tank Battle (HTML5 Canvas)
//  Classic arcade-style tank combat game
// ============================================================

// ====================== CONFIGURATION ========================
const CONFIG = {
  TILE:    20,       // tile size in pixels
  COLS:    26,       // map columns
  ROWS:    26,       // map rows
  TANK:    30,       // tank size
  BULLET:  6,        // bullet size
  P_SPD:   2.2,      // player speed (px/frame)
  E_SPD:   1.0,      // enemy base speed
  B_SPD:   5,        // bullet speed
  FIRE_CD: 350,      // player fire cooldown (ms)
  E_FIRE_CD: 2000,   // enemy fire cooldown (ms) average
  MAX_ENEMIES: 4,    // max enemies on screen at once
  TOTAL_ENEMIES: 20, // enemies per level
  SPAWN_INT: 2500,   // spawn interval (ms)
  LIVES: 3,
};

// ====================== MAP DATA =============================
//  '.' = empty  '#' = brick  '@' = steel  'B' = base
const MAP_TEMPLATE = [
  // 0         1         2
  // 01234567890123456789012345
  "..........................", //  0
  "..........................", //  1
  "..##..##..##..##..##..##..", //  2
  "..##..##..##..##..##..##..", //  3
  "..##..##..##..##..##..##..", //  4
  "..##..##..##..##..##..##..", //  5
  "..........................", //  6
  "..........................", //  7
  "..##....####....####....##", //  8
  "..##....####....####....##", //  9
  "....##....##..##....##....", // 10
  "....##....##..##....##....", // 11
  "..##....####....####....##", // 12
  "..##....####....####....##", // 13
  "....##....##..##....##....", // 14
  "....##....##..##....##....", // 15
  "..##....####....####....##", // 16
  "..##....####....####....##", // 17
  "....##..@@......@@..##....", // 18
  "....##..............##....", // 19
  "..##..................##..", // 20
  "..##..................##..", // 21
  "....##..####..####..##....", // 22
  "..........#....#..........", // 23
  "..........#.BB.#..........", // 24
  "..........#.BB.#..........", // 25
];

// Map tile types
const T = { EMPTY: 0, BRICK: 1, STEEL: 2, BASE: 3 };

// Enemy spawn points (x tile index, y tile index) — top of map
const SPAWN_POINTS = [
  [2,  0],
  [12, 0],
  [22, 0],
];

// Directions: 0=up, 1=right, 2=down, 3=left
const DX = [0,  1,  0, -1];
const DY = [-1, 0,  1,  0];

// ====================== HELPERS =============================

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function aabb(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
         a.y < b.y + b.h && a.y + a.h > b.y;
}

function dist(x1, y1, x2, y2) {
  return Math.sqrt((x1-x2)**2 + (y1-y2)**2);
}

function lerp(a, b, t) { return a + (b - a) * t; }

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ====================== MAP CLASS ===========================

class GameMap {
  constructor() { this.data = []; this.baseAlive = true; }

  load(template) {
    this.data = template.map(row =>
      [...row].map(ch => {
        switch (ch) {
          case '#': return T.BRICK;
          case '@': return T.STEEL;
          case 'B': return T.BASE;
          default:  return T.EMPTY;
        }
      })
    );
    this.baseAlive = true;
  }

  getTile(col, row) {
    if (col < 0 || col >= CONFIG.COLS || row < 0 || row >= CONFIG.ROWS) return T.STEEL;
    return this.data[row][col];
  }

  setTile(col, row, val) {
    if (col < 0 || col >= CONFIG.COLS || row < 0 || row >= CONFIG.ROWS) return;
    this.data[row][col] = val;
    if (val === T.BASE) this.baseAlive = true;
  }

  /** Check if a rectangle overlaps any solid tiles (optionally skipping BASE). */
  isSolidRect(px, py, w, h, skipBase = false) {
    const { TILE } = CONFIG;
    const c1 = Math.floor(px / TILE);
    const r1 = Math.floor(py / TILE);
    const c2 = Math.floor((px + w - 1) / TILE);
    const r2 = Math.floor((py + h - 1) / TILE);
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        const t = this.getTile(c, r);
        if (t === T.BRICK || t === T.STEEL) return true;
        if (t === T.BASE && !skipBase) return true;
      }
    }
    return false;
  }

  destroyTileAt(px, py) {
    const { TILE } = CONFIG;
    const c = Math.floor(px / TILE);
    const r = Math.floor(py / TILE);
    const t = this.getTile(c, r);
    if (t === T.BRICK) {
      this.setTile(c, r, T.EMPTY);
      return 'brick';
    }
    if (t === T.STEEL) {
      return 'steel'; // not destroyed
    }
    if (t === T.BASE) {
      this.setTile(c, r, T.EMPTY);
      this.baseAlive = false;
      return 'base';
    }
    return null;
  }

  draw(ctx) {
    const { TILE } = CONFIG;
    for (let r = 0; r < CONFIG.ROWS; r++) {
      for (let c = 0; c < CONFIG.COLS; c++) {
        const t = this.data[r][c];
        const x = c * TILE, y = r * TILE;
        if (t === T.BRICK) {
          this._drawBrick(ctx, x, y, TILE);
        } else if (t === T.STEEL) {
          this._drawSteel(ctx, x, y, TILE);
        } else if (t === T.BASE) {
          this._drawBase(ctx, x, y, TILE);
        }
      }
    }
  }

  _drawBrick(ctx, x, y, s) {
    ctx.fillStyle = '#8B4513';
    ctx.fillRect(x, y, s, s);
    // Brick pattern
    ctx.strokeStyle = '#6B3410';
    ctx.lineWidth = 0.5;
    const half = s / 2;
    // Horizontal lines
    ctx.beginPath();
    ctx.moveTo(x, y + half);
    ctx.lineTo(x + s, y + half);
    ctx.stroke();
    // Vertical lines (offset per row)
    ctx.beginPath();
    ctx.moveTo(x + half, y);
    ctx.lineTo(x + half, y + half);
    ctx.moveTo(x, y + half);
    ctx.lineTo(x, y + s);
    ctx.moveTo(x + half, y + half);
    ctx.lineTo(x + half, y + s);
    ctx.stroke();
    // Highlight
    ctx.fillStyle = 'rgba(200,120,60,0.15)';
    ctx.fillRect(x, y, s, s);
  }

  _drawSteel(ctx, x, y, s) {
    ctx.fillStyle = '#606060';
    ctx.fillRect(x, y, s, s);
    // Metallic border
    ctx.fillStyle = '#808080';
    ctx.fillRect(x, y, s, 2);
    ctx.fillRect(x, y, 2, s);
    ctx.fillStyle = '#404040';
    ctx.fillRect(x, y + s - 2, s, 2);
    ctx.fillRect(x + s - 2, y, 2, s);
    // Rivets
    ctx.fillStyle = '#909090';
    const r = 1.5;
    ctx.beginPath();
    ctx.arc(x + 4, y + 4, r, 0, Math.PI * 2);
    ctx.arc(x + s - 4, y + 4, r, 0, Math.PI * 2);
    ctx.arc(x + 4, y + s - 4, r, 0, Math.PI * 2);
    ctx.arc(x + s - 4, y + s - 4, r, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawBase(ctx, x, y, s) {
    // Flag / eagle icon
    const cx = x + s/2, cy = y + s/2;
    // Golden glow
    ctx.fillStyle = '#FFD700';
    ctx.shadowColor = '#FFD700';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, s/2 - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Eagle shape (simplified)
    ctx.fillStyle = '#B8860B';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5);
    ctx.lineTo(cx + 5, cy - 2);
    ctx.lineTo(cx + 3, cy + 3);
    ctx.lineTo(cx - 3, cy + 3);
    ctx.lineTo(cx - 5, cy - 2);
    ctx.closePath();
    ctx.fill();
    // Star
    ctx.fillStyle = '#FFD700';
    ctx.font = `${s-4}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', cx, cy);
  }
}

// ====================== TANK BASE ===========================

class Tank {
  constructor(x, y, dir, color, darkColor) {
    this.x = x;
    this.y = y;
    this.dir = dir;          // 0=up 1=right 2=down 3=left
    this.size = CONFIG.TANK;
    this.speed = 1;
    this.color = color;
    this.darkColor = darkColor || color;
    this.hp = 1;
    this.alive = true;
    this.fireCooldown = 0;
    this.fireRate = 1500;
    this.shieldTimer = 0;
    this.moveBlocked = false;
  }

  get cx() { return this.x + this.size / 2; }
  get cy() { return this.y + this.size / 2; }

  getBounds() {
    return { x: this.x, y: this.y, w: this.size, h: this.size };
  }

  canFire(now) {
    return this.alive && now >= this.fireCooldown;
  }

  fire(now) {
    if (!this.canFire(now)) return null;
    this.fireCooldown = now + this.fireRate;
    const { TANK, BULLET } = CONFIG;
    const cx = this.x + TANK / 2 - BULLET / 2;
    const cy = this.y + TANK / 2 - BULLET / 2;
    // Spawn bullet at the edge of the tank in the facing direction
    const offset = TANK / 2 + 2;
    return new Bullet(
      cx + DX[this.dir] * offset,
      cy + DY[this.dir] * offset,
      this.dir,
      this
    );
  }

  /** Try to move in current direction; returns true if moved. */
  tryMove(gameMap, tanks) {
    if (!this.alive) return false;
    const nx = this.x + DX[this.dir] * this.speed;
    const ny = this.y + DY[this.dir] * this.speed;
    const { TANK, TILE, COLS, ROWS } = CONFIG;

    // Boundary check
    if (nx < 0 || nx + TANK > COLS * TILE ||
        ny < 0 || ny + TANK > ROWS * TILE) {
      this.moveBlocked = true;
      return false;
    }

    // Map collision (skip base for enemies so they can enter base area)
    const skipBase = this.constructor.name === 'Enemy';
    if (gameMap.isSolidRect(nx, ny, TANK, TANK, skipBase)) {
      this.moveBlocked = true;
      return false;
    }

    // Tank-tank collision
    const myBounds = { x: nx, y: ny, w: TANK, h: TANK };
    for (const t of tanks) {
      if (t === this || !t.alive) continue;
      if (aabb(myBounds, t.getBounds())) {
        this.moveBlocked = true;
        return false;
      }
    }

    this.x = nx;
    this.y = ny;
    this.moveBlocked = false;
    return true;
  }

  draw(ctx) {
    if (!this.alive) return;
    const { TANK } = CONFIG;
    const half = TANK / 2;
    const cx = this.x + half;
    const cy = this.y + half;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.dir * Math.PI / 2);

    // Shield effect (blinking)
    if (this.shieldTimer > 0 && Math.floor(this.shieldTimer / 100) % 2 === 0) {
      ctx.shadowColor = this.color;
      ctx.shadowBlur = 15;
    }

    // Treads
    ctx.fillStyle = this.darkColor;
    ctx.fillRect(-half, -half, 5, TANK);          // left tread
    ctx.fillRect(half - 5, -half, 5, TANK);       // right tread

    // Body
    ctx.fillStyle = this.color;
    ctx.fillRect(-half + 5, -half + 3, TANK - 10, TANK - 6);

    // Body highlight
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(-half + 6, -half + 4, TANK - 16, TANK - 12);

    // Barrel
    ctx.fillStyle = this.darkColor;
    ctx.fillRect(-3, -half - 5, 6, half - 2);

    // Barrel tip
    ctx.fillStyle = '#aaa';
    ctx.fillRect(-3, -half - 5, 6, 4);

    // Center detail
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.restore();
  }
}

// ====================== PLAYER ==============================

class PlayerTank extends Tank {
  constructor(x, y) {
    super(x, y, 0, '#4CAF50', '#2E7D32');
    this.speed = CONFIG.P_SPD;
    this.fireRate = CONFIG.FIRE_CD;
    this.lives = CONFIG.LIVES;
    this.invincible = false;
    this.respawnTimer = 0;
  }
}

// ====================== ENEMY ===============================

class Enemy extends Tank {
  constructor(x, y, level) {
    // Red/orange palette — darker with higher levels
    const intensity = Math.min(level * 0.08, 0.5);
    const r = Math.floor(200 - intensity * 100);
    const g = Math.floor(60 - intensity * 40);
    const b = Math.floor(60 - intensity * 40);
    const color = `rgb(${r},${g},${b})`;
    const dark = `rgb(${Math.floor(r*0.6)},${Math.floor(g*0.5)},${Math.floor(b*0.5)})`;
    super(x, y, 2, color, dark);
    this.speed = CONFIG.E_SPD + (level - 1) * 0.05;
    this.fireRate = Math.max(800, CONFIG.E_FIRE_CD - (level - 1) * 100);
    this.dirTimer = 0;
    this.dirChangeInterval = 1000 + Math.random() * 2000;
    this.score = 100;
  }
}

// ====================== BULLET ==============================

class Bullet {
  constructor(x, y, dir, owner) {
    this.x = x;
    this.y = y;
    this.dir = dir;
    this.size = CONFIG.BULLET;
    this.speed = CONFIG.B_SPD;
    this.alive = true;
    this.owner = owner; // Tank reference
    this.trail = [];
  }

  getBounds() {
    const { size } = this;
    return { x: this.x, y: this.y, w: size, h: size };
  }

  update(gameMap, tanks, explosions) {
    if (!this.alive) return;
    this.x += DX[this.dir] * this.speed;
    this.y += DY[this.dir] * this.speed;

    // Trail
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 4) this.trail.shift();

    const { COLS, ROWS, TILE, BULLET } = CONFIG;

    // Out of bounds
    if (this.x < 0 || this.x > COLS * TILE ||
        this.y < 0 || this.y > ROWS * TILE) {
      this.alive = false;
      explosions.push(new Explosion(this.x, this.y, 12));
      return;
    }

    // Hit map tiles
    // Check all four corners of the bullet
    const cx = this.x + BULLET / 2;
    const cy = this.y + BULLET / 2;
    const result = gameMap.destroyTileAt(cx, cy);
    if (result === 'brick') {
      this.alive = false;
      explosions.push(new Explosion(this.x, this.y, 14));
      return;
    }
    if (result === 'steel') {
      this.alive = false;
      explosions.push(new Explosion(this.x, this.y, 10));
      return;
    }
    if (result === 'base') {
      this.alive = false;
      explosions.push(new Explosion(this.x, this.y, 20));
      return;
    }

    // Hit tanks (skip owner for a brief grace period)
    for (const t of tanks) {
      if (!t.alive || t === this.owner) continue;
      // Short immunity after spawn
      if (t.shieldTimer > 0) continue;
      if (aabb(this.getBounds(), t.getBounds())) {
        t.hp--;
        if (t.hp <= 0) {
          t.alive = false;
          explosions.push(new Explosion(t.x + t.size/2, t.y + t.size/2, 24));
        } else {
          explosions.push(new Explosion(this.x, this.y, 10));
        }
        this.alive = false;
        return;
      }
    }

    // Bullet vs bullet (mutual destruction)
    // Check against other bullets — skip if same owner to allow
    // player bullets to pass through each other
  }

  draw(ctx) {
    if (!this.alive) return;
    // Trail
    for (let i = 0; i < this.trail.length; i++) {
      const alpha = (i / this.trail.length) * 0.4;
      ctx.fillStyle = `rgba(255,255,200,${alpha})`;
      ctx.fillRect(
        this.trail[i].x, this.trail[i].y,
        this.size, this.size
      );
    }
    // Bullet
    ctx.fillStyle = '#FFD700';
    ctx.shadowColor = '#FFD700';
    ctx.shadowBlur = 8;
    ctx.fillRect(this.x, this.y, this.size, this.size);
    ctx.shadowBlur = 0;
  }
}

// ====================== EXPLOSION ===========================

class Explosion {
  constructor(x, y, maxR) {
    this.x = x;
    this.y = y;
    this.maxR = maxR || 24;
    this.radius = 0;
    this.life = 1.0; // 1 → 0
    this.particles = [];
    // Spawn particles
    const count = 8 + Math.floor(maxR / 3);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 3;
      this.particles.push({
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed,
        size: 2 + Math.random() * 4,
      });
    }
    this.done = false;
  }

  update() {
    this.life -= 0.035;
    this.radius = this.maxR * (1 - this.life);
    if (this.life <= 0) { this.done = true; return; }
    // Move particles
    for (const p of this.particles) {
      p.x = (p.x || 0) + p.dx * 1.5;
      p.y = (p.y || 0) + p.dy * 1.5;
    }
  }

  draw(ctx) {
    if (this.done || this.life <= 0) return;
    const alpha = this.life;
    const r = this.radius;

    // Outer glow
    ctx.fillStyle = `rgba(255,100,0,${alpha * 0.3})`;
    ctx.beginPath();
    ctx.arc(this.x, this.y, r * 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Fireball
    const grad = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, r);
    grad.addColorStop(0, `rgba(255,255,200,${alpha})`);
    grad.addColorStop(0.3, `rgba(255,150,50,${alpha * 0.9})`);
    grad.addColorStop(0.7, `rgba(200,50,20,${alpha * 0.7})`);
    grad.addColorStop(1, `rgba(100,20,10,0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Particles
    for (const p of this.particles) {
      ctx.fillStyle = `rgba(255,200,100,${alpha})`;
      ctx.beginPath();
      ctx.arc(
        this.x + (p.x || 0),
        this.y + (p.y || 0),
        p.size * alpha,
        0, Math.PI * 2
      );
      ctx.fill();
    }
  }
}

// ====================== GAME CLASS ==========================

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.map = new GameMap();
    this.player = null;
    this.enemies = [];
    this.bullets = [];
    this.explosions = [];
    this.score = 0;
    this.level = 1;
    this.lives = CONFIG.LIVES;
    this.totalEnemies = CONFIG.TOTAL_ENEMIES;
    this.enemiesSpawned = 0;
    this.enemiesKilled = 0;
    this.spawnTimer = 0;
    this.state = 'menu'; // menu | playing | paused | gameover
    this.keys = {};
    this.lastTime = 0;
    this.animFrame = null;

    // UI elements
    this.scoreEl = document.getElementById('scoreDisplay');
    this.livesEl = document.getElementById('livesDisplay');
    this.enemiesEl = document.getElementById('enemiesDisplay');
    this.levelEl = document.getElementById('levelDisplay');

    this._bindKeys();
  }

  // ---- Initialization ----

  init() {
    this.map.load(MAP_TEMPLATE);
    this.enemies = [];
    this.bullets = [];
    this.explosions = [];
    this.enemiesSpawned = 0;
    this.enemiesKilled = 0;
    this.totalEnemies = CONFIG.TOTAL_ENEMIES + (this.level - 1) * 2;

    // Spawn player
    this._spawnPlayer();

    this.spawnTimer = Date.now() + 1500;
    this._updateHUD();
  }

  _spawnPlayer() {
    const { TILE, TANK } = CONFIG;
    // Player starts at bottom-left area
    const x = TILE * 3;
    const y = TILE * 23;
    this.player = new PlayerTank(x, y);
    this.player.shieldTimer = 2000; // 2s spawn immunity
    this.player.lives = this.lives;
  }

  _spawnEnemy() {
    if (this.enemiesSpawned >= this.totalEnemies) return false;
    if (this.enemies.length >= CONFIG.MAX_ENEMIES) return false;

    // Pick a random spawn point that's not blocked
    const points = shuffle([...SPAWN_POINTS]);
    const { TILE, TANK } = CONFIG;

    for (const [sc, sr] of points) {
      const x = sc * TILE;
      const y = sr * TILE;
      const bounds = { x, y, w: TANK, h: TANK };

      // Check no enemy at this spot
      let blocked = false;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (aabb(bounds, e.getBounds())) { blocked = true; break; }
      }
      if (blocked) continue;
      // Check no walls
      if (this.map.isSolidRect(x, y, TANK, TANK, true)) continue;

      const enemy = new Enemy(x, y, this.level);
      enemy.shieldTimer = 1500;
      this.enemies.push(enemy);
      this.enemiesSpawned++;
      return true;
    }
    return false;
  }

  // ---- Input ----

  _bindKeys() {
    document.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Enter') this._handleEnter();
      if (e.code === 'KeyP' || e.code === 'Escape') this._handlePause();
      if (e.code === 'Space') e.preventDefault();
    });
    document.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });
  }

  _handleEnter() {
    if (this.state === 'menu') {
      this.state = 'playing';
      this.score = 0;
      this.level = 1;
      this.lives = CONFIG.LIVES;
      this.init();
    } else if (this.state === 'gameover') {
      this.state = 'menu';
    }
  }

  _handlePause() {
    if (this.state === 'playing') this.state = 'paused';
    else if (this.state === 'paused') this.state = 'playing';
  }

  // ---- Main loop ----

  start() {
    this.state = 'menu';
    this._loop(performance.now());
  }

  _loop(now) {
    const dt = now - (this.lastTime || now);
    this.lastTime = now;

    if (this.state === 'playing') {
      this._update(dt, now);
    }
    this._render(now);
    this.animFrame = requestAnimationFrame((t) => this._loop(t));
  }

  // ---- Update ----

  _update(dt, now) {
    // Player input
    this._handlePlayerInput(now);

    // Enemy AI
    this._updateEnemies(now);

    // Update bullets
    this._updateBullets(now);

    // Update explosions
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      this.explosions[i].update();
      if (this.explosions[i].done) this.explosions.splice(i, 1);
    }

    // Spawn enemies
    if (this.enemiesSpawned < this.totalEnemies && now >= this.spawnTimer) {
      this._spawnEnemy();
      this.spawnTimer = now + CONFIG.SPAWN_INT;
    }

    // Clean up dead enemies after explosion
    this.enemies = this.enemies.filter(e => e.alive || e.shieldTimer > 0);
    // Actually keep dead enemies until explosion finishes
    // But for enemy count, only count alive ones
    const aliveEnemies = this.enemies.filter(e => e.alive);

    // Update shield timers
    if (this.player && this.player.alive && this.player.shieldTimer > 0) {
      this.player.shieldTimer -= dt;
    }
    for (const e of this.enemies) {
      if (e.shieldTimer > 0) e.shieldTimer -= dt;
    }

    // Check base status
    if (!this.map.baseAlive) {
      this._gameOver();
      return;
    }

    // Check player death (handled in bullet collision)
    if (this.player && !this.player.alive) {
      this.lives--;
      if (this.lives <= 0) {
        this._gameOver();
        return;
      }
      // Respawn player after a short delay
      if (!this._respawnTimer) this._respawnTimer = now + 1500;
      if (now >= this._respawnTimer) {
        this._spawnPlayer();
        this._respawnTimer = 0;
        this._updateHUD();
      }
    }

    // Check level complete
    if (this.enemiesKilled >= this.totalEnemies && aliveEnemies.length === 0) {
      this._levelComplete();
    }

    this._updateHUD();
  }

  _handlePlayerInput(now) {
    if (!this.player || !this.player.alive) return;

    let moved = false;
    if (this.keys['ArrowUp'] || this.keys['KeyW']) {
      this.player.dir = 0;
      moved = this.player.tryMove(this.map, [this.player, ...this.enemies]) || moved;
    } else if (this.keys['ArrowDown'] || this.keys['KeyS']) {
      this.player.dir = 2;
      moved = this.player.tryMove(this.map, [this.player, ...this.enemies]) || moved;
    } else if (this.keys['ArrowLeft'] || this.keys['KeyA']) {
      this.player.dir = 3;
      moved = this.player.tryMove(this.map, [this.player, ...this.enemies]) || moved;
    } else if (this.keys['ArrowRight'] || this.keys['KeyD']) {
      this.player.dir = 1;
      moved = this.player.tryMove(this.map, [this.player, ...this.enemies]) || moved;
    }

    // Fire
    if (this.keys['Space'] || this.keys['KeyJ']) {
      const bullet = this.player.fire(now);
      if (bullet) this.bullets.push(bullet);
    }
  }

  _updateEnemies(now) {
    for (const e of this.enemies) {
      if (!e.alive) continue;

      // Direction change timer
      e.dirTimer += 16; // approximate per frame
      if (e.dirTimer >= e.dirChangeInterval || e.moveBlocked) {
        e.dir = Math.floor(Math.random() * 4);
        e.dirTimer = 0;
        e.dirChangeInterval = 800 + Math.random() * 2000;
      }

      // Move
      e.tryMove(this.map, [this.player, ...this.enemies].filter(t => t && t.alive));

      // Fire
      if (Math.random() < 0.01) { // ~1% chance per frame
        const bullet = e.fire(now);
        if (bullet) this.bullets.push(bullet);
      }
    }
  }

  _updateBullets(now) {
    const allTanks = [this.player, ...this.enemies].filter(t => t && t.alive);
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.update(this.map, allTanks, this.explosions);
      if (!b.alive) {
        // If bullet killed an enemy, update score
        if (b.owner === this.player) {
          // Check which enemy was killed this frame
          for (const e of this.enemies) {
            if (!e.alive && e.hp <= 0) {
              this.score += e.score;
              this.enemiesKilled++;
              break;
            }
          }
        }
        this.bullets.splice(i, 1);
      }
    }
  }

  _levelComplete() {
    this.level++;
    this._respawnTimer = 0;
    // Brief celebration then restart
    this.explosions.push(new Explosion(
      CONFIG.COLS * CONFIG.TILE / 2,
      CONFIG.ROWS * CONFIG.TILE / 2,
      40
    ));
    setTimeout(() => {
      this.init();
      this.state = 'playing';
    }, 1500);
  }

  _gameOver() {
    this.state = 'gameover';
    // Big explosion at base
    this.explosions.push(new Explosion(
      12.5 * CONFIG.TILE,
      24.5 * CONFIG.TILE,
      50
    ));
  }

  // ---- HUD ----

  _updateHUD() {
    if (this.scoreEl) this.scoreEl.textContent = this.score;
    if (this.livesEl) this.livesEl.textContent = this.lives;
    if (this.enemiesEl) this.enemiesEl.textContent =
      Math.max(0, this.totalEnemies - this.enemiesKilled);
    if (this.levelEl) this.levelEl.textContent = this.level;
  }

  // ---- Render ----

  _render(now) {
    const ctx = this.ctx;
    const { COLS, ROWS, TILE } = CONFIG;
    const W = COLS * TILE;
    const H = ROWS * TILE;

    // Background
    ctx.fillStyle = '#2c2c2c';
    ctx.fillRect(0, 0, W, H);

    // Grid lines (subtle)
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 0.5;
    for (let r = 0; r <= ROWS; r++) {
      ctx.beginPath(); ctx.moveTo(0, r * TILE); ctx.lineTo(W, r * TILE); ctx.stroke();
    }
    for (let c = 0; c <= COLS; c++) {
      ctx.beginPath(); ctx.moveTo(c * TILE, 0); ctx.lineTo(c * TILE, H); ctx.stroke();
    }

    // Map
    this.map.draw(ctx);

    // Tanks
    if (this.player) this.player.draw(ctx);
    for (const e of this.enemies) e.draw(ctx);

    // Bullets
    for (const b of this.bullets) b.draw(ctx);

    // Explosions
    for (const ex of this.explosions) ex.draw(ctx);

    // Overlays
    if (this.state === 'menu') this._drawMenu(ctx, W, H);
    if (this.state === 'paused') this._drawPaused(ctx, W, H);
    if (this.state === 'gameover') this._drawGameOver(ctx, W, H, now);
  }

  _drawMenu(ctx, W, H) {
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Title
    ctx.fillStyle = '#e94560';
    ctx.font = 'bold 40px "Microsoft YaHei", sans-serif';
    ctx.shadowColor = '#e94560';
    ctx.shadowBlur = 20;
    ctx.fillText('坦 克 大 战', W / 2, H * 0.3);
    ctx.shadowBlur = 0;

    // Subtitle
    ctx.fillStyle = '#ffd369';
    ctx.font = '18px "Microsoft YaHei", sans-serif';
    ctx.fillText('— TANK BATTLE —', W / 2, H * 0.3 + 45);

    // Instructions
    ctx.fillStyle = '#ccc';
    ctx.font = '16px "Microsoft YaHei", sans-serif';
    const lines = [
      '↑ ↓ ← →  移动坦克',
      '空格键   开火射击',
      '',
      '保护基地 ★ 消灭所有敌人！',
    ];
    lines.forEach((line, i) => {
      ctx.fillText(line, W / 2, H * 0.52 + i * 28);
    });

    // Start prompt (blinking)
    if (Math.floor(performance.now() / 500) % 2 === 0) {
      ctx.fillStyle = '#4ecca3';
      ctx.font = 'bold 22px "Microsoft YaHei", sans-serif';
      ctx.fillText('按 Enter 开始游戏', W / 2, H * 0.78);
    }

    // Legend
    ctx.fillStyle = '#888';
    ctx.font = '13px sans-serif';
    ctx.fillText('■ 砖墙(可摧毁)  ■ 钢墙(不可摧毁)  ★ 基地', W / 2, H * 0.90);
  }

  _drawPaused(ctx, W, H) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#4ecca3';
    ctx.font = 'bold 32px "Microsoft YaHei", sans-serif';
    ctx.fillText('⏸ 已暂停', W / 2, H / 2);
    ctx.fillStyle = '#aaa';
    ctx.font = '16px "Microsoft YaHei", sans-serif';
    ctx.fillText('按 P 或 Esc 继续', W / 2, H / 2 + 40);
  }

  _drawGameOver(ctx, W, H, now) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e94560';
    ctx.font = 'bold 42px "Microsoft YaHei", sans-serif';
    ctx.shadowColor = '#e94560';
    ctx.shadowBlur = 30;
    ctx.fillText('GAME OVER', W / 2, H * 0.32);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ffd369';
    ctx.font = '22px "Microsoft YaHei", sans-serif';
    ctx.fillText(`最终得分: ${this.score}`, W / 2, H * 0.45);
    ctx.fillText(`到达关卡: ${this.level}`, W / 2, H * 0.45 + 35);

    if (Math.floor(now / 500) % 2 === 0) {
      ctx.fillStyle = '#4ecca3';
      ctx.font = 'bold 20px "Microsoft YaHei", sans-serif';
      ctx.fillText('按 Enter 返回主菜单', W / 2, H * 0.68);
    }
  }
}

// ====================== BOOT ================================

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('gameCanvas');
  const game = new Game(canvas);
  game.start();
});
