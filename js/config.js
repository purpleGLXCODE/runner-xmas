(function (ns) {
  "use strict";

  var TILE = 24;
  var COLS = 32;
  var ROWS = 22;
  var PLAY_W = COLS * TILE;
  var PLAY_H = ROWS * TILE;
  var HUD_H = 28;

  ns.Config = {
    TILE: TILE,
    COLS: COLS,
    ROWS: ROWS,
    PLAY_W: PLAY_W,
    PLAY_H: PLAY_H,
    HUD_H: HUD_H,
    BASE_W: PLAY_W,
    BASE_H: PLAY_H + HUD_H,

    // Полное HD-качество (2x) для всех экранов, включая iPad
    RENDER_SCALE: 2,

    PLAYER_SPEED: 96,
    ENEMY_BASE_SPEED: 56,


    HOLE_DURATION: 4.8,
    FAKE_BLOCK_DURATION: 2.2,
    TRAP_ESCAPE_TIME: 3.2,
    BIGFIRE_HOLD_TIME: 0.35,
    BIGFIRE_MAX_BLOCKS: 3,

    START_LIVES: 5,
    START_BIGFIRE: 5,

    HERO_RIM_LIGHT: false,

    TILE_ATLAS: {
      cols: 8,
      cellW: 64,
      cellH: 64,
      counts: [4, 4, 4, 4, 1, 0, 4, 1]
    },

    CHAIN_DECOR_CHANCE: 40,
    LADDER_DECOR_CHANCE: 25,

    HERO_ATLAS: { 
      cell: 128, 
      counts: [12, 16, 7, 9, 6, 6, 8, 6] },



    // ряд 0 IDLE, ряд 1 бег: сколько кадров в каждом
    BOT_ATLAS: { 
      cell: 128, 
      counts: [16, 16, 6, 4, 2] 
    },

    DECOR_ATLAS: {
      cols: 9,
      rows: 4,
      cellW: 64,
      cellH: 64,
      // сколько кадров анимации в каждом из 9 столбцов (от 1 до 4):
      // 0:tree, 1:lantern, 2:fire, 3:crystalB, 4..8: остальные типы
      counts: [1, 1, 1, 4, 4, 4, 4, 4, 4]
    },

    ASSET_FILES: {
      hero: 'assets/hero1.png?v=11',
      enemies: 'assets/bot.png?v=11',
      tiles: 'assets/winter_tiles.png?v=11',
      // tiles: 'assets/fire_tiles.png?v=11',
      // tiles: 'assets/crys_tiles.png?v=11',
      // tiles: 'assets/fog_tiles.png?v=11',
      decor: 'assets/decor.png?v=11',
      bg: 'assets/lvl1.png?v=11'
    },
    MUSIC_TRACKS: {
      winter: [
        'assets/music/Where_The_Glaciers_Sleep.mp3',
        'assets/music/Steps_Across_the_Permafrost.mp3',
        'assets/music/Stride_Through_Ice.mp3'
      ],
      fire: [
        'assets/music/Footsteps_on_Basalt.mp3',
        'assets/music/The_Basalt_Run.mp3',
        'assets/music/The_Iron_Anvil_s_Toll.mp3'
      ],
      crys: [
        'assets/music/Through_the_High_Gallery.mp3',
        'assets/music/Beyond_the_Midnight_Ridge.mp3',
        'assets/music/Beneath_the_Glacial_Arch.mp3'
      ], 
      forg: [
        'assets/music/Crown_of_Ancient_Stone.mp3',
        'assets/music/Crossing_the_Frozen_Nave.mp3',
        'assets/music/Upon_the_Cold_Stone.mp3'
      ],            
      wood: [
        'assets/music/Beneath_the_Ancient_Boughs.mp3',
        'assets/music/Pines_at_the_Edge_of_Night.mp3',
        'assets/music/Beneath_the_Frozen_Bough.mp3'
      ],            
      mech: [
        'assets/music/Winter’s_Clockwork_Heart.mp3',
        'assets/music/The_Iron_Pendulum.mp3',
        'assets/music/Beneath_the_Iron_Hall.mp3'
      ], 
      magic: [
        'assets/music/The_Unlit_Nave.mp3',
        'assets/music/Under_the_Stone_Arches.mp3',
        'assets/music/Paths_Through_The_Stone.mp3',
        'assets/music/Where_the_Archway_Sleeps.mp3',
      ],                  
    },
    // Погода на уровнях (остальные уровни — обычный снег):
    WEATHER: {
      ash:    [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40], // пепел и угольки
      leaves: [81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100], // зелёные листья
      magic:  [121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140]  // сиреневые мини-листья
    },

    // Привязка спрайтов блоков к уровням: путь к файлу -> массив уровней или диапазонов
    // Если уровень не попал ни в один список — берётся основной ASSET_FILES.tiles
    // Имя файла в папке assets/ -> массив уровней
TILE_THEMES: {
  'winter_tiles.png': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 141,142,143,144,145,146,147,148,149,150],
  'fire_tiles.png':   [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40],
  'crys_tiles.png':   [41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60],
  'fog_tiles.png':    [61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80],
  'wood_tiles.png':   [81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100],
  'mech_tiles.png':   [101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120],
  'magic_tiles.png':  [121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140],
},
    // Сколько всего файлов фонов лежит в assets/levels/ (1.png .. 30.png)
    BG_COUNT: 3,

    // Ручная привязка: номер уровня -> номер фона (имеет приоритет над авто-циклом)
    LEVEL_BG: {
      1: 1,
      2: 2,
      3: 3,
      4: 4,
      5: 7,
      6: 6,
      7: 5,
      8: 8,
      9: 9,
      10: 10,
      11: 8,
      12: 5,
      13: 4,
      14: 9,
      15: 4,
      16: 1,
      17: 7,
      18: 1,
      19: 3,
      20: 7,
      21: 21,
      22: 24,
      23: 21,
      24: 23,
      25: 24,
      26: 22,
      27: 25,
      28: 24,
      29: 23,
      30: 21,
      31: 25,
      32: 22,
      33: 21,
      34: 23,
      35: 24,
      36: 23,
      37: 25,
      38: 22,
      39: 25,
      40: 21,
      41: 42,
      42: 44,
      43: 46,
      44: 41,
      45: 44,
      46: 45,
      47: 46,
      48: 45,
      49: 42,
      50: 46,
      51: 45,
      52: 46,
      53: 45,
      54: 44,
      55: 44,
      56: 43,
      57: 42,
      58: 43,
      59: 42,
      60: 43,
      61: 61,
      62: 65,
      63: 63,
      64: 61,
      65: 64,
      66: 62,
      67: 65,
      68: 61,
      69: 65,
      70: 63,
      71: 65,
      72: 61,
      73: 63,
      74: 62,
      75: 63,
      76: 61,
      77: 65,
      78: 62,
      79: 63,
      80: 64,
      81: 84,
      82: 82,
      83: 83,
      84: 81,
      85: 85,
      86: 81,
      87: 85,
      88: 84,
      89: 82,
      90: 83,
      91: 82,
      92: 84,
      93: 83,
      94: 81,
      95: 85,
      96: 84,
      97: 82,
      98: 85,
      99: 83,
      100: 85,
      101: 101,
      102: 102,
      103: 103,
      104: 105,
      105: 101,
      106: 104,
      107: 103,
      108: 101,
      109: 105,
      110: 102,
      111: 101,
      112: 105,
      113: 103,
      114: 101,
      115: 104,
      116: 105,
      117: 102,
      118: 104,
      119: 105,
      120: 103,
      121: 121,
      122: 122,
      123: 123,
      124: 124,
      125: 125,
      126: 124,
      127: 123,
      128: 121,
      129: 125,
      130: 122,
      131: 121,
      132: 125,
      133: 123,
      134: 124,
      135: 121,
      136: 125,
      137: 124,
      138: 122,
      139: 123,
      140: 124,
      141: 7,
      142: 3,
      143: 6,
      144: 1,
      145: 10,
      146: 8,
      147: 1,
      148: 7,
      149: 9,
      150: 1
    },

        BULB_PALETTE: [
      { hex: '#ef4444', r: 255, g: 65, b: 65 },
      { hex: '#22c55e', r: 60, g: 255, b: 110 },
      { hex: '#eab308', r: 255, g: 215, b: 50 },
      { hex: '#38bdf8', r: 65, g: 195, b: 255 }
    ]
  };
})(window.ZXXmas = window.ZXXmas || {});