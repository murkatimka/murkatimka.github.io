(function () {
  'use strict';

  var stage = document.getElementById('hyklStage');
  var miniHykl = document.getElementById('miniHykl');
  if (!stage || !miniHykl) return;

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  var THEMES = [
    'braun-graphite',
    'green-terminal',
    'nord',
    'carbon-mono',
    'solarized-paper',
    'one-bit'
  ];
  var currentThemeIndex = 0;

  var themeReadout = document.getElementById('hyklThemeReadout');
  var themeButtons = Array.from(stage.querySelectorAll('[data-theme-id]'));

  function applyTheme(themeId) {
    var idx = THEMES.indexOf(themeId);
    if (idx === -1) return;
    currentThemeIndex = idx;
    stage.setAttribute('data-hykl-theme', themeId);
    themeReadout.textContent = themeId;
    themeButtons.forEach(function (btn) {
      var active = btn.getAttribute('data-theme-id') === themeId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  themeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyTheme(btn.getAttribute('data-theme-id'));
    });
  });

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

  var filterBar = document.getElementById('hyklFilterBar');
  var filterInput = document.getElementById('hyklFilterInput');
  var quickLookDrawer = document.getElementById('hyklQuickLookDrawer');
  var qlTitle = document.getElementById('hyklQlTitle');
  var qlBody = document.getElementById('hyklQlBody');
  var helpOverlay = document.getElementById('hyklHelpOverlay');

  function getVisibleEntries(paneIdx) {
    var tab = PANE_DATA[paneIdx].tabs[PANE_DATA[paneIdx].activeTab];
    if (paneIdx === activePane && filterText.trim() !== '') {
      var q = filterText.trim().toLowerCase();
      return tab.entries.filter(function (item) {
        return item.name.toLowerCase().indexOf(q) !== -1;
      });
    }
    return tab.entries;
  }

  function renderMiniHykl() {
    stage.querySelectorAll('[data-select-pane]').forEach(function (btn) {
      var idx = parseInt(btn.getAttribute('data-select-pane'), 10);
      var active = idx === activePane;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    [0, 1].forEach(function (paneIdx) {
      var paneEl = stage.querySelector('[data-pane="' + paneIdx + '"]');
      var state = PANE_DATA[paneIdx];
      var tab = state.tabs[state.activeTab];
      var isFocus = paneIdx === activePane;

      paneEl.classList.toggle('is-active', isFocus);

      document.getElementById('hykl-tabs-' + paneIdx).innerHTML = state.tabs.map(function (t, i) {
        return '<button type="button" class="hykl-pane-tab' + (i === state.activeTab ? ' active' : '') + '" data-pane-tab="' + paneIdx + ':' + i + '">' + esc(t.label) + '</button>';
      }).join('');

      document.getElementById('hykl-path-' + paneIdx).textContent = tab.path;
      document.getElementById('hykl-badge-' + paneIdx).textContent = isFocus ? 'FOCUS' : 'IDLE';

      var entries = getVisibleEntries(paneIdx);
      if (state.selected >= entries.length) state.selected = Math.max(0, entries.length - 1);

      var listEl = document.getElementById('hykl-list-' + paneIdx);
      if (entries.length === 0) {
        listEl.innerHTML = '<div class="hykl-file-row"><span class="hykl-file-name" style="color:var(--h-muted);">No matching entries</span></div>';
      } else {
        listEl.innerHTML = entries.map(function (item, i) {
          var sel = i === state.selected;
          return '<div class="hykl-file-row' + (sel ? ' selected' : '') + '" data-row="' + paneIdx + ':' + i + '" role="option" aria-selected="' + (sel ? 'true' : 'false') + '">' +
            '<span class="hykl-file-name">' + esc(item.name) + '</span>' +
            '<span class="hykl-file-size">' + esc(item.size) + '</span>' +
            '<span class="hykl-file-perm">' + esc(item.perm) + '</span>' +
          '</div>';
        }).join('');
      }

      document.getElementById('hykl-foot-left-' + paneIdx).textContent = entries.length + ' shown';
      document.getElementById('hykl-foot-right-' + paneIdx).textContent = tab.entries.length + ' entries · ' + tab.time;
    });

    if (quickLookOpen) {
      var vis = getVisibleEntries(activePane);
      var item = vis[PANE_DATA[activePane].selected];
      if (item) {
        qlTitle.textContent = item.name + ' (' + item.size + ')';
        qlBody.textContent = item.preview;
      } else {
        qlTitle.textContent = 'empty';
        qlBody.textContent = 'No file selected.';
      }
    }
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
      miniHykl.focus();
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
    if (!helpOpen) miniHykl.focus();
  }

  miniHykl.addEventListener('click', function (e) {
    var paneSwitch = e.target.closest('[data-select-pane]');
    if (paneSwitch) {
      switchPane(parseInt(paneSwitch.getAttribute('data-select-pane'), 10));
      return;
    }

    var tabBtn = e.target.closest('[data-pane-tab]');
    if (tabBtn) {
      var tp = tabBtn.getAttribute('data-pane-tab').split(':');
      var p = parseInt(tp[0], 10);
      activePane = p;
      PANE_DATA[p].activeTab = parseInt(tp[1], 10);
      PANE_DATA[p].selected = 0;
      renderMiniHykl();
      return;
    }

    var rowEl = e.target.closest('[data-row]');
    if (rowEl) {
      var rp = rowEl.getAttribute('data-row').split(':');
      var rpIdx = parseInt(rp[0], 10);
      activePane = rpIdx;
      PANE_DATA[rpIdx].selected = parseInt(rp[1], 10);
      miniHykl.focus();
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
      else if (act === 'theme') applyTheme(THEMES[(currentThemeIndex + 1) % THEMES.length]);
      else if (act === 'help') toggleHelp();
    }
  });

  filterInput.addEventListener('input', function (e) {
    filterText = e.target.value;
    PANE_DATA[activePane].selected = 0;
    renderMiniHykl();
  });

  document.getElementById('hyklFilterClearBtn').addEventListener('click', function () { toggleFilter(false); });
  document.getElementById('hyklQlCloseBtn').addEventListener('click', function () { toggleQuickLook(false); miniHykl.focus(); });
  document.getElementById('hyklHelpCloseBtn').addEventListener('click', function () { toggleHelp(false); });

  // Scoped strictly to #hyklStage so global page scrolling and Tab navigation stay intact
  stage.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.code === 'Escape') {
      if (helpOpen) toggleHelp(false);
      else if (filterOpen) toggleFilter(false);
      else if (quickLookOpen) { toggleQuickLook(false); miniHykl.focus(); }
      return;
    }

    if (document.activeElement === filterInput) return;

    var onButton = e.target && e.target.tagName === 'BUTTON';

    if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) {
      e.preventDefault();
      toggleHelp();
    } else if (e.code === 'Slash') {
      e.preventDefault();
      toggleFilter(true);
    } else if (e.code === 'KeyJ' || e.code === 'ArrowDown') {
      e.preventDefault();
      moveSelection(1);
    } else if (e.code === 'KeyK' || e.code === 'ArrowUp') {
      e.preventDefault();
      moveSelection(-1);
    } else if (e.code === 'KeyH') {
      e.preventDefault();
      switchPane(0);
    } else if (e.code === 'KeyL') {
      e.preventDefault();
      switchPane(1);
    } else if (e.code === 'Space' && !onButton) {
      e.preventDefault();
      toggleQuickLook();
    } else if (e.code === 'KeyT') {
      e.preventDefault();
      applyTheme(THEMES[(currentThemeIndex + 1) % THEMES.length]);
    }
  });

  renderMiniHykl();
})();
