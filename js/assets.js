(function (ns) {
  "use strict";

  var C = ns.Config;
  var SCALE = C.RENDER_SCALE || 2;
  var rawImages = {};
  var heroFrames = null;
  var heroRimFrames = null;
  var enemyFrames = null;
  var decorCells = null;
  var spriteCache = {};

  var bgCanvas = document.createElement('canvas');
  bgCanvas.width = C.PLAY_W * SCALE;
  bgCanvas.height = C.PLAY_H * SCALE;
  var bgCtx = bgCanvas.getContext('2d');

  // Ссылка на область внутри исходной картинки без создания лишнего <canvas>
  function spriteRef(img, sx, sy, sw, sh) {
    return { img: img, sx: sx, sy: sy, sw: sw, sh: sh };
  }

  function makeTileCanvas(drawFn) {
    var c = document.createElement('canvas');
    c.width = C.TILE * SCALE;
    c.height = C.TILE * SCALE;
    var g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.scale(SCALE, SCALE);
    drawFn(g);
    return { img: c, sx: 0, sy: 0, sw: c.width, sh: c.height };
  }

  function load(done, onProgress) {
    var files = C.ASSET_FILES;
    var keys = ['hero', 'enemies', 'tiles', 'decor', 'bg'];
    var total = keys.length;
    var loaded = 0;
    var failed = [];
    var finished = false;
    var fallbackTimer = null;

    function finish() {
      if (!finished) {
        finished = true;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        buildSprites();
        buildBackground();
        done(failed);
      }
    }

    function one(key, ok) {
      if (finished) return;
      loaded++;
      if (!ok) failed.push(key);
      if (typeof onProgress === 'function') {
        onProgress(loaded, total, key, ok);
      }
      if (loaded >= total) {
        setTimeout(finish, 150);
      }
    }

    fallbackTimer = setTimeout(function () {
      for (var j = 0; j < keys.length; j++) {
        if (!rawImages[keys[j]] && failed.indexOf(keys[j]) === -1) {
          failed.push(keys[j] + '(timeout)');
        }
      }
      finish();
    }, 30000);

    if (typeof onProgress === 'function') {
      onProgress(0, total, '', true);
    }

    for (var i = 0; i < keys.length; i++) {
      (function (k) {
        var img = new Image();
        var handled = false;
        img.onload = function () {
          if (handled) return;
          handled = true;
          rawImages[k] = img;
          one(k, true);
        };
        img.onerror = function () {
          if (handled) return;
          if (img.src.indexOf('?') > -1) { img.src = files[k].split('?')[0]; return; }
          handled = true;
          one(k, false);
        };
        img.src = files[k];
      })(keys[i]);
    }
  }

  function buildSprites() {
    spriteCache.snowBrick = [makeTileCanvas(function (g) {
      g.fillStyle = '#172554'; g.fillRect(0, 0, 24, 24);
      g.fillStyle = '#1d4ed8'; g.fillRect(1, 5, 10, 8); g.fillRect(13, 5, 10, 8);
      g.fillRect(0, 15, 5, 8); g.fillRect(7, 15, 10, 8); g.fillRect(19, 15, 5, 8);
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 24, 4);
    })];
    spriteCache.brickAlt = spriteCache.snowBrick;
    spriteCache.solidStone = [makeTileCanvas(function (g) {
      g.fillStyle = '#1e293b'; g.fillRect(0, 0, 24, 24);
      g.fillStyle = '#334155'; g.fillRect(3, 3, 18, 3);
    })];
    spriteCache.ladder = [makeTileCanvas(function (g) {
      g.fillStyle = '#94a3b8'; g.fillRect(3, 0, 3, 24); g.fillRect(18, 0, 3, 24);
      for (var y = 3; y < 24; y += 6) { g.fillStyle = '#f8fafc'; g.fillRect(6, y, 12, 2); }
    })];
    spriteCache.chainBar = [makeTileCanvas(function (g) {
      g.fillStyle = '#94a3b8';
      for (var x = 0; x < 24; x += 6) g.fillRect(x + 1, 4, 4, 4);
    })];
    spriteCache.chest = [makeTileCanvas(function (g) {
      g.fillStyle = '#d97706'; g.fillRect(4, 7, 16, 14);
      g.fillStyle = '#fde047'; g.fillRect(10, 11, 4, 5);
    })];
    spriteCache.chestGlow = spriteCache.chest;

    if (rawImages.tiles) {
      var t = rawImages.tiles;
      var tAtlas = C.TILE_ATLAS || { cols: 8, cellW: 64, cellH: 64, counts: [1, 1, 1, 1, 1, 0, 1, 1] };
      var tw = tAtlas.cellW;
      var th = tAtlas.cellH;
      var tCols = Math.max(1, Math.floor(t.width / tw));
      var tRows = Math.max(1, Math.floor(t.height / th));
      var tCounts = tAtlas.counts || [];

      var colKeys = [
        'snowBrick',
        'solidStone',
        'ladder',
        'chainBar',
        'chest',
        null,
        'brickAlt',
        'chestGlow'
      ];

      for (var col = 0; col < colKeys.length && col < tCols; col++) {
        var key = colKeys[col];
        if (!key) continue;
        var maxV = Math.min(tRows, tCounts[col] || 1);
        var variants = [];
        for (var r = 0; r < maxV; r++) {
          variants.push(spriteRef(t, col * tw, r * th, tw, th));
        }
        if (variants.length > 0) {
          spriteCache[key] = variants;
        }
      }
    }

    if (rawImages.hero) {
      var h = rawImages.hero, A = C.HERO_ATLAS, n = A.cell;
      // голубой силуэт для контура: чёрный плащ иначе тонет в фоне
      var rim = document.createElement('canvas');
      rim.width = h.width; rim.height = h.height;
      var rg = rim.getContext('2d');
      rg.drawImage(h, 0, 0);
      rg.globalCompositeOperation = 'source-in';
      rg.fillStyle = '#7dd3fc';
      rg.fillRect(0, 0, rim.width, rim.height);
      heroFrames = []; heroRimFrames = [];
      for (var row = 0; row < A.counts.length; row++) {
        heroFrames.push([]); heroRimFrames.push([]);
        for (var i = 0; i < A.counts[row]; i++) {
          heroFrames[row].push(spriteRef(h, i * n, row * n, n, n));
          heroRimFrames[row].push(spriteRef(rim, i * n, row * n, n, n));
        }
      }
    }

    // bot.png: клетка 128, ряд 0 IDLE, ряд 1 бег, по 16 кадров
    // bot.png: клетка 128, ряды: 0 IDLE, 1 RUN, 2 CLIMB (0), 3 ROPE, 4 FALL
    if (rawImages.enemies) {
      var eImg = rawImages.enemies;
      var B = C.BOT_ATLAS, m = B.cell;
      var rows = [];
      for (var r = 0; r < B.counts.length; r++) {
        rows.push([]);
        for (var f = 0; f < B.counts[r]; f++) {
          rows[r].push(spriteRef(eImg, f * m, r * m, m, m));
        }
      }
      enemyFrames = {
        rows: rows,
        idle: rows[0],
        walk: rows[1],
        climb: (rows[2] && rows[2].length > 0) ? rows[2] : rows[1],
        rope: (rows[3] && rows[3].length > 0) ? rows[3] : rows[1],
        fall: (rows[4] && rows[4].length > 0) ? rows[4] : rows[0],
        trapped: [rows[0][0], rows[0][Math.floor(rows[0].length / 2)]],
        attack: rows[1]
      };

      var er = document.createElement('canvas');
      er.width = eImg.width; er.height = eImg.height;
      var eg = er.getContext('2d');
      eg.drawImage(eImg, 0, 0);
      eg.globalCompositeOperation = 'source-in';
      eg.fillStyle = '#ff5a5a';
      eg.fillRect(0, 0, er.width, er.height);
      enemyFrames.rim = er;
    }     
    // if (rawImages.enemies) {
    //   enemyFrames = { idle: [], walk: [], trapped: [], attack: [] };
    //   var eImg = rawImages.enemies;
    //   var B = C.BOT_ATLAS, m = B.cell;
    //   for (var f = 0; f < B.counts[0]; f++) enemyFrames.idle.push(spriteRef(eImg, f * m, 0, m, m));
    //   for (var g = 0; g < B.counts[1]; g++) enemyFrames.walk.push(spriteRef(eImg, g * m, m, m, m));
    //   enemyFrames.trapped = [enemyFrames.idle[0], enemyFrames.idle[Math.floor(B.counts[0] / 2)]];
    //   enemyFrames.attack = enemyFrames.walk;
    //   // красный контур, чтобы боты не сливались с фоном
    //   var er = document.createElement('canvas');
    //   er.width = eImg.width; er.height = eImg.height;
    //   var eg = er.getContext('2d');
    //   eg.drawImage(eImg, 0, 0);
    //   eg.globalCompositeOperation = 'source-in';
    //   eg.fillStyle = '#ff5a5a';
    //   eg.fillRect(0, 0, er.width, er.height);
    //   enemyFrames.rim = er;
    // }
    
    if (rawImages.decor) {
      decorCells = [];
      var dImg = rawImages.decor;
      var D = C.DECOR_ATLAS || { cols: 9, rows: 4, cellW: 64, cellH: 64, counts: [] };
      var dw = D.cellW;
      var dh = D.cellH;
      var dCols = Math.min(D.cols, Math.floor(dImg.width / dw));
      var dRows = Math.min(D.rows, Math.floor(dImg.height / dh));

      for (var col = 0; col < dCols; col++) {
        var frames = [];
        var maxFrames = Math.min(dRows, (D.counts && D.counts[col]) || dRows);
        for (var row = 0; row < maxFrames; row++) {
          frames.push(spriteRef(dImg, col * dw, row * dh, dw, dh));
        }
        decorCells.push(frames);
      }
    }
    // if (rawImages.decor) {
    //   decorCells = [];
    //   var dImg = rawImages.decor;
    //   var dfw = Math.floor(dImg.width / 9);
    //   var dfh = dImg.height;
    //   for (var d = 0; d < 9; d++) decorCells.push(spriteRef(dImg, d * dfw, 0, dfw, dfh));
    // }
  }

  var currentBgPath = '';
  var bgReqId = 0;

  function buildBackground(img) {
    var w = bgCanvas.width, h = bgCanvas.height;
    var source = img || rawImages.bg;
    bgCtx.fillStyle = '#09152b';
    bgCtx.imageSmoothingEnabled = false;
    bgCtx.fillRect(0, 0, w, h);
    if (!source) return;
    var k = Math.max(w / source.width, h / source.height);
    bgCtx.drawImage(source, (w - source.width * k) / 2, (h - source.height * k) / 2, source.width * k, source.height * k);
    bgCtx.fillStyle = 'rgba(3, 7, 25, 0.05)';
    bgCtx.fillRect(0, 0, w, h);    
    // var w = bgCanvas.width, h = bgCanvas.height, img = rawImages.bg;
    // bgCtx.fillStyle = '#09152b';
    // bgCtx.imageSmoothingEnabled = false;
    // bgCtx.fillRect(0, 0, w, h);
    // if (!img) return;
    // var k = Math.max(w / img.width, h / img.height);
    // bgCtx.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
    // // bgCtx.fillStyle = 'rgba(3, 7, 25, 0.25)';
    // bgCtx.fillStyle = 'rgba(3, 7, 25, 0.05)';
    // bgCtx.fillRect(0, 0, w, h);
  }


  var bgPreloadTimer = null;

  function resolveBgNum(lvlNum) {
    if (C.LEVEL_BG && C.LEVEL_BG[lvlNum] !== undefined) {
      return C.LEVEL_BG[lvlNum];
    }
    var count = C.BG_COUNT || 30;
    return ((lvlNum - 1) % count) + 1;
  }

  function preloadBg(lvlNum) {
    var totalLevels = (C.TOTAL_LEVELS || 150);
    if (lvlNum > totalLevels) return;

    var bgNum = resolveBgNum(lvlNum);
    var path = 'assets/levels/' + bgNum + '.png';
    if (rawImages[path] || path === currentBgPath) return;

    var img = new Image();
    img.onload = function () {
      rawImages[path] = img;
    };
    img.src = path;
  }

  function scheduleNextBg(nextLvlNum) {
    if (bgPreloadTimer) clearTimeout(bgPreloadTimer);
    bgPreloadTimer = setTimeout(function () {
      preloadBg(nextLvlNum);
    }, 800);
  }

  function setLevelBackground(lvlNum) {
    var bgNum = resolveBgNum(lvlNum);
    var path = 'assets/levels/' + bgNum + '.png';

    if (path === currentBgPath && rawImages[path]) {
      buildBackground(rawImages[path]);
      scheduleNextBg(lvlNum + 1);
      return;
    }
    currentBgPath = path;

    if (rawImages[path]) {
      buildBackground(rawImages[path]);
      scheduleNextBg(lvlNum + 1);
      return;
    }

    var req = ++bgReqId;
    var img = new Image();
    img.onload = function () {
      rawImages[path] = img;
      if (req === bgReqId) {
        buildBackground(img);
        scheduleNextBg(lvlNum + 1);
      }
    };
    img.onerror = function () {
      if (req === bgReqId) {
        buildBackground(rawImages.bg);
        scheduleNextBg(lvlNum + 1);
      }
    };
    img.src = path;
  }

  // function setLevelBackground(lvlNum) {
  //   var path = 'assets/levels/' + lvlNum + '.png';
  //   ns.Renderer.showToast('BG TRY: ' + path);

  //   if (path === currentBgPath && rawImages[path]) {
  //     buildBackground(rawImages[path]);
  //     return;
  //   }
  //   currentBgPath = path;

  //   if (rawImages[path]) {
  //     buildBackground(rawImages[path]);
  //     return;
  //   }

  //   var req = ++bgReqId;
  //   var img = new Image();
  //   img.onload = function () {
  //     rawImages[path] = img;
  //     if (req === bgReqId) buildBackground(img);
  //   };
  //   img.onerror = function () {
  //     if (req === bgReqId) buildBackground(rawImages.bg);
  //   };
  //   img.src = path;
  // }
  var curTilesFile = '';

  function setLevelTiles(lvlNum) {
    var file = 'winter_tiles.png'; // по умолчанию
    var themes = C.TILE_THEMES || {};
    for (var name in themes) {
      if (themes[name].indexOf(lvlNum) !== -1) {
        file = name;
        break;
      }
    }
    if (file === curTilesFile) return;
    curTilesFile = file;

    var img = new Image();
    img.onload = function () {
      rawImages.tiles = img;
      buildSprites();
      if (ns.Renderer && ns.Renderer.resetLayer) ns.Renderer.resetLayer();
    };
    img.src = 'assets/' + file + '?v=12';
  }

  ns.Assets = {
    load: load,
    setLevelBackground: setLevelBackground,
    setLevelTiles: setLevelTiles,    
    getSprites: function () { return spriteCache; },
    getHeroFrames: function () { return heroFrames; },
    getHeroRimFrames: function () { return heroRimFrames; },
    getEnemyFrames: function () { return enemyFrames; },
    getDecorCells: function () { return decorCells; },
    getBgCanvas: function () { return bgCanvas; }
  };
})(window.ZXXmas = window.ZXXmas || {});