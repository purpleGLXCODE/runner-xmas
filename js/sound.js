(function (ns) {
  "use strict";

  var ctx = null;
  var masterGain = null;
  var echoDelay = null;
  var echoFeedback = null;
  var echoFilter = null;

  var buffers = {};     // key -> [AudioBuffer, ...]
  var htmlPools = {};   // key -> [[Audio, ...], ...]
  var poolIdx = {};     // key -> [int, ...]
  var lastPick = {};    // key -> последний индекс, чтобы не было повторов подряд
  var unlocked = false;
  var enabled = true;
  var isFileProto = (window.location.protocol === 'file:');

  try {
    var saved = localStorage.getItem('zx_sound_enabled');
    if (saved === '0') enabled = false;
  } catch (e) {}

  var FILES = {
    chest: [
      'assets/sfx/chest0.mp3?v=1',
      'assets/sfx/chest1.mp3?v=1',
      'assets/sfx/chest2.mp3?v=1',
      'assets/sfx/chest3.mp3?v=1'
    ],
    shoot: [
      'assets/sfx/shoot0.wav?v=1',
      'assets/sfx/shoot1.wav?v=1',
      'assets/sfx/shoot2.wav?v=1'
    ],
    exit: 'assets/sfx/exit.mp3?v=1',
    fin:  'assets/sfx/fin.mp3?v=1'
  };

  function ensureContext() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;

    ctx = new AC();
    masterGain = ctx.createGain();
    masterGain.gain.value = enabled ? 0.85 : 0;
    masterGain.connect(ctx.destination);

    // Пещерное эхо для Web Audio (HTTP/HTTPS/iPad)
    echoDelay = ctx.createDelay(1.0);
    echoDelay.delayTime.value = 0.135;

    echoFeedback = ctx.createGain();
    echoFeedback.gain.value = 0.28;

    echoFilter = ctx.createBiquadFilter();
    echoFilter.type = 'lowpass';
    echoFilter.frequency.value = 1800;

    echoDelay.connect(echoFilter);
    echoFilter.connect(echoFeedback);
    echoFeedback.connect(echoDelay);
    echoFilter.connect(masterGain);

    return ctx;
  }

  function buildHtmlPool(key, vIdx, url) {
    if (!htmlPools[key]) {
      htmlPools[key] = [];
      poolIdx[key] = [];
    }
    var pool = [];
    for (var i = 0; i < 4; i++) {
      var a = new Audio();
      a.preload = 'auto';
      a.src = url;
      pool.push(a);
    }
    htmlPools[key][vIdx] = pool;
    poolIdx[key][vIdx] = 0;
  }

  function decodeFile(key, vIdx, url) {
    buildHtmlPool(key, vIdx, url);
    if (isFileProto) return;

    var ac = ensureContext();
    if (!ac) return;

    if (!buffers[key]) buffers[key] = [];

    var xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.responseType = 'arraybuffer';
    xhr.onload = function () {
      if (xhr.status === 200 || xhr.status === 0) {
        ac.decodeAudioData(xhr.response, function (buf) {
          buffers[key][vIdx] = buf;
        }, function () {});
      }
    };
    xhr.onerror = function () {};
    xhr.send();
  }

  function init() {
    if (!isFileProto) ensureContext();
    for (var k in FILES) {
      if (!FILES.hasOwnProperty(k)) continue;
      var entry = FILES[k];
      var list = Array.isArray(entry) ? entry : [entry];
      for (var i = 0; i < list.length; i++) {
        decodeFile(k, i, list[i]);
      }
    }
  }

  function unlock() {
    if (isFileProto) {
      unlocked = true;
      return;
    }
    var ac = ensureContext();
    if (!ac) return;
    if (ac.state === 'suspended' && ac.resume) {
      ac.resume();
    }
    if (!unlocked) {
      unlocked = true;
      var buf = ac.createBuffer(1, 1, 22050);
      var src = ac.createBufferSource();
      src.buffer = buf;
      src.connect(ac.destination);
      if (src.start) src.start(0);
    }
  }

  function pickVariantIndex(name, count) {
    if (count <= 1) return 0;
    var idx = Math.floor(Math.random() * count);
    if (idx === lastPick[name]) {
      idx = (idx + 1) % count;
    }
    lastPick[name] = idx;
    return idx;
  }

  function playHtml(name, vol, rate, echo) {
    var variants = htmlPools[name];
    if (!variants || !variants.length) return;

    var vIdx = pickVariantIndex(name, variants.length);
    var pool = variants[vIdx];
    if (!pool || !pool.length) return;

    function trigger(v, r) {
      var idx = poolIdx[name][vIdx] % pool.length;
      poolIdx[name][vIdx] = idx + 1;
      var a = pool[idx];
      try {
        a.pause();
        a.currentTime = 0;
        a.volume = Math.max(0, Math.min(1, v));
        a.playbackRate = r;
        var p = a.play();
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }

    trigger(vol, rate);

    if (echo > 0) {
      setTimeout(function () {
        if (enabled) trigger(vol * echo * 0.65, rate * 0.98);
      }, 135);
    }
  }

  function play(name, opts) {
    if (!enabled) return;
    unlock();

    opts = opts || {};
    var vol = opts.volume !== undefined ? opts.volume : 0.7;
    var echo = opts.echo !== undefined ? opts.echo : 0.45;
    var rate = opts.rate !== undefined ? opts.rate : 1.0;

    var ac = !isFileProto ? ensureContext() : null;
    var bufList = buffers[name];

    // 1. Web Audio API
    if (ac && bufList && bufList.length > 0) {
      var ready = [];
      for (var i = 0; i < bufList.length; i++) {
        if (bufList[i]) ready.push(bufList[i]);
      }
      if (ready.length > 0) {
        var buf = ready[pickVariantIndex(name, ready.length)];
        var src = ac.createBufferSource();
        src.buffer = buf;
        src.playbackRate.value = rate;

        var dryGain = ac.createGain();
        dryGain.gain.value = vol;
        src.connect(dryGain);
        dryGain.connect(masterGain);

        if (echo > 0 && echoDelay) {
          var wetGain = ac.createGain();
          wetGain.gain.value = vol * echo;
          src.connect(wetGain);
          wetGain.connect(echoDelay);
        }

        if (src.start) src.start(0);
        return;
      }
    }

    // 2. Фоллбэк для file://
    playHtml(name, vol, rate, echo);
  }

  function toggle() {
    enabled = !enabled;
    if (masterGain && ctx) {
      masterGain.gain.value = enabled ? 0.85 : 0;
    }
    try { localStorage.setItem('zx_sound_enabled', enabled ? '1' : '0'); } catch (e) {}
    if (enabled) unlock();
    return enabled;
  }

  ns.Sound = {
    init: init,
    unlock: unlock,
    play: play,
    toggle: toggle,
    isEnabled: function () { return enabled; }
  };
})(window.ZXXmas = window.ZXXmas || {});