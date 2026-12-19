(function (ns) {
  "use strict";

  var C = ns.Config;
  var TILE = C.TILE;
  var COLS = C.COLS;
  var ROWS = C.ROWS;
  var W = ns.World;

  var enemies = [];
  // Шанс (в %), что бот возьмёт подарок, на который наступил
  var BOT_CHEST_PICK_PERCENT = 32;
  // Шанс (в % за каждую секунду бега), что бот с подарком бросит его на ровном месте
  var BOT_CHEST_DROP_PERCENT_PER_SEC = 12;

  // Зрение бота: видит игрока в пределах N клеток или на одной линии без стен.
  // Потеряв игрока из виду, ещё BOT_MEMORY_SEC секунд бежит по следу, потом патрулирует.
  var BOT_VISION_CELLS = 23;
  var BOT_MEMORY_SEC = 2;

  var ROLES = ['HUNTER', 'FLANKER', 'GUARD'];

  // Буферы для быстрого BFS по сетке 32x22 (без аллокаций в игровом цикле)
  var TOTAL_CELLS = COLS * ROWS;
  var visited = new Uint8Array(TOTAL_CELLS);
  var firstDir = new Int8Array(TOTAL_CELLS); // 1:LEFT, 2:RIGHT, 3:UP, 4:DOWN
  var queue = new Int16Array(TOTAL_CELLS);

  function spawnAll(spawnList) {
    enemies = [];
    for (var i = 0; i < spawnList.length; i++) {
      var sp = spawnList[i];
      enemies.push({
        id: i,
        role: ROLES[i % ROLES.length],
        spawnCol: sp.col,
        spawnRow: sp.row,
        x: sp.x,
        y: sp.y,
        dir: -1,
        state: 'IDLE',
        speedMul: 0.94 + (i % 3) * 0.05,
        animTimer: 0,
        hasChest: false,
        trappedTimer: 0,
        respawnTimer: 0,
        chainDropCooldown: 0,
        aiTimer: i * 0.05,
        moveDir: 0, // 0:NONE, 1:LEFT, 2:RIGHT, 3:UP, 4:DOWN
        aggro: false,
        wasFalling: false

      });
    }
    return enemies;
  }

  function isEnemyAt(tx, ty, ignoreEnemy) {
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e === ignoreEnemy || e.respawnTimer > 0) continue;
      var ex = Math.floor((e.x + TILE * 0.5) / TILE);
      var ey = Math.floor((e.y + TILE * 0.5) / TILE);
      if (ex === tx && ey === ty) return e;
    }
    return null;
  }

  // кто сидит в яме с этой клеткой (другой бот, не я)
  function trapMateAt(tx, ty, self) {
    if (!W.isHoleAt(tx, ty)) return null;
    for (var i = 0; i < enemies.length; i++) {
      var o = enemies[i];
      if (o === self || o.respawnTimer > 0) continue;
      if (Math.floor((o.x + TILE * 0.5) / TILE) === tx && Math.floor((o.y + TILE * 0.5) / TILE) === ty) return o;
    }
    return null;
  }

  function findRespawnCell(ptx) {
    var candidateRows = [0, 1];
    var startCol = Math.floor(Math.random() * COLS);

    for (var rIdx = 0; rIdx < candidateRows.length; rIdx++) {
      var r = candidateRows[rIdx];
      for (var step = 0; step < COLS; step++) {
        var c = (startCol + step) % COLS;
        if (Math.abs(c - ptx) < 4) continue;
        var t = W.getTile(c, r);
        if ((t === 0 || t === 2 || t === 4) && !W.isHoleAt(c, r) && isEnemyAt(c, r, null) === null) {
          return { col: c, row: r };
        }
      }
    }

    for (var r2 = 0; r2 < 3; r2++) {
      for (var c2 = 0; c2 < COLS; c2++) {
        var tc = (startCol + c2) % COLS;
        if (!W.isSolid(tc, r2) && !W.isHoleAt(tc, r2)) {
          return { col: tc, row: r2 };
        }
      }
    }
    return { col: 1, row: 0 };
  }

  // BFS-поиск маршрута по сетке 32x22:
  // боты НЕ боятся выкопанных ям (считают их обычным полом, поэтому забегают и падают в них)
  var bfsReached = false;

  function seesPlayer(ex, ey, ptx, pty) {
    if (Math.abs(ex - ptx) + Math.abs(ey - pty) <= BOT_VISION_CELLS) return true;
    if (ey === pty) {
      var st = ptx > ex ? 1 : -1;
      for (var c = ex + st; c !== ptx; c += st) if (W.isSolid(c, ey)) return false;
      return true;
    }
    return false;
  }

  // Патруль: бежит прямо, у препятствия (стена, бот, обрыв) разворачивается
  function patrolDir(e, ex, ey) {
    var floorHere = W.isSupportTile(ex, ey + 1) || isEnemyAt(ex, ey + 1, e) !== null;
    if (W.getTile(ex, ey) === 2 && !floorHere) { // посреди лестницы: до конца
      if (!e.patrolV) e.patrolV = (e.id % 2) ? 3 : 4;
      return e.patrolV;
    }
    if (!e.patrolMove) e.patrolMove = (e.id % 2) ? 1 : 2;
    for (var t = 0; t < 2; t++) {
      var d = e.patrolMove === 1 ? -1 : 1, nx = ex + d;
      // обрыв не препятствие: бот бежит дальше и падает; разворот только у стены или другого бота
      var ok = nx >= 0 && nx < COLS && !W.isSolid(nx, ey) && isEnemyAt(nx, ey, e) === null;
      if (ok) return e.patrolMove;
      e.patrolMove = 3 - e.patrolMove;
    }
    return 0;
  }

  function findNextStepBFS(startX, startY, targetX, targetY, selfEnemy) {
    bfsReached = false;
    if (startX === targetX && startY === targetY) { bfsReached = true; return 0; }

    for (var i = 0; i < TOTAL_CELLS; i++) {
      visited[i] = 0;
      firstDir[i] = 0;
    }

    var head = 0;
    var tail = 0;
    var startIdx = startY * COLS + startX;
    visited[startIdx] = 1;
    queue[tail++] = startIdx;

    var bestFallbackDir = 0;
    var startDist = Math.abs(startX - targetX) + Math.abs(startY - targetY);
    var bestFallbackDist = 99999;

    while (head < tail) {
      var curr = queue[head++];
      var cx = curr % COLS;
      var cy = (curr / COLS) | 0;
      var stepDir = firstDir[curr];

      if (cx === targetX && cy === targetY) {
        bfsReached = true;
        return stepDir;
      }

      var dist = Math.abs(cx - targetX) + Math.abs(cy - targetY);
      if (stepDir !== 0 && dist < bestFallbackDist) {
        bestFallbackDist = dist;
        bestFallbackDir = stepDir;
      }

      var t = W.getTile(cx, cy);
      var below = W.getTile(cx, cy + 1);
      // В поиске пути выкопанная яма под ногами считается опорой — бот бежит по ней и падает
       
      // var supported = (t === 2 || t === 4 || below === 1 || below === 3 || below === 6 || below === 2 || W.isHoleAt(cx, cy + 1));

      var enemyBelow = selfEnemy ? (isEnemyAt(cx, cy + 1, selfEnemy) !== null) : false;
      var supported = (t === 2 || t === 4 || below === 1 || below === 3 || below === 6 || below === 2 || W.isHoleAt(cx, cy + 1) || enemyBelow);

      if (!supported) {
        var nyFall = cy + 1;
        if (nyFall < ROWS && !W.isSolid(cx, nyFall) && trapMateAt(cx, nyFall, selfEnemy) === null) {
          var nIdxFall = nyFall * COLS + cx;
          if (!visited[nIdxFall]) {
            visited[nIdxFall] = 1;
            firstDir[nIdxFall] = stepDir !== 0 ? stepDir : 4;
            queue[tail++] = nIdxFall;
          }
        }
        continue;
      }

      // 1. ВЛЕВО / ВПРАВО
      for (var d = -1; d <= 1; d += 2) {
        var nx = cx + d;
        if (nx >= 0 && nx < COLS && !W.isSolid(nx, cy)) {
          if (stepDir === 0 && selfEnemy && isEnemyAt(nx, cy, selfEnemy) !== null) continue;
          var nIdxH = cy * COLS + nx;
          if (!visited[nIdxH]) {
            visited[nIdxH] = 1;
            firstDir[nIdxH] = stepDir !== 0 ? stepDir : (d < 0 ? 1 : 2);
            queue[tail++] = nIdxH;
          }
        }
      }

      // 2. ВВЕРХ по лестнице
      if (t === 2 && cy > 0 && !W.isSolid(cx, cy - 1)) {
        if (!(stepDir === 0 && selfEnemy && isEnemyAt(cx, cy - 1, selfEnemy) !== null)) {
          var nIdxUp = (cy - 1) * COLS + cx;
          if (!visited[nIdxUp]) {
            visited[nIdxUp] = 1;
            firstDir[nIdxUp] = stepDir !== 0 ? stepDir : 3;
            queue[tail++] = nIdxUp;
          }
        }
      }

      // 3. ВНИЗ (по лестнице, на лестницу ниже, в яму к игроку или спрыгивание с цепи)
      if (cy + 1 < ROWS && !W.isSolid(cx, cy + 1) && trapMateAt(cx, cy + 1, selfEnemy) === null) {
        var canGoDown = (t === 2 || below === 2 || t === 4 || below === 0 || below === 4 || below === 5 || W.isHoleAt(cx, cy + 1));
        if (canGoDown) {
          if (!(stepDir === 0 && selfEnemy && isEnemyAt(cx, cy + 1, selfEnemy) !== null)) {
            var nIdxDown = (cy + 1) * COLS + cx;
            if (!visited[nIdxDown]) {
              visited[nIdxDown] = 1;
              firstDir[nIdxDown] = stepDir !== 0 ? stepDir : 4;
              queue[tail++] = nIdxDown;
            }
          }
        }
      }
    }

    // идём к ближайшей достижимой точке, только если она ближе, чем стоим (иначе не дёргаемся)
    return bestFallbackDist < startDist ? bestFallbackDir : 0;
  }

  function chooseTargetForBot(e, ex, ey, player, ptx, pty) {
    var distToPlayer = Math.abs(ex - ptx) + Math.abs(ey - pty);
    e.aggro = distToPlayer <= 5;

    if (ey === pty || distToPlayer <= 12) {
      return { x: ptx, y: pty };
    }

    if (e.role === 'GUARD') {
      var chest = W.findNearestChestTile(ex, ey);
      if (chest && chest.dist < distToPlayer) {
        return { x: chest.col, y: chest.row };
      }
    }

    return { x: ptx, y: pty };
  }

  function onTileFilled(tx, ty, onEnemyCrushed) {
    for (var i = 0; i < enemies.length; i++) {
      var en = enemies[i];
      if (en.respawnTimer > 0) continue;
      var ex = Math.floor((en.x + TILE * 0.5) / TILE);
      var ey = Math.floor((en.y + TILE * 0.5) / TILE);
      // замуровывает и того, кто стоит в яме лишь частью тела (вылезал или зашёл сбоку)
      var overlaps = Math.abs(en.x - tx * TILE) < 16 && Math.abs(en.y - ty * TILE) < 16;
      if ((ex === tx && ey === ty) || overlaps) {
        en.respawnTimer = 1.4;
        en.trappedTimer = 0;
        en.moveDir = 0;
        W.spawnSparkles(tx * TILE + 12, ty * TILE + 12, '#38bdf8', 14);
        if (onEnemyCrushed) onEnemyCrushed(en);
      }
    }
  }

  function hitsPlayer(e, player) {
    return Math.abs(e.x - player.x) < 16 && Math.abs(e.y - player.y) < 16;
  }

  function update(dt, state, player, onKillPlayer) {
    if (state.gameState !== 'PLAY' || !player) return;

    var ptx = Math.max(0, Math.min(COLS - 1, Math.floor((player.x + TILE * 0.5) / TILE)));
    var pty = Math.max(0, Math.min(ROWS - 1, Math.floor((player.y + TILE * 0.5) / TILE)));

    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e.chainDropCooldown > 0) e.chainDropCooldown -= dt;

      // 1. Возрождение наверху после замуровывания
      if (e.respawnTimer > 0) {
        e.respawnTimer -= dt;
        if (e.respawnTimer <= 0) {
          var spot = findRespawnCell(ptx);
          e.x = spot.col * TILE;
          e.y = spot.row * TILE;
          e.moveDir = 0;
          e.aiTimer = 0;
          W.spawnSparkles(e.x + 12, e.y + 12, '#bae6fd', 10);
        }
        continue;
      }

      var ex = Math.floor((e.x + TILE * 0.5) / TILE);
      var ey = Math.floor((e.y + TILE * 0.5) / TILE);

      // страховка: бот оказался внутри блока (заросшая яма) — считается замурованным
      if (W.isSolid(ex, ey)) {
        e.respawnTimer = 1.4;
        e.trappedTimer = 0;
        e.moveDir = 0;
        W.spawnSparkles(ex * TILE + 12, ey * TILE + 12, '#38bdf8', 14);
        continue;
      }

      // 2. Попадание в прожжённую яму и вылезание из неё
// 2. Попадание в прожжённую яму и вылезание из неё
// 2. Попадание в прожжённую яму и вылезание из неё
      if (W.isHoleAt(ex, ey) && (e.trappedTimer > 0 || e.y < ey * TILE - 4)) {
        // в одной яме двое не помещаются: второй остаётся стоять сверху
        var mate = trapMateAt(ex, ey, e);
        if (mate && mate.trappedTimer > e.trappedTimer) {
          e.trappedTimer = 0;
          e.x = ex * TILE;
          e.y = Math.max(0, ey - 1) * TILE;
          e.moveDir = 0;
          e.aiTimer = 0;
          continue;
        }

        // упал сверху — стоит по центру ямы, пока не вылезет
        e.y = ey * TILE;
        e.state = 'TRAPPED';
        e.x += (ex * TILE - e.x) * Math.min(1, dt * 15);

        if (hitsPlayer(e, player)) {
          if (onKillPlayer) onKillPlayer();
          return;
        }

        e.trappedTimer += dt;

        if (e.hasChest && ey > 0 && W.getTile(ex, ey - 1) === 0) {
          W.setTile(ex, ey - 1, 5);
          e.hasChest = false;
        }

        if (e.trappedTimer >= C.TRAP_ESCAPE_TIME) {
          e.trappedTimer = 0;
          var climbY = Math.max(0, ey - 1);
          var primaryDir = (player.x >= e.x) ? 1 : -1;
          var chosenDir = 0;

          if (!W.isSolid(ex + primaryDir, climbY)) {
            chosenDir = primaryDir;
          } else if (!W.isSolid(ex - primaryDir, climbY)) {
            chosenDir = -primaryDir;
          }

          e.y = climbY * TILE;
          if (chosenDir !== 0) {
            e.dir = chosenDir;
            e.x = (ex + chosenDir) * TILE;
            e.moveDir = (chosenDir < 0) ? 1 : 2;
          }
          e.aiTimer = 0.08;
        }
        continue;
      } else if (!W.isHoleAt(ex, ey)) {
        e.trappedTimer = 0;
      }

      var speed = C.ENEMY_BASE_SPEED * e.speedMul;
      var curTile = W.getTile(ex, ey);
      var belowTile = W.getTile(ex, ey + 1);
      var headTile = W.getTile(ex, Math.floor((e.y + 2) / TILE));
      var footTile = W.getTile(ex, Math.floor((e.y + TILE - 2) / TILE));

      var onLadder = (curTile === 2 || headTile === 2 || footTile === 2);
      var alignedToRow = Math.abs(e.y - ey * TILE) <= 4.0;
      // треснувший блок (тип 6) проваливается и под ботом, как под игроком
      if (alignedToRow && W.getTile(ex, ey + 1) === 6) W.triggerFakeBlock(ex, ey + 1);
      var onTopOfLadder = alignedToRow && (belowTile === 2) && (curTile !== 2);
      var onRope = (curTile === 4 && Math.abs(e.y - ey * TILE) <= 5.0 && e.chainDropCooldown <= 0);
      // var onFloor = alignedToRow && (W.isSupportTile(ex, ey + 1) || isEnemyAt(ex, ey + 1, e) !== null);
      // var onFloor = alignedToRow && (W.isSupportTile(ex, ey + 1) || isEnemyAt(ex, ey + 1, e) !== null || W.isHoleAt(ex, ey));
      var onFloor = alignedToRow && (W.isSupportTile(ex, ey + 1) || isEnemyAt(ex, ey + 1, e) !== null); 
      var supported = onLadder || onRope || onFloor || onTopOfLadder;

      // 3. Падение в воздухе (в том числе в прожжённую яму)
if (!supported) {
        e.state = 'FALL';
        e.x += (ex * TILE - e.x) * Math.min(1, dt * 15);
        var prevY = e.y;
        e.y += speed * 1.4 * dt;

        var crossedRow = Math.floor(e.y / TILE);
        if (prevY < crossedRow * TILE && isEnemyAt(ex, crossedRow + 1, e) !== null) {
          e.y = crossedRow * TILE;
          e.aiTimer = 0;
        }

        var landedRow = Math.floor((e.y + TILE - 1) / TILE);
        if (W.getTile(ex, landedRow + 1) === 6) W.triggerFakeBlock(ex, landedRow + 1);
        var hitFloor = W.isSupportTile(ex, landedRow + 1) || W.getTile(ex, landedRow + 1) === 2 || isEnemyAt(ex, landedRow + 1, e) !== null;
        if (hitFloor && e.y >= landedRow * TILE) {
          e.y = landedRow * TILE;
          e.aiTimer = 0;
        }
      } else {
        // 4. Тактическое спрыгивание с нити-цепи, если игрок находится под ботом
        if (onRope && pty > ey && Math.abs(ex - ptx) <= 1 && !W.isSolid(ex, ey + 1)) {
          e.chainDropCooldown = 0.45;
          e.y += 7;
          e.moveDir = 4;
          e.aiTimer = 0.12;
        } else if (ex === ptx && ey === pty) {
          // 5a. В одном тайле с игроком — дожимаем по точным пикселям с любой стороны
          if (Math.abs(player.x - e.x) > 2) {
            e.moveDir = (player.x < e.x) ? 1 : 2;
          } else if (Math.abs(player.y - e.y) > 2) {
            e.moveDir = (player.y < e.y) ? 3 : 4;
          }
        } else {
          // 5b. Решение раз в 0.14с: погоня, если видит игрока (или помнит), иначе патруль
          if (e.reverseTimer > 0) {
            e.reverseTimer -= dt; // уткнулись в другого бота: бежим в обратную сторону
            e.moveDir = e.reverseDir;
          } else {
            e.aiTimer -= dt;
            if (e.aiTimer <= 0) {
              e.aiTimer = 0.14;
              if (seesPlayer(ex, ey, ptx, pty)) e.chaseTimer = BOT_MEMORY_SEC;
              else if (e.chaseTimer > 0) e.chaseTimer -= 0.14;
              var target = chooseTargetForBot(e, ex, ey, player, ptx, pty);
              var wantsChest = (target.x !== ptx || target.y !== pty);
              var dir = 0;
              if (e.noPathTimer > 0) e.noPathTimer -= 0.14;
              if (e.chaseTimer > 0 || wantsChest) {
                dir = findNextStepBFS(ex, ey, target.x, target.y, e);
                if (!bfsReached) {
                  dir = findNextStepBFS(ex, ey, ptx, pty, null);
                  // пути нет и недавно уже не нашлось: патруль, но настоящий путь ищем каждый раз
                  if (!bfsReached && e.noPathTimer > 0) dir = 0;
                }
              }
              if (dir === 0 && (e.chaseTimer > 0 || wantsChest)) e.noPathTimer = 1.5; // подойти ближе нельзя: патрулируем, не дёргаемся
              if (dir === 0) dir = patrolDir(e, ex, ey);
              e.moveDir = dir;
            }
          }
        }

        // 6. Плавное исполнение выбранного направления
        var moved = false;
        if (e.moveDir === 3) {
          var nextUpY = e.y - speed * 0.9 * dt;
          var nextHeadTy = Math.floor((nextUpY + 2) / TILE);
          if (onLadder && !W.isSolid(ex, nextHeadTy)) {
            if (isEnemyAt(ex, ey - 1, e) === null || e.y > ey * TILE + 2) {
              e.x += (ex * TILE - e.x) * Math.min(1, dt * 16);
              e.y = Math.max(0, nextUpY);
              moved = true;
            } else {
              e.aiTimer = 0;
            }
          } else if (curTile !== 2 && belowTile === 2 && e.y > ey * TILE) {
            e.y = Math.max(ey * TILE, nextUpY);
            moved = true;
          } else {
            e.aiTimer = 0;
          }
        } else if (e.moveDir === 4) {
          if ((onLadder || belowTile === 2) && !W.isSolid(ex, ey + 1)) {
            if (isEnemyAt(ex, ey + 1, e) === null) {
              e.x += (ex * TILE - e.x) * Math.min(1, dt * 16);
              e.y += speed * 0.9 * dt;
              moved = true;
            } else {
              e.aiTimer = 0;
            }
          } else if (onRope && !W.isSolid(ex, ey + 1)) {
            e.chainDropCooldown = 0.45;
            e.y += 7;
            moved = true;
          } else if (!W.isSolid(ex, ey + 1)) {
            if (isEnemyAt(ex, ey + 1, e) === null) {
              e.y += speed * 0.95 * dt;
              moved = true;
            } else {
              e.aiTimer = 0;
            }
          } else {
            e.aiTimer = 0;
          }
        } else if (e.moveDir === 1 || e.moveDir === 2) {
          if (onLadder && Math.abs(e.y - ey * TILE) > 3.0) {
            if (e.y > ey * TILE) {
              e.y = Math.max(ey * TILE, e.y - speed * 0.9 * dt);
            } else {
              e.y = Math.min(ey * TILE, e.y + speed * 0.9 * dt);
            }
            moved = true;
          } else {
            var hDir = (e.moveDir === 1) ? -1 : 1;
            e.dir = hDir;
            var nextX = e.x + hDir * speed * dt;
            var checkTx = Math.floor((nextX + (hDir > 0 ? 20 : 3)) / TILE);
            var walkTy = Math.round(e.y / TILE);

            var blockedByAlly = isEnemyAt(checkTx, walkTy, e) !== null;
            if (!W.isSolid(checkTx, walkTy) && !blockedByAlly) {
              e.x = Math.max(0, Math.min((COLS - 1) * TILE, nextX));
              e.y += (walkTy * TILE - e.y) * Math.min(1, dt * 18);
              moved = true;
            } else {
              e.aiTimer = 0;
              e.patrolMove = 3 - e.moveDir;
              if (blockedByAlly) {
                e.reverseDir = (e.moveDir === 1) ? 2 : 1;
                e.reverseTimer = 0.4 + Math.random() * 0.5;
              }
            }
          }
        }

        if (!moved && (e.moveDir === 3 || e.moveDir === 4)) e.patrolV = 7 - e.moveDir;
        if (moved) e.animTimer += dt * 8;
        if (onRope) e.state = 'ROPE';
        else if (onLadder && (e.moveDir === 3 || e.moveDir === 4)) e.state = 'CLIMB';
        else if (moved) e.state = 'RUN';
        else e.state = 'IDLE';
      }

      // 7. Подбор подарка врагом
      var curEx = Math.floor((e.x + TILE * 0.5) / TILE);
      var curEy = Math.floor((e.y + TILE * 0.5) / TILE);
      var lump = isEnemyAt(curEx, curEy, e);
      if (lump !== null && lump.trappedTimer <= 0 && !W.isHoleAt(curEx, curEy)) {
        var push = (e.x === lump.x) ? (e.id % 2 ? 1 : -1) : (e.x > lump.x ? 1 : -1);
        var rowTy = Math.round(e.y / TILE);
        var pushed = false;
        for (var pd = 0; pd < 2 && !pushed; pd++) {
          var dd = pd === 0 ? push : -push;
          var nx2 = e.x + dd * 140 * dt;
          if (!W.isSolid(Math.floor((nx2 + (dd > 0 ? 20 : 3)) / TILE), rowTy)) {
            e.x = Math.max(0, Math.min((COLS - 1) * TILE, nx2));
            pushed = true;
          }
        }
        if (!pushed) { // узкая шахта: верхний лезет вверх
          var upper = (e.y < lump.y || (e.y === lump.y && e.id > lump.id));
          var ny2 = e.y + (upper ? -1 : 1) * 90 * dt;
          if (!W.isSolid(Math.floor((e.x + 12) / TILE), Math.floor((ny2 + (upper ? 2 : 22)) / TILE))) e.y = ny2;
        }
        e.aiTimer = 0;
      }
      if (e.chestCooldown > 0) e.chestCooldown -= dt;
      // бросок: только на ровном полу (не на лестнице, не на канате, не в яме)
      if (e.hasChest && e.state === 'RUN' && !(e.chestCooldown > 0) &&
          W.getTile(curEx, curEy) === 0 && !W.isHoleAt(curEx, curEy) && W.isSupportTile(curEx, curEy + 1) &&
          Math.random() * 100 < BOT_CHEST_DROP_PERCENT_PER_SEC * dt) {
        W.setTile(curEx, curEy, 5);
        e.hasChest = false;
        e.chestCooldown = 2.5; // сразу заново не поднимает
      }
      var cellKey = curEy * COLS + curEx;
      if (e.chestSkip !== undefined && e.chestSkip !== cellKey) e.chestSkip = -1;
      if (!e.hasChest && W.getTile(curEx, curEy) === 5 && !(e.chestCooldown > 0) && e.chestSkip !== cellKey) {
        if (Math.random() * 100 < BOT_CHEST_PICK_PERCENT) {
          W.setTile(curEx, curEy, 0);
          e.hasChest = true;
        } else {
          e.chestSkip = cellKey; // не взял: на этой клетке больше не пробует
        }
      }

      // 8. Столкновение с игроком
      if (hitsPlayer(e, player)) {
        if (onKillPlayer) onKillPlayer();
        return;
      }
      e.wasFalling = (e.state === 'FALL' || e.moveDir === 4);
    }
  }

  ns.Enemies = {
    spawnAll: spawnAll,
    getAll: function () { return enemies; },
    isEnemyAt: isEnemyAt,
    onTileFilled: onTileFilled,
    update: update
  };
})(window.ZXXmas = window.ZXXmas || {});