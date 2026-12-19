(function (ns) {
  "use strict";

  var C = ns.Config;
  var COLS = C.COLS;
  var ROWS = C.ROWS;
  var TILE = C.TILE;

  // ===== НАСТРОЙКИ ГИРЛЯНДЫ =====
  // style: 'fairy' (новая изящная мелкая) | 'classic' (старая крупная)
  // mode (для 'fairy'): 'combo' | 'wave' | 'chase' | 'twinkle' | 'fade' | 'steady'
  var garlandStyle = 'fairy';
  var garlandMode = 'combo';

  var FAIRY_MODES = ['wave', 'chase', 'twinkle', 'fade', 'steady'];

  var enabled = true;

  var lightCanvas = document.createElement('canvas');
  lightCanvas.width = COLS;
  lightCanvas.height = ROWS;
  var lightCtx = lightCanvas.getContext('2d');

  var decorItems = [];
  var decorLights = [];
  var garlands = [];

  function init() {}

  function solid(t) { return t === 1 || t === 3 || t === 6; }

  function setupLevelDecor(grid) {
    // гирлянды под всеми длинными платформами
    garlands = [];
    for (var r = 0; r < ROWS - 1; r++) {
      var start = -1;
      for (var c = 0; c <= COLS; c++) {
        var ok = c < COLS && solid(grid[r][c]) && grid[r + 1][c] === 0;
        if (ok) {
          if (start === -1) start = c;
        } else if (start !== -1) {
          if (c - start >= 7) garlands.push({ row: r + 1, startCol: start, endCol: c - 1 });
          start = -1;
        }
      }
    }
    garlands.sort(function (a, b) { return (b.endCol - b.startCol) - (a.endCol - a.startCol); });
    garlands = garlands.slice(0, 3); // сколько гирлянд на уровне

    decorItems = [];
    decorLights = [];
    var cand = [];
    for (var r2 = 1; r2 < ROWS - 1; r2++) {
      for (var c2 = 1; c2 < COLS - 1; c2++) {
        if (grid[r2][c2] === 0 && grid[r2 - 1][c2] === 0 && solid(grid[r2 + 1][c2])) cand.push({ c: c2, r: r2 });
      }
    }

    // одни и те же места при каждом заходе, не ближе 4 клеток друг к другу
    var plan = ['lantern', 'tree', 'lantern', 'fire', 'tree', 'lantern',
      'lantern', 'tree', 'lantern', 'crystalB'];
    var seed = cand.length * 31 + 7;
    for (var i = 0; i < plan.length && cand.length; i++) {
      for (var tries = 0; tries < 40; tries++) {
        seed = (seed * 75 + 74) % 65537;
        var s = cand[seed % cand.length];
        var near = false;
        for (var j = 0; j < decorItems.length; j++) {
          if (Math.abs(decorItems[j].c - s.c) + Math.abs(decorItems[j].r - s.r) < 4) near = true;
        }
        if (near) continue;
        decorItems.push({ kind: plan[i], c: s.c, r: s.r, phase: i * 0.37 });
        if (plan[i] === 'lantern') decorLights.push({ c: s.c, r: s.r, r_: 255, g_: 180, b_: 60 });
        if (plan[i] === 'fire') decorLights.push({ c: s.c, r: s.r, r_: 255, g_: 120, b_: 40 });
        break;
      }
    }
  }

  function resolveFairyMode(timeSec) {
    if (garlandMode !== 'combo') return garlandMode;
    return FAIRY_MODES[Math.floor(timeSec / 6) % FAIRY_MODES.length];
  }

  function getGarlandBulbs(timeSec) {
    var bulbs = [];
    var palette = C.BULB_PALETTE;

    // 1. Старая гирлянда (оставлена без изменений)
    if (garlandStyle === 'classic') {
      var phase = Math.floor(timeSec * 3.2);
      for (var n = 0; n < garlands.length; n++) {
        var g = garlands[n];
        var startX = g.startCol * TILE;
        var endX = (g.endCol + 1) * TILE;
        var span = endX - startX;
        var idx = 0;
        for (var x = startX + 8; x <= endX - 8; x += 24) {
          var sag = Math.round(Math.sin((x - startX) / span * Math.PI) * 5);
          bulbs.push({
            style: 'classic',
            px: Math.floor(x),
            py: g.row * TILE + 3 + sag,
            idx: idx,
            alpha: 1,
            lit: (idx % 3 === 1),
            color: palette[(idx + n + phase) % palette.length]
          });
          idx++;
        }
      }
      return bulbs;
    }

    // 2. Новая изящная гирлянда (частые мелкие огоньки + режимы контроллера)
    var activeMode = resolveFairyMode(timeSec);
    for (var n2 = 0; n2 < garlands.length; n2++) {
      var g2 = garlands[n2];
      var sX = g2.startCol * TILE;
      var eX = (g2.endCol + 1) * TILE;
      var sp = eX - sX;
      var i2 = 0;

      for (var x2 = sX + 5; x2 <= eX - 5; x2 += 9) {
        var tNorm = (x2 - sX) / sp;
        var sag2 = Math.round(Math.sin(tNorm * Math.PI) * 6);
        var color = palette[(i2 + n2) % palette.length];
        var alpha = 1;

        if (activeMode === 'wave') {
          alpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(timeSec * 5 - i2 * 0.55 + n2));
        } else if (activeMode === 'chase') {
          var step = Math.floor(timeSec * 7) % 3;
          alpha = ((i2 + n2) % 3 === step) ? 1 : 0.18;
        } else if (activeMode === 'twinkle') {
          var h = Math.sin(i2 * 12.9898 + n2 * 78.233) * 43758.5453;
          var rnd = h - Math.floor(h);
          alpha = 0.2 + 0.8 * Math.pow(0.5 + 0.5 * Math.sin(timeSec * (4 + rnd * 5) + rnd * 6.28), 2);
        } else if (activeMode === 'fade') {
          var ch = i2 % 2;
          alpha = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(timeSec * 2.4 + ch * Math.PI));
        }

        bulbs.push({
          style: 'fairy',
          px: Math.floor(x2),
          py: g2.row * TILE + 2 + sag2,
          idx: i2,
          alpha: alpha,
          lit: (i2 % 4 === 1) && alpha > 0.45,
          color: color
        });
        i2++;
      }
    }
    return bulbs;
  }

  var glows = {};
  var hero = null;
  var levelGrid = null;
  var now = 0;

  // мягкое круглое пятно света, создаётся один раз на цвет
  function glow(rgb) {
    if (glows[rgb]) return glows[rgb];
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(' + rgb + ',1)');
    gr.addColorStop(0.4, 'rgba(' + rgb + ',0.5)');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    glows[rgb] = c;
    return c;
  }

  function spot(g, rgb, x, y, radius, alpha) {
    g.globalAlpha = alpha;
    g.drawImage(glow(rgb), x - radius, y - radius, radius * 2, radius * 2);
  }

  function update(timeSec, bulbs, grid, player) {
    now = timeSec;
    levelGrid = grid;
    hero = player;
  }

  function lights(g, bulbs, power, size) {
    var i, b, d;
    for (i = 0; i < bulbs.length; i++) {
      b = bulbs[i];
      if (!b.lit) continue;
      spot(g, b.color.r + ',' + b.color.g + ',' + b.color.b, b.px + 1, b.py + 1, 34 * size, power * (b.alpha || 1));
    }
    for (i = 0; i < decorLights.length; i++) {
      d = decorLights[i];
      var flick = 0.85 + 0.15 * Math.sin(now * 9 + i * 1.7) * Math.sin(now * 4.3 + i);
      spot(g, d.r_ + ',' + d.g_ + ',' + d.b_, d.c * TILE + 12, d.r * TILE + 10, 105 * size * flick, power);
    }
    if (levelGrid) {
      var pulse = 0.85 + 0.15 * Math.sin(now * 5);
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          if (levelGrid[r][c] === 5) {
            spot(g, '255,215,70', c * TILE + 12, r * TILE + 12, 46 * size * pulse, power * 0.95);
          }
        }
      }
    }
    if (hero) {
      spot(g, '255,235,215', hero.x + 12, hero.y + 12, 120 * size, power);
      if (hero.bigGlow > 0) spot(g, '80,190,255', hero.x + 12 + hero.dir * 22, hero.y + 12, 110 * size, power);
    }
  }

  function render(ctx, bulbs) {
    if (!enabled) return;
    var w = C.PLAY_W / 2, h = C.PLAY_H / 2;
    if (lightCanvas.width !== w) { lightCanvas.width = w; lightCanvas.height = h; }
    lightCtx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.globalAlpha = 1;
    lightCtx.fillStyle = '#6674a8';
    lightCtx.fillRect(0, 0, C.PLAY_W, C.PLAY_H);
    lightCtx.globalCompositeOperation = 'lighter';
    lights(lightCtx, bulbs, 0.9, 1);

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(lightCanvas, 0, 0, C.PLAY_W, C.PLAY_H);
    ctx.globalCompositeOperation = 'lighter';
    lights(ctx, bulbs, 0.16, 0.6);
    // тёплые жёлтые пятна от фонарей на стене
    for (var i = 0; i < decorLights.length; i++) {
      var d = decorLights[i];
      spot(ctx, d.r_ + ',' + d.g_ + ',' + d.b_, d.c * TILE + 12, d.r * TILE + 8, 54, 0.32);
    }
    ctx.restore();
  }

  ns.Lighting = {
    init: init,
    setupLevelDecor: setupLevelDecor,
    getGarlandBulbs: getGarlandBulbs,
    getGarlands: function () { return garlands; },
    getDecorItems: function () { return decorItems; },
    setGarlandStyle: function (s) { garlandStyle = s; },
    getGarlandStyle: function () { return garlandStyle; },
    setGarlandMode: function (m) { garlandMode = m; },
    getGarlandMode: function () { return garlandMode; },
    update: update,
    render: render,
    isEnabled: function () { return enabled; },
    toggle: function () { enabled = !enabled; return enabled; }
  };
})(window.ZXXmas = window.ZXXmas || {});