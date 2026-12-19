(function (ns) {
  "use strict";

  var C = ns.Config;
  var TILE = C.TILE;
  var COLS = C.COLS;
  var ROWS = C.ROWS;
  var SCALE = C.RENDER_SCALE || 2;


  var ZOOM_LEVELS = [1.0, 0.9, 0.82, 0.75];
  var viewZoom = 1.0;
  try {
    var savedZoom = parseFloat(localStorage.getItem('zx_view_zoom'));
    if (savedZoom >= 0.6 && savedZoom <= 1.0) viewZoom = savedZoom;
  } catch (e) {}


  // ===== НАСТРОЙКИ ВИДА =====
  // 
  // 
  // 
  var CHEST_GLOW = 0.45; // яркость сундуков: 0..1
  var BG_DIM = 0.4;     // приглушить фон: 0 — нет, 0.5 — сильно
  var TILE_GLOW = 0.5;  // самосвечение блоков, лестниц и цепей: 0..1
  var EDGE_LIGHT = 0.7; // светлая кромка там, где можно стоять: 0..1

  var HERO_SIZE = 28; // фигурка ~24px (ровно 1 блок)
  var BOT_SIZE = 28;
  var ROPE_GRIP = 48; // положение кистей в клетке 128 (ряд ROPE)

  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');
  
function resize() {
    var wrapper = document.getElementById('game-wrapper');
    var ww = wrapper.clientWidth || window.innerWidth;
    var wh = wrapper.clientHeight || window.innerHeight;
    var topGap = (viewZoom < 0.99) ? 8 : 0;
    var fitScale = Math.min(ww / C.BASE_W, (wh - topGap) / C.BASE_H) * viewZoom;
    canvas.width = C.BASE_W * SCALE;
    canvas.height = C.BASE_H * SCALE;
    canvas.style.width = Math.floor(C.BASE_W * fitScale) + 'px';
    canvas.style.height = Math.floor(C.BASE_H * fitScale) + 'px';
    canvas.style.marginTop = topGap + 'px';
    ctx.imageSmoothingEnabled = true;
  }
  // function resize() {
  //   var wrapper = document.getElementById('game-wrapper');
  //   var ww = wrapper.clientWidth || window.innerWidth;
  //   var wh = wrapper.clientHeight || window.innerHeight;
  //   var fitScale = Math.min(ww / C.BASE_W, wh / C.BASE_H);
  //   canvas.width = C.BASE_W * SCALE;
  //   canvas.height = C.BASE_H * SCALE;
  //   canvas.style.width = Math.floor(C.BASE_W * fitScale) + 'px';
  //   canvas.style.height = Math.floor(C.BASE_H * fitScale) + 'px';
  //   ctx.imageSmoothingEnabled = true;
  // }

  function showToast(text) {
    var el = document.getElementById('toast-msg');
    el.textContent = text;
    el.style.display = 'block';
    clearTimeout(el._timer);
    el._timer = setTimeout(function () { el.style.display = 'none'; }, 2000);
  }

  function padZero(num, len) {
    var s = String(Math.max(0, num));
    while (s.length < len) s = '0' + s;
    return s;
  }

  function pickTileVariant(list, c, r, rareChance) {
    if (!list || list.length === 0) return null;
    if (list.length === 1) return list[0];
    var h = ((c * 73 + r * 37) ^ (c >> 1) ^ (r << 1)) & 0x7fffffff;
    if (rareChance) {
      // Основной спрайт (row 0) ставится в (1 - rareChance) случаев,
      // а в редких случаях берётся один из нижних декоративных (row 1..N-1)
      if ((h % 100) >= rareChance) return list[0];
      return list[1 + ((h >> 7) % (list.length - 1))];
    }
    return list[h % list.length];
  }

  // function pickTileVariant(list, c, r) {
  //   if (!list || list.length === 0) return null;
  //   if (list.length === 1) return list[0];
  //   var h = ((c * 73 + r * 37) ^ (c >> 1) ^ (r << 1)) & 0x7fffffff;
  //   return list[h % list.length];
  // }

  function blit(ref, dx, dy, dw, dh) {
    if (!ref || !ref.img) return;
    ctx.drawImage(ref.img, ref.sx, ref.sy, ref.sw, ref.sh, dx, dy, dw, dh);
  }

  // статичный слой плиток: перерисовывается только когда меняется карта
  var layer = document.createElement('canvas');
  var lg = layer.getContext('2d');
  var layerKey = '';
  var bright = document.createElement('canvas'); // те же блоки без теней, поверх света
  var bg2 = bright.getContext('2d');

  function drawTiles(grid, sprites) {
    var key = SCALE + ':' + grid.join('|');
    if (key === layerKey) return;
    layerKey = key;
    layer.width = C.PLAY_W * SCALE;
    layer.height = C.PLAY_H * SCALE;
    lg.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    bright.width = layer.width;
    bright.height = layer.height;
    bg2.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    var names = { 1: 'snowBrick', 2: 'ladder', 3: 'solidStone', 4: 'chainBar', 6: 'brickAlt' };
    for (var pass = 0; pass < 2; pass++) {
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var t = grid[r][c];
          if (!names[t]) continue;
          var x = c * TILE, y = r * TILE;
          if (pass === 0) {
            if (t !== 4 && t !== 2) { lg.fillStyle = 'rgba(0,0,12,0.45)'; lg.fillRect(x + 5, y + 6, TILE, TILE); }
            continue;
          }
          var chance = 0;
          if (t === 4) chance = C.CHAIN_DECOR_CHANCE || 0;
          else if (t === 2) chance = C.LADDER_DECOR_CHANCE || 0;
          var ref = pickTileVariant(sprites[names[t]], c, r, chance);
          lg.drawImage(ref.img, ref.sx, ref.sy, ref.sw, ref.sh, x, y, TILE, TILE);
          bg2.drawImage(ref.img, ref.sx, ref.sy, ref.sw, ref.sh, x, y, TILE, TILE);
          var solid = t === 1 || t === 3 || t === 6;
          if (solid && r > 0) {
            var above = grid[r - 1][c];
            if (above !== 1 && above !== 3 && above !== 6) {
              bg2.fillStyle = 'rgba(225,248,255,' + EDGE_LIGHT + ')';
              bg2.fillRect(x, y, TILE, 2);
            }
          }
        }
      }
    }
  }

  function drawSpriteFlipped(ref, x, y, w, h, flip) {
    if (!ref || !ref.img) return;
    if (!flip) {
      blit(ref, x, y, w, h);
      return;
    }
    ctx.save();
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    blit(ref, 0, 0, w, h);
    ctx.restore();
  }

  function heroRowFor(p, state, input) {
    var counts = C.HERO_ATLAS.counts;
    var now = Date.now();

    function loop(row, t) { return { row: row, frame: Math.floor(t * counts[row]) % counts[row] }; }
    function once(row, t) { return { row: row, frame: Math.floor(t * counts[row]) }; }

    if (state.gameState === 'DEAD') return once(7, p.deathT / 0.6);

    var n = counts[6], charge = Math.round(n * 5 / 8);
    if (p.bigBeamTimer > 0) {
      return { row: 6, frame: charge + Math.floor((0.45 - p.bigBeamTimer) / 0.45 * (n - charge)) };
    }
    if (input.digHeld && input.digHoldTime > 0.12 && state.bigfire > 0 && !input.digTriggered) {
      return { row: 6, frame: Math.min(charge - 1, Math.floor(input.digHoldTime / 0.42 * charge)) };
    }
    if (p.digAnimTimer > 0) return once(5, (0.22 - p.digAnimTimer) / 0.22);

    if (p.state === 'FALL') return loop(4, now / (90 * counts[4]));
    if (p.state === 'ROPE') return loop(3, p.animTimer / 8);
    if (p.state === 'CLIMB') return loop(2, p.animTimer / 8);
    if (p.state === 'RUN') return loop(1, p.animTimer / 16);
    return loop(0, now / 1200);
  }

  function drawPlayer(player, state, input) {
    var frames = ns.Assets.getHeroFrames();
    var px = Math.floor(player.x), py = Math.floor(player.y);
    if (frames) {
      var hr = heroRowFor(player, state, input);
      var idx = Math.max(0, Math.min(frames[hr.row].length - 1, hr.frame));
      var size = HERO_SIZE, x = px + 12 - size / 2, y = py + 24 - size * 124 / 128;
      if (hr.row === 3) y = py + 12 - size * ROPE_GRIP / 128;
      aura('90,200,255', px + 12, y + size * 0.55);
      var flip = player.dir < 0;
      var rim = ns.Assets.getHeroRimFrames()[hr.row][idx];
      ctx.globalAlpha = 1;
      drawSpriteFlipped(rim, x - 1, y, size, size, flip);
      drawSpriteFlipped(rim, x + 1, y, size, size, flip);
      drawSpriteFlipped(rim, x, y - 1, size, size, flip);
      drawSpriteFlipped(rim, x, y + 1, size, size, flip);
      ctx.globalAlpha = 1;
      drawSpriteFlipped(frames[hr.row][idx], x, y, size, size, flip);
    } else {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(px + 6, py + 4, 12, 20);
    }
    if (player.bigBeamTimer > 0) {
      var a = Math.min(1, player.bigBeamTimer * 2.5), len = TILE * 4.5;
      var bx = player.dir > 0 ? px + 24 : px - len;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(56,189,248,' + a * 0.5 + ')';
      ctx.fillRect(bx, py + 6, len, 12);
      ctx.fillStyle = 'rgba(224,242,254,' + a + ')';
      ctx.fillRect(bx, py + 10, len, 4);
      ctx.restore();
    }
  }

  function drawEnemy(e) {
    var px = Math.floor(e.x);
    var py = Math.floor(e.y);
    var enemyFrames = ns.Assets.getEnemyFrames();
    var sprites = ns.Assets.getSprites();

    if (enemyFrames) {
      var list = enemyFrames.walk;
      var fps = 12;

      if (ns.waiting || e.state === 'IDLE') {
        list = enemyFrames.idle;
        fps = 10;
      } else if ((e.trappedTimer > 0 && !e.holeMoving) || e.state === 'TRAPPED') {
        list = enemyFrames.trapped;
        fps = 4;
      } else if (e.state === 'FALL') {
        list = enemyFrames.fall;
        fps = 8;
      } else if (e.state === 'ROPE') {
        list = enemyFrames.rope;
        fps = 10;
      } else if (e.state === 'CLIMB') {
        list = enemyFrames.climb;
        fps = 10;
      } else if (e.aggro && enemyFrames.attack) {
        list = enemyFrames.attack;
        fps = 16;
      }

      var t = (ns.waiting || e.state === 'IDLE' || e.state === 'FALL')
        ? (Date.now() / 1000) * fps
        : (e.animTimer / 8) * fps;
      var fr = list[Math.floor(t) % list.length];

      var rimRef = { img: enemyFrames.rim, sx: fr.sx, sy: fr.sy, sw: fr.sw, sh: fr.sh };
      var ex = px + 12 - BOT_SIZE / 2;
      var ey = py + 24 - BOT_SIZE * 124 / 128;

      if (!ns.waiting && e.state === 'ROPE') {
        ey = py + 12 - BOT_SIZE * 16 / 128;
      }

      aura('255,70,70', px + 12, ey + BOT_SIZE * 0.55);
      ctx.globalAlpha = 1;
      drawSpriteFlipped(rimRef, ex - 1, ey, BOT_SIZE, BOT_SIZE, e.dir < 0);
      drawSpriteFlipped(rimRef, ex + 1, ey, BOT_SIZE, BOT_SIZE, e.dir < 0);
      drawSpriteFlipped(rimRef, ex, ey - 1, BOT_SIZE, BOT_SIZE, e.dir < 0);
      ctx.globalAlpha = 1;
      drawSpriteFlipped(fr, ex, ey, BOT_SIZE, BOT_SIZE, e.dir < 0);
      if (e.hasChest) {
        var chestIcon = pickTileVariant(sprites.chest, 0, 0);
        if (chestIcon) blit(chestIcon, px + 4, ey - 12, 16, 16);
      }
      return;
    }

    ctx.fillStyle = '#ea580c'; ctx.fillRect(px + 7, py + 3, 10, 7);
    ctx.fillStyle = '#c2410c'; ctx.fillRect(px + 6, py + 10, 12, 8);
    ctx.fillStyle = '#431407'; ctx.fillRect(px + 7, py + 18, 4, 6); ctx.fillRect(px + 13, py + 18, 4, 6);
    if (e.hasChest) { ctx.fillStyle = '#f59e0b'; ctx.fillRect(px + 7, py - 6, 10, 7); }
  }

  function drawGarland(bulbs) {
    var list = ns.Lighting.getGarlands();
    var isFairy = (ns.Lighting.getGarlandStyle && ns.Lighting.getGarlandStyle() === 'fairy');
    var i, n, x;

    // Провод гирлянды
    ctx.fillStyle = isFairy ? '#0f291e' : '#14532d';
    var sagAmp = isFairy ? 6 : 5;
    var stepX = isFairy ? 2 : 3;
    var wireW = isFairy ? 2 : 3;
    var wireH = isFairy ? 1 : 2;

    for (n = 0; n < list.length; n++) {
      var startX = list[n].startCol * TILE;
      var endX = (list[n].endCol + 1) * TILE;
      var baseY = list[n].row * TILE + 1;
      for (x = startX; x < endX; x += stepX) {
        var sag = Math.round(Math.sin((x - startX) / (endX - startX) * Math.PI) * sagAmp);
        ctx.fillRect(x, baseY + sag, wireW, wireH);
      }
    }

    // Огоньки
    for (i = 0; i < bulbs.length; i++) {
      var b = bulbs[i];
      if (b.style === 'fairy') {
        var a = b.alpha;
        // крошечный цоколь на проводе
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(b.px, b.py - 1, 2, 1);

        // мягкий цветной ореол вокруг диода
        if (a > 0.25) {
          ctx.globalAlpha = 0.28 * a;
          ctx.fillStyle = b.color.hex;
          ctx.fillRect(b.px - 2, b.py - 1, 6, 5);
        }

        // сам мини-огонёк 2x2
        ctx.globalAlpha = 0.2 + 0.8 * a;
        ctx.fillStyle = b.color.hex;
        ctx.fillRect(b.px, b.py, 2, 2);

        // яркая белая сердцевина при пике яркости
        if (a > 0.65) {
          ctx.globalAlpha = (a - 0.65) * 2.8;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(b.px, b.py, 1, 1);
        }
      } else {
        // Старая гирлянда (без изменений)
        ctx.fillStyle = b.color.hex;
        ctx.globalAlpha = 0.3;
        ctx.fillRect(b.px - 3, b.py - 2, 8, 8);
        ctx.globalAlpha = 1;
        ctx.fillRect(b.px - 1, b.py, 4, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(b.px, b.py + 1, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawChests(timeSec) {
    var grid = ns.World.getGrid();
    var sprites = ns.Assets.getSprites();
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        if (grid[r][c] !== 5) continue;
        var bob = Math.round(Math.sin(timeSec * 4 + c));
        var cx = c * TILE;
        var cy = r * TILE + bob;
        aura('255,210,60', cx + 12, cy + 12);
        var chest = pickTileVariant(sprites.chest, c, r);
        blit(chest, cx, cy, TILE, TILE);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = CHEST_GLOW * (0.9 + 0.1 * Math.sin(timeSec * 4 + c));
        blit(chest, cx, cy, TILE, TILE);
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = CHEST_GLOW;
        aura('255,240,200', cx + 12, cy + 12);
        aura('255,210,60', cx + 12, cy + 12);
        ctx.restore();
      }
    }
  }

  function drawGift(x, y, n) {
    var box = ['#dc2626', '#16a34a', '#7c3aed'][n % 3];
    ctx.fillStyle = box; ctx.fillRect(x + 4, y + 12, 16, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + 16, y + 12, 4, 12);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(x + 10, y + 12, 3, 12); ctx.fillRect(x + 3, y + 11, 18, 3);
    ctx.fillRect(x + 7, y + 8, 4, 3); ctx.fillRect(x + 13, y + 8, 4, 3);
  }

  function drawLevel(timeSec, bulbs) {
    var grid = ns.World.getGrid();
    var sprites = ns.Assets.getSprites();
    var holes = ns.World.getHoles();

    drawTiles(grid, sprites);
    ctx.drawImage(layer, 0, 0, C.PLAY_W, C.PLAY_H);
    for (var h = 0; h < holes.length; h++) {
      var hole = holes[h];
      if (hole.timer < 1.5 && Math.floor(timeSec * 10) % 2 === 0) {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.35)';
        ctx.fillRect(hole.x * TILE + 2, hole.y * TILE + 15, 20, 8);
      }
    }
  }

  var DECOR_COL = {
    tree: 0,
    lantern: 1
    // fire: 2,
    // crystalB: 3
  };

  function drawDecor(timeSec) {
    var decorCells = ns.Assets.getDecorCells();
    if (!decorCells) return;
    var items = ns.Lighting.getDecorItems();

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var dx = it.c * TILE;
      var dy = (it.r + 1) * TILE - 32;

      if (it.kind === 'gift') {
        drawGift(dx, it.r * TILE, i);
        continue;
      }

      var col = DECOR_COL[it.kind];
      var frames = (col !== undefined) ? decorCells[col] : null;
      if (!frames || frames.length === 0) continue;

      var fps = (it.kind === 'fire') ? 9 : 4;
      var frameIdx = Math.floor(timeSec * fps + it.phase * 7) % frames.length;
      blit(frames[frameIdx], dx, dy, 32, 32);
    }
  }

  function drawEffects() {
    var particles = ns.World.getParticles();
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), p.size, p.size);
    }

    var snowflakes = ns.World.getSnowflakes();
    for (var s = 0; s < snowflakes.length; s++) {
      var f = snowflakes[s];
      var fx = Math.floor(f.x);
      var fy = Math.floor(f.y);
      ctx.fillStyle = f.color || 'rgba(255, 255, 255, 0.85)';
      if (f.leaf) {
        var sz = f.size;
        var flip = Math.sin(f.phase) > 0;
        ctx.fillRect(fx, fy, sz, sz);
        ctx.fillRect(flip ? fx + sz : fx - sz, fy + sz, sz, sz);
      } else {
        ctx.fillRect(fx, fy, f.size, f.size);
      }
    }

    // var snowflakes = ns.World.getSnowflakes();
    // ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    // for (var s = 0; s < snowflakes.length; s++) {
    //   var f = snowflakes[s];
    //   ctx.fillRect(Math.floor(f.x), Math.floor(f.y), f.size, f.size);
    // }
  }

  var auras = {};

  function aura(rgb, x, y) {
    if (!auras[rgb]) {
      var c = document.createElement('canvas');
      c.width = c.height = 48;
      var g = c.getContext('2d');
      var gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      gr.addColorStop(0, 'rgba(' + rgb + ',0.55)');
      gr.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 48, 48);
      auras[rgb] = c;
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(auras[rgb], x - 24, y - 24);
    ctx.restore();
  }

  function drawHUD(state, levelNum) {
    var hudY = C.PLAY_H;
    var chests = ns.World.getChestStats();
    ctx.fillStyle = '#060913';
    ctx.fillRect(0, hudY, C.BASE_W, C.HUD_H);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, hudY, C.BASE_W, 2);
    ctx.font = "bold 16px 'Courier New', monospace";
    ctx.textBaseline = 'middle';
    var textY = hudY + 14;

    function drawPair(label, valStr, xPos) {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(label, xPos, textY);
      var lw = ctx.measureText(label).width;
      ctx.fillStyle = '#fde047';
      ctx.fillText(valStr, xPos + lw + 6, textY);
      return xPos + lw + 6 + ctx.measureText(valStr).width + 22;
    }

    var nx = 34;
    nx = drawPair('SCORE', padZero(state.score, 7), nx);
    nx = drawPair('LIVES', padZero(state.lives, 2), nx);
    nx = drawPair('CHESTS', padZero(chests.collected, 2) + '/' + padZero(chests.total, 2), nx);
    nx = drawPair('BIGFIRE', padZero(state.bigfire, 2), nx);
    drawPair('LEVEL', padZero(levelNum, 3), nx);
  }

  var lastT = 0, sum = 0, count = 0;

  function autoQuality(t) {
    var d = t - lastT;
    lastT = t;
    if (d <= 0 || d > 0.2) return;
    sum += d;
    if (++count < 120) return;
    if (sum / count > 0.026 && SCALE > 1) { SCALE -= 0.5; resize(); }
    sum = 0; count = 0;
  }

  function renderFrame(timeSec, bulbs, state, levelNum) {
    autoQuality(timeSec);
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(ns.Assets.getBgCanvas(), 0, 0, C.PLAY_W, C.PLAY_H);
    ctx.fillStyle = 'rgba(4, 8, 28, ' + BG_DIM + ')';
    ctx.fillRect(0, 0, C.PLAY_W, C.PLAY_H);
    drawLevel(timeSec, bulbs);

    ns.Lighting.render(ctx, bulbs);
    ctx.globalAlpha = TILE_GLOW;
    ctx.drawImage(bright, 0, 0, C.PLAY_W, C.PLAY_H);
    ctx.globalAlpha = 1;
    drawGarland(bulbs);
    drawDecor(timeSec);
    drawChests(timeSec);
    if (ns.Particles) ns.Particles.volcanoes(ctx, timeSec, levelNum);
    var enemies = ns.Enemies.getAll();
    for (var i = 0; i < enemies.length; i++) {
      if (enemies[i].respawnTimer <= 0) drawEnemy(enemies[i]);
    }

    drawPlayer(ns.Player.get(), state, ns.Input.get());

    drawEffects();
    if (ns.Particles) ns.Particles.sparks(ctx, timeSec);
    if (ns.Particles && ns.Particles.exit) ns.Particles.exit(ctx, timeSec);
    drawHUD(state, levelNum);
  }

function setupModal(callbacks) {
    var overlay = document.getElementById('modal-overlay');
    var gridEl = document.getElementById('level-select-grid');
    var btnLight = document.getElementById('btn-toggle-light');
    var btnZoom = document.getElementById('btn-view-zoom');
    var btnSound = document.getElementById('btn-toggle-sound');

    function renderLevelChips() {
      gridEl.innerHTML = '';
      var total = ns.Levels.count();
      var current = callbacks.getCurrentLevelIdx();
      var maxUnlocked = callbacks.getMaxUnlockedIdx ? callbacks.getMaxUnlockedIdx() : (total - 1);

      for (var i = 0; i < total; i++) {
        (function (idx) {
          var lvl = ns.Levels.get(idx).data;
          var isLocked = !window.ZX_UNLOCK_ALL && idx > maxUnlocked;
          var chip = document.createElement('div');
          chip.className = 'lvl-chip' + (idx === current ? ' current' : '') + (isLocked ? ' locked' : '');
          chip.textContent = (isLocked ? '🔒 ' : 'LEVEL ') + padZero(lvl.num, 3);
          chip.onclick = function () {
            var ok = callbacks.onSelectLevel(idx);
            if (ok !== false) {
              overlay.style.display = 'none';
            }
          };
          gridEl.appendChild(chip);
        })(i);
      }
    }

    // Хук для мгновенной перерисовки сетки из index.html и main.js
    ns.refreshLevelGrid = renderLevelChips;

    if (btnZoom) {
      btnZoom.textContent = 'ZOOM: ' + Math.round(viewZoom * 100) + '%';
      btnZoom.onclick = function () {
        var curIdx = 0;
        for (var z = 0; z < ZOOM_LEVELS.length; z++) {
          if (Math.abs(ZOOM_LEVELS[z] - viewZoom) < 0.02) { curIdx = z; break; }
        }
        viewZoom = ZOOM_LEVELS[(curIdx + 1) % ZOOM_LEVELS.length];
        btnZoom.textContent = 'ZOOM: ' + Math.round(viewZoom * 100) + '%';
        try { localStorage.setItem('zx_view_zoom', String(viewZoom)); } catch (e) {}
        resize();
      };
    }

    document.getElementById('btn-pause').onclick = function () {
      callbacks.onPause();
      renderLevelChips();
      overlay.style.display = 'flex';
    };
    document.getElementById('btn-resume').onclick = function () {
      overlay.style.display = 'none';
      callbacks.onResume();
    };
    document.getElementById('btn-restart').onclick = function () {
      overlay.style.display = 'none';
      callbacks.onRestart();
    };

    if (btnLight) {
      btnLight.onclick = function () {
        var isOn = ns.Lighting.toggle();
        btnLight.textContent = isOn ? 'LIGHT: ON' : 'LIGHT: OFF';
        ns.Input.setClass(btnLight, 'light-on', isOn);
      };
    }

    if (btnSound && ns.Sound) {
      var sOn = ns.Sound.isEnabled();
      btnSound.textContent = sOn ? 'SFX: ON' : 'SFX: OFF';
      ns.Input.setClass(btnSound, 'light-on', sOn);
      btnSound.onclick = function () {
        var next = ns.Sound.toggle();
        btnSound.textContent = next ? 'SFX: ON' : 'SFX: OFF';
        ns.Input.setClass(btnSound, 'light-on', next);
      };
    }
  }

  ns.Renderer = {
    resize: resize,
    showToast: showToast,
    renderFrame: renderFrame,
    setupModal: setupModal,
    resetLayer: function () { layerKey = ''; }
  };
})(window.ZXXmas = window.ZXXmas || {});