(function (ns) {
  "use strict";

  var input = {
    left: false,
    right: false,
    up: false,
    down: false,
    digHeld: false,
    digHoldTime: 0,
    digTriggered: false
  };

  function setClass(el, name, on) {
    if (!el) return;
    if (on) {
      if ((' ' + el.className + ' ').indexOf(' ' + name + ' ') < 0) el.className += ' ' + name;
    } else {
      el.className = (' ' + el.className + ' ').replace(' ' + name + ' ', ' ').replace(/^\s+|\s+$/g, '');
    }
  }

  function setDigChargeVisual(active) {
    setClass(document.getElementById('btn-dig'), 'bigfire-charging', active);
  }

  function init(callbacks) {
    var btns = document.querySelectorAll('.ctrl-btn');

    function applyControlState(l, r, u, d, dig) {
      input.left = l;
      input.right = r;
      input.up = u;
      input.down = d;

      setClass(document.getElementById('btn-left'), 'active', l);
      setClass(document.getElementById('btn-right'), 'active', r);
      setClass(document.getElementById('btn-up'), 'active', u);
      setClass(document.getElementById('btn-down'), 'active', d);

      var digBtn = document.getElementById('btn-dig');
      if (dig && !input.digHeld) {
        input.digHeld = true;
        input.digHoldTime = 0;
        input.digTriggered = false;
        setClass(digBtn, 'active', true);
      } else if (!dig && input.digHeld) {
        if (!input.digTriggered) callbacks.onQuickDig();
        input.digHeld = false;
        input.digHoldTime = 0;
        input.digTriggered = false;
        setClass(digBtn, 'active', false);
        setClass(digBtn, 'bigfire-charging', false);
      }
    }

    function touchState(e) {
      if (ns.Sound) ns.Sound.unlock();
      if (e && e.preventDefault) e.preventDefault();
      var l = false, r = false, u = false, d = false, dig = false;
      var touches = e.touches || [];
      for (var i = 0; i < touches.length; i++) {
        var t = touches[i];
        for (var b = 0; b < btns.length; b++) {
          var rect = btns[b].getBoundingClientRect();
          if (t.clientX >= rect.left - 8 && t.clientX <= rect.right + 8 &&
              t.clientY >= rect.top - 8 && t.clientY <= rect.bottom + 8) {
            var k = btns[b].getAttribute('data-key');
            if (k === 'left') l = true;
            if (k === 'right') r = true;
            if (k === 'up') u = true;
            if (k === 'down') d = true;
            if (k === 'dig') dig = true;
          }
        }
      }
      applyControlState(l, r, u, d, dig);
    }

    var touchLayer = document.querySelector('.touch-controls');
    if (touchLayer) {
      touchLayer.addEventListener('touchstart', touchState, false);
      touchLayer.addEventListener('touchmove', touchState, false);
      touchLayer.addEventListener('touchend', touchState, false);
      touchLayer.addEventListener('touchcancel', touchState, false);
    }

    window.addEventListener('keydown', function (e) {
      if (callbacks.isPaused()) return;
      var code = e.keyCode;
      if (code === 37 || code === 65) input.left = true;
      if (code === 39 || code === 68) input.right = true;
      if (code === 38 || code === 87) input.up = true;
      if (code === 40 || code === 83) input.down = true;
      if ((code === 90 || code === 88 || code === 32) && !input.digHeld) {
        input.digHeld = true;
        input.digHoldTime = 0;
        input.digTriggered = false;
        setClass(document.getElementById('btn-dig'), 'active', true);
      }
    });

    window.addEventListener('keyup', function (e) {
      var code = e.keyCode;
      if (code === 37 || code === 65) input.left = false;
      if (code === 39 || code === 68) input.right = false;
      if (code === 38 || code === 87) input.up = false;
      if (code === 40 || code === 83) input.down = false;
      if (code === 90 || code === 88 || code === 32) {
        if (input.digHeld && !input.digTriggered) callbacks.onQuickDig();
        input.digHeld = false;
        input.digHoldTime = 0;
        input.digTriggered = false;
        var digBtn = document.getElementById('btn-dig');
        setClass(digBtn, 'active', false);
        setClass(digBtn, 'bigfire-charging', false);
      }
    });
  }

  ns.Input = {
    init: init,
    get: function () { return input; },
    setClass: setClass,
    setDigChargeVisual: setDigChargeVisual
  };
})(window.ZXXmas = window.ZXXmas || {});