/*
  Juego de plataformas 2D - HTML Canvas
  Niveles: 9
  - Personaje: bloque pixel-style con camisa negra
  - Enemigos: cucarachas (imagen)
  - Recolectables: corazones (imagen) - puntos/recuerdos
  - Power-ups: café (aumenta velocidad por tiempo), labios/beso (restaura 1 vida)
  - Meta: estrella dorada (imagen) al final de cada nivel
  - UI: mostrar nivel y vidas (3 corazones)
  - Si muere: reinicia nivel
  - Al completar nivel 9: mostrar pantalla personalizada
*/

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let DPR = window.devicePixelRatio || 1;

function resize(){
  // Limit DPR for consistent layout and performance on very high-density displays
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, Math.min(innerWidth, 2000)); // clamp logical pixels for stable layout
  const h = Math.max(480, Math.min(innerHeight, 2000));

  // Use CSS viewport units for responsive sizing, but keep backing buffer at DPR for crispness
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  canvas.width = Math.floor(w * DPR);
  canvas.height = Math.floor(h * DPR);

  // Reset transform to handle DPR changes
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

  // Recreate clouds and re-layout levels so platform positions use updated canvas height
  try { initClouds(); } catch(e){}
}
addEventListener('resize', resize);
addEventListener('orientationchange', resize);
resize();

// indicate start-screen is active so HUD elements can be hidden via CSS
document.body.classList.add('starting');


  // Assets
const IMG = {
  avatar: document.getElementById('img_avatar'),
  cockroach: document.getElementById('img_cockroach'),
  heart: document.getElementById('img_heart'),
  coffee: document.getElementById('img_coffee'),
  lips: document.getElementById('img_lips'),
  star: document.getElementById('img_star'),
  // ground image from project assets
  ground: (() => { const im = new Image(); im.src = './recursos/piso.png'; return im; })(),
  // alternate pixel terrain for small platforms (where the player should jump)
  piso2: (() => { const im = new Image(); im.src = './recursos/piso2.png'; return im; })(),
  // scene background (we'll draw this onto the canvas with parallax)
  background: (() => { const im = new Image(); im.src = './recursos/fondo.png'; return im; })(),
  // clouds sprite (randomized sizes & movement)
  clouds: (() => { const im = new Image(); im.src = '/nubes.png'; return im; })(),
  // game over banner image (user-requested gameover)
  gameover: (() => { const im = new Image(); im.src = './recursos/gameover.png'; return im; })(),

  // short jump sound (will be unlocked on first user gesture)
  jumpSound: (() => {
    try {
      const a = new Audio('./recursos/jump.mp3');
      a.preload = 'auto';
      return a;
    } catch (e) {
      return null;
    }
  })(),

  // heart pickup sound (now using scorazon.mp3)
  heartSound: (() => {
    try {
      const a = new Audio('./recursos/scorazon.mp3');
      a.preload = 'auto';
      return a;
    } catch (e) {
      return null;
    }
  })(),

  // coffee powerup sound
  coffeeSound: (() => {
    try {
      const a = new Audio('./recursos/coffee_powerup.mp3');
      a.preload = 'auto';
      return a;
    } catch (e) {
      return null;
    }
  })(),

  // kiss/lips powerup sound (replaced to use svida)
  kissSound: (() => {
    try {
      const a = new Audio('./recursos/svida.mp3');
      a.preload = 'auto';
      return a;
    } catch (e) {
      return null;
    }
  })(),

  // enemy killed sound (stomp)
  enemyKillSound: (() => {
    try {
      const a = new Audio('./recursos/heart.mp3'); // reuse a short chime or replace path if you have a different file
      a.preload = 'auto';
      a.volume = 0.9;
      return a;
    } catch (e) {
      return null;
    }
  })(),

  // lose-life sound (use provided senemigo.mp3)
  loseLifeSound: (() => {
    try {
      const a = new Audio('./recursos/senemigo.mp3');
      a.preload = 'auto';
      a.volume = 0.9;
      return a;
    } catch (e) {
      return null;
    }
  })(),

  // level up / level change sound (replaced to use slevel)
  levelUpSound: (() => {
    try {
      const a = new Audio('./recursos/slevel.mp3');
      a.preload = 'auto';
      a.volume = 0.95;
      return a;
    } catch (e) {
      return null;
    }
  })(),

  // background music (use provided sfondo.mp3). It's looped at low volume so it doesn't interfere with SFX.
  // Playback is started from the user's gesture (beginGame).
  bgMusic: (() => {
    try {
      const a = new Audio('./recursos/sfondo.mp3');
      a.preload = 'auto';
      a.loop = true;
      a.volume = 0.14; // kept low so SFX remain prominent
      return a;
    } catch (e) {
      return null;
    }
  })(),

  // small start / button click sound for START and PLAY AGAIN
  startClick: (() => {
    try {
      const a = new Audio('./recursos/start_click.mp3');
      a.preload = 'auto';
      a.volume = 0.95;
      return a;
    } catch (e) {
      return null;
    }
  })(),

  // game-over sound played when the Game Over overlay appears
  gameOverSound: (() => {
    try {
      const a = new Audio('./recursos/sgameover1.mp3');
      a.preload = 'auto';
      a.volume = 0.95;
      return a;
    } catch (e) {
      return null;
    }
  })(),

  // victory sound to play when the victory screen shows (svictoria.mp3)
  victorySound: (() => {
    try {
      const a = new Audio('./recursos/svictoria.mp3');
      a.preload = 'auto';
      a.volume = 0.95;
      return a;
    } catch (e) {
      return null;
    }
  })(),
};

 // Helper: safely draw images only if fully loaded and not broken
function safeDraw(img, x, y, w, h) {
  if (!img) return false;
  // An image is considered valid if it's complete and has natural dimensions
  if (img.complete && img.naturalWidth && img.naturalHeight) {
    ctx.drawImage(img, x, y, w, h);
    return true;
  }
  return false;
}

// Clouds system: randomized clouds with varying sizes and speeds that drift and wrap
let clouds = [];
const CLOUD_COUNT = 8;
function makeCloud() {
  const scale = 0.6 + Math.random() * 1.2; // different sizes
  const w = IMG.clouds.naturalWidth ? IMG.clouds.naturalWidth * scale : 220 * scale;
  const h = IMG.clouds.naturalHeight ? IMG.clouds.naturalHeight * scale : 80 * scale;
  return {
    x: Math.random() * (canvas.width + 600) - 300,
    y: 40 + Math.random() * (canvas.height * 0.45),
    scale,
    w, h,
    speed: 0.2 + Math.random() * 0.7, // pixels per frame base
    alpha: 0.5 + Math.random() * 0.5,
    layer: 0.15 + Math.random() * 0.6 // parallax multiplier (smaller => further)
  };
}
function initClouds(){
  clouds = [];
  for(let i=0;i<CLOUD_COUNT;i++){
    clouds.push(makeCloud());
  }
}
// update cloud positions (called from step)
function updateClouds(delta, cameraX, levelBgShift){
  for(const c of clouds){
    // clouds move relative to their layer and their own speed
    c.x += c.speed * delta * (1 + c.layer*0.6);
    // small sway
    c.y += Math.sin((Date.now()*0.0002) + c.x*0.002) * 0.15;
    // wrap when off right edge
    if(c.x - c.w > cameraX + canvas.width + 200){
      c.x = cameraX - 200 - Math.random()*180;
      c.y = 40 + Math.random() * (canvas.height * 0.45);
    }
    // also wrap when off left edge
    if(c.x + c.w < cameraX - 300){
      c.x = cameraX + canvas.width + 100 + Math.random()*180;
      c.y = 40 + Math.random() * (canvas.height * 0.45);
    }
  }
}
// draw clouds (should be called before background or above it depending on desired effect)
// We'll draw them above the background but behind gameplay elements.
function drawClouds(cameraX, levelBgShift){
  if(!IMG.clouds || !IMG.clouds.complete) {
    // simple fallback: pale ellipses
    ctx.save();
    for(const c of clouds){
      ctx.globalAlpha = 0.15 * c.alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(c.x - cameraX * c.layer, c.y, 60*c.scale, 28*c.scale, 0, 0, Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  for(const c of clouds){
    const drawX = c.x - cameraX * c.layer;
    const drawY = c.y - (c.h * 0.5);
    ctx.save();
    ctx.globalAlpha = 0.55 * c.alpha;
    // slight parallax based on level shift too
    const px = drawX + levelBgShift * (c.layer*0.6);
    ctx.drawImage(IMG.clouds, px, drawY, c.w, c.h);
    ctx.restore();
  }
}

// Game constants
/* physics variables adapted to requested simple model */
const gravedad = 0.8;        // gravity per frame-tick style (scaled in step)
const fuerzaSalto = -15;     // jump impulse (frame-scaled)
const TERMINAL_VY = 900;     // max fall speed in px/s (kept for safety)
const FLOOR_HEIGHT = 48;
const PLAYER_W = 96;
const PLAYER_H = 130;
const MAX_LIVES = 3;

 // Levels data generator (short progressive) -- randomized placement on platforms
const LEVELS = Array.from({length:9}, (_,i)=>{
  const rand = (a,b) => a + Math.floor(Math.random()*(b-a+1));
  // width increases with level
  const width = 1400 + i*400;
  const message = 'Ánimo mi príncipe hermoso!!!';

  // create platforms: always include ground plus a continuous series of reachable platforms
  const platforms = [];
  platforms.push({x:0,y:canvas.height - FLOOR_HEIGHT, w: width, h: FLOOR_HEIGHT});

  // Make floating platforms more vertically spread and higher while keeping an upward path:
  // - Increase horizontal gaps so platforms are more spaced out
  // - Increase verticalStep so floating platforms sit higher above ground
  // - Use 'tiers' and a gentle ascending offset every few platforms so player can climb
  const gapX = 220 - i*4;         // wider horizontal spacing, slightly scaled with level
  const platW = 120;
  const baseY = canvas.height - FLOOR_HEIGHT - 120; // start a bit higher so floating platforms are overall higher
  const verticalStep = 56;       // bigger vertical step between tiers so platforms are noticeably higher
  const tiers = 4;               // more tiers (rows) to create a taller climb

  let xPos = 160;
  let tier = 0;
  let ascendOffset = 0;
  let stepCount = 0;
  while (xPos < width - 220) {
    // Every few platforms create a small ascending run so the player can progressively climb.
    // tier cycles through 0..tiers-1 producing platforms at different heights.
    const tierY = baseY - (tier % tiers) * verticalStep - Math.floor(i/2) * 8;
    // small additional ascending offset that slowly increases every few platforms to create reachable "stairs"
    const py = Math.max(90, Math.round(tierY - ascendOffset));

    platforms.push({x: xPos, y: py, w: platW, h: 18, sprite: 'piso2'});

    // advance horizontally with some jitter
    xPos += gapX + (Math.random()*40 - 20);

    // advance tier to vary vertical placement
    tier++;
    stepCount++;
    // every 3 platforms, increase ascendOffset a bit (but keep it reasonable) so there are climbs
    if (stepCount % 3 === 0) {
      ascendOffset = Math.min(140, ascendOffset + (12 + Math.random()*8)); // cap the cumulative rise
    } else {
      // small random fluctuation to avoid rigid pattern
      ascendOffset = Math.max(0, ascendOffset - (Math.random()*6));
    }
  }

  // helpers to pick a platform and a random X within it (leave small margins)
  function choosePlatformIndex(minEdge = 1){
    // avoid the ground (index 0) unless explicitly desired
    const min = minEdge ? 1 : 0;
    const max = Math.max(min, platforms.length - 1);
    return rand(min, max);
  }
  function xOnPlatform(p){
    const pad = 8;
    return p.x + pad + Math.random() * Math.max(0, p.w - pad*2);
  }

  const enemies = [];
  const hearts = [];
  const powerups = [];

  // Ensure 3-5 fixed enemies on the main ground platform (index 0)
  const fixedGroundEnemies = 3 + Math.floor(Math.random()*3); // 3..5
  for(let g=0; g<fixedGroundEnemies; g++){
    const p = platforms[0]; // ground
    const ew = 34, eh = 22;
    const pad = 8;
    const minX = p.x + pad + g * 40; // spread them a bit along ground
    const maxX = Math.max(p.x + pad, p.x + p.w - ew - pad - (fixedGroundEnemies-g)*24);
    const ex = minX + Math.random() * Math.max(0, (maxX - minX));
    const ey = p.y - eh;
    enemies.push({
      x: ex,
      y: ey,
      w: ew, h: eh,
      dir: Math.random() < 0.5 ? 1 : -1,
      speed: 0.6 + i*0.05 + Math.random()*0.15,
      minX: Math.max(p.x, ex - 60),
      maxX: Math.min(p.x + p.w - ew, ex + 60),
      platformIndex: 0
    });
  }

  // Randomize additional number of enemies per level a bit (they will be placed on non-ground platforms)
  const additionalEnemies =  Math.max(0,  (Math.floor(Math.random()* (2 + i*0.4))));
  for(let e=0;e<additionalEnemies;e++){
    // pick a random non-ground platform for the enemy to sit on
    const idx = choosePlatformIndex(1);
    const p = platforms[idx];
    // enemy width/height
    const ew = 34, eh = 22;
    // place enemy glued to top of the chosen platform
    const pad = 6;
    const minX = p.x + pad;
    const maxX = Math.max(p.x + pad, p.x + p.w - ew - pad);
    const ex = minX + Math.random() * Math.max(0, (maxX - minX));
    const ey = p.y - eh;
    // store patrol bounds so the enemy only walks across its platform
    enemies.push({
      x: ex,
      y: ey,
      w: ew, h: eh,
      dir: Math.random() < 0.5 ? 1 : -1,
      speed: 0.6 + i*0.05 + Math.random()*0.35,
      minX, maxX,
      platformIndex: idx
    });
  }

  // Place additional enemies on a subset of the floating/jump platforms so they are "pegados" to platforms
  for(let idx = 1; idx < platforms.length; idx++){
    const p = platforms[idx];
    // 28% chance to put an enemy on this platform (more at later levels)
    const chance = 0.18 + Math.min(0.45, i * 0.03);
    if(Math.random() < chance){
      const ew = 34, eh = 22;
      const pad = 6;
      const minX = p.x + pad;
      const maxX = Math.max(p.x + pad, p.x + p.w - ew - pad);
      const ex = minX + Math.random() * Math.max(0, (maxX - minX));
      const ey = p.y - eh;
      enemies.push({
        x: ex,
        y: ey,
        w: ew, h: eh,
        dir: Math.random() < 0.5 ? 1 : -1,
        speed: 0.6 + i*0.06 + Math.random()*0.4,
        minX, maxX,
        platformIndex: idx
      });
    }
  }

  // Hearts: scatter more across the full level width and avoid clustering (not too close to each other)
  const heartCount = 10 + Math.floor(Math.random()*6); // 10..15 hearts per level
  for(let h=0; h<heartCount; h++){
    // pick a random x anywhere across the level, but retry if too close to existing hearts
    let attempts = 0;
    let hx = 40 + Math.random() * Math.max(120, width - 80);
    while(attempts < 8){
      let tooClose = false;
      for(const existing of hearts){
        if(Math.abs(existing.x - hx) < 80){ // ensure at least ~80px between hearts
          tooClose = true; break;
        }
      }
      if(!tooClose) break;
      // shift or re-roll a bit to try to spread them
      hx = Math.min(width - 40, Math.max(40, hx + (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random()*80)));
      attempts++;
    }

    // find a platform under this x (prefer the highest platform under the x)
    let target = null;
    for(let pi = 0; pi < platforms.length; pi++){
      const p = platforms[pi];
      if(hx >= p.x && hx <= p.x + p.w){
        if(!target || p.y < target.y) target = {...p, index: pi};
      }
    }
    if(!target){
      // fallback to ground if none found
      target = platforms[0];
    }

    // Ensure hearts are positioned visibly above the platform (not glued to the surface).
    // Place them a comfortable amount above the platform top so they float and are collectible.
    const minOffset = 40; // minimal vertical offset above platform top
    const extra = Math.random() * 20; // small random variance
    const hy = Math.max( Math.max(120, target.y - minOffset - extra), target.y - (minOffset + extra) );

    // store platformIndex for reference (ground = 0)
    hearts.push({x: hx, y: hy, collected:false, platformIndex: target.index || 0});
  }

  // Powerups: create several coffees and lips and scatter them across the path, each one placed on or just above a platform
  const coffeeCount = 2 + Math.floor(Math.random()*2);
  const lipsCount = 1 + Math.floor(Math.random()*2);
  const allPowerCount = coffeeCount + lipsCount;
  for(let pidx = 0; pidx < allPowerCount; pidx++){
    const isCoffee = pidx < coffeeCount;
    const px = 80 + Math.random() * Math.max(120, width - 160);
    // find platform under px
    let target = null;
    for(let pi = 0; pi < platforms.length; pi++){
      const pl = platforms[pi];
      if(px >= pl.x && px <= pl.x + pl.w){
        if(!target || pl.y < target.y) target = {...pl, index: pi};
      }
    }
    if(!target) target = platforms[0];
    const py = target.y - (26 + Math.random()*10);
    powerups.push({type: isCoffee ? 'coffee' : 'lips', x: px, y: py, taken:false});
  }

  // star at level end
  const star = {x: width - 120, y: canvas.height - FLOOR_HEIGHT - 120, w:48, h:48};

  // Arcs of 5 hearts: create 1-2 graceful, spaced arcs per level for jump-collection.
  // Hearts are arranged in a shallow symmetrical arc that starts lower-left, peaks in the center, and descends to the right.
  const arcs = [];
  const arcCount = 1 + Math.floor(Math.random()*2); // 1..2 arcs per level
  for (let a = 0; a < arcCount; a++) {
    // prefer non-ground platforms but fallback to ground if needed
    const platIdx = (platforms.length > 2) ? (1 + Math.floor(Math.random()*(platforms.length-1))) : 0;
    const p = platforms[platIdx];

    // Pick a horizontal span for the arc that's comfortably above the platform:
    // we place the whole arc slightly offset from the platform center so it can start lower-left and end lower-right.
    const span = Math.min(260, Math.max(180, Math.floor(p.w * (0.55 + Math.random()*0.15)))); // total horizontal span
    const leftX = Math.max(p.x + 40, Math.min(p.x + p.w - span - 40, p.x + Math.floor((p.w - span) * (0.15 + Math.random()*0.7))));
    const rightX = leftX + span;
    const centerX = (leftX + rightX) / 2;

    // Elevation: base center Y above the platform; center should be higher than the arc ends.
    // Increase the upward offset so arcs sit noticeably higher above platforms.
    const centerY = Math.max(60, p.y - (120 + Math.floor(Math.random() * 36))); // peak height (raised)
    // Make ends lower than center by an amount so the arc clearly rises in the middle
    const endYOffset = 22 + Math.floor(Math.random() * 12);

    // To achieve roughly ~0.5cm spacing visually, aim for ~22-26px between adjacent hearts.
    // We'll compute 5 points along a smooth quadratic arc using param t from -1..1.
    const items = [];
    for (let k = 0; k < 5; k++) {
      const t = -1 + (k * 0.5); // -1, -0.5, 0, 0.5, 1
      // horizontal interpolation across span
      const hx = Math.round(centerX + t * (span / 2));
      // quadratic arc shape: y = centerY + (a * t^2) + b, we want ends lower so add positive offset for ends
      // compute relative falloff so ends are (centerY + endYOffset) and center is centerY
      const hy = Math.round(centerY + (Math.abs(t) * endYOffset));
      // small jitter to avoid robotic layout & increase reachability
      const jitterX = (Math.random() - 0.5) * 4;
      const jitterY = (Math.random() - 0.5) * 6;
      items.push({x: hx + jitterX, y: hy + jitterY, collected:false});
    }

    // Ensure minimum horizontal spacing between hearts (~22px). If any adjacent pair is too close, spread them slightly.
    for (let iH = 1; iH < items.length; iH++) {
      const prev = items[iH-1];
      const cur = items[iH];
      const minGap = 22; // px target (~0.5cm on many screens)
      if (Math.abs(cur.x - prev.x) < minGap) {
        const adjust = (minGap - Math.abs(cur.x - prev.x)) / 2 + 1;
        prev.x -= adjust;
        cur.x += adjust;
      }
    }

    arcs.push({platformIndex: platIdx, items});
  }

  return {width, message, platforms, enemies, hearts, powerups, star, arcs, bgShift: i*8};
});

// Game state
let levelIndex = 0;
let lives = MAX_LIVES;
let heartsCollected = 0;
let player = null;
let cameraX = 0;
let keys = {};
let touchState = {left:false,right:false,jump:false};
let speedBoostUntil = 0;

const hudLevel = document.getElementById('levelLabel');
const hudLives = document.getElementById('lives');

function startLevel(i){
  const L = LEVELS[i];
  // player spawn
  player = {
    x: 80, y: canvas.height - FLOOR_HEIGHT - PLAYER_H,
    vx:0, vy:0,
    w: PLAYER_W, h: PLAYER_H,
    onGround:false
  };
  cameraX = 0;
  heartsCollected = 0;
  // reset collectibles/enemies taken flags
  L.enemies.forEach(e=>{ e.alive = true; });
  L.hearts.forEach(h=>{ h.collected = false; });
  L.powerups.forEach(p=>{ p.taken = false; });
  // reset arcs if present
  if(L.arcs){
    L.arcs.forEach(a=>{
      a.items.forEach(it=>{ it.collected = false; });
    });
  }

  // Ensure enemies are not spawned too close to the player's start position.
  // If an enemy is within minSpawnDist horizontally, try to nudge it away while keeping it on its platform.
  const minSpawnDist = 220; // minimal horizontal distance from player start
  for (const e of L.enemies) {
    // compute current horizontal distance from player spawn
    const dx = Math.abs((e.x + (e.w||32)/2) - (player.x + player.w/2));
    if (dx < minSpawnDist) {
      // prefer moving enemy right; if not possible, move left.
      const preferRight = true;
      const platform = (typeof e.platformIndex !== 'undefined') ? L.platforms[e.platformIndex] : L.platforms[0];
      const ew = e.w || 34;
      if (preferRight) {
        const newX = Math.min(platform.x + platform.w - ew - 6, player.x + minSpawnDist + (Math.random()*40));
        if (newX - (platform.x + 6) >= 0) {
          e.x = newX;
        } else {
          // fallback move left
          e.x = Math.max(platform.x + 6, player.x - minSpawnDist - (Math.random()*40));
        }
      } else {
        e.x = Math.max(platform.x + 6, player.x - minSpawnDist - (Math.random()*40));
      }
      // ensure patrol bounds still valid
      if(typeof e.minX !== 'undefined') e.minX = Math.max(platform.x, e.x - 60);
      if(typeof e.maxX !== 'undefined') e.maxX = Math.min(platform.x + platform.w - ew, e.x + 60);
    }
  }

  updateHUD();
  showLevelText(i+1, L.message);
}

function updateHUD(){
  // Level label
  hudLevel.textContent = `Mes ${levelIndex+1}`;

  // Lives display (unchanged behavior, just refresh)
  hudLives.innerHTML = '';
  for(let i=0;i<lives;i++){
    const img = document.createElement('img');
    img.className = 'lifeHeart';
    img.alt = 'vida';
    img.src = IMG.heart && IMG.heart.src ? IMG.heart.src : '/Gemini_Generated_Image_etx31getx31getx3-removebg-preview.png';
    img.classList.add('pulse');
    setTimeout(()=> img.classList.remove('pulse'), 1000);
    hudLives.appendChild(img);
  }

  // Hearts counter: icon + numeric badge
  const heartsEl = document.getElementById('heartsCounter');
  if(heartsEl){
    heartsEl.innerHTML = '';
    const img = document.createElement('img');
    img.alt = 'corazón';
    img.src = IMG.heart && IMG.heart.src ? IMG.heart.src : '/Gemini_Generated_Image_etx31getx31getx3-removebg-preview.png';
    heartsEl.appendChild(img);

    const num = document.createElement('div');
    num.className = 'heartNumber';
    num.textContent = String(heartsCollected || 0);
    heartsEl.appendChild(num);

    // trigger a short pop animation when the number changed recently
    num.classList.remove('pop');
    // using a small timeout to allow reflow and retrigger animation
    setTimeout(()=> num.classList.add('pop'), 10);
  }
}

 // Short level intro text overlay (auto fades)
let levelIntroTimer = 0;
let levelIntroText = '';

// Helper: capitalize first letter of a string (keeps rest intact)
function capitalizeFirst(str){
  if(!str) return str;
  str = String(str).trim();
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function showLevelText(num, msg){
  // Use provided message if present, otherwise fallback; always ensure first letter is uppercase
  const fallback = 'animo mi príncipe hermoso';
  levelIntroText = capitalizeFirst(msg || fallback);
  levelIntroTimer = 160; // frames
}

// Simple collision AABB
function rectsOverlap(a,b){
  return !(a.x + a.w < b.x || a.x > b.x + b.w || a.y + a.h < b.y || a.y > b.y + b.h);
}

// Game loop - pass real delta time (seconds) into step for proper physics
let last = performance.now();
function loop(ts){
  // if a game-over or victory overlay is active, stop updating/rendering to avoid multiple overlays
  if (window.__GAME_OVER) return;
  const rawDt = Math.min(100, ts - last); // clamp to avoid huge steps
  last = ts;
  const deltaSec = rawDt / 1000;
  step(deltaSec);
  render();
  requestAnimationFrame(loop);
}

/* Physics and game logic: clearer per-second integration with explicit ground/platform collision */
function step(deltaSec){
  const L = LEVELS[levelIndex];

  // --- INPUT ---
  const left = keys['ArrowLeft'] || keys['a'] || touchState.left;
  const right = keys['ArrowRight'] || keys['d'] || touchState.right;
  const jumpBtn = keys[' '] || keys['w'] || keys['ArrowUp'] || touchState.jump;

  // --- HORIZONTAL MOVEMENT ---
  const baseSpeedPx = 220; // px/s
  const speed = (Date.now() < speedBoostUntil) ? baseSpeedPx * 1.8 : baseSpeedPx;
  if(left) player.vx = -speed;
  else if(right) player.vx = speed;
  else {
    // friction: when no horizontal input, gently reduce horizontal velocity
    player.vx *= 0.8;
    if(Math.abs(player.vx) < 4) player.vx = 0;
  }

  // Ensure per-frame-per-second vertical state properties exist
  if(typeof player.velocityY === 'undefined') player.velocityY = player.vy || 0; // px/s
  if(typeof player.estaEnElSuelo === 'undefined') player.estaEnElSuelo = false;

  // --- GRAVITY (constant acceleration) ---
  // gravity is acceleration in px/s^2. Each frame we add gravity * deltaSec to velocity:
  // velocityY = velocityY + gravity * deltaSec
  // Then we update position using: y = y + velocityY * deltaSec
  // This follows basic Newtonian integration (semi-implicit Euler).
  const GRAVITY_PX_S2 = 1500; // px/s^2 - adjust for desired "weight"
  player.velocityY += GRAVITY_PX_S2 * deltaSec;

  // Clamp terminal velocity
  const TERMINAL = 1600; // px/s
  if(player.velocityY > TERMINAL) player.velocityY = TERMINAL;

  // --- JUMP: only if touching ground ---
  // Jump impulse in px/s (negative because up is negative Y)
  const JUMP_IMPULSE = -650;
  if(jumpBtn && player.estaEnElSuelo){
    // play jump sound (reset to start so repeated jumps hear it)
    try {
      if (IMG.jumpSound) {
        IMG.jumpSound.currentTime = 0;
        IMG.jumpSound.play().catch(()=>{/* autoplay blocked until user gesture; unlocked on start */});
      }
    } catch(e){}
    player.velocityY = JUMP_IMPULSE;
    player.estaEnElSuelo = false;
  }

  // --- POSITION INTEGRATION ---
  // Horizontal:
  player.x += player.vx * deltaSec;
  // Prevent the player from moving outside the level horizontal bounds so they can't hide off-screen
  // Clamp between 0 and levelWidth - player width
  const levelWidth = (L && L.width) ? L.width : canvas.width;
  if (player.x < 0) player.x = 0;
  if (player.x + player.w > levelWidth) player.x = levelWidth - player.w;

  // Vertical using the requested formula in comment form:
  // y = y + velocityY * deltaSec
  // (user asked for y = y + velocityY; here velocityY is px/s, so we multiply by deltaSec to get px/frame)
  player.y += player.velocityY * deltaSec;

  // --- COLLISION: platforms and ground (top-only landing) ---
  // Reset on-ground flag; we'll set true if we detect a landing this frame.
  player.estaEnElSuelo = false;

  for(const plataforma of L.platforms){
    // Only consider landing if player is falling (velocityY > 0)
    // and horizontally overlapping the platform.
    if(player.velocityY >= 0 &&
       player.x + player.w > plataforma.x &&
       player.x < plataforma.x + plataforma.w) {
      // Will the player's feet be below or touching the platform this frame?
      const feet = player.y + player.h;
      // If feet passed into the platform area or are just inside with a small tolerance, snap to top
      if(feet >= plataforma.y && feet <= plataforma.y + plataforma.h + 12){
        // Land exactly on top of the platform and zero vertical velocity to avoid vibration/penetration
        player.y = plataforma.y - player.h;
        player.velocityY = 0;
        player.estaEnElSuelo = true;
      }
    }
  }

  // Base floor collision as final fallback (canvas bottom)
  if(player.y + player.h > canvas.height - FLOOR_HEIGHT){
    player.y = canvas.height - FLOOR_HEIGHT - player.h;
    player.velocityY = 0; // zero vertical speed on landing to prevent 'vibrar' or pass-through
    player.estaEnElSuelo = true;
  }

  // Keep legacy player.vy in sync for other systems that read it
  player.vy = player.velocityY;

  // --- OUT OF BOUNDS ---
  if(player.y > canvas.height + 200){
    loseLife();
  }

  // --- ENEMIES & INTERACTIONS (unchanged but adapted to deltaSec) ---
  for(const e of L.enemies){
    if(!e.alive) continue;
    // simple horizontal patrol constrained to the platform bounds (if present)
    // movement measured in px/s so multiply by deltaSec
    e.x += e.dir * e.speed * 60 * deltaSec;
    if(typeof e.minX !== 'undefined' && typeof e.maxX !== 'undefined'){
      if(e.x < e.minX){
        e.x = e.minX;
        e.dir = 1;
      } else if(e.x > e.maxX){
        e.x = e.maxX;
        e.dir = -1;
      }
    } else {
      // fallback: keep inside level bounds
      if(e.x < 0){ e.x = 0; e.dir = 1; }
      if(e.x > L.width - (e.w || 40)){ e.x = L.width - (e.w || 40); e.dir = -1; }
    }

    // check overlap
    if(rectsOverlap(player, {...e, w:e.w, h:e.h})){
      // determine collision context:
      // if the player's feet are slightly above the enemy's top (a "stomp"), kill enemy
      const playerFeet = player.y + player.h;
      const enemyTop = e.y;
      const stompThreshold = 14; // pixels tolerance to consider a stomp
      if(player.velocityY > 0 && (playerFeet - enemyTop) > 0 && (playerFeet - enemyTop) <= stompThreshold){
        // stomp: bounce the player slightly and defeat the enemy
        e.alive = false;
        player.velocityY = -420; // small bounce up (px/s)
        // play enemy kill sound
        try {
          if (IMG.enemyKillSound) {
            IMG.enemyKillSound.currentTime = 0;
            IMG.enemyKillSound.play().catch(()=>{});
          }
        } catch(e){}
      } else {
        // otherwise, side/bottom collision costs a life (with brief invulnerability)
        if(!player._inv) {
          // lose one life immediately, then grant 3s of invulnerability with blinking
          loseLife();
          player._inv = Date.now() + 3000; // timestamp until which player is invulnerable (3s)
        }
      }
    }

    // simple invulnerability timer reset (clear when time passed)
    if(player._inv && Date.now() > player._inv) player._inv = 0;
  }

  // collectibles (single hearts)
  for(const h of L.hearts){
    if(h.collected) continue;
    const hb = {x:h.x, y:h.y, w:28, h:28};
    if(rectsOverlap(player, hb)){
      h.collected = true;
      heartsCollected++;
      // refresh HUD count and animate
      try{ updateHUD(); }catch(e){}
      // play heart pickup sound immediately using the preloaded shared sound to avoid creation delays
      try {
        if (IMG.heartSound) {
          IMG.heartSound.currentTime = 0;
          IMG.heartSound.volume = 0.9;
          IMG.heartSound.play().catch(()=>{/* autoplay may be blocked until user gesture; ignore */});
        } else {
          // fallback: create a short-lived instance if preloaded is unavailable
          const sfx = new Audio('/scorazon.mp3');
          sfx.preload = 'auto';
          sfx.volume = 0.9;
          sfx.play().catch(()=>{});
        }
      } catch(e){}
    }
  }

  // arcs of hearts (groups of 5 in a shallow curve) - player can grab them by jumping
  if(L.arcs){
    for(const arc of L.arcs){
      for(const it of arc.items){
        if(it.collected) continue;
        const hb = {x: it.x, y: it.y, w:28, h:28};
        if(rectsOverlap(player, hb)){
          it.collected = true;
          heartsCollected++;
          // refresh HUD count and animate
          try{ updateHUD(); }catch(e){}
          // play heart pickup sound immediately using the preloaded shared sound to avoid creation delays
          try {
            if (IMG.heartSound) {
              IMG.heartSound.currentTime = 0;
              IMG.heartSound.volume = 0.9;
              IMG.heartSound.play().catch(()=>{/* autoplay may be blocked until user gesture; ignore */});
            } else {
              const sfx = new Audio('/scorazon.mp3');
              sfx.preload = 'auto';
              sfx.volume = 0.9;
              sfx.play().catch(()=>{});
            }
          } catch(e){}
        }
      }
    }
  }

  // powerups
  for(const p of L.powerups){
    if(p.taken) continue;
    const pb = {x:p.x, y:p.y, w:36, h:36};
    if(rectsOverlap(player, pb)){
      p.taken = true;
      // play different sound depending on powerup type
      try {
        if(p.type === 'coffee'){
          speedBoostUntil = Date.now() + 6000;
          if (IMG.coffeeSound) {
            IMG.coffeeSound.currentTime = 0;
            IMG.coffeeSound.play().catch(()=>{/* ignore autoplay restrictions */});
          }
        } else if(p.type === 'lips'){
          if(lives < MAX_LIVES) lives = Math.min(MAX_LIVES, lives + 1);
          updateHUD();
          if (IMG.kissSound) {
            IMG.kissSound.currentTime = 0;
            IMG.kissSound.play().catch(()=>{/* ignore autoplay restrictions */});
          }
        }
      } catch(e){}
    }
  }

  // star (goal)
  const star = L.star;
  if (!star._reached && rectsOverlap(player, star)){
    star._reached = true;
    if(levelIndex < LEVELS.length - 1){
      // play a short level-up sound (if available) before advancing to the next level
      try {
        if (IMG.levelUpSound) {
          IMG.levelUpSound.currentTime = 0;
          IMG.levelUpSound.play().catch(()=>{/* ignore autoplay restrictions */});
        }
      } catch(e){}
      levelIndex++;
      startLevel(levelIndex);
      return;
    } else {
      showVictory();
      return;
    }
  }

  // camera follow clamped to level bounds
  cameraX = Math.max(0, Math.min(player.x - 120, Math.max(0, L.width - canvas.width)));
}

// lose life / reset level (now shows Game Over overlay when lives reach 0)
function loseLife(){
  // play lose-life sound
  try {
    if (IMG.loseLifeSound) {
      IMG.loseLifeSound.currentTime = 0;
      IMG.loseLifeSound.play().catch(()=>{});
    }
  } catch(e){}
  lives--;
  updateHUD();
  if(lives <= 0){
    // stop gameplay and show Game Over overlay
    showGameOver();
    return;
  } else {
    // restart current level (respawn)
    startLevel(levelIndex);
    lives = Math.max(1, lives);
    updateHUD();
  }
}

// Rendering
function render(){
  const L = LEVELS[levelIndex];
  // clear canvas each frame to avoid visual trails
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // draw scene background image with subtle parallax based on cameraX and level bgShift
  const bg = IMG.background;
  if (bg && bg.complete && bg.naturalWidth && bg.naturalHeight) {
    // 1. Calculamos el desplazamiento con parallax
    const parallax = 0.25 + (L.bgShift * 0.003);
    
    // 2. Definimos el tamaño (que cubra el alto pero mantenga su ancho original)
    const scale = canvas.height / bg.naturalHeight;
    const sw = bg.naturalWidth * scale; // Ancho escalado de la imagen
    const sh = canvas.height;           // Alto total del canvas
    
    // 3. Calculamos la posición X inicial usando el operador de residuo (%)
    // Esto hace que el valor de bx siempre esté entre 0 y el ancho de la imagen (sw)
    let bx = (-cameraX * parallax) % sw;
    
    // Si el resultado es positivo, lo ajustamos para que cubra la izquierda
    if (bx > 0) bx -= sw;

    // 4. Dibujamos la imagen varias veces para cubrir todo el ancho de la pantalla
    // Normalmente con dos veces basta, pero para pantallas muy anchas usamos un pequeño bucle
    for (let x = bx; x < canvas.width; x += sw) {
      ctx.drawImage(bg, x, 0, sw, sh);
    }
  } else {
    // fallback gradient sky when background not ready
    const skyTop = `rgb(${200 - L.bgShift}, ${233 - Math.min(40,L.bgShift)}, 255)`;
    const skyBot = `rgb(${225 - L.bgShift}, ${246 - Math.min(40,L.bgShift)}, 255)`;
    const g = ctx.createLinearGradient(0,0,0,canvas.height);
    g.addColorStop(0, skyTop);
    g.addColorStop(1, skyBot);
    ctx.fillStyle = g;
    ctx.fillRect(0,0,canvas.width,canvas.height);
  }

  // simple distant horizon/buildings to suggest progress
  ctx.fillStyle = `rgba(80,80,90,0.06)`;
  for(let i=0;i<8;i++){
    const bx = -cameraX * 0.2 + i*220 + (L.bgShift*3);
    const bw = 140;
    const bh = 50 + ((i+levelIndex)%3)*30;
    ctx.fillRect(bx % (canvas.width+200) - 80, canvas.height - FLOOR_HEIGHT - 200 - bh, bw, bh);
  }

  ctx.save();
  ctx.translate(-cameraX,0);

  // platforms (use pixel ground image for ground-length platforms)
  for (const p of L.platforms) {
    // Definimos si la plataforma se considera suelo (por altura o por ancho largo)
    const isGround = (p.h >= FLOOR_HEIGHT - 2) || (p.w > 600);

    if (isGround && IMG.ground.complete) {
      // --- PISO PRINCIPAL: DIBUJO POR REPETICIÓN (MOSAICO) ---
      const imgW = IMG.ground.width; // Ancho real de tu imagen piso.png
      const repeats = Math.ceil(p.w / imgW); // Calculamos cuántas copias caben en el ancho p.w
      
      for (let i = 0; i < repeats; i++) {
        // Calculamos la posición X de cada copia: posición inicial + (índice * ancho de imagen)
        const drawX = p.x + (i * imgW);
        
        // Dibujamos la copia actual
        ctx.drawImage(IMG.ground, drawX, p.y - 8, imgW, p.h + 12);
      }
    } else {
      // --- PISO 2: PLATAFORMAS FLOTANTES (ESTILO ORIGINAL) ---
      // Se intenta dibujar piso2 estirado; si falla, se usa el fallback de colores
      if (!safeDraw(IMG.piso2, p.x, p.y - 6, p.w, p.h + 12)) {
        // Fallback: bloque café con borde superior claro
        ctx.fillStyle = '#7b4f2b';
        ctx.fillRect(p.x, p.y, p.w, p.h);
        
        ctx.fillStyle = '#a06b3b';
        ctx.fillRect(p.x, p.y, p.w, 6);
      }
    }
  }
  // hearts (collectibles)
  for(const h of L.hearts){
    if(h.collected) continue;
    // use safeDraw to avoid drawing broken images
    if(!safeDraw(IMG.heart, h.x-6, h.y-6, 36,36)){
      // fallback: simple red pixel-heart placeholder
      ctx.fillStyle = '#c33';
      ctx.fillRect(h.x, h.y, 10, 10);
    }
  }

  // draw arcs of hearts
  if(L.arcs){
    for(const arc of L.arcs){
      for(const it of arc.items){
        if(it.collected) continue;
        if(!safeDraw(IMG.heart, it.x-6, it.y-6, 36,36)){
          ctx.fillStyle = '#c33';
          ctx.fillRect(it.x, it.y, 10,10);
        }
      }
    }
  }

  // powerups
  for(const p of L.powerups){
    if(p.taken) continue;
    const img = p.type === 'coffee' ? IMG.coffee : IMG.lips;
    if(!safeDraw(img, p.x-8, p.y-8, 44,44)){
      // fallback icons for powerups
      ctx.fillStyle = p.type === 'coffee' ? '#8b5' : '#f66';
      ctx.fillRect(p.x, p.y, 12, 12);
    }
  }

  // enemies (cucarachas)
  for(const e of L.enemies){
    if(!e.alive) continue;
    if(!safeDraw(IMG.cockroach, e.x-8, e.y-8, 48,36)){
      // simple brown oval fallback
      ctx.fillStyle = '#5a371f';
      ctx.beginPath();
      ctx.ellipse(e.x+16, e.y+12, 18, 10, 0, 0, Math.PI*2);
      ctx.fill();
    }
  }

  // star
  if(!safeDraw(IMG.star, L.star.x - 8, L.star.y - 8, 56,56)){
    // fallback yellow star-ish square
    ctx.fillStyle = '#f6d33f';
    ctx.fillRect(L.star.x, L.star.y, 16, 16);
  }

  // player - use provided avatar image (scaled to player box)
  const px = player.x, py = player.y;

  // If player is invulnerable, make them blink (toggle visibility every 120ms)
  const isInv = !!player._inv && Date.now() < player._inv;
  const blinkOn = Math.floor(Date.now() / 120) % 2 === 0;
  const shouldRenderPlayer = !isInv || (isInv && blinkOn);

  if(shouldRenderPlayer){
    if(!safeDraw(IMG.avatar, px, py, player.w, player.h)){
      // fallback simple block while image loads or if broken
      ctx.fillStyle = '#fde0c8';
      ctx.fillRect(px, py, player.w, player.h);
      ctx.fillStyle = '#000';
      ctx.fillRect(px, py + 18, player.w, 16);
      ctx.fillStyle = '#111';
      ctx.fillRect(px + 6, py + 6, 4,4);
      ctx.fillRect(px + player.w - 12, py + 6, 4,4);
    }
  } else {
    // when blinking off, optionally draw a subtle translucent ghost to indicate position
    ctx.save();
    ctx.globalAlpha = 0.14;
    if(!safeDraw(IMG.avatar, px, py, player.w, player.h)){
      ctx.fillStyle = '#fde0c8';
      ctx.fillRect(px, py, player.w, player.h);
    }
    ctx.restore();
  }

  ctx.restore();

  // HUD overlays
  // level intro
  if(levelIntroTimer > 0){
    levelIntroTimer--;
    const alpha = Math.min(1, levelIntroTimer / 160);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(canvas.width/2 - 170, 40, 340, 60);
    ctx.fillStyle = '#fff';
    ctx.font = '16px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(levelIntroText, canvas.width/2, 78);
    ctx.restore();
  }

  // draw hearts count small on canvas right
  ctx.font = '14px system-ui';
  ctx.fillStyle = '#111';
  ctx.textAlign = 'right';
  ctx.fillText(`Corazones: ${heartsCollected}`, canvas.width - 14, 34);
}

// victory
function showVictory() {
  // Detenemos el bucle del juego para evitar que el fondo siga moviéndose
  window.__GAME_OVER = true;

  // pause bg music when showing overlays so SFX remain distinct and music doesn't clash
  try { if (IMG.bgMusic) { IMG.bgMusic.pause(); IMG.bgMusic.currentTime = 0; } } catch(e){}

  // Ensure victory sound is reset and played immediately (explicit volume/loop settings)
  try {
    if (IMG.victorySound) {
      IMG.victorySound.pause();
      IMG.victorySound.currentTime = 0;
      IMG.victorySound.volume = 0.95;
      IMG.victorySound.loop = false;
      IMG.victorySound.play().catch((err)=>{ /* playback may be blocked until gesture; ignore */ });
    }
  } catch(e){}

  const winOverlay = document.createElement('div');
  winOverlay.className = 'victoryScreen';

  // Estructura actualizada para coincidir con el CSS responsivo
  winOverlay.innerHTML = `
    <div class="victoryScrollWrap">
      <div class="scroll">
        <div class="scrollHandles left" aria-hidden="true"></div>
        <div class="scrollBody" role="dialog" aria-live="polite">
          <div class="scrollText">
            <div class="title">¡Felicidades mi amor!</div>
            <div class="message">
              Gracias por estos 9 meses increíbles. Eres la persona más hermosa y el hombre más maravilloso de toda la galaxia.
            </div>
            <div class="te-amo">¡TE AMOOOOOOOOO!</div>
          </div>
        </div>
        <div class="scrollHandles right" aria-hidden="true"></div>
      </div>

      <div class="playAgainWrap">
        <button id="playAgainBtn" class="playAgainBtn" aria-label="Play again">
          <div class="playHeart" aria-hidden="true"></div>
          <span>PLAY AGAIN</span>
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(winOverlay);

  // Configuración del botón de reinicio
  const btn = document.getElementById('playAgainBtn');
  if (btn) {
    btn.addEventListener('click', () => {
      // play small click before restarting
      try {
        if (IMG.startClick) {
          IMG.startClick.currentTime = 0;
          IMG.startClick.play().catch(()=>{});
        }
      } catch(e){}

      // Efecto visual de salida antes de recargar
      winOverlay.style.transition = 'opacity 220ms linear';
      winOverlay.style.opacity = '0';
      setTimeout(() => location.reload(), 220);
    });
  }
}

/* Game Over overlay simplified to only display the provided gameover image and the play-again button.
   Also prevent the game loop from continuing and avoid creating multiple overlays. */
function showGameOver(){
  // prevent duplicate overlays / stop game updates
  if (window.__GAME_OVER) return;
  window.__GAME_OVER = true;

  // pause bg music when game over is shown so it doesn't overlap restart UI SFX
  try { if (IMG.bgMusic) { IMG.bgMusic.pause(); IMG.bgMusic.currentTime = 0; } } catch(e){}
  // play the dedicated game over jingle if available
  try { if (IMG.gameOverSound) { IMG.gameOverSound.currentTime = 0; IMG.gameOverSound.play().catch(()=>{}); } } catch(e){}

  const ov = document.createElement('div');
  ov.className = 'victoryScreen';
  // only the provided gameover image and the play-again button are shown
  const imgHtml = (IMG.gameover && IMG.gameover.complete) ?
    `<img src="${IMG.gameover.src}" alt="Game Over" style="max-width:88%; height:auto; image-rendering: pixelated; display:block; margin:0 auto 12px;">` :
    `<div style="color:#fff; font-size:18px; text-align:center; margin-bottom:12px;">Game Over</div>`;

  ov.innerHTML = `
    <div style="display:flex; flex-direction:column; align-items:center; gap:8px; padding:18px 22px; text-align:center;">
      ${imgHtml}
      <div class="playAgainWrap" style="justify-content:center; margin-top:6px;">
        <button id="playAgainBtn" class="playAgainBtn" aria-label="Play again">
          <span class="playHeart" aria-hidden="true"></span>
          <span>PLAY AGAIN</span>
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(ov);

  const btn = document.getElementById('playAgainBtn');
  if(btn){
    btn.addEventListener('click', ()=>{
      // play small click before restarting
      try {
        if (IMG.startClick) {
          IMG.startClick.currentTime = 0;
          IMG.startClick.play().catch(()=>{});
        }
      } catch(e){}

      ov.style.transition = 'opacity 220ms linear';
      ov.style.opacity = '0';
      setTimeout(()=> location.reload(), 220);
    });
  }
}

// Controls
addEventListener('keydown', (e)=>{ keys[e.key] = true; });
addEventListener('keyup', (e)=>{ keys[e.key] = false; });

// Touch buttons
const btnLeft = document.getElementById('left');
const btnRight = document.getElementById('right');
const btnJump = document.getElementById('jump');

function bindTouch(btn, prop){
  btn.addEventListener('touchstart', (e)=>{ e.preventDefault(); touchState[prop]=true; });
  btn.addEventListener('touchend', (e)=>{ e.preventDefault(); touchState[prop]=false; });
  btn.addEventListener('mousedown', (e)=>{ e.preventDefault(); touchState[prop]=true; });
  btn.addEventListener('mouseup', (e)=>{ e.preventDefault(); touchState[prop]=false; });
  btn.addEventListener('mouseleave', (e)=>{ e.preventDefault(); touchState[prop]=false; });
}
bindTouch(btnLeft,'left');
bindTouch(btnRight,'right');
bindTouch(btnJump,'jump');

// Prevent scrolling on touch
document.body.addEventListener('touchmove', (e)=>{ e.preventDefault(); }, {passive:false});

/* Show start screen and bind the Iniciar button to begin the game */
const startScreen = document.getElementById('startScreen');
const startBtn = document.getElementById('startBtn');

function beginGame(){
  // hide start UI
  if(startScreen && startScreen.parentNode) {
    startScreen.parentNode.removeChild(startScreen);
    // remove starting state so HUD becomes visible once the game begins
    document.body.classList.remove('starting');
  }

  // play small start click SFX to confirm the button press
  try {
    if (IMG.startClick) {
      IMG.startClick.currentTime = 0;
      IMG.startClick.play().catch(()=>{});
    }
  } catch(e){}

  // try to unlock audio context by playing & pausing the jump sound on the user's gesture
  try {
    if (IMG.jumpSound) {
      IMG.jumpSound.volume = 0.9;
      // small play/pause to allow future playback without user gesture restrictions
      IMG.jumpSound.play().then(()=>{ IMG.jumpSound.pause(); IMG.jumpSound.currentTime = 0; }).catch(()=>{/* ignore */});
    }
    // Start background music (low volume, loop). If playback is blocked it will be ignored.
    if (IMG.bgMusic) {
      IMG.bgMusic.play().catch(()=>{ /* autoplay might be blocked; it's OK */ });
    }
  } catch(e){}

  // initialize first level and start loop
  startLevel(0);
  last = performance.now();
  requestAnimationFrame(loop);
  // remove listener to avoid duplicate
  startBtn.removeEventListener('click', beginGame);
}

// Ensure button exists and bind; if not, start immediately as fallback
if(startBtn){
  startBtn.addEventListener('click', beginGame);
} else {
  // fallback (shouldn't happen)
  startLevel(0);
  requestAnimationFrame(loop);
}

// Quick debug: bind the "Ir a victoria" button to show the victory overlay immediately
const forceWinBtn = document.getElementById('forceWinBtn');
if (forceWinBtn) {
  forceWinBtn.addEventListener('click', (e) => {
    e.preventDefault();
    // If game hasn't started, ensure the victory overlay still displays properly
    showVictory();
  });
}