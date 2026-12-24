(function () {
  'use strict';

  var UI = window.InstrumentUI;
  var stageEl = document.getElementById('bspStage');
  var canvasEl = document.getElementById('bspCanvas');
  var miniIconSvg = document.getElementById('liveMiniIcon');
  var treeSvg = document.getElementById('treeSvg');
  var statusEl = document.getElementById('stageTelemetry');
  var wsBtns = Array.from(stageEl.querySelectorAll('[data-ws]'));

  var nextNodeId = 100;
  var APP_POOL = [
    { app: 'ghostty', meta: '~/src/bspm', lines: [72, 48, 84, 36] },
    { app: 'nvim', meta: 'src/tree.c', lines: [64, 88, 52, 76, 40] },
    { app: 'hykl', meta: '~/src/hykl', lines: [80, 62, 70, 58] },
    { app: 'arc', meta: 'localhost:8080', lines: [90, 44, 68] },
    { app: 'notes', meta: 'spec.md', lines: [55, 78, 60, 45] },
    { app: 'lldb', meta: 'pid 4821', lines: [66, 52, 82] }
  ];
  var poolCursor = 0;

  function makeLeaf(app, meta, lines) {
    return {
      id: 'n' + (nextNodeId++),
      type: 'leaf',
      app: app,
      meta: meta,
      lines: lines || [70, 50, 82, 42]
    };
  }

  function makeSplit(dir, ratio, left, right) {
    return {
      id: 's' + (nextNodeId++),
      type: 'split',
      dir: dir,
      ratio: ratio,
      left: left,
      right: right
    };
  }

  var workspaces = [
    {
      root: makeSplit(
        'v',
        0.54,
        makeLeaf('ghostty', '~/src/bspm', [74, 52, 86, 40, 62]),
        makeSplit(
          'h',
          0.52,
          makeLeaf('nvim', 'src/tree.c', [64, 88, 50, 72]),
          makeLeaf('hykl', '~/src/hykl', [82, 60, 74])
        )
      ),
      focusedId: null
    },
    {
      root: makeSplit(
        'v',
        0.62,
        makeLeaf('arc', 'developer.apple.com', [88, 54, 76, 48, 66]),
        makeLeaf('notes', 'ax_api.md', [62, 80, 46, 70])
      ),
      focusedId: null
    },
    {
      root: makeSplit(
        'v',
        0.50,
        makeLeaf('ghostty', 'zsh · arm64', [68, 44, 78, 56]),
        makeLeaf('htop', 'pid 4821', [84, 72, 64, 52])
      ),
      focusedId: null
    }
  ];

  function getLeaves(node, acc) {
    if (!acc) acc = [];
    if (!node) return acc;
    if (node.type === 'leaf') {
      acc.push(node);
    } else {
      getLeaves(node.left, acc);
      getLeaves(node.right, acc);
    }
    return acc;
  }

  workspaces.forEach(function (ws) {
    var leaves = getLeaves(ws.root);
    ws.focusedId = leaves[0] ? leaves[0].id : null;
  });

  var activeWsIndex = 0;
  function currentWs() {
    return workspaces[activeWsIndex];
  }

  function findNode(root, id, parent) {
    if (!root) return null;
    if (root.id === id) return { node: root, parent: parent || null };
    if (root.type === 'split') {
      return findNode(root.left, id, root) || findNode(root.right, id, root);
    }
    return null;
  }

  var GAP = 8;
  function solveLayout(node, rect, leavesOut, dividersOut) {
    if (node.type === 'leaf') {
      leavesOut.push({ node: node, rect: rect });
      return;
    }
    if (node.dir === 'v') {
      var usableW = Math.max(0, rect.w - GAP);
      var leftW = usableW * node.ratio;
      var rightW = usableW - leftW;
      dividersOut.push({
        node: node,
        parentRect: rect,
        x: rect.x + leftW,
        y: rect.y,
        w: GAP,
        h: rect.h
      });
      solveLayout(node.left, { x: rect.x, y: rect.y, w: leftW, h: rect.h }, leavesOut, dividersOut);
      solveLayout(node.right, { x: rect.x + leftW + GAP, y: rect.y, w: rightW, h: rect.h }, leavesOut, dividersOut);
    } else {
      var usableH = Math.max(0, rect.h - GAP);
      var topH = usableH * node.ratio;
      var botH = usableH - topH;
      dividersOut.push({
        node: node,
        parentRect: rect,
        x: rect.x,
        y: rect.y + topH,
        w: rect.w,
        h: GAP
      });
      solveLayout(node.left, { x: rect.x, y: rect.y, w: rect.w, h: topH }, leavesOut, dividersOut);
      solveLayout(node.right, { x: rect.x, y: rect.y + topH + GAP, w: rect.w, h: botH }, leavesOut, dividersOut);
    }
  }

  var lastSolvedLeaves = [];
  var lastCanvasW = 0;
  var lastCanvasH = 0;

  var stageStatus = UI.createStageStatus(statusEl, function () {
    var count = lastSolvedLeaves.length;
    return count + (count === 1 ? ' tile' : ' tiles') + ' · WS ' + (activeWsIndex + 1);
  });

  function renderMiniIcon(leaves, canvasW, canvasH, focusedId) {
    var sx = 16 / Math.max(1, canvasW);
    var sy = 16 / Math.max(1, canvasH);
    miniIconSvg.innerHTML = leaves.map(function (item) {
      var rx = (item.rect.x * sx).toFixed(2);
      var ry = (item.rect.y * sy).toFixed(2);
      var rw = Math.max(1.2, item.rect.w * sx - 0.6).toFixed(2);
      var rh = Math.max(1.2, item.rect.h * sy - 0.6).toFixed(2);
      var isFocus = item.node.id === focusedId;
      var fill = isFocus ? 'var(--accent)' : 'var(--ink)';
      var opacity = isFocus ? '1' : '0.35';
      return '<rect x="' + rx + '" y="' + ry + '" width="' + rw + '" height="' + rh + '" fill="' + fill + '" opacity="' + opacity + '"/>';
    }).join('');
  }

  function renderTreeSvg(root, focusedId) {
    var positions = new Map();
    var leafCounter = 0;

    function measure(node, depth) {
      if (node.type === 'leaf') {
        var xIdx = leafCounter++;
        positions.set(node.id, { xIdx: xIdx, depth: depth, node: node });
        return xIdx;
      }
      var lx = measure(node.left, depth + 1);
      var rx = measure(node.right, depth + 1);
      var mid = (lx + rx) / 2;
      positions.set(node.id, { xIdx: mid, depth: depth, node: node });
      return mid;
    }

    measure(root, 0);
    var totalLeaves = Math.max(1, leafCounter);
    var maxDepth = 0;
    positions.forEach(function (p) { if (p.depth > maxDepth) maxDepth = p.depth; });

    var W = 300;
    var H = 220;
    var padX = 28;
    var padY = 26;
    var usableW = W - padX * 2;
    var usableH = H - padY * 2;

    function toXY(pos) {
      return {
        x: totalLeaves === 1 ? W / 2 : padX + (pos.xIdx / (totalLeaves - 1)) * usableW,
        y: maxDepth === 0 ? H / 2 : padY + (pos.depth / maxDepth) * usableH
      };
    }

    var edgesMarkup = '';
    var nodesMarkup = '';

    function drawEdges(node) {
      if (node.type !== 'split') return;
      var p = toXY(positions.get(node.id));
      var l = toXY(positions.get(node.left.id));
      var r = toXY(positions.get(node.right.id));
      edgesMarkup += '<line x1="' + p.x.toFixed(1) + '" y1="' + p.y.toFixed(1) + '" x2="' + l.x.toFixed(1) + '" y2="' + l.y.toFixed(1) + '" stroke="var(--line-strong)" stroke-width="1"/>';
      edgesMarkup += '<line x1="' + p.x.toFixed(1) + '" y1="' + p.y.toFixed(1) + '" x2="' + r.x.toFixed(1) + '" y2="' + r.y.toFixed(1) + '" stroke="var(--line-strong)" stroke-width="1"/>';
      drawEdges(node.left);
      drawEdges(node.right);
    }

    drawEdges(root);
    positions.forEach(function (pos) {
      var pt = toXY(pos);
      var n = pos.node;
      if (n.type === 'split') {
        var label = n.dir.toUpperCase() + ' ' + n.ratio.toFixed(2);
        var orient = n.dir === 'v' ? 'vertical' : 'horizontal';
        nodesMarkup += '<g class="tree-node-btn" data-tree-rotate="' + n.id + '" role="button" tabindex="0" aria-label="Rotate ' + orient + ' split, ratio ' + n.ratio.toFixed(2) + '">' +
          '<rect x="' + (pt.x - 24).toFixed(1) + '" y="' + (pt.y - 10).toFixed(1) + '" width="48" height="20" fill="var(--surface)" stroke="var(--line-strong)" stroke-width="1"/>' +
          '<text data-tree-label="' + n.id + '" x="' + pt.x.toFixed(1) + '" y="' + (pt.y + 3.5).toFixed(1) + '" text-anchor="middle" font-size="9" fill="var(--muted)">' + label + '</text>' +
          '</g>';
      } else {
        var isFocus = n.id === focusedId;
        var fill = isFocus ? 'var(--accent)' : 'var(--surface-alt)';
        var stroke = isFocus ? 'var(--accent)' : 'var(--line-strong)';
        var txtColor = isFocus ? 'var(--accent-ink)' : 'var(--ink)';
        var shortName = n.app.length > 7 ? n.app.slice(0, 6) + '.' : n.app;
        nodesMarkup += '<g class="tree-node-btn" data-tree-focus="' + n.id + '" role="button" tabindex="0" aria-label="Focus ' + UI.escapeHtml(n.app) + ' window">' +
          '<rect x="' + (pt.x - 26).toFixed(1) + '" y="' + (pt.y - 11).toFixed(1) + '" width="52" height="22" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1"/>' +
          '<text x="' + pt.x.toFixed(1) + '" y="' + (pt.y + 3.5).toFixed(1) + '" text-anchor="middle" font-size="9" font-weight="600" fill="' + txtColor + '">' + UI.escapeHtml(shortName) + '</text>' +
          '</g>';
      }
    });

    treeSvg.innerHTML = edgesMarkup + nodesMarkup;
  }

  function renderWorkspace() {
    var ws = currentWs();
    var rect = canvasEl.getBoundingClientRect();
    var cw = Math.max(1, rect.width || 600);
    var ch = Math.max(1, rect.height || 310);
    lastCanvasW = cw;
    lastCanvasH = ch;

    var leaves = [];
    var dividers = [];
    solveLayout(ws.root, { x: 0, y: 0, w: cw, h: ch }, leaves, dividers);
    lastSolvedLeaves = leaves;

    var tilesHtml = leaves.map(function (item) {
      var n = item.node;
      var r = item.rect;
      var isFocus = n.id === ws.focusedId;
      var wfHtml = n.lines.map(function (w, i) {
        return '<div class="wf-line' + (i === 0 ? ' strong' : '') + '" style="width:' + w + '%;"></div>';
      }).join('');
      return '<div class="bsp-tile' + (isFocus ? ' is-focused' : '') + '" data-tile-id="' + n.id + '" style="left:' + r.x.toFixed(1) + 'px;top:' + r.y.toFixed(1) + 'px;width:' + r.w.toFixed(1) + 'px;height:' + r.h.toFixed(1) + 'px;">' +
        '<div class="tile-bar">' +
          '<span class="tile-app"><span class="tile-dot"></span>' + UI.escapeHtml(n.app) + '</span>' +
          '<span class="tile-meta">' + UI.escapeHtml(n.meta) + '</span>' +
        '</div>' +
        '<div class="tile-wireframe">' + wfHtml + '</div>' +
        '</div>';
    }).join('');

    var divsHtml = dividers.map(function (d) {
      var orient = d.node.dir === 'v' ? 'vertical' : 'horizontal';
      return '<div class="bsp-divider dir-' + d.node.dir + '" data-div-id="' + d.node.id + '" role="separator" aria-orientation="' + orient + '" aria-label="Resize ' + orient + ' split" aria-valuenow="' + d.node.ratio.toFixed(2) + '" aria-valuemin="0.25" aria-valuemax="0.75" style="left:' + d.x.toFixed(1) + 'px;top:' + d.y.toFixed(1) + 'px;width:' + d.w.toFixed(1) + 'px;height:' + d.h.toFixed(1) + 'px;">' +
        '<span class="ratio-pill" aria-hidden="true">' + d.node.ratio.toFixed(2) + '</span>' +
        '</div>';
    }).join('');

    canvasEl.innerHTML = tilesHtml + divsHtml;
    renderMiniIcon(leaves, cw, ch, ws.focusedId);
    renderTreeSvg(ws.root, ws.focusedId);
    stageStatus.update();
  }

  function updateFocusDom() {
    var ws = currentWs();
    canvasEl.querySelectorAll('.bsp-tile').forEach(function (el) {
      el.classList.toggle('is-focused', el.getAttribute('data-tile-id') === ws.focusedId);
    });
    renderMiniIcon(lastSolvedLeaves, lastCanvasW, lastCanvasH, ws.focusedId);
    renderTreeSvg(ws.root, ws.focusedId);
    stageStatus.update();
  }

  function setWorkspace(index) {
    stopDividerDrag(false);
    cancelPendingTileDrag();
    activeWsIndex = index;
    wsBtns.forEach(function (btn, i) {
      var active = i === index;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    renderWorkspace();
  }

  function cmdNew() {
    var ws = currentWs();
    if (getLeaves(ws.root).length >= 6) return;
    var found = findNode(ws.root, ws.focusedId);
    if (!found || found.node.type !== 'leaf') return;
    var targetRect = lastSolvedLeaves.find(function (l) { return l.node.id === found.node.id; });
    var dir = (targetRect && targetRect.rect.w >= targetRect.rect.h) ? 'v' : 'h';
    var template = APP_POOL[poolCursor++ % APP_POOL.length];
    var newLeaf = makeLeaf(template.app, template.meta, template.lines);
    var splitNode = makeSplit(dir, 0.50, found.node, newLeaf);
    if (!found.parent) {
      ws.root = splitNode;
    } else if (found.parent.left === found.node) {
      found.parent.left = splitNode;
    } else {
      found.parent.right = splitNode;
    }
    ws.focusedId = newLeaf.id;
    renderWorkspace();
  }

  function rotate90(node) {
    if (!node || node.type !== 'split') return;
    if (node.dir === 'h') {
      node.dir = 'v';
    } else {
      node.dir = 'h';
      var tmp = node.left;
      node.left = node.right;
      node.right = tmp;
    }
    rotate90(node.left);
    rotate90(node.right);
  }

  function cmdRotate(specificSplitId) {
    var ws = currentWs();
    var splitNode = null;
    if (specificSplitId) {
      var res = findNode(ws.root, specificSplitId);
      if (res && res.node.type === 'split') splitNode = res.node;
    } else {
      var cur = findNode(ws.root, ws.focusedId);
      if (cur && cur.parent) splitNode = cur.parent;
    }
    if (!splitNode) return;
    rotate90(splitNode);
    renderWorkspace();
  }

  function cmdFlip() {
    var ws = currentWs();
    var res = findNode(ws.root, ws.focusedId);
    if (!res || !res.parent) return;
    res.parent.dir = res.parent.dir === 'v' ? 'h' : 'v';
    renderWorkspace();
  }

  function cmdBalance() {
    var ws = currentWs();
    (function balance(node) {
      if (!node || node.type !== 'split') return;
      node.ratio = 0.50;
      balance(node.left);
      balance(node.right);
    })(ws.root);
    renderWorkspace();
  }

  function cmdClose() {
    var ws = currentWs();
    var res = findNode(ws.root, ws.focusedId);
    if (!res || !res.parent) return;
    var parent = res.parent;
    var sibling = parent.left === res.node ? parent.right : parent.left;
    var grand = findNode(ws.root, parent.id);
    if (!grand || !grand.parent) {
      ws.root = sibling;
    } else if (grand.parent.left === parent) {
      grand.parent.left = sibling;
    } else {
      grand.parent.right = sibling;
    }
    var remaining = getLeaves(sibling);
    ws.focusedId = remaining[0] ? remaining[0].id : getLeaves(ws.root)[0].id;
    renderWorkspace();
  }

  function cmdFocusDir(dir) {
    var ws = currentWs();
    var cur = lastSolvedLeaves.find(function (l) { return l.node.id === ws.focusedId; });
    if (!cur) return;
    var cx = cur.rect.x + cur.rect.w / 2;
    var cy = cur.rect.y + cur.rect.h / 2;
    var best = null;
    var bestDist = Infinity;
    lastSolvedLeaves.forEach(function (cand) {
      if (cand.node.id === ws.focusedId) return;
      var tx = cand.rect.x + cand.rect.w / 2;
      var ty = cand.rect.y + cand.rect.h / 2;
      var dx = tx - cx;
      var dy = ty - cy;
      var valid =
        (dir === 'left' && dx < -4) ||
        (dir === 'right' && dx > 4) ||
        (dir === 'up' && dy < -4) ||
        (dir === 'down' && dy > 4);
      if (!valid) return;
      var dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        best = cand;
      }
    });
    if (best) {
      ws.focusedId = best.node.id;
      updateFocusDom();
    }
  }

  var pendingTileDrag = null;
  var dividerDrag = null;

  function cancelPendingTileDrag() {
    if (!pendingTileDrag) return;
    var p = pendingTileDrag;
    pendingTileDrag = null;
    try {
      if (canvasEl.hasPointerCapture && canvasEl.hasPointerCapture(p.pointerId)) {
        canvasEl.releasePointerCapture(p.pointerId);
      }
    } catch (_) {}
  }

  function flashLockedTile(tileEl) {
    if (!tileEl) return;
    tileEl.classList.remove('is-locked');
    void tileEl.offsetWidth;
    tileEl.classList.add('is-locked');
    if (tileEl._lockTimer) clearTimeout(tileEl._lockTimer);
    tileEl._lockTimer = setTimeout(function () {
      tileEl.classList.remove('is-locked');
      tileEl._lockTimer = 0;
    }, 500);
  }

  function setTileRect(el, r) {
    el.style.left = r.x.toFixed(1) + 'px';
    el.style.top = r.y.toFixed(1) + 'px';
    el.style.width = r.w.toFixed(1) + 'px';
    el.style.height = r.h.toFixed(1) + 'px';
  }

  function startDividerDrag(e, divEl) {
    e.preventDefault();
    cancelPendingTileDrag();
    var splitId = divEl.getAttribute('data-div-id');
    var res = findNode(currentWs().root, splitId);
    if (!res || res.node.type !== 'split') return;
    var rect = canvasEl.getBoundingClientRect();
    var dividers = [];
    solveLayout(currentWs().root, { x: 0, y: 0, w: rect.width, h: rect.height }, [], dividers);
    var match = dividers.find(function (d) { return d.node.id === splitId; });
    if (!match) return;

    var tileEls = new Map();
    canvasEl.querySelectorAll('.bsp-tile').forEach(function (el) { tileEls.set(el.getAttribute('data-tile-id'), el); });
    var divEls = new Map();
    canvasEl.querySelectorAll('.bsp-divider').forEach(function (el) { divEls.set(el.getAttribute('data-div-id'), el); });

    dividerDrag = {
      splitNode: res.node,
      parentRect: match.parentRect,
      canvasRect: rect,
      canvasW: rect.width,
      canvasH: rect.height,
      pointerId: e.pointerId,
      el: divEl,
      tileEls: tileEls,
      divEls: divEls,
      lastX: e.clientX,
      lastY: e.clientY,
      rafId: 0
    };
    canvasEl.classList.add('is-dragging');
    divEl.classList.add('dragging');
    try { divEl.setPointerCapture(e.pointerId); } catch (_) {}
    window.addEventListener('pointermove', onDividerMove, { passive: false });
    window.addEventListener('pointerup', onDividerEnd);
    window.addEventListener('pointercancel', onDividerEnd);
  }

  function onDividerMove(e) {
    var d = dividerDrag;
    if (!d || e.pointerId !== d.pointerId) return;
    if (e.cancelable) e.preventDefault();
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    if (!d.rafId) {
      d.rafId = requestAnimationFrame(function () {
        var cur = dividerDrag;
        if (!cur) return;
        cur.rafId = 0;
        applyDividerRatio(cur);
      });
    }
  }

  function applyDividerRatio(d) {
    if (!d) return;
    var halfGap = GAP / 2;
    var ratio;
    if (d.splitNode.dir === 'v') {
      var usableW = Math.max(1, d.parentRect.w - GAP);
      ratio = ((d.lastX - d.canvasRect.left) - d.parentRect.x - halfGap) / usableW;
    } else {
      var usableH = Math.max(1, d.parentRect.h - GAP);
      ratio = ((d.lastY - d.canvasRect.top) - d.parentRect.y - halfGap) / usableH;
    }
    ratio = Math.max(0.25, Math.min(0.75, Math.round(ratio * 100) / 100));
    d.splitNode.ratio = ratio;

    var leaves = [];
    var dividers = [];
    solveLayout(currentWs().root, { x: 0, y: 0, w: d.canvasW, h: d.canvasH }, leaves, dividers);
    lastSolvedLeaves = leaves;
    leaves.forEach(function (item) {
      var el = d.tileEls.get(item.node.id);
      if (el) setTileRect(el, item.rect);
    });
    dividers.forEach(function (dv) {
      var el = d.divEls.get(dv.node.id);
      if (!el) return;
      el.style.left = dv.x.toFixed(1) + 'px';
      el.style.top = dv.y.toFixed(1) + 'px';
      el.style.width = dv.w.toFixed(1) + 'px';
      el.style.height = dv.h.toFixed(1) + 'px';
      el.setAttribute('aria-valuenow', dv.node.ratio.toFixed(2));
      var pill = el.querySelector('.ratio-pill');
      if (pill) pill.textContent = dv.node.ratio.toFixed(2);
    });
    var label = treeSvg.querySelector('[data-tree-label="' + d.splitNode.id + '"]');
    if (label) label.textContent = (d.splitNode.dir === 'v' ? 'V' : 'H') + ' ' + ratio.toFixed(2);
    renderMiniIcon(leaves, d.canvasW, d.canvasH, currentWs().focusedId);
  }

  function stopDividerDrag(applyFinal) {
    var d = dividerDrag;
    if (!d) return;
    dividerDrag = null;
    if (d.rafId) {
      cancelAnimationFrame(d.rafId);
      d.rafId = 0;
    }
    window.removeEventListener('pointermove', onDividerMove);
    window.removeEventListener('pointerup', onDividerEnd);
    window.removeEventListener('pointercancel', onDividerEnd);
    try {
      if (d.el.hasPointerCapture && d.el.hasPointerCapture(d.pointerId)) {
        d.el.releasePointerCapture(d.pointerId);
      }
    } catch (_) {}
    canvasEl.classList.remove('is-dragging');
    d.el.classList.remove('dragging');
    if (applyFinal) applyDividerRatio(d);
  }

  function onDividerEnd(e) {
    var d = dividerDrag;
    if (!d || e.pointerId !== d.pointerId) return;
    stopDividerDrag(true);
    renderWorkspace();
  }

  canvasEl.addEventListener('pointerdown', function (e) {
    if (dividerDrag) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var divEl = e.target.closest('.bsp-divider');
    if (divEl) {
      startDividerDrag(e, divEl);
      return;
    }
    var tileEl = e.target.closest('.bsp-tile');
    if (!tileEl) return;
    cancelPendingTileDrag();
    var id = tileEl.getAttribute('data-tile-id');
    var isTouch = e.pointerType === 'touch';
    var ws = currentWs();
    if (!isTouch && ws.focusedId !== id) {
      ws.focusedId = id;
      updateFocusDom();
    }
    pendingTileDrag = {
      id: id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      touch: isTouch,
      triggered: false
    };
    if (!isTouch) {
      try { canvasEl.setPointerCapture(e.pointerId); } catch (_) {}
    }
  });

  canvasEl.addEventListener('pointermove', function (e) {
    if (!pendingTileDrag || dividerDrag) return;
    if (e.pointerId !== pendingTileDrag.pointerId) return;
    var dx = e.clientX - pendingTileDrag.startX;
    var dy = e.clientY - pendingTileDrag.startY;
    if (pendingTileDrag.touch) {
      if (Math.abs(dy) > Math.abs(dx)) return;
      if (Math.abs(dx) <= 6) return;
    } else if (Math.hypot(dx, dy) <= 6) {
      return;
    }
    if (pendingTileDrag.triggered) return;
    pendingTileDrag.triggered = true;
    var ws = currentWs();
    if (ws.focusedId !== pendingTileDrag.id) {
      ws.focusedId = pendingTileDrag.id;
      updateFocusDom();
    }
    var tileEl = canvasEl.querySelector('.bsp-tile[data-tile-id="' + pendingTileDrag.id + '"]');
    flashLockedTile(tileEl);
    stageStatus.flash("it's keyboard-driven dude!", 2200);
  });

  function endTilePointer(e) {
    if (!pendingTileDrag || e.pointerId !== pendingTileDrag.pointerId) return;
    var p = pendingTileDrag;
    pendingTileDrag = null;
    if (e.type === 'pointerup' && p.touch && !p.triggered) {
      var dx = e.clientX - p.startX;
      var dy = e.clientY - p.startY;
      if (Math.abs(dx) <= 6 && Math.abs(dy) <= 6) {
        currentWs().focusedId = p.id;
        updateFocusDom();
      }
    }
    try {
      if (canvasEl.hasPointerCapture && canvasEl.hasPointerCapture(p.pointerId)) {
        canvasEl.releasePointerCapture(p.pointerId);
      }
    } catch (_) {}
  }

  canvasEl.addEventListener('pointerup', endTilePointer);
  canvasEl.addEventListener('pointercancel', endTilePointer);

  function activateTreeTarget(g) {
    if (g.hasAttribute('data-tree-focus')) {
      currentWs().focusedId = g.getAttribute('data-tree-focus');
      updateFocusDom();
    } else if (g.hasAttribute('data-tree-rotate')) {
      cmdRotate(g.getAttribute('data-tree-rotate'));
    }
  }

  treeSvg.addEventListener('click', function (e) {
    var g = e.target.closest('[data-tree-focus], [data-tree-rotate]');
    if (g) activateTreeTarget(g);
  });

  treeSvg.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var g = e.target.closest('[data-tree-focus], [data-tree-rotate]');
    if (!g) return;
    e.preventDefault();
    activateTreeTarget(g);
  });

  wsBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setWorkspace(parseInt(btn.getAttribute('data-ws'), 10));
    });
  });

  stageEl.querySelectorAll('[data-cmd]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var cmd = btn.getAttribute('data-cmd');
      if (cmd === 'new') cmdNew();
      else if (cmd === 'rotate') cmdRotate();
      else if (cmd === 'flip') cmdFlip();
      else if (cmd === 'balance') cmdBalance();
      else if (cmd === 'close') cmdClose();
    });
  });

  UI.bindStageHotkeys(stageEl, function (e) {
    var code = e.code;
    if (code === 'KeyH' || code === 'ArrowLeft') cmdFocusDir('left');
    else if (code === 'KeyL' || code === 'ArrowRight') cmdFocusDir('right');
    else if (code === 'KeyK' || code === 'ArrowUp') cmdFocusDir('up');
    else if (code === 'KeyJ' || code === 'ArrowDown') cmdFocusDir('down');
    else if (code === 'KeyN') cmdNew();
    else if (code === 'KeyR') cmdRotate();
    else if (code === 'KeyS') cmdFlip();
    else if (code === 'KeyB') cmdBalance();
    else if (code === 'KeyX') cmdClose();
    else if (/^(Digit|Numpad)[1-3]$/.test(code)) {
      setWorkspace(parseInt(code.slice(-1), 10) - 1);
    } else {
      return false;
    }
    return true;
  });

  var resizeRaf = 0;
  function scheduleResize() {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(function () {
      resizeRaf = 0;
      if (!dividerDrag) renderWorkspace();
    });
  }

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(scheduleResize).observe(canvasEl);
  } else {
    window.addEventListener('resize', scheduleResize);
  }

  renderWorkspace();
})();
