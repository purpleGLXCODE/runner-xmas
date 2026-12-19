(function (ns) {
  "use strict";

  var C = ns.Config;
  var TILE = C.TILE;
  var COLS = C.COLS;
  var W = ns.World;

  var player = null;

  function spawn(x, y) {
    player = {
      x: x,
      y: y,
      dir: 1,
      state: 'IDLE',
      animTimer: 0,
      digAnimTimer: 0,
      bigBeamTimer: 0,
      bigGlow: 0,
      deathT: 0,
      snapX: null
    };
    return player;
  }

  // BIGFIRE: пробивает клетку кирпича независимо от того, что над ней
  function forceDig(tx, ty) {
    var t = W.getTile(tx, ty);
    if (t === 1 || t === 6) {
      W.setTile(tx, ty, 0);
      W.getHoles().push({ x: tx, y: ty, timer: C.HOLE_DURATION });
      W.spawnSparkles(tx * TILE + 12, ty * TILE + 8, '#fb923c', 12);
      return true;
    }
    return t === 3 ? 'stop' : false; // сплошной камень останавливает выстрел
  }

  function performDig(isBigFire, state, callbacks) {
    if (state.gameState !== 'PLAY' || !player) return;
    var tx = Math.floor((player.x + TILE * 0.5) / TILE);
    var ty = Math.floor((player.y + TILE * 0.5) / TILE);
    var dir = player.dir;
    var count = 1;
    var big = false;

    if (isBigFire) {
      if (state.bigfire > 0) {
        state.bigfire--;
        count = C.BIGFIRE_MAX_BLOCKS;
        big = true;
        player.bigBeamTimer = 0.45;
        callbacks.showToast('BIGFIRE! ОСТАЛОСЬ ЗАРЯДОВ: ' + state.bigfire);
      } else {
        callbacks.showToast('ЗАРЯДЫ BIGFIRE ЗАКОНЧИЛИСЬ!');
      }
    }

    var dugAny = false;
    for (var step = 1; step <= count; step++) {
      var targetX = tx + dir * step;
      var targetY = ty + 1;
      if (targetX < 0 || targetX >= COLS || targetY >= C.ROWS) break;
      if (big) {
        var fr = forceDig(targetX, targetY);
        if (fr === 'stop') break;
        if (fr) dugAny = true;
        continue;
      }
      if (W.digBlock(targetX, targetY)) {
        dugAny = true;
      } else if (step > 1) {
        break;
      }
    }
    if (dugAny) {

      if (ns.Sound) {
        ns.Sound.play('shoot', {
          volume: isBigFire ? 0.85 : 0.65,
          rate: isBigFire ? 0.82 : (0.96 + Math.random() * 0.08),
          echo: 0.5
        });
      }

      player.digAnimTimer = 0.22;
      // Выравниваем героя строго по центру текущей плитки (отскок от края ямы)
      player.snapX = tx * TILE;
    }
  }

  function update(dt, input, state, callbacks) {
    if (!player) return;
    if (state.gameState === 'DEAD') {
      player.deathT += dt;
      return;
    }
    if (state.gameState !== 'PLAY') return;

    if (input.digHeld) {
      input.digHoldTime += dt;
      if (input.digHoldTime >= C.BIGFIRE_HOLD_TIME && !input.digTriggered) {
        input.digTriggered = true;
        callbacks.setDigChargeVisual(false);
        performDig(true, state, callbacks);
      } else if (input.digHoldTime > 0.12 && !input.digTriggered && state.bigfire > 0) {
        callbacks.setDigChargeVisual(true);
      }
    }

    if (player.digAnimTimer > 0) player.digAnimTimer -= dt;
    if (player.bigBeamTimer > 0) player.bigBeamTimer -= dt;
    player.bigGlow = (input.digHeld && input.digHoldTime > 0.12 && state.bigfire > 0 && !input.digTriggered)
      ? 1
      : (player.bigBeamTimer > 0 ? 1 : 0);

    var speed = C.PLAYER_SPEED;
    var centerX = player.x + TILE * 0.5;
    var centerY = player.y + TILE * 0.5;
    var headProbeY = player.y + 4;
    var footProbeY = player.y + TILE - 3;

    var tx = Math.floor(centerX / TILE);
    var ty = Math.floor(centerY / TILE);
    var headTy = Math.floor(headProbeY / TILE);
    var footTy = Math.floor(footProbeY / TILE);
    var underFootTy = Math.floor((player.y + TILE + 1) / TILE);

    var tileCenter = W.getTile(tx, ty);
    var tileHead = W.getTile(tx, headTy);
    var tileFoot = W.getTile(tx, footTy);
    var tileUnderFoot = W.getTile(tx, underFootTy);

    var inLadder = (tileCenter === 2 || tileHead === 2 || tileFoot === 2);
    var alignedToRow = Math.abs(player.y - ty * TILE) <= 4.0;
    var onTopOfLadder = alignedToRow && (tileUnderFoot === 2) && (tileCenter !== 2);
    var onRope = (tileCenter === 4 && Math.abs(player.y - ty * TILE) <= 5);
    var enemyBelow = ns.Enemies.isEnemyAt(tx, ty + 1, null);

    if (alignedToRow && W.getTile(tx, ty + 1) === 6) {
      W.triggerFakeBlock(tx, ty + 1);
    }

    var hasSolidFloor = alignedToRow && (W.isSupportTile(tx, ty + 1) || enemyBelow !== null);
    var standingOnLadderTop = onTopOfLadder && !input.down;
    var supported = inLadder || onRope || hasSolidFloor || standingOnLadderTop;

    if (!supported) {
      player.snapX = null;
      player.state = 'FALL';
      player.x += (tx * TILE - player.x) * Math.min(1, dt * 14);
      var prevY = player.y;
      player.y += speed * 1.35 * dt;

      var landedRow = Math.floor((player.y + TILE - 1) / TILE);
      if (W.getTile(tx, landedRow + 1) === 6) W.triggerFakeBlock(tx, landedRow + 1);

      var hitFloor = W.isSupportTile(tx, landedRow + 1) || ns.Enemies.isEnemyAt(tx, landedRow + 1, null) !== null;
      var hitLadderTop = !input.down && (W.getTile(tx, landedRow + 1) === 2) && (prevY <= landedRow * TILE + 2);

      if ((hitFloor || hitLadderTop) && player.y >= landedRow * TILE) {
        player.y = landedRow * TILE;
        player.state = 'IDLE';
      }
      var fallCenterTy = Math.floor((player.y + TILE * 0.5) / TILE);
      if (W.getTile(tx, fallCenterTy) === 4 && Math.abs(player.y - fallCenterTy * TILE) <= 4) {
        player.y = fallCenterTy * TILE;
        player.state = 'ROPE';
      }
    } else {
      var moved = false;
      var floorLevel = hasSolidFloor || standingOnLadderTop ||
        (alignedToRow && (W.isSupportTile(tx - 1, ty + 1) || W.isSupportTile(tx + 1, ty + 1)));
      var climbing = inLadder && (input.up || input.down) && !floorLevel;

      if (input.up && inLadder) {
        player.snapX = null;
        var nextUpY = player.y - speed * 0.92 * dt;
        var nextHeadTy = Math.floor((nextUpY + 1) / TILE);
        var highestLadderRow = footTy;
        if (W.getTile(tx, footTy - 1) === 2) highestLadderRow = footTy - 1;
        if (W.getTile(tx, highestLadderRow - 1) === 2) highestLadderRow = highestLadderRow - 1;

        var hasLadderAbove = (W.getTile(tx, highestLadderRow - 1) === 2);
        var topStandY = (highestLadderRow - 1) * TILE;

        if (!hasLadderAbove && nextUpY <= topStandY) {
          if (!W.isSolid(tx, highestLadderRow - 1)) player.y = topStandY;
          else player.y = highestLadderRow * TILE;
          if (!input.left && !input.right) player.x += (tx * TILE - player.x) * Math.min(1, dt * 18);
          player.state = 'IDLE';
        } else if (!W.isSolid(tx, nextHeadTy)) {
          if (!input.left && !input.right) player.x += (tx * TILE - player.x) * Math.min(1, dt * 18);
          player.y = Math.max(0, nextUpY);
          player.state = 'CLIMB';
          moved = true;
        } else {
          player.y = (nextHeadTy + 1) * TILE;
          player.state = 'CLIMB';
        }
      } else if (input.down) {
        player.snapX = null;
        if (inLadder || tileUnderFoot === 2) {
          var nextDownY = player.y + speed * 0.92 * dt;
          var nextFootTy = Math.floor((nextDownY + TILE - 1) / TILE);
          if (!W.isSolid(tx, nextFootTy)) {
            if (!input.left && !input.right) player.x += (tx * TILE - player.x) * Math.min(1, dt * 18);
            player.y = nextDownY;
            player.state = 'CLIMB';
            moved = true;
          } else {
            player.y = (nextFootTy - 1) * TILE;
            player.state = 'IDLE';
          }
        } else if (onRope && !W.isSolid(tx, ty + 1)) {
          player.y += 7;
          player.state = 'FALL';
          moved = true;
        }
      }

      if (input.left) {
        player.snapX = null;
        player.dir = -1;
        var nextLeftX = player.x - speed * dt;
        var checkTxL = Math.floor((nextLeftX + 3) / TILE);
        var walkTy = Math.round(player.y / TILE);
        if (!W.isSolid(checkTxL, walkTy)) {
          player.x = Math.max(0, nextLeftX);
          if (!inLadder || Math.abs(player.y - walkTy * TILE) <= 5) {
            player.y += (walkTy * TILE - player.y) * Math.min(1, dt * 18);
          }
          player.state = onRope ? 'ROPE' : (climbing ? 'CLIMB' : 'RUN');
          moved = true;
        }
      } else if (input.right) {
        player.snapX = null;
        player.dir = 1;
        var nextRightX = player.x + speed * dt;
        var checkTxR = Math.floor((nextRightX + 20) / TILE);
        var walkTyR = Math.round(player.y / TILE);
        if (!W.isSolid(checkTxR, walkTyR)) {
          player.x = Math.min((COLS - 1) * TILE, nextRightX);
          if (!inLadder || Math.abs(player.y - walkTyR * TILE) <= 5) {
            player.y += (walkTyR * TILE - player.y) * Math.min(1, dt * 18);
          }
          player.state = onRope ? 'ROPE' : (climbing ? 'CLIMB' : 'RUN');
          moved = true;
        }
      }

      // Плавный отскок / выравнивание по центру плитки после выстрела
      if (!moved && player.snapX !== null) {
        var dx = player.snapX - player.x;
        if (Math.abs(dx) <= 0.6) {
          player.x = player.snapX;
          player.snapX = null;
        } else {
          player.x += dx * Math.min(1, dt * 24);
        }
      }

      if (!moved) {
        if (floorLevel) player.state = 'IDLE';
        else player.state = onRope ? 'ROPE' : (inLadder ? 'CLIMB' : 'IDLE');
      } else {
        player.animTimer += dt * (player.state === 'RUN' ? 16 : 10);
      }
    }

    var ptx = Math.floor((player.x + TILE * 0.5) / TILE);
    var pty = Math.floor((player.y + TILE * 0.5) / TILE);

    if (W.collectChestAt(ptx, pty, function () {
      callbacks.showToast('ВСЕ ПОДАРКИ СОБРАНЫ! ПУТЬ НАВЕРХ ОТКРЫТ!');
    })) {
      state.score += 250;
    }

    if (W.isExitRevealed() && pty === 0 && (W.getTile(ptx, 0) === 2 || W.getTile(ptx, 1) === 2)) {
      callbacks.onLevelClear();
    }
  }

  ns.Player = {
    spawn: spawn,
    get: function () { return player; },
    performDig: performDig,
    update: update
  };
})(window.ZXXmas = window.ZXXmas || {});