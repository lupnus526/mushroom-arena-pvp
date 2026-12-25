const CONFIG = {
  WIDTH: 900,
  HEIGHT: 500,
  GRAVITY: 0.58,
  MOVE_SPEED: 4.2,
  JUMP_FORCE: -11.5,
  DASH_SPEED: 13.5,
  DASH_FRAMES: 10,
  SPECIAL_COOLDOWN_MS: 5000,
  KNOCKBACK_X: 14,
  KNOCKBACK_Y: -8.5
};

// Mapa com buracos estratégicos entre as ilhas flutuantes
const ARENA_PLATFORMS = [
  { x: 60,  y: 370, w: 220, h: 36 },
  { x: 330, y: 340, w: 240, h: 36 },
  { x: 620, y: 370, w: 220, h: 36 },
  { x: 210, y: 235, w: 150, h: 24 },
  { x: 540, y: 235, w: 150, h: 24 }
];

// Quantidade de quadros (120x120) dentro de cada subpasta
const FOLDER_ANIMS = {
  idle: { count: 3, fps: 6,  loop: true },
  walk: { count: 4, fps: 10, loop: true },
  jump: { count: 3, fps: 8,  loop: false },
  dash: { count: 3, fps: 16, loop: true },
  hit:  { count: 2, fps: 8,  loop: true }
};

const STRIP_CONFIG = {
  explosion: { src: 'assets/map/exp.png', frames: 4, fps: 14 }
};

const LOADED_FRAMES = {
  p1: { idle: [], walk: [], jump: [], dash: [], hit: [] },
  p2: { idle: [], walk: [], jump: [], dash: [], hit: [] }
};

const LOADED_IMAGES = {};

for (const charKey of ['p1', 'p2']) {
  for (const [animName, info] of Object.entries(FOLDER_ANIMS)) {
    for (let i = 1; i <= info.count; i++) {
      const img = new Image();
      img.src = `assets/${animName}/${charKey}_${i}.png`;
      img.onload = () => {
        LOADED_FRAMES[charKey][animName][i - 1] = img;
      };
    }
  }
}

const bgImg = new Image();
bgImg.src = 'assets/map/bg.png';
bgImg.onload = () => { LOADED_IMAGES.bg = bgImg; };

const platImg = new Image();
platImg.src = 'assets/map/platform.png';
platImg.onload = () => { LOADED_IMAGES.platform = platImg; };

const expImg = new Image();
expImg.src = STRIP_CONFIG.explosion.src;
expImg.onload = () => { LOADED_IMAGES.explosion = expImg; };
