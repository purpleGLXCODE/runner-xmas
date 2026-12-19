(function (ns) {
  "use strict";

  var C = ns.Config;
  var TILE = C.TILE;
  var COLS = C.COLS;
  var ROWS = C.ROWS;

  var grid = [];
  var exitCells = [];
  var exitRevealed = false;
  var totalChests = 0;
  var collectedChests = 0;

  var holes = [];
  var fakeBlocks = [];
  var particles = [];
  var snowflakes = [];

  // function initSnow() {
  //   if (snowflakes.length > 0) return;
  //   for (var s = 0; s < 55; s++) {
  //     snowflakes.push({
  //       x: Math.random() * C.PLAY_W,
  //       y: Math.random() * C.PLAY_H,
  //       speed: 18 + Math.random() * 24,
  //       drift: -8 + Math.random() * 16,
  //       size: Math.random() < 0.35 ? 2 : 1
  //     });
  //   }
  // }
function initSnow() {
    snowflakes = [];
    for (var s = 0; s < 360; s++) {
      var big = Math.random() < 0.25;
      snowflakes.push({
        x: Math.random() * C.PLAY_W,
        y: Math.random() * C.PLAY_H,
        speed: big ? (38 + Math.random() * 28) : (16 + Math.random() * 20),
        drift: -16 + Math.random() * 32,
        sway: 6,
        freq: 1.5,
        phase: Math.random() * 6.28,
        size: big ? (Math.random() < 0.3 ? 3 : 2) : 1,
        color: big ? 'rgba(255, 255, 255, 0.85)' : 'rgba(224, 242, 254, 0.75)',
        leaf: false
      });
    }
  }

  function initAsh() {
    snowflakes = [];
    var ashColors   = ['rgba(180, 185, 195, 0.65)', 'rgba(120, 125, 135, 0.55)'];
    var emberColors = ['rgba(251, 146, 60, 0.95)', 'rgba(239, 68, 68, 0.9)', 'rgba(253, 224, 71, 0.9)'];

    for (var s = 0; s < 520; s++) {
      var ember = Math.random() < 0.65; // 25% горящих угольков
      var up = ember && Math.random() < 0.45; // часть угольков тянет вверх от жара
      snowflakes.push({
        x: Math.random() * C.PLAY_W,
        y: Math.random() * C.PLAY_H,
        speed: up ? -(12 + Math.random() * 18) : (10 + Math.random() * 16),
        drift: -6 + Math.random() * 12,
        sway: 16,
        freq: 1.8,
        phase: Math.random() * 6.28,
        size: Math.random() < 0.35 ? 2 : 1,
        color: ember
          ? emberColors[Math.floor(Math.random() * emberColors.length)]
          : ashColors[Math.floor(Math.random() * ashColors.length)],
        leaf: false
      });
    }
  }

  function initLeaves() {
    snowflakes = [];
    var colors = [
      'rgba(74, 222, 128, 0.85)',
      'rgba(34, 197, 94, 0.85)',
      'rgba(132, 204, 22, 0.85)',
      'rgba(22, 163, 74, 0.85)',
      'rgba(234, 179, 8, 0.8)'
    ];

    for (var s = 0; s < 195; s++) {
      snowflakes.push({
        x: Math.random() * C.PLAY_W,
        y: Math.random() * C.PLAY_H,
        speed: 16 + Math.random() * 18,
        drift: 4 + Math.random() * 10,
        sway: 26,
        freq: 2.0,
        phase: Math.random() * 6.28,
        size: Math.random() < 0.3 ? 1 : 2,
        color: colors[Math.floor(Math.random() * colors.length)],
        leaf: true
      });
    }
  }

  function initMagic() {
    snowflakes = [];
    var colors = [
      'rgba(232, 121, 249, 0.85)',
      'rgba(192, 132, 252, 0.85)',
      'rgba(216, 180, 254, 0.85)',
      'rgba(168, 85, 247, 0.8)',
      'rgba(244, 114, 182, 0.75)'
    ];

    for (var s = 0; s < 240; s++) {
      snowflakes.push({
        x: Math.random() * C.PLAY_W,
        y: Math.random() * C.PLAY_H,
        speed: 10 + Math.random() * 14,
        drift: -4 + Math.random() * 8,
        sway: 20,
        freq: 1.7,
        phase: Math.random() * 6.28,
        size: Math.random() < 0.75 ? 1 : 2, // в основном мини-листики 1px
        color: colors[Math.floor(Math.random() * colors.length)],
        leaf: true
      });
    }
  }

  function initWeather(lvlNum) {
    var w = C.WEATHER || {};
    if (w.ash && w.ash.indexOf(lvlNum) !== -1) initAsh();
    else if (w.leaves && w.leaves.indexOf(lvlNum) !== -1) initLeaves();
    else if (w.magic && w.magic.indexOf(lvlNum) !== -1) initMagic();
    else initSnow();
  }
  function loadFromLevelData(lvlObj) {
    grid = [];
    exitCells = [];
    exitRevealed = false;
    totalChests = 0;
    collectedChests = 0;
    holes = [];
    fakeBlocks = [];
    particles = [];

    var spawnX = 16 * TILE;
    var spawnY = 20 * TILE;
    var enemySpawns = [];

    for (var r = 0; r < ROWS; r++) {
      var rowArr = [];
      var tokens = lvlObj.rows[r].split(';');
      for (var c = 0; c < COLS; c++) {
        var code = parseInt(tokens[c], 10) || 0;
        if (code === 9) {
          spawnX = c * TILE;
          spawnY = r * TILE;
          rowArr.push(0);
        } else if (code === 8) {
          enemySpawns.push({ x: c * TILE, y: r * TILE, col: c, row: r });
          rowArr.push(0);
        } else if (code === 7) {
          exitCells.push({ x: c, y: r });
          rowArr.push(0);
        } else {
          if (code === 5) totalChests++;
          rowArr.push(code);
        }
      }
      grid.push(rowArr);
    }

    // initSnow();
    initWeather(lvlObj.num);
    return {
      playerSpawn: { x: spawnX, y: spawnY },
      enemySpawns: enemySpawns
    };
  }

  function getTile(tx, ty) {
    if (tx < 0 || tx >= COLS || ty < 0 || ty >= ROWS) return 3;
    return grid[ty][tx];
  }

  function setTile(tx, ty, val) {
    if (tx >= 0 && tx < COLS && ty >= 0 && ty < ROWS) {
      grid[ty][tx] = val;
    }
  }

  function isSolid(tx, ty) {
    var t = getTile(tx, ty);
    return t === 1 || t === 3;
  }

  function isSupportTile(tx, ty) {
    var t = getTile(tx, ty);
    return t === 1 || t === 3 || t === 6;
  }

  function isHoleAt(tx, ty) {
    for (var i = 0; i < holes.length; i++) {
      if (holes[i].x === tx && holes[i].y === ty) return true;
    }
    return false;
  }

  function digBlock(tx, ty) {
    var block = getTile(tx, ty);
    var above = getTile(tx, ty - 1);
    if ((block === 1 || block === 6) && above !== 1 && above !== 3 && above !== 2) {
      grid[ty][tx] = 0;
      holes.push({ x: tx, y: ty, timer: C.HOLE_DURATION });
      spawnSparkles(tx * TILE + 12, ty * TILE + 8, '#fb923c', 12);
      return true;
    }
    return false;
  }

  function triggerFakeBlock(tx, ty) {
    if (getTile(tx, ty) !== 6) return;
    grid[ty][tx] = 0;
    fakeBlocks.push({ x: tx, y: ty, timer: C.FAKE_BLOCK_DURATION });
    spawnSparkles(tx * TILE + 12, ty * TILE + 12, '#bae6fd', 10);
  }

  function collectChestAt(tx, ty, onAllCollected) {
    if (getTile(tx, ty) !== 5) return false;
    grid[ty][tx] = 0;
    collectedChests++;
    if (ns.Sound) {
    ns.Sound.play('chest', {
    volume: 0.75,
    rate: 0.98 + Math.random() * 0.06,
    echo: 0.55
    });
    }
    spawnSparkles(tx * TILE + 12, ty * TILE + 12, '#fde047', 16);
    if (collectedChests >= totalChests) {
      revealExit(onAllCollected);
    }
    return true;
  }

  function revealExit(onReveal) {
    if (exitRevealed) return;
    exitRevealed = true;
    for (var i = 0; i < exitCells.length; i++) {
      var ec = exitCells[i];
      grid[ec.y][ec.x] = 2;
      spawnSparkles(ec.x * TILE + 12, ec.y * TILE + 12, '#38bdf8', 12);
    }
    if (onReveal) onReveal();
  }

  function findNearestChestTile(fromCol, fromRow) {
    var best = null;
    var bestDist = 99999;
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        if (grid[r][c] === 5) {
          var d = Math.abs(c - fromCol) + Math.abs(r - fromRow);
          if (d < bestDist) {
            bestDist = d;
            best = { col: c, row: r, dist: d };
          }
        }
      }
    }
    return best;
  }

  function spawnSparkles(x, y, color, count) {
    for (var i = 0; i < count; i++) {
      particles.push({
        x: x,
        y: y,
        vx: -55 + Math.random() * 110,
        vy: -80 + Math.random() * 60,
        life: 0.4 + Math.random() * 0.45,
        color: color,
        size: Math.random() < 0.5 ? 2 : 3
      });
    }
  }

  function update(dt, onTileFilled) {
    for (var i = holes.length - 1; i >= 0; i--) {
      var h = holes[i];
      h.timer -= dt;
      if (h.timer <= 0) {
        grid[h.y][h.x] = 1;
        holes.splice(i, 1);
        if (onTileFilled) onTileFilled(h.x, h.y);
      }
    }
    for (var f = fakeBlocks.length - 1; f >= 0; f--) {
      var fb = fakeBlocks[f];
      fb.timer -= dt;
      if (fb.timer <= 0) {
        grid[fb.y][fb.x] = 6;
        fakeBlocks.splice(f, 1);
      }
    }
  }

  function updateEffects(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // if (dt > 0) {
    //   for (var s = 0; s < snowflakes.length; s++) {
    //     var f = snowflakes[s];
    //     f.y += f.speed * dt;
    //     f.x += f.drift * dt;
    //     if (f.y > C.PLAY_H) { f.y = 0; f.x = Math.random() * C.PLAY_W; }
    //     if (f.x < 0) f.x += C.PLAY_W;
    //     if (f.x >= C.PLAY_W) f.x -= C.PLAY_W;
    //   }
    // }
    if (dt > 0) {
      for (var s = 0; s < snowflakes.length; s++) {
        var f = snowflakes[s];
        f.phase += f.freq * dt;
        f.y += f.speed * dt;
        f.x += (f.drift + Math.cos(f.phase) * f.sway) * dt;
        if (f.y > C.PLAY_H) { f.y = 0; f.x = Math.random() * C.PLAY_W; }
        else if (f.y < 0) { f.y = C.PLAY_H; f.x = Math.random() * C.PLAY_W; }
        if (f.x < 0) f.x += C.PLAY_W;
        if (f.x >= C.PLAY_W) f.x -= C.PLAY_W;
      }
    }    
  }

  ns.World = {
    loadFromLevelData: loadFromLevelData,
    getGrid: function () { return grid; },
    getTile: getTile,
    setTile: setTile,
    isSolid: isSolid,
    isSupportTile: isSupportTile,
    isHoleAt: isHoleAt,
    digBlock: digBlock,
    triggerFakeBlock: triggerFakeBlock,
    collectChestAt: collectChestAt,
    findNearestChestTile: findNearestChestTile,
    spawnSparkles: spawnSparkles,
    update: update,
    updateEffects: updateEffects,
    getHoles: function () { return holes; },
    getParticles: function () { return particles; },
    getSnowflakes: function () { return snowflakes; },
    isExitRevealed: function () { return exitRevealed; },
    getChestStats: function () { return { collected: collectedChests, total: totalChests }; }
  };
})(window.ZXXmas = window.ZXXmas || {});
