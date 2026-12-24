(function () {
  'use strict';

  var UI = window.InstrumentUI;
  var stageEl = document.getElementById('starterStage');
  var statusEl = document.getElementById('starterStatus');
  var valueEl = document.getElementById('starterValue');
  var tabs = Array.from(stageEl.querySelectorAll('[data-mode]'));

  var modes = [
    { status: 'MODE 1 · READY', readout: '047857 · IDLE' },
    { status: 'MODE 2 · STREAM', readout: '047857 · 250 MS' }
  ];
  var activeMode = 0;

  var stageStatus = UI.createStageStatus(statusEl, function () {
    return modes[activeMode].status;
  });

  function setMode(idx) {
    activeMode = idx % modes.length;
    tabs.forEach(function (t, i) {
      var on = i === activeMode;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    valueEl.textContent = modes[activeMode].readout;
    stageStatus.update();
  }

  tabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setMode(parseInt(btn.getAttribute('data-mode'), 10));
    });
  });

  stageEl.querySelectorAll('[data-action]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var act = btn.getAttribute('data-action');
      if (act === 'ping') stageStatus.flash('PULSE ACKNOWLEDGED', 1600);
      if (act === 'toggle') setMode(activeMode + 1);
    });
  });

  UI.bindStageHotkeys(stageEl, function (e) {
    if (e.code === 'KeyP') {
      stageStatus.flash('PULSE ACKNOWLEDGED', 1600);
      return true;
    }
    if (e.code === 'KeyM') {
      setMode(activeMode + 1);
      return true;
    }
    if (e.code === 'Digit1' || e.code === 'Digit2') {
      setMode(parseInt(e.code.slice(-1), 10) - 1);
      return true;
    }
    return false;
  });

  setMode(0);
})();
