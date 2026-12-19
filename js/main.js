(function (ns) {
  "use strict";

  // Error catcher for iPad 4 (iOS 10)
  window.onerror = function (msg, url, line, col) {
    var errBox = document.getElementById('zx-err-box');
    if (!errBox) {
      errBox = document.createElement('div');
      errBox.id = 'zx-err-box';
      errBox.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#7f1d1d;color:#fff;padding:12px;font-family:monospace;font-size:13px;word-break:break-all;';
      document.body.appendChild(errBox);
    }
    var file = url ? url.split('/').pop() : 'script';
    errBox.innerHTML += '<div>ERR [' + file + ':' + line + ']: ' + msg + '</div>';
  };

  var C = ns.Config;
  var currentLevelIdx = 0;
  var maxUnlockedIdx = 0;
  var isPaused = false;
  var lastTime = 0;

  // Bot count per level: 1st, 2nd, 3rd... then uses the last value
  var BOTS_BY_LEVEL = [
          
          4, 
          3, 
          3, 
          3, 
          4, 

          5, 
          4, 
          3, 
          5, 
          2, 

          4, 
          3, 
          4, 
          3, 
          4, 

          2, 
          3, 
          3, 
          4, 
          4, 
//ok
          3, 
          3, 
          3, 
          3, 
          2, 

          3, 
          4, 
          3, 
          3, 
          5, 
//ok
          3, 
          2, 
          3, 
          4, 
          4, 

          3, 
          3, 
          4, 
          3, 
          3, 
//ok
          5, 
          3, 
          4, 
          3, 
          3, 


          3, 
          2, 
          3, 
          3, 
          4, 
//ok
          2, 
          4, 
          3, 
          5, 
          3, 

          2, 
          3, 
          4, 
          4, 
          4, 

          3, 
          5, 
          4, 
          3, 
          4, 
//ok
          4, 
          1, 
          3, 
          2, 
          3, 
//ok
          4, 
          4, 
          4, 
          2, 
          2, 

          3, 
          2, 
          2, 
          3, 
          5, 
//
          2, 
          4, 
          3, 
          4, 
          3, 

          5, 
          3, 
          3, 
          2, 
          4, 
//
          3, 
          4, 
          4, 
          3, 
          3, 
//
          4, 
          2, 
          3, 
          5, 
          3, 
//
          3, 
          2, 
          5, 
          3, 
          3, 
//
          3, 
          2, 
          3, 
          4, 
          4, 
//
          3, 
          3, 
          5, 
          2, 
          3, 
//
          1, 
          4, 
          3, 
          3, 
          3, 
//
          2, 
          3, 
          2, 
          3, 
          2, 
//
          3, 
          3, 
          5, 
          4, 
          3, 
//
          2, 
          3, 
          3, 
          3, 
          3, 
//
          3, 
          4, 
          3, 
          2, 
          5, 
//
          2, 
          3, 
          3, 
          4, 
          4, 
//
          3, 
          3, 
          4, //148
          3, 
          4 


          ];
  var released = false;

  var SAVE_KEY = 'zx_xmas_save_v1';

  function saveProgress() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        levelIdx: currentLevelIdx,
        maxUnlockedIdx: maxUnlockedIdx,
        score: state.score,
        lives: state.lives,
        bigfire: state.bigfire
      }));
    } catch (e) {}
  }

  function loadProgress() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function resetProgress() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    try { localStorage.removeItem('zx_final_unlocked'); } catch (e) {}
    if (typeof ns.syncFinalChip === 'function') ns.syncFinalChip();    
    maxUnlockedIdx = 0;
    state.score = 0;
    state.lives = C.START_LIVES;
    state.bigfire = C.START_BIGFIRE;
    initLevel(0);
    if (typeof ns.refreshLevelGrid === 'function') ns.refreshLevelGrid();
    ns.Renderer.showToast('PROGRESS RESET — LEVEL 001');
  }

ns.resetProgress = resetProgress;

function setWaiting(on) {
    ns.waiting = on;
    var el = document.getElementById('toast-msg');
    if (!el) return;
    var overlay = document.getElementById('modal-overlay');
    var menuOpen = overlay && overlay.style.display === 'flex';

    if (on && !menuOpen) {
      ns.Renderer.showToast('LOOK AROUND… PRESS ANY KEY TO START!');
      clearTimeout(el._timer); // stays visible until first input
    } else if (on && menuOpen) {
      el.style.display = 'none';
      clearTimeout(el._timer);
    } else {
      el.style.display = 'none';
    }
  }

  var state = {
    score: 0,
    lives: C.START_LIVES,
    bigfire: C.START_BIGFIRE,
    gameState: 'PLAY'
  };

  function initLevel(idx) {
    var lvlEntry = ns.Levels.get(idx);
    currentLevelIdx = lvlEntry.index;
    state.gameState = 'PLAY';

    ns.Assets.setLevelBackground(lvlEntry.data.num);
    ns.Assets.setLevelTiles(lvlEntry.data.num);
    if (ns.Music) ns.Music.setLevel(lvlEntry.data.num);

    var spawns = ns.World.loadFromLevelData(lvlEntry.data);
    ns.Player.spawn(spawns.playerSpawn.x, spawns.playerSpawn.y);
    var limit = BOTS_BY_LEVEL[Math.min(currentLevelIdx, BOTS_BY_LEVEL.length - 1)];
    ns.Enemies.spawnAll(spawns.enemySpawns.slice(0, limit));
    ns.Lighting.setupLevelDecor(ns.World.getGrid());
    released = false;
    setWaiting(true);
    saveProgress();
  }

  function killPlayer() {
    if (state.gameState !== 'PLAY') return;
    state.gameState = 'DEAD';
    if (ns.Sound) ns.Sound.play('fin', { volume: 0.85, echo: 0.35 });
    var p = ns.Player.get();
    p.deathT = 0;
    state.lives--;
    ns.World.spawnSparkles(p.x + 12, p.y + 12, '#ef4444', 22);

    if (state.lives <= 0) {
      ns.Renderer.showToast('GAME OVER! RESTARTING LEVEL');
      setTimeout(function () {
        state.lives = C.START_LIVES;
        state.bigfire = C.START_BIGFIRE;
        state.score = 0;
        initLevel(currentLevelIdx);
      }, 1800);
    } else {
      ns.Renderer.showToast('CAUGHT! LIVES LEFT: ' + state.lives);
      setTimeout(function () {
        initLevel(currentLevelIdx);
      }, 1400);
    }
  }

  function onLevelClear() {
    if (state.gameState !== 'PLAY') return;
    state.gameState = 'LEVEL_CLEAR';
    if (ns.Sound) ns.Sound.play('exit', { volume: 0.85, echo: 0.5 });
    state.score += 1000;

    if (currentLevelIdx + 1 > maxUnlockedIdx) {
      maxUnlockedIdx = currentLevelIdx + 1;
    }
    saveProgress();

    ns.Renderer.showToast('LEVEL CLEAR! +1000 PTS');
    setTimeout(function () {
      if (currentLevelIdx >= 149) {
        try { localStorage.setItem('zx_final_unlocked', '1'); } catch (e) {}
        if (typeof ns.playFinalCinematic === 'function') {
          ns.playFinalCinematic(function () {
            if (typeof ns.refreshLevelGrid === 'function') ns.refreshLevelGrid();
            if (typeof ns.syncFinalChip === 'function') ns.syncFinalChip();
            var btnPause = document.getElementById('btn-pause');
            if (btnPause) btnPause.click();
          });
        }
        return;
      }
      initLevel(currentLevelIdx + 1);
      if (typeof ns.refreshLevelGrid === 'function') ns.refreshLevelGrid();
      if (typeof ns.syncFinalChip === 'function') ns.syncFinalChip();
    }, 1600);
  }

  function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    var dt = (timestamp - lastTime) / 1000;
    lastTime = timestamp;
    if (dt > 0.05) dt = 0.05;
    var timeSec = timestamp / 1000;

    if (ns.waiting && !isPaused) {
      var k = ns.Input.get();
      var pressed = k.left || k.right || k.up || k.down || k.digHeld;
      if (!pressed) released = true;
      else if (released) setWaiting(false);
    }

    if (!isPaused && !ns.waiting) {
      ns.World.update(dt, function (filledX, filledY) {
        ns.Enemies.onTileFilled(filledX, filledY, function () {
          state.score += 100;
        });
        var p = ns.Player.get();
        var px = Math.floor((p.x + C.TILE * 0.5) / C.TILE);
        var py = Math.floor((p.y + C.TILE * 0.5) / C.TILE);
        if (px === filledX && py === filledY) killPlayer();
      });

      ns.Player.update(dt, ns.Input.get(), state, {
        showToast: ns.Renderer.showToast,
        setDigChargeVisual: ns.Input.setDigChargeVisual,
        onLevelClear: onLevelClear
      });

      ns.Enemies.update(dt, state, ns.Player.get(), killPlayer);
    }

    ns.World.updateEffects(isPaused ? 0 : dt);

    var bulbs = ns.Lighting.getGarlandBulbs(timeSec);
    ns.Lighting.update(timeSec, bulbs, ns.World.getGrid(), ns.Player.get());

    var lvlNum = ns.Levels.get(currentLevelIdx).data.num;
    ns.Renderer.renderFrame(timeSec, bulbs, state, lvlNum);

    requestAnimationFrame(gameLoop);
  }

  function createPreloader() {
    var box = document.createElement('div');
    box.id = 'zx-preloader';
    box.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:9999;background:#050914;color:#e2e8f0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:"Courier New",monospace;padding:16px;text-align:center;';

    box.innerHTML =
      '<div style="color:#38bdf8;font-size:18px;font-weight:bold;margin-bottom:14px;">LOADING GRAPHICS...</div>' +
      '<div style="width:260px;height:16px;border:2px solid #1e3a8a;background:#09152b;padding:2px;">' +
        '<div id="zx-bar" style="width:0%;height:100%;background:#fde047;"></div>' +
      '</div>' +
      '<div id="zx-status" style="margin-top:10px;font-size:13px;color:#94a3b8;">0 / 5</div>' +
      '<div id="zx-details" style="margin-top:8px;font-size:12px;color:#38bdf8;line-height:1.5;"></div>';

    document.body.appendChild(box);
    var states = {
      hero: 'wait',
      enemies: 'wait',
      tiles: 'wait',
      decor: 'wait',
      bg: 'wait'
    };

    function renderDetails() {
      var det = document.getElementById('zx-details');
      if (!det) return;
      var lines = [];
      for (var k in states) {
        if (states.hasOwnProperty(k)) {
          var mark = states[k] === 'ok' ? 'OK' : (states[k] === 'err' ? 'ERROR' : '...');
          lines.push(k + ': ' + mark);
        }
      }
      det.innerHTML = lines.join(' | ');
    }

    renderDetails();

    return {
      update: function (loaded, total, key, ok) {
        var pct = Math.round((loaded / total) * 100);
        var bar = document.getElementById('zx-bar');
        var st = document.getElementById('zx-status');
        if (bar) bar.style.width = pct + '%';
        if (st) st.textContent = loaded + ' / ' + total + ' (' + pct + '%)';
        if (key) {
          states[key] = ok ? 'ok' : 'err';
          renderDetails();
        }
      },
      remove: function () {
        if (box && box.parentNode) box.parentNode.removeChild(box);
      }
    };
  }

  window.addEventListener('resize', ns.Renderer.resize);

  window.onload = function () {
    ns.Renderer.resize();
    var loader = createPreloader();
    if (ns.Sound) ns.Sound.init();
    ns.Assets.load(function (failed) {
      if (failed && failed.length > 0) {
        var st = document.getElementById('zx-status');
        if (st) {
          st.style.color = '#ef4444';
          st.textContent = 'FAILED TO LOAD: ' + failed.join(', ');
        }
        setTimeout(function () { loader.remove(); }, 4000);
      } else {
        loader.remove();
      }

      ns.Lighting.init();

      ns.Input.init({
        isPaused: function () { return isPaused; },
        onQuickDig: function () {
          if (ns.waiting) { setWaiting(false); return; }
          ns.Player.performDig(false, state, {
            showToast: ns.Renderer.showToast,
            setDigChargeVisual: ns.Input.setDigChargeVisual
          });
        }
      });

      var saved = loadProgress();
      if (saved && typeof saved.levelIdx === 'number') {
        currentLevelIdx = saved.levelIdx;
        maxUnlockedIdx = (typeof saved.maxUnlockedIdx === 'number')
          ? Math.max(saved.maxUnlockedIdx, saved.levelIdx)
          : saved.levelIdx;
        if (typeof saved.score === 'number') state.score = saved.score;
        if (typeof saved.lives === 'number' && saved.lives > 0) state.lives = saved.lives;
        if (typeof saved.bigfire === 'number') state.bigfire = saved.bigfire;
      }

      ns.Renderer.setupModal({
        getCurrentLevelIdx: function () { return currentLevelIdx; },
        getMaxUnlockedIdx: function () { return maxUnlockedIdx; },
        onPause: function () {
          isPaused = true;
          if (ns.waiting) {
            var t = document.getElementById('toast-msg');
            if (t) {
              t.style.display = 'none';
              clearTimeout(t._timer);
            }
          }
        },
        onResume: function () {
          isPaused = false;
          if (ns.waiting) setWaiting(true);
        },
        onRestart: function () { isPaused = false; initLevel(currentLevelIdx); },
        onSelectLevel: function (idx) {
          if (!window.ZX_UNLOCK_ALL && idx > maxUnlockedIdx) {
            ns.Renderer.showToast('LOCKED! BEAT PREVIOUS LEVEL OR CLICK UNLOCK ALL');
            return false;
          }
          isPaused = false;
          initLevel(idx);
          return true;
        },
        onResetProgress: function () { isPaused = false; resetProgress(); }
      });

      initLevel(currentLevelIdx);
      isPaused = true;

      var btnPause = document.getElementById('btn-pause');
      if (btnPause) {
        btnPause.click(); // открывает меню тем же кодом, что и пауза (рисует список уровней)
      } else {
        var overlay = document.getElementById('modal-overlay');
        if (overlay) overlay.style.display = 'flex';
        if (typeof ns.refreshLevelGrid === 'function') ns.refreshLevelGrid();
      }

      requestAnimationFrame(gameLoop);
    }, loader.update);
  };
})(window.ZXXmas = window.ZXXmas || {});