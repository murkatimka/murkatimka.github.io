(function () {
  'use strict';

  var UI = window.InstrumentUI;
  var stageEl = document.getElementById('hyklStage');
  var statusEl = document.getElementById('hyklStatus');
  var paneSelectBtns = Array.from(stageEl.querySelectorAll('[data-select-pane]'));
  var filterBar = document.getElementById('filterBar');
  var filterInput = document.getElementById('filterInput');
  var quickLookDrawer = document.getElementById('quickLookDrawer');
  var qlTitle = document.getElementById('qlTitle');
  var qlBody = document.getElementById('qlBody');
  var helpOverlay = document.getElementById('helpOverlay');

  var PANE_DATA = [
    {
      activeTab: 0,
      selected: 1,
      tabs: [
        {
          label: '1: hykl',
          path: '/Users/murka/src/hykl',
          time: '0.04 ms',
          entries: [
            { name: '../', size: 'DIR', perm: 'drwxr-xr-x', preview: 'Parent directory: /Users/murka/src' },
            { name: 'src/core/arena.c', size: '3.1 KB', perm: '-rw-r--r--', preview: '/* Linear Arena Allocator (7.72 KB / 924 entries) */\nvoid *hy_arena_alloc(hy_arena *a, size_t n) {\n    size_t aligned = (n + 7u) & ~7u;\n    if (a->offset + aligned > a->cap) return NULL;\n    void *ptr = a->buf + a->offset;\n    a->offset += aligned;\n    return ptr;\n}' },
            { name: 'src/core/vfs.c', size: '6.4 KB', perm: '-rw-r--r--', preview: '/* POSIX getdirentries64 + Timsort C17 core */\nint hy_vfs_read(const char *path, hy_arena *a);' },
            { name: 'src/core/bsdtar_safe.c', size: '4.8 KB', perm: '-rw-r--r--', preview: '/* Safe archive inspection with zip-bomb guard */\n#define HY_MAX_ARCHIVE_ENTRIES 65536\n#define HY_MAX_RATIO           100' },
            { name: 'src/ui/HYPaneView.m', size: '9.2 KB', perm: '-rw-r--r--', preview: '// Objective-C ARC AppKit flat 1px hairline view\n- (void)drawRect:(NSRect)dirtyRect { /* 0 blur, 0 shadow */ }' },
            { name: 'src/ui/HYKeymap.m', size: '4.1 KB', perm: '-rw-r--r--', preview: '// Hardware keycode router (EN / RU / UA layout independent)\ncase kVK_ANSI_J: [self moveSelection:+1]; break;' },
            { name: 'Makefile', size: '1.4 KB', perm: '-rw-r--r--', preview: 'CFLAGS = -std=c17 -O3 -Wall -Wextra -arch arm64 -arch x86_64\nFRAMEWORKS = -framework AppKit -framework QuickLookUI' },
            { name: 'hykl-0.4.0.tar.zst', size: '14.2 KB', perm: '-rw-r--r--', preview: 'Archive (bsdtar safe inspect):\n  Hykl.app/Contents/MacOS/Hykl (Universal Binary)\n  Hykl.app/Contents/Resources/AppIcon.icns' }
          ]
        },
        {
          label: '2: bspm',
          path: '/Users/murka/src/bspm',
          time: '0.03 ms',
          entries: [
            { name: '../', size: 'DIR', perm: 'drwxr-xr-x', preview: 'Parent directory: /Users/murka/src' },
            { name: 'src/tree.c', size: '5.2 KB', perm: '-rw-r--r--', preview: '/* Binary Space Partitioning layout solver (< 0.2 ms) */' },
            { name: 'src/ax_commit.c', size: '3.9 KB', perm: '-rw-r--r--', preview: '/* AXUIElement frame commit without SIP disable */' },
            { name: 'bspmrc', size: '0.6 KB', perm: '-rwxr-xr-x', preview: 'bspm config window_gap 8\nbspm config split_ratio 0.52' }
          ]
        }
      ]
    },
    {
      activeTab: 0,
      selected: 0,
      tabs: [
        {
          label: '1: /usr/bin',
          path: '/usr/bin',
          time: '2.16 ms',
          entries: [
            { name: 'bsdtar', size: '198 KB', perm: '-rwxr-xr-x', preview: 'Mach-O universal binary (arm64e, x86_64)\nUsed by Hykl for safe archive inspection.' },
            { name: 'clang', size: '164 KB', perm: '-rwxr-xr-x', preview: 'Apple clang version 16.0.0 (Xcode CLT)' },
            { name: 'git', size: '164 KB', perm: '-rwxr-xr-x', preview: 'Mach-O universal binary' },
            { name: 'iconutil', size: '142 KB', perm: '-rwxr-xr-x', preview: 'Compiles AppIcon.iconset into AppIcon.icns' },
            { name: 'make', size: '164 KB', perm: '-rwxr-xr-x', preview: 'GNU Make 3.81' },
            { name: 'rsync', size: '382 KB', perm: '-rwxr-xr-x', preview: 'Mach-O universal binary' },
            { name: 'ssh', size: '812 KB', perm: '-rwxr-xr-x', preview: 'OpenSSH client binary' },
            { name: 'zsh', size: '1.3 MB', perm: '-rwxr-xr-x', preview: 'Mach-O universal binary (924 total entries in /usr/bin)' }
          ]
        },
        {
          label: '2: ~/.config/hykl',
          path: '/Users/murka/.config/hykl',
          time: '0.01 ms',
          entries: [
            { name: 'theme', size: '15 B', perm: '-rw-r--r--', preview: 'braun-graphite' },
            { name: 'keymap.conf', size: '1.1 KB', perm: '-rw-r--r--', preview: 'bind j move_down\nbind k move_up\nbind / filter_open' }
          ]
        }
      ]
    }
  ];

  var activePane = 0;
  var filterText = '';
  var filterOpen = false;
  var quickLookOpen = false;
  var helpOpen = false;

  var stageStatus = UI.createStageStatus(statusEl, function () {
    var tab = PANE_DATA[activePane].tabs[PANE_DATA[activePane].activeTab];
    var side = activePane === 0 ? 'A' : 'B';
    return side + ': ' + tab.path + ' · ' + tab.entries.length + ' entries';
  });

  function getVisibleEntries(paneIdx) {
    var tab = PANE_DATA[paneIdx].tabs[PANE_DATA[paneIdx].activeTab];
    if (paneIdx === activePane && filterText.trim() !== '') {
      var q = filterText.trim().toLowerCase();
      return tab.entries.filter(function (item) {
        return item.name.toLowerCase().includes(q);
      });
    }
    return tab.entries;
  }

  function renderMiniHykl() {
    paneSelectBtns.forEach(function (btn) {
      var idx = parseInt(btn.getAttribute('data-select-pane'), 10);
      var on = idx === activePane;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    [0, 1].forEach(function (paneIdx) {
      var paneEl = stageEl.querySelector('[data-pane="' + paneIdx + '"]');
      var state = PANE_DATA[paneIdx];
      var tab = state.tabs[state.activeTab];
      var isFocus = paneIdx === activePane;

      paneEl.classList.toggle('is-active', isFocus);

      var tabsEl = document.getElementById('tabs-' + paneIdx);
      tabsEl.innerHTML = state.tabs.map(function (t, i) {
        return '<button type="button" class="pane-tab' + (i === state.activeTab ? ' active' : '') + '" data-pane-tab="' + paneIdx + ':' + i + '">' + UI.escapeHtml(t.label) + '</button>';
      }).join('');

      document.getElementById('path-' + paneIdx).textContent = tab.path;
      document.getElementById('badge-' + paneIdx).textContent = isFocus ? 'FOCUS' : 'IDLE';

      var entries = getVisibleEntries(paneIdx);
      if (state.selected >= entries.length) state.selected = Math.max(0, entries.length - 1);

      var listEl = document.getElementById('list-' + paneIdx);
      if (entries.length === 0) {
        listEl.innerHTML = '<div class="file-row"><span class="file-name" style="color:var(--muted);">No matching entries</span></div>';
      } else {
        listEl.innerHTML = entries.map(function (item, i) {
          var sel = i === state.selected;
          return '<div class="file-row' + (sel ? ' selected' : '') + '" data-row="' + paneIdx + ':' + i + '" role="option" aria-selected="' + (sel ? 'true' : 'false') + '">' +
            '<span class="file-name">' + UI.escapeHtml(item.name) + '</span>' +
            '<span class="file-size">' + UI.escapeHtml(item.size) + '</span>' +
            '<span class="file-perm">' + UI.escapeHtml(item.perm) + '</span>' +
            '</div>';
        }).join('');
      }

      document.getElementById('foot-left-' + paneIdx).textContent = entries.length + ' shown';
      document.getElementById('foot-right-' + paneIdx).textContent = tab.entries.length + ' entries · ' + tab.time;
    });

    if (quickLookOpen) {
      var curEntries = getVisibleEntries(activePane);
      var item = curEntries[PANE_DATA[activePane].selected];
      if (item) {
        qlTitle.textContent = item.name + ' (' + item.size + ')';
        qlBody.textContent = item.preview;
      } else {
        qlTitle.textContent = 'empty';
        qlBody.textContent = 'No file selected.';
      }
    }

    stageStatus.update();
  }

  function moveSelection(delta) {
    var entries = getVisibleEntries(activePane);
    if (entries.length === 0) return;
    var state = PANE_DATA[activePane];
    state.selected = (state.selected + delta + entries.length) % entries.length;
    renderMiniHykl();
  }

  function switchPane(targetIdx) {
    activePane = typeof targetIdx === 'number' ? targetIdx : (activePane === 0 ? 1 : 0);
    renderMiniHykl();
  }

  function toggleFilter(forceState) {
    filterOpen = typeof forceState === 'boolean' ? forceState : !filterOpen;
    filterBar.classList.toggle('open', filterOpen);
    if (filterOpen) {
      filterInput.focus();
    } else {
      filterText = '';
      filterInput.value = '';
      filterInput.blur();
      renderMiniHykl();
    }
  }

  function toggleQuickLook(forceState) {
    quickLookOpen = typeof forceState === 'boolean' ? forceState : !quickLookOpen;
    quickLookDrawer.classList.toggle('open', quickLookOpen);
    renderMiniHykl();
  }

  function toggleHelp(forceState) {
    helpOpen = typeof forceState === 'boolean' ? forceState : !helpOpen;
    helpOverlay.classList.toggle('open', helpOpen);
  }

  stageEl.addEventListener('click', function (e) {
    var paneSwitch = e.target.closest('[data-select-pane]');
    if (paneSwitch) {
      switchPane(parseInt(paneSwitch.getAttribute('data-select-pane'), 10));
      return;
    }

    var tabBtn = e.target.closest('[data-pane-tab]');
    if (tabBtn) {
      var parts = tabBtn.getAttribute('data-pane-tab').split(':');
      var p = parseInt(parts[0], 10);
      var t = parseInt(parts[1], 10);
      activePane = p;
      PANE_DATA[p].activeTab = t;
      PANE_DATA[p].selected = 0;
      renderMiniHykl();
      return;
    }

    var rowEl = e.target.closest('[data-row]');
    if (rowEl) {
      var rParts = rowEl.getAttribute('data-row').split(':');
      var rp = parseInt(rParts[0], 10);
      var idx = parseInt(rParts[1], 10);
      activePane = rp;
      PANE_DATA[rp].selected = idx;
      renderMiniHykl();
      return;
    }

    var actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      var act = actionBtn.getAttribute('data-action');
      if (act === 'down') moveSelection(1);
      else if (act === 'up') moveSelection(-1);
      else if (act === 'switch') switchPane();
      else if (act === 'filter') toggleFilter();
      else if (act === 'quicklook') toggleQuickLook();
      else if (act === 'help') toggleHelp();
    }
  });

  filterInput.addEventListener('input', function (e) {
    filterText = e.target.value;
    PANE_DATA[activePane].selected = 0;
    renderMiniHykl();
  });

  document.getElementById('filterClearBtn').addEventListener('click', function () { toggleFilter(false); });
  document.getElementById('qlCloseBtn').addEventListener('click', function () { toggleQuickLook(false); });
  document.getElementById('helpCloseBtn').addEventListener('click', function () { toggleHelp(false); });

  UI.bindStageHotkeys(stageEl, function (e) {
    if (e.code === 'Escape') {
      if (helpOpen) { toggleHelp(false); return true; }
      if (filterOpen) { toggleFilter(false); return true; }
      if (quickLookOpen) { toggleQuickLook(false); return true; }
      return false;
    }
    if (document.activeElement === filterInput) return false;

    if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) {
      toggleHelp();
      return true;
    }
    if (e.code === 'Slash') {
      toggleFilter(true);
      return true;
    }
    if (e.code === 'KeyJ' || e.code === 'ArrowDown') {
      moveSelection(1);
      return true;
    }
    if (e.code === 'KeyK' || e.code === 'ArrowUp') {
      moveSelection(-1);
      return true;
    }
    if (e.code === 'Tab') {
      switchPane();
      return true;
    }
    if (e.code === 'KeyH') {
      switchPane(0);
      return true;
    }
    if (e.code === 'KeyL') {
      switchPane(1);
      return true;
    }
    if (e.code === 'Space') {
      toggleQuickLook();
      return true;
    }
    return false;
  });

  renderMiniHykl();
})();
