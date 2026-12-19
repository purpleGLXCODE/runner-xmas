// Частицы: искорки и фонтаны. Подключать в index.html перед renderer.js
(function (ns) {
  "use strict";

  var C = ns.Config;
  var TILE = C.TILE;
  var COLS = C.COLS;
  var ROWS = C.ROWS;

  // ===== НАСТРОЙКИ =====
  // Пресеты: 'fountain' — лёгкий фонтан, 'magic' — магия, 'moths' — мошки парят на месте
  // count/rate: сколько частиц, color: цвет по умолчанию
  var PRESETS = {
    fountain: { rate: 30, vx: 22, vy: 45, vyRand: 45, gravity: 115, life: 0.9, sway: 0, color: '#c77dff' },
    magic:    { rate: 16, vx: 14, vy: 16, vyRand: 14, gravity: -6,  life: 1.6, sway: 26, color: '#4dffb8' },
    moths:    { count: 9, radiusX: 18, radiusY: 12, speed: 1.6, color: '#ffe27a' }
  };

  // свои точки по номеру уровня: [колонка 0-31, ряд 0-21, пресет, цвет (можно не писать)]
  // например: { 2: [[5, 20, 'fountain'], [27, 12, 'moths', '#8fe3ff']] }
  var MAGIC_SPOTS = {};

  // если уровня нет в MAGIC_SPOTS, точки ставятся сами, пресеты идут по кругу
  var AUTO_PRESETS = ['fountain', 'magic', 'moths', 'moths', 'moths'];
  var MAGIC_COUNT = 8;

  // ===== СИЯНИЕ ВЫХОДА (когда собраны все сундуки) =====
  var EXIT = {
    glow: 0.56,        // яркость сияния сверху: 0..0.6 (больше — ярче)
    height: 50,       // как далеко вниз тянется сияние, px
    beam: 0.2,         // яркость столба света над выходом
    rate: 25,          // сколько золотых частиц в секунду
    max: 170,           // всего частиц одновременно
    speed: 26,         // скорость падения
    color: '255,205,80'
  };
  var exitP = [], exitT = 0;

  function drawExit(ctx, timeSec) {
    var dt = Math.min(0.05, Math.max(0, timeSec - (exitT || timeSec)));
    exitT = timeSec;
    if (!ns.World.isExitRevealed()) { exitP.length = 0; return; }

    // где выход: лестница в самой верхней строке
    var grid = ns.World.getGrid(), cols = [], c, i;
    for (c = 0; c < COLS; c++) if (grid[0][c] === 2) cols.push(c);

    var pulse = 0.85 + 0.15 * Math.sin(timeSec * 2.2);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // мягкое сияние по верху экрана
    var g = ctx.createLinearGradient(0, 0, 0, EXIT.height);
    g.addColorStop(0, 'rgba(' + EXIT.color + ',' + (EXIT.glow * pulse) + ')');
    g.addColorStop(1, 'rgba(' + EXIT.color + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, C.PLAY_W, EXIT.height);

    // столб света над самим выходом: видно, куда бежать
    for (i = 0; i < cols.length; i++) {
      var bx = cols[i] * TILE - 12;
      var bg = ctx.createLinearGradient(0, 0, 0, EXIT.height * 1.6);
      bg.addColorStop(0, 'rgba(' + EXIT.color + ',' + (EXIT.beam * pulse) + ')');
      bg.addColorStop(1, 'rgba(' + EXIT.color + ',0)');
      ctx.fillStyle = bg;
      ctx.fillRect(bx, 0, TILE + 24, EXIT.height * 1.6);
    }

    // падающие золотые пиксели: чаще всего возле выхода
    if (exitP.length < EXIT.max && Math.random() < EXIT.rate * dt) {
      var sx = (cols.length && Math.random() < 0.7)
        ? cols[Math.floor(Math.random() * cols.length)] * TILE + Math.random() * TILE
        : Math.random() * C.PLAY_W;
      exitP.push({ x: sx, y: -2, vx: (Math.random() - 0.5) * 8, vy: EXIT.speed * (0.7 + Math.random() * 0.8),
        t: 0, life: 2.2 + Math.random() * 2, size: Math.random() < 0.3 ? 2 : 1,
        color: Math.random() < 0.25 ? '#fff6c8' : '#ffd24a' });
    }
    for (i = exitP.length - 1; i >= 0; i--) {
      var q = exitP[i];
      q.t += dt;
      if (q.t >= q.life) { exitP.splice(i, 1); continue; }
      q.x += (q.vx + Math.sin(q.t * 4 + q.life * 7) * 7) * dt;
      q.y += q.vy * dt;
      var a = Math.min(1, q.t * 4) * (1 - q.t / q.life);
      ctx.fillStyle = q.color;
      ctx.globalAlpha = a * 0.3; ctx.fillRect(Math.round(q.x) - 1, Math.round(q.y) - 1, q.size + 2, q.size + 2);
      ctx.globalAlpha = a; ctx.fillRect(Math.round(q.x), Math.round(q.y), q.size, q.size);
    }
    ctx.restore();
  }

  // ===== пиксельные искорки: взлетают и тают =====
  var SPARKS_MAX = 70; // меньше, если iPad тормозит
  var sparks = [], sparkT = 0;

  function addSpark(x, y, color, vy, life) {
    if (sparks.length >= SPARKS_MAX) return;
    sparks.push({ x: x, y: y, vx: (Math.random() - 0.5) * 8, vy: vy, t: 0, life: life,
      color: color, g: 0, size: Math.random() < 0.25 ? 2 : 1 });
  }

  var spotsFor = null, spots = [];
  var volcanoT = 0;

  function magicSpots(levelNum, grid) {
    if (spotsFor === levelNum) return spots;
    spotsFor = levelNum;
    if (MAGIC_SPOTS[levelNum]) { spots = MAGIC_SPOTS[levelNum]; return spots; }
    var free = [];
    for (var r = 0; r < ROWS - 1; r++) {
      for (var c = 1; c < COLS - 1; c++) {
        if (grid[r][c] === 0 && (grid[r + 1][c] === 1 || grid[r + 1][c] === 3)) free.push([c, r]);
      }
    }
    // одни и те же места при каждом заходе на уровень, подальше друг от друга
    spots = [];
    var seed = levelNum * 97 + 13;
    for (var t = 0; t < 200 && spots.length < MAGIC_COUNT && free.length; t++) {
      seed = (seed * 75 + 74) % 65537;
      var s = free[seed % free.length];
      var near = false;
      for (var i = 0; i < spots.length; i++) {
        if (Math.abs(spots[i][0] - s[0]) + Math.abs(spots[i][1] - s[1]) < 9) near = true;
      }
      if (!near) spots.push(s);
    }
    return spots;
  }

  var volcano = [];
  var volcanoLevel = null;

  function drawMoths(ctx, t, x, y, o, color, seed) {
    for (var m = 0; m < o.count; m++) {
      var ph = seed * 7 + m * 2.4;
      var mx = x + Math.sin(t * o.speed * (0.6 + (m % 3) * 0.25) + ph) * o.radiusX * (0.4 + (m % 4) * 0.2);
      var my = y + Math.cos(t * o.speed * (0.9 + (m % 2) * 0.35) + ph * 1.7) * o.radiusY +
        Math.sin(t * 7 + ph) * 1.5;
      var glow = 0.55 + 0.45 * Math.sin(t * 3 + ph);
      ctx.fillStyle = color;
      ctx.globalAlpha = glow * 0.3;
      ctx.fillRect(Math.round(mx) - 1, Math.round(my) - 1, 4, 4);
      ctx.globalAlpha = 0.4 + glow * 0.6;
      ctx.fillRect(Math.round(mx), Math.round(my), 2, 2);
    }
  }

  function drawVolcanoes(ctx, timeSec, levelNum) {
    var dt = Math.min(0.05, Math.max(0, timeSec - (volcanoT || timeSec)));
    volcanoT = timeSec;
    if (volcanoLevel !== levelNum) { volcanoLevel = levelNum; volcano.length = 0; }
    var grid = ns.World.getGrid();
    var list = magicSpots(levelNum, grid);
    var i, p;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < list.length; i++) {
      var c = list[i][0], r = list[i][1];
      var name = list[i][2] || AUTO_PRESETS[i % AUTO_PRESETS.length];
      var o = PRESETS[name] || PRESETS.fountain;
      var color = list[i][3] || o.color;
      var x = c * TILE + 12, y = (r + 1) * TILE;
      if (name === 'moths') { drawMoths(ctx, timeSec, x, y - 20, o, color, i); continue; }
      if (!grid[r + 1] || !grid[r + 1][c]) continue; // пол выкопан
      var pulse = 0.6 + 0.4 * Math.sin(timeSec * 3 + i * 2);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.18 * pulse; ctx.fillRect(x - 10, y - 6, 20, 6);
      ctx.globalAlpha = 0.45 * pulse; ctx.fillRect(x - 6, y - 4, 12, 4);
      ctx.globalAlpha = 0.9; ctx.fillRect(x - 3, y - 2, 6, 2);
      if (volcano.length < 140 && Math.random() < o.rate * dt) {
        volcano.push({ x: x + (Math.random() - 0.5) * 5, y: y - 3, vx: (Math.random() - 0.5) * o.vx,
          vy: -o.vy - Math.random() * o.vyRand, g: o.gravity, sway: o.sway,
          t: 0, life: o.life + Math.random() * 0.9, color: color });
      }
    }
    for (i = volcano.length - 1; i >= 0; i--) {
      p = volcano[i];
      p.t += dt;
      if (p.t >= p.life) { volcano.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.x += (p.vx + Math.sin(p.t * 6 + p.life * 9) * p.sway) * dt;
      p.y += p.vy * dt;
      ctx.fillStyle = p.t < 0.15 ? '#ffffff' : p.color;
      ctx.globalAlpha = 1 - p.t / p.life;
      var size = p.t < p.life * 0.5 ? 2 : 1;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), size, size);
    }
    ctx.restore();
  }

  function drawSparks(ctx, timeSec) {
    var dt = Math.min(0.05, Math.max(0, timeSec - sparkT));
    sparkT = timeSec;
    var items = ns.Lighting.getDecorItems();
    var i, p;
    // тёплые искры от костров и фонарей
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      var rate = it.kind === 'fire' ? 9 : (it.kind === 'lantern' ? 2 : 0);
      if (Math.random() < rate * dt) {
        addSpark(it.c * TILE + 10 + Math.random() * 10, it.r * TILE + 6,
          Math.random() < 0.5 ? '#ffb347' : '#ffe27a', -14 - Math.random() * 16, 0.8 + Math.random());
      }
    }
    // холодные волшебные огоньки по всей пещере
    if (Math.random() < 10 * dt) {
      addSpark(Math.random() * C.PLAY_W, Math.random() * C.PLAY_H,
        Math.random() < 0.6 ? '#8fe3ff' : '#d9a8ff', -3 - Math.random() * 6, 1.5 + Math.random() * 2);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = sparks.length - 1; i >= 0; i--) {
      p = sparks[i];
      p.t += dt;
      if (p.t >= p.life) { sparks.splice(i, 1); continue; }
      p.x += (p.vx + Math.sin(p.t * 6 + p.life * 9) * 6) * dt;
      p.vy += p.g * dt;
      p.y += p.vy * dt;
      var fade = Math.min(1, p.t * 5) * (1 - p.t / p.life);
      var x = Math.round(p.x), y = Math.round(p.y);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = fade * 0.3; // ореол
      ctx.fillRect(x - 1, y - 1, p.size + 2, p.size + 2);
      ctx.globalAlpha = fade;
      ctx.fillRect(x, y, p.size, p.size);
    }
    ctx.restore();
  }

  ns.Particles = {
    volcanoes: drawVolcanoes,
    sparks: drawSparks,
    exit: drawExit
  };
})(window.ZXXmas = window.ZXXmas || {});
