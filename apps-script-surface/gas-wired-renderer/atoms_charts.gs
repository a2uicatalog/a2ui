// === Batch 5: SVG Chart & Data Viz Atoms ===

// Helper for linear scale (local to this batch)
function _linScale(val, domMin, domMax, rangeMin, rangeMax) {
  if (domMax === domMin) return rangeMin;
  return rangeMin + (val - domMin) / (domMax - domMin) * (rangeMax - rangeMin);
}

// Default color palette for charts
var _CHART_PALETTE = ['#4f46e5','#22d3ee','#34d399','#fb923c','#f472b6','#a78bfa','#facc15','#818cf8','#e879f9','#2dd4bf'];

// 1. chartjs_bar now lives in atoms_infographic.gs (shared axis helper, hidden table, patterns)

// ─────────────────────────────────────────────────────────
// 2. chartjs_line — SVG line/area chart
// ─────────────────────────────────────────────────────────
_RENDERERS['chartjs_line'] = function(b) {
  var title      = b.title || '';
  var height     = parseInt(b.height) || 260;
  var width      = parseInt(b.width)  || 560;
  var smooth     = b.smooth === true || b.smooth === 'true';
  var showPts    = b.show_points !== false && b.show_points !== 'false';
  var areaFill   = b.area_fill === true || b.area_fill === 'true';

  // Normalise to multi-dataset form
  var datasets, labels;
  if (b.datasets) {
    datasets = b.datasets;
    labels   = b.labels || datasets[0].data.map(function(_, i){ return String(i); });
  } else if (b.data) {
    labels   = b.data.map(function(d){ return d.label || ''; });
    datasets = [{ label: title, data: b.data.map(function(d){ return parseFloat(d.value)||0; }), color: '#4f46e5' }];
    title    = '';
  } else {
    return '<div class="a2ui-chart-empty">No data</div>';
  }

  var padL = 50, padR = 20, padT = 36, padB = 50;
  var chartH = height - padT - padB;
  var chartW = width  - padL - padR;

  // Compute global min/max
  var allVals = [];
  datasets.forEach(function(ds){ ds.data.forEach(function(v){ allVals.push(parseFloat(v)||0); }); });
  var minVal = Math.min.apply(null, allVals);
  var maxVal = Math.max.apply(null, allVals);
  if (maxVal === minVal) { maxVal += 1; minVal -= 1; }

  var n = labels.length;

  function px(i)  { return padL + (n > 1 ? i / (n - 1) : 0.5) * chartW; }
  function py(v)  { return padT + (1 - (v - minVal) / (maxVal - minVal)) * chartH; }

  var svg = '<svg role="img" aria-label="' + _esc(title || (datasets[0] && datasets[0].label) || 'Line chart') + '" viewBox="0 0 ' + width + ' ' + height + '" width="100%" preserveAspectRatio="xMidYMid meet">';
  if (title) svg += '<text x="' + (width/2) + '" y="20" text-anchor="middle" font-size="13" font-weight="bold" fill="#1e293b">' + _esc(title) + '</text>';

  // Gridlines
  for (var g = 0; g <= 4; g++) {
    var gy = padT + (g / 4) * chartH;
    var gv = maxVal - (maxVal - minVal) * g / 4;
    svg += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (width - padR) + '" y2="' + gy + '" stroke="#e2e8f0" stroke-width="1"/>';
    svg += '<text x="' + (padL - 4) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="9" fill="#94a3b8">' + Math.round(gv) + '</text>';
  }

  // X-axis labels. Full label text, not truncated -- an earlier .substr(0,8) here dropped
  // the tail of any label past 8 chars, which the web renderer never truncates at all
  // (surface-parity debt: chartjs_line). 2026-09-27.
  labels.forEach(function(lbl, i) {
    if (n <= 12 || i % Math.ceil(n / 10) === 0) {
      svg += '<text data-cb="label" data-key="' + _esc(lbl||'') + '" x="' + px(i) + '" y="' + (padT + chartH + 14) + '" text-anchor="middle" font-size="9" fill="#64748b">' + _esc(lbl||'') + '</text>';
    }
  });

  // Datasets
  datasets.forEach(function(ds, di) {
    var color = ds.color || _CHART_PALETTE[di % _CHART_PALETTE.length];
    var pts   = ds.data.map(function(v, i){ return { x: px(i), y: py(parseFloat(v)||0) }; });
    if (!pts.length) return;

    // Build path
    var pathD = '';
    if (smooth && pts.length > 2) {
      pathD = 'M ' + pts[0].x + ' ' + pts[0].y;
      for (var i = 0; i < pts.length - 1; i++) {
        var cp1x = pts[i].x + (pts[i+1].x - pts[i].x) / 3;
        var cp1y = pts[i].y;
        var cp2x = pts[i+1].x - (pts[i+1].x - pts[i].x) / 3;
        var cp2y = pts[i+1].y;
        pathD += ' C ' + cp1x + ' ' + cp1y + ' ' + cp2x + ' ' + cp2y + ' ' + pts[i+1].x + ' ' + pts[i+1].y;
      }
    } else {
      pathD = pts.map(function(p, i){ return (i ? 'L' : 'M') + p.x + ' ' + p.y; }).join(' ');
    }

    // Area fill
    if (areaFill || ds.fill) {
      var areaD = pathD + ' L ' + pts[pts.length-1].x + ' ' + (padT + chartH) + ' L ' + pts[0].x + ' ' + (padT + chartH) + ' Z';
      svg += '<path d="' + areaD + '" fill="' + _esc(color) + '" fill-opacity="0.18" stroke="none"/>';
    }

    var dsKey = _esc(ds.label || ds.name || String(di));
    svg += '<path data-cb="branch" data-key="' + dsKey + '" d="' + pathD + '" fill="none" stroke="' + _esc(color) + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';

    if (showPts) {
      pts.forEach(function(p) {
        svg += '<circle cx="' + p.x + '" cy="' + p.y + '" r="3.5" fill="' + _esc(color) + '" stroke="#fff" stroke-width="1.5"/>';
      });
    }
  });

  // Legend
  if (datasets.length > 1 || (datasets.length === 1 && datasets[0].label)) {
    var legY = padT + chartH + 28;
    var legX = padL;
    datasets.forEach(function(ds, di) {
      var color = ds.color || _CHART_PALETTE[di % _CHART_PALETTE.length];
      svg += '<rect x="' + legX + '" y="' + (legY - 7) + '" width="12" height="3" rx="1.5" fill="' + _esc(color) + '"/>';
      svg += '<text x="' + (legX + 16) + '" y="' + legY + '" font-size="10" fill="#64748b">' + _esc(ds.label||'') + '</text>';
      legX += 80;
    });
  }

  svg += '</svg>';
  return '<div class="a2ui-chartjs-line">' + svg + '</div>';
};

// ─────────────────────────────────────────────────────────
// 3. chartjs_pie — SVG pie/donut chart
// ─────────────────────────────────────────────────────────
_RENDERERS['chartjs_pie'] = function(b) {
  var data       = b.data || [];
  var title      = b.title || '';
  var donut      = b.donut === true || b.donut === 'true';
  var innerLabel = b.inner_label || '';
  var height     = parseInt(b.height) || 260;

  if (!data.length) return '<div class="a2ui-chart-empty">No data</div>';

  var total = data.reduce(function(s, d){ return s + (parseFloat(d.value)||0); }, 0);
  if (!total) return '<div class="a2ui-chart-empty">No data</div>';

  var width  = height;
  var cx     = width / 2;
  var cy     = height / 2 - 10;
  var r      = Math.min(cx, cy) - 10;

  var svg = '<svg viewBox="0 0 ' + width + ' ' + (height + 30) + '" width="100%" preserveAspectRatio="xMidYMid meet">';
  if (title) svg += '<text x="' + cx + '" y="14" text-anchor="middle" font-size="12" font-weight="bold" fill="#1e293b">' + _esc(title) + '</text>';

  var startAngle = -Math.PI / 2;
  var colors = _CHART_PALETTE;

  data.forEach(function(d, i) {
    var val      = parseFloat(d.value) || 0;
    var pct      = val / total;
    var endAngle = startAngle + pct * 2 * Math.PI;
    var x1       = cx + r * Math.cos(startAngle);
    var y1       = cy + r * Math.sin(startAngle);
    var x2       = cx + r * Math.cos(endAngle);
    var y2       = cy + r * Math.sin(endAngle);
    var largeArc = pct > 0.5 ? 1 : 0;
    var color    = d.color || colors[i % colors.length];

    var k = _esc(d.label || d.name || d.id || ('Slice ' + (i + 1)));
    var pathD = 'M ' + cx + ' ' + cy + ' L ' + x1 + ' ' + y1 +
                ' A ' + r + ' ' + r + ' 0 ' + largeArc + ' 1 ' + x2 + ' ' + y2 + ' Z';
    svg += '<path data-cb="arc" data-key="' + k + '" d="' + pathD + '" fill="' + _esc(color) + '" stroke="#fff" stroke-width="1.5"/>';
    startAngle = endAngle;
  });

  // Donut hole
  if (donut) {
    var ir = r * 0.55;
    svg += '<circle cx="' + cx + '" cy="' + cy + '" r="' + ir + '" fill="#fff"/>';
    if (innerLabel) {
      svg += '<text x="' + cx + '" y="' + (cy + 5) + '" text-anchor="middle" font-size="13" font-weight="bold" fill="#1e293b">' + _esc(innerLabel) + '</text>';
    }
  }

  // Legend below
  var legCols = Math.min(data.length, 3);
  var legW    = width / legCols;
  data.forEach(function(d, i) {
    var color = d.color || colors[i % colors.length];
    var lx    = (i % legCols) * legW + 4;
    var ly    = height + Math.floor(i / legCols) * 16 + 8;
    svg += '<rect x="' + lx + '" y="' + (ly - 8) + '" width="10" height="10" rx="2" fill="' + _esc(color) + '"/>';
    var k = _esc(d.label || d.name || d.id || ('Slice ' + (i + 1)));
    svg += '<text data-cb="label" data-key="' + k + '" x="' + (lx + 13) + '" y="' + ly + '" font-size="9" fill="#64748b">' + _esc((d.label||'').substr(0,14)) + '</text>';
  });

  svg += '</svg>';
  return '<div class="a2ui-chartjs-pie">' + svg + '</div>';
};

// ─────────────────────────────────────────────────────────
// 4. benchmark_comparison — horizontal bar comparison
// ─────────────────────────────────────────────────────────
_RENDERERS['benchmark_comparison'] = function(b) {
  var items = _c136List(Array.isArray(b.items) ? b.items : b.benchmarks, 100).filter(function(d) { return d && typeof d === 'object' && !Array.isArray(d); });
  if (!items.length) return '<div class="a2ui-chart-empty">No benchmarks</div>';
  var vals = items.map(function(d) { return _c136Pf(d.value); });
  var gmax = Math.max.apply(null, vals);
  var padL = 130, padR = 80, padT = 30, rowH = 36, rowGap = 4, width = 560;
  var totalH = padT + items.length * (rowH + rowGap) + 20;
  var chartW = width - padL - padR;
  var title = _c136Txt(b.title);
  var svg = '<svg role="img" aria-label="' + _esc(title || 'Benchmark comparison') + '" viewBox="0 0 ' + width + ' ' + totalH + '" width="100%" preserveAspectRatio="xMidYMid meet">';
  if (title) svg += '<text x="' + Math.floor(width / 2) + '" y="20" text-anchor="middle" font-size="13" font-weight="bold" fill="#1e293b">' + _esc(title) + '</text>';
  items.forEach(function(d, i) {
    var val = vals[i];
    var maxV = _c136Pf(d.max_value) || gmax || 1;
    if (maxV <= 0) maxV = 1;
    var bw = Math.max(Math.min(val / maxV, 1), 0) * chartW;
    var y = padT + i * (rowH + rowGap);
    var color = _c136Css(d.color, _C136_PALETTE[i % _C136_PALETTE.length]);
    var unit = _c136Txt(d.unit);
    var name = _c136Txt(d.label) || _c136Txt(d.name);
    var short = Array.from(name).slice(0, 18).join('');
    if (i % 2 === 0) svg += '<rect x="0" y="' + y + '" width="' + width + '" height="' + rowH + '" fill="#f8fafc" rx="2"/>';
    svg += '<text data-cb="label" data-key="' + _c136Key(name, 'item ' + (i + 1)) + '" x="' + (padL - 8) + '" y="' + (y + Math.floor(rowH / 2) + 4) +
      '" text-anchor="end" font-size="11" fill="#334155"><title>' + _esc(name) + '</title>' + _esc(short) + '</text>';
    svg += '<rect x="' + padL + '" y="' + (y + 8) + '" width="' + chartW + '" height="' + (rowH - 16) + '" rx="4" fill="#e2e8f0"/>';
    svg += '<rect data-cb="bar" data-key="' + _c136Key(name, 'item ' + (i + 1)) + '" x="' + padL + '" y="' + (y + 8) + '" width="' + _c136Fmt(bw) +
      '" height="' + (rowH - 16) + '" rx="4" fill="' + _esc(color) + '"/>';
    svg += '<text x="' + (padL + chartW + 6) + '" y="' + (y + Math.floor(rowH / 2) + 4) + '" font-size="11" font-weight="600" fill="#1e293b">' +
      _esc(_c136Fmt(val) + (unit ? ' ' + unit : '')) + '</text>';
  });
  svg += '</svg>';
  return '<div class="a2ui-benchmark-comparison">' + svg + '</div>';
};

// ─────────────────────────────────────────────────────────
// 5. data_table_sortable — styled data table
// ─────────────────────────────────────────────────────────
_RENDERERS['data_table_sortable'] = function(b) {
  var columns = b.columns || [];
  var rows    = b.rows    || [];
  var title   = b.title   || '';
  var striped = b.striped === true || b.striped === 'true';
  var compact = b.compact === true || b.compact === 'true';
  var uid     = Math.random().toString(36).substr(2,6);

  // Selectable rows + per-row delete (2026-08-05, Workspace History multi-
  // select). Both are opt-in via these three props — a table with none of
  // them behaves exactly as before. `_select`/`_delete` columns need a real
  // `row.id` to act on; a row missing one renders an empty cell rather than
  // wiring a control that would silently do nothing.
  //   select_state       — ValueStore id holding the array of selected row ids
  //   select_count_state — companion ValueStore id holding that array's length
  //   delete_action_id   — action id to run (via its own collect: {ids: '#select_state.value'})
  //                        for BOTH a per-row delete (sets the array to [rowId]
  //                        first) and an external bulk "Delete N" button that
  //                        targets the same action — one action, one tool call,
  //                        two entry points.
  // `_delete`'s header cell used to render but its body cell rendered nothing
  // (no case for it in the row loop below) — a column that existed in the
  // header and did nothing in every row it was declared for. Fixed here
  // rather than left as-is now that a real caller (History) needs it to work.
  var selectState = b.select_state || '';
  var countState  = b.select_count_state || '';
  var deleteAction = b.delete_action_id || '';
  var hasSelect  = columns.some(function(c) { return (typeof c === 'object' ? c.key : c) === '_select'; });
  var hasDelete  = columns.some(function(c) { return (typeof c === 'object' ? c.key : c) === '_delete'; });

  // Normalise string shortcuts to objects so col.key / col.label are always defined
  columns = columns.map(function(col) {
    return typeof col === 'string' ? { key: col, label: col } : col;
  });

  if (!columns.length && rows.length) {
    columns = Object.keys(rows[0]).map(function(k){ return { key: k, label: k }; });
  }
  if (!columns.length) return '<div class="a2ui-chart-empty">No columns defined</div>';

  var cellPad = compact ? '4px 8px' : '8px 12px';

  var html = '';
  if (title) html += '<div class="a2ui-table-title">' + _esc(title) + '</div>';

  html += '<div class="a2ui-table-wrap" style="overflow-x:auto;">';
  html += '<style>' +
    '#tbl-' + uid + ' tr.a2ui-row-selected{background:#eef2ff !important;}' +
    '#tbl-' + uid + ' .a2ui-row-check{width:15px;height:15px;cursor:pointer;vertical-align:middle;}' +
    '#tbl-' + uid + ' .a2ui-row-del{border:none;background:transparent;color:#94a3b8;cursor:pointer;' +
      'font-size:14px;line-height:1;padding:4px 6px;border-radius:5px;}' +
    '#tbl-' + uid + ' .a2ui-row-del:hover{background:#fee2e2;color:#dc2626;}' +
    '</style>';
  html += '<table id="tbl-' + uid + '" class="a2ui-data-table' + (striped ? ' striped' : '') + '" style="width:100%;border-collapse:collapse;font-size:13px;">';

  // Header
  html += '<thead><tr>';
  columns.forEach(function(col) {
    if (col.key === '_delete' || col.key === '_select') {
      html += '<th style="background:#1e293b;color:#f1f5f9;padding:' + cellPad + ';width:34px;"><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;">Select</span></th>';
      return;
    }
    var align = col.type === 'number' ? 'right' : 'left';
    html += '<th data-key="' + _esc(col.key||'') + '" style="background:#1e293b;color:#f1f5f9;padding:' + cellPad + ';text-align:' + align + ';cursor:pointer;user-select:none;white-space:nowrap;" onclick="(function(th){var tbl=th.closest(\'table\');var idx=Array.from(th.parentNode.children).indexOf(th);var asc=th.dataset.asc!==\'1\';th.dataset.asc=asc?\'1\':\'\';Array.from(tbl.querySelectorAll(\'th\')).forEach(function(t){t.textContent=t.textContent.replace(/ [▲▼]$/,\'\');});th.textContent+=(asc?\' ▲\':\' ▼\');var tbody=tbl.querySelector(\'tbody\');var rowsArr=Array.from(tbody.querySelectorAll(\'tr\'));rowsArr.sort(function(a,b){var av=a.cells[idx]?a.cells[idx].textContent:\'\',bv=b.cells[idx]?b.cells[idx].textContent:\'\';var an=parseFloat(av),bn=parseFloat(bv);if(!isNaN(an)&&!isNaN(bn))return asc?an-bn:bn-an;return asc?av.localeCompare(bv):bv.localeCompare(av);});rowsArr.forEach(function(r){tbody.appendChild(r);});})(this)">';
    html += _esc(col.label || col.key || '');
    html += '</th>';
  });
  html += '</tr></thead>';

  // Body
  html += '<tbody>';
  rows.forEach(function(row, ri) {
    var bg = '';
    if (striped && ri % 2 === 1) bg = 'background:#f8fafc;';
    var rowId = row && row.id;
    // data-row-json is what _a2uiBindRowClicks (A2UIState.html) reads to answer
    // "which row was clicked". NOTHING in the catalogue emitted it, so the
    // onRowClick wire has always been declarable, documented and INERT — it
    // bound to a selector no atom satisfied. Emitting it here makes the wire
    // real for every surface that declares it, not just the one that found it.
    var rKey = _esc(String(row && row.id !== undefined ? row.id : (row && (row.name || row.label || row.title || (columns.length > 0 && row[columns[0].key] !== undefined ? row[columns[0].key] : '')))));
    html += '<tr data-cb="item" data-key="' + rKey + '" data-row-json="' + _esc(_jsJson(row)) + '"' +
      (rowId !== undefined ? ' data-row-id="' + _esc(String(rowId)) + '"' : '') +
      ' style="' + bg + '">';
    columns.forEach(function(col) {
      if (col.key === '_select') {
        html += '<td style="padding:' + cellPad + ';text-align:center;border-bottom:1px solid #f1f5f9;">' +
          (rowId !== undefined
            ? '<input type="checkbox" class="a2ui-row-check" onclick="event.stopPropagation()" ' +
              'onchange="event.stopPropagation();_a2uiTableToggleSelect(' + _esc(_jsJson(String(uid))) + ',' +
              _esc(_jsJson(String(rowId))) + ',this.checked,this)">'
            : '') +
          '</td>';
        return;
      }
      if (col.key === '_delete') {
        html += '<td style="padding:' + cellPad + ';text-align:center;border-bottom:1px solid #f1f5f9;">' +
          (rowId !== undefined
            ? '<button type="button" class="a2ui-row-del" title="Delete" ' +
              'onclick="event.stopPropagation();_a2uiTableDeleteOne(' + _esc(_jsJson(String(uid))) + ',' +
              _esc(_jsJson(String(rowId))) + ')">✕</button>'
            : '') +
          '</td>';
        return;
      }
      var val   = row[col.key];
      var align = col.type === 'number' ? 'right' : 'left';
      var disp  = (val === null || val === undefined) ? '' : String(val);
      html += '<td style="padding:' + cellPad + ';text-align:' + align + ';border-bottom:1px solid #f1f5f9;color:#334155;">' + _esc(disp) + '</td>';
    });
    html += '</tr>';
  });
  html += '</tbody></table></div>';

  // Selection/delete wiring — direct engine calls (same escape hatch
  // theme_toggle's persist_to/persist_action use), because a raw <tr>/<input>
  // inside this atom's own HTML has no layout.id for the standard
  // wire/compileWires mechanism to bind to. Global helper functions (not IIFE-
  // scoped per instance) so N tables on one surface — Today/Yesterday/Earlier
  // — all share the SAME selected-ids state without needing N copies of this
  // logic; each call carries its own uid/state ids as arguments instead.
  if (hasSelect || hasDelete) {
    html += '<script>' +
      'window._a2uiTableToggleSelect = window._a2uiTableToggleSelect || function(uid, rowId, checked, cb) {' +
        'var eng = window._a2uiEngine; if (!eng) return;' +
        'var stateId = cb.closest("table").getAttribute("data-select-state");' +
        'var countId = cb.closest("table").getAttribute("data-count-state");' +
        'if (!stateId) return;' +
        'var node = eng.nodes[stateId]; var cur = (node && Array.isArray(node.value)) ? node.value.slice() : [];' +
        'var idx = cur.indexOf(rowId);' +
        'if (checked && idx === -1) cur.push(rowId);' +
        'if (!checked && idx !== -1) cur.splice(idx, 1);' +
        'eng.trigger(stateId, "setValue", cur);' +
        'if (countId) eng.trigger(countId, "setValue", cur.length);' +
        'var tr = cb.closest("tr"); if (tr) tr.classList.toggle("a2ui-row-selected", checked);' +
      '};' +
      'window._a2uiTableDeleteOne = window._a2uiTableDeleteOne || function(uid, rowId) {' +
        'var tbl = document.getElementById("tbl-" + uid); if (!tbl) return;' +
        'var eng = window._a2uiEngine; if (!eng) return;' +
        'var stateId = tbl.getAttribute("data-select-state"); var countId = tbl.getAttribute("data-count-state");' +
        'var actionId = tbl.getAttribute("data-delete-action");' +
        'if (stateId) eng.trigger(stateId, "setValue", [rowId]);' +
        'if (countId) eng.trigger(countId, "setValue", 1);' +
        'var act = actionId && eng.nodes[actionId]; if (act && act._run) act._run();' +
      '};' +
      '(function(){ var t = document.getElementById("tbl-' + uid + '"); if (!t) return;' +
      (selectState ? 't.setAttribute("data-select-state", ' + _jsJson(String(selectState)) + ');' : '') +
      (countState  ? 't.setAttribute("data-count-state", '  + _jsJson(String(countState))  + ');' : '') +
      (deleteAction ? 't.setAttribute("data-delete-action", ' + _jsJson(String(deleteAction)) + ');' : '') +
      ' })();' +
      '</script>';
  }

  return '<div class="a2ui-data-table-sortable">' + html + '</div>';
};

// ─────────────────────────────────────────────────────────
// 5b. masonry_elevation — coursed block/brick wall elevation
// ─────────────────────────────────────────────────────────
// Draws courses bottom-up with a running-bond stagger on alternate rows
// (half-unit offset) or none for stack bond, mortar-joint gaps between
// blocks. Takes the wall's SHAPE (dimensions, per-block dimensions, course/
// per-course counts, pattern) — not a pre-computed rect list — so callers
// hand it the same numbers a calc tool already produced (e.g. the Wall
// Builder POC's wall_calc: actual_w_mm/actual_h_mm/courses/per_course) and
// this atom owns the geometry-to-SVG translation, same division of
// responsibility data_table_sortable already has with its callers.
// width_mm/height_mm should be the ACTUAL built dimensions (rounded up to a
// whole number of courses/units), not the raw requested ones, or the last
// partial row silently clips.
// a length: a figure over nought, else 1
function _overNought(v) { var f = parseFloat(v); return f > 0 && isFinite(f) ? f : 1; }
_RENDERERS['masonry_elevation'] = function(b) {
  var widthMm    = _overNought(b.width_mm);
  var heightMm   = _overNought(b.height_mm);
  var unitLMm    = _overNought(b.unit_l_mm);
  var courseHMm  = _overNought(b.course_h_mm);
  var courses    = Math.max(1, parseInt(b.courses, 10) || 1);
  var perCourse  = Math.max(1, parseInt(b.per_course, 10) || 1); // not used in the draw loop (width/unit_l already bound it) — kept for callers that want it echoed/validated
  var pattern    = b.pattern === 'stack' ? 'stack' : 'running';
  var colour     = b.colour || '#8d9499';
  var label      = b.label || '';
  var statsLine  = b.stats_line || '';
  var style      = (b.render_style === 'textured' || b.render_style === 'blueprint') ? b.render_style : 'flat';

  var W = 660, H = 400;
  var mx = 40, top = 52, bottom = 344;
  var drawW = W - 2 * mx, drawH = bottom - top;
  var scale = Math.min(drawW / widthMm, drawH / heightMm);
  var unitPx   = unitLMm * scale;
  var coursePx = courseHMm * scale;
  var wallW    = widthMm * scale;
  var x0  = mx + (drawW - wallW) / 2;
  var gap = Math.max(1.0, Math.min(2.5, coursePx * 0.08));

  var bgFill      = style === 'blueprint' ? '#0d1b2a' : '#f5f6f8';
  var mortarFill  = style === 'blueprint' ? '#0d1b2a' : '#d9dbe0';
  var textFill    = style === 'blueprint' ? '#a8c5e0' : '#202124';
  var subTextFill = style === 'blueprint' ? '#7f9db8' : '#3c4043';

  var parts = [
    // width="100%" + preserveAspectRatio, not a fixed pixel width — same
    // pattern chartjs_bar already uses. A literal width="660" overflowed
    // the new two-column wall_builder layout's ~320-380px right column
    // (found live 2026-08-05, wiring that layout) since nothing here or in
    // AtomStyles.html makes an <svg role="img" aria-label="Masonry elevation drawing"> shrink to its container by default.
    '<svg role="img" aria-label="Masonry elevation drawing" xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet">',
    '<rect width="' + W + '" height="' + H + '" fill="' + bgFill + '"/>',
  ];
  if (style !== 'blueprint') {
    parts.push('<rect x="' + x0.toFixed(1) + '" y="' + (bottom - courses * coursePx).toFixed(1) + '" ' +
      'width="' + wallW.toFixed(1) + '" height="' + (courses * coursePx).toFixed(1) + '" fill="' + mortarFill + '"/>');
  }

  for (var c = 0; c < courses; c++) {
    var y = bottom - (c + 1) * coursePx;
    var offset = (pattern === 'running' && c % 2) ? unitPx / 2 : 0.0;
    var x = x0 - offset;
    var blockIdx = 0;
    while (unitPx > 1 && x < x0 + wallW - 0.5) { // a unit of a pixel or less has no room to be drawn
      var bx = Math.max(x, x0);
      var bw = Math.min(x + unitPx, x0 + wallW) - bx - gap;
      if (bw > 1) {
        var fill, stroke, strokeWidth, rx;
        if (style === 'flat') {
          fill = colour; stroke = null; strokeWidth = 0; rx = 1.5;
        } else if (style === 'textured') {
          // Alternating shade by (course, block) parity — a cheap stand-in
          // for real material variation, not a texture image (no external
          // assets, same zero-dependency discipline as this file's other
          // atoms).
          fill = _shadeHex(colour, ((c + blockIdx) % 2 === 0) ? 8 : -8);
          stroke = _shadeHex(colour, -18); strokeWidth = 0.75; rx = 1.5;
        } else { // blueprint
          fill = 'none'; stroke = '#5b8fc7'; strokeWidth = 1; rx = 0;
        }
        parts.push('<rect x="' + bx.toFixed(1) + '" y="' + (y + gap).toFixed(1) + '" ' +
          'width="' + bw.toFixed(1) + '" height="' + (coursePx - gap).toFixed(1) + '" rx="' + rx + '" ' +
          'fill="' + fill + '"' + (strokeWidth ? ' stroke="' + stroke + '" stroke-width="' + strokeWidth + '"' : '') + '/>');
      }
      x += unitPx;
      blockIdx++;
    }
  }
  parts.push('<line x1="' + (x0 - 8).toFixed(1) + '" y1="' + bottom.toFixed(1) + '" ' +
    'x2="' + (x0 + wallW + 8).toFixed(1) + '" y2="' + bottom.toFixed(1) + '" ' +
    'stroke="' + (style === 'blueprint' ? '#a8c5e0' : '#3c4043') + '" stroke-width="2"/>');
  if (label) parts.push('<text x="' + (W / 2) + '" y="30" text-anchor="middle" ' +
    'font-family="Roboto,Arial,sans-serif" font-size="17" font-weight="700" fill="' + textFill + '">' + _esc(label) + '</text>');
  if (statsLine) parts.push('<text x="' + (W / 2) + '" y="' + (bottom + 30) + '" text-anchor="middle" ' +
    'font-family="Roboto,Arial,sans-serif" font-size="15" fill="' + subTextFill + '">' + _esc(statsLine) + '</text>');
  parts.push('</svg>');

  return '<div data-cb="node" data-key="' + _ckey(b.label, 'masonry_elevation') + '" class="a2ui-masonry-elevation">' + parts.join('') + '</div>';
};

function _shadeHex(hex, percent) {
  hex = String(hex).replace('#', '');
  if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  var num = parseInt(hex, 16);
  if (isNaN(num)) return '#' + hex;
  var r = (num >> 16) & 0xff, g = (num >> 8) & 0xff, bl = num & 0xff;
  var amt = Math.round(2.55 * percent);
  r  = Math.max(0, Math.min(255, r + amt));
  g  = Math.max(0, Math.min(255, g + amt));
  bl = Math.max(0, Math.min(255, bl + amt));
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1);
}

// ─────────────────────────────────────────────────────────
// 6. metric_comparison_card — compare two metrics
// ─────────────────────────────────────────────────────────
_RENDERERS['metric_comparison_card'] = function(b) {
  if (!b || typeof b !== 'object') return '';

  var label = _firstText(b.label, _firstText(b.title, 'Metric'));

  var baselineObj = (b.baseline && typeof b.baseline === 'object') ? b.baseline : null;
  var compObj = (b.comparison && typeof b.comparison === 'object') ? b.comparison : null;

  var cLbl, bLbl, cValNum, bValNum, cUnit, bUnit, higherBetter;

  if (baselineObj !== null || compObj !== null) {
    var base = baselineObj || {};
    var comp = compObj || {};
    cLbl = _firstText(comp.label, 'Comparison');
    bLbl = _firstText(base.label, 'Baseline');
    cValNum = _numLoose(comp.value);
    bValNum = _numLoose(base.value);
    cUnit = _firstText(comp.unit, '');
    bUnit = _firstText(base.unit, '');
    higherBetter = b.higher_is_better !== false;
  } else {
    cLbl = 'Current';
    bLbl = 'Previous';
    cValNum = _numLoose(b.value);
    bValNum = _numLoose(b.previous);
    cUnit = '';
    bUnit = '';
    var lowerBetter = b.lower_is_better !== false;
    higherBetter = !lowerBetter;
  }

  var cVal = cValNum !== null ? cValNum : 0;
  var bVal = bValNum !== null ? bValNum : 0;

  var delta = bVal !== 0 ? ((cVal - bVal) / Math.abs(bVal) * 100) : 0;
  var better = higherBetter ? (cVal >= bVal) : (cVal <= bVal);
  var deltaColor = better ? '#12863d' : '#dc2626';
  var arrow = cVal >= bVal ? '↑' : '↓';

  var deltaFixed = _fixedStr(Math.abs(delta), 1);
  var sign = delta >= 0 ? '+' : '-';
  var deltaTxt = sign + deltaFixed + '%';

  var bValStr = _textLoose(bVal === Math.floor(bVal) ? bVal : Math.round(bVal * 10000) / 10000);
  var cValStr = _textLoose(cVal === Math.floor(cVal) ? cVal : Math.round(cVal * 10000) / 10000);

  var bUnitHtml = bUnit ? (' <span class="a2ui-metric-unit">' + _esc(bUnit) + '</span>') : '';
  var cUnitHtml = cUnit ? (' <span class="a2ui-metric-unit">' + _esc(cUnit) + '</span>') : '';

  var nodeKey = _esc(label);

  return '<style>' + _METRIC_CSS + '</style><div data-cb="node" data-key="' + nodeKey + '" class="a2ui-metric-comparison">'
    + '<div class="a2ui-metric-cmp-title">' + _esc(label) + '</div>'
    + '<div class="a2ui-metric-cmp-body">'
    + '<div class="a2ui-metric-cmp-col">'
    + '<div class="a2ui-metric-cmp-lbl">' + _esc(bLbl) + '</div>'
    + '<div class="a2ui-metric-cmp-val">' + _esc(bValStr) + bUnitHtml + '</div>'
    + '</div>'
    + '<div class="a2ui-metric-cmp-delta" style="color:' + deltaColor + ';border-color:' + deltaColor + ';">' + arrow + ' ' + _esc(deltaTxt) + '</div>'
    + '<div class="a2ui-metric-cmp-col">'
    + '<div class="a2ui-metric-cmp-lbl">' + _esc(cLbl) + '</div>'
    + '<div class="a2ui-metric-cmp-val">' + _esc(cValStr) + cUnitHtml + '</div>'
    + '</div>'
    + '</div></div>';
};

// ─────────────────────────────────────────────────────────
// 7. mini_sparkline_set — multiple tiny sparklines
// ─────────────────────────────────────────────────────────
_RENDERERS['mini_sparkline_set'] = function(b) {
  if (!b || typeof b !== 'object') return '';

  var seriesRaw = Array.isArray(b.series) ? b.series : (Array.isArray(b.sparklines) ? b.sparklines : []);
  var series = seriesRaw.slice(0, 200);

  if (!series.length) {
    return '<style>' + _SPARK_CSS + '</style><div class="a2ui-chart-empty">No sparklines</div>';
  }

  var rows = '';
  var svgW = 80, svgH = 30;

  for (var si = 0; si < series.length; si++) {
    var sObj = (series[si] && typeof series[si] === 'object') ? series[si] : {};
    var dataRaw = Array.isArray(sObj.data) ? sObj.data : [];
    var data = [];
    for (var di = 0; di < dataRaw.length && di < 200; di++) {
      var vNum = _numLoose(dataRaw[di]);
      data.push(vNum !== null ? vNum : 0);
    }

    var color = _safe_css(sObj.color, '#4f46e5');
    var label = _firstText(sObj.label, '');
    var unit = _firstText(sObj.unit, '');

    var lastVal = data.length ? data[data.length - 1] : 0;
    var lastStr = _textLoose(lastVal === Math.floor(lastVal) ? lastVal : _rhu(lastVal, 2));

    var skRaw = _firstText(sObj.name, _firstText(sObj.id, _firstText(sObj.label, _firstText(sObj.title, String(si)))));
    var sk = _esc(skRaw);

    var minV = data.length ? Math.min.apply(null, data) : 0;
    var maxV = data.length ? Math.max.apply(null, data) : 0;
    if (maxV === minV) maxV += 1;

    var n = data.length;
    var pts = [];
    for (var i = 0; i < n; i++) {
      var x = n > 1 ? (i / (n - 1) * svgW) : (svgW / 2);
      var y = (svgH - 2) - ((data[i] - minV) / (maxV - minV)) * (svgH - 4);
      var xStr = (x === Math.floor(x)) ? _textLoose(x) : _textLoose(_rhu(x, 1));
      var yStr = (y === Math.floor(y)) ? _textLoose(y) : _textLoose(_rhu(y, 1));
      pts.push(xStr + ',' + yStr);
    }

    var polyline = data.length > 1 ? ('<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>') : '';

    var sparkSvg = '<svg role="img" aria-label="' + _esc((label || 'Sparkline') + ': ' + lastStr + (unit ? ' ' + unit : '')) + '" viewBox="0 0 ' + svgW + ' ' + svgH + '" width="' + svgW + '" height="' + svgH + '" style="display:inline-block;vertical-align:middle;">'
      + polyline
      + '</svg>';

    var unitStr = unit ? (' ' + _esc(unit)) : '';

    rows += '<div data-cb="item" data-key="' + sk + '" class="a2ui-sparkline-row">'
      + '<span data-cb="label" data-key="' + sk + '" class="a2ui-sparkline-label">' + _esc(label) + '</span>'
      + sparkSvg
      + '<span class="a2ui-sparkline-val" style="color:' + color + ';">' + _esc(lastStr) + unitStr + '</span>'
      + '</div>';
  }

  return '<style>' + _SPARK_CSS + '</style><div class="a2ui-sparkline-set">' + rows + '</div>';
};

// ─────────────────────────────────────────────────────────
// 8. donut_stat — large donut with center stat
// ─────────────────────────────────────────────────────────
_RENDERERS['donut_stat'] = function(b) {
  if (!b || typeof b !== 'object') return '';

  var valNum = _numLoose(b.value);
  var val = valNum !== null ? valNum : 0;

  var maxNum = _numLoose(b.max_value);
  var maxVal = (maxNum !== null && maxNum > 0) ? maxNum : 100;

  var pct = maxVal > 0 ? (val / maxVal * 100) : 0;
  pct = Math.min(100, Math.max(0, pct));

  var label = _firstText(b.label, '');
  var unit = _firstText(b.unit, '%');
  var color = _safe_css(b.color, '#22d3ee');

  var sizeM = (typeof b.size === 'string' && b.size.length < 40) ? /^\s*([0-9]+(?:\.[0-9]+)?)\s*(?:px)?\s*$/.exec(b.size) : null;
  var sizeNum = sizeM ? Number(sizeM[1]) : _numLoose(b.size);
  var size = (sizeNum !== null && sizeNum > 0) ? Math.floor(sizeNum + 0.5) : 160;
  size = Math.min(400, Math.max(40, size));

  var uid = 'donut-' + _payloadUid(b);
  var r = size / 2 - 14;
  if (r < 1) r = 1;
  var cx = size / 2;
  var cy = size / 2;
  var circ = 2 * Math.PI * r;
  var dashOffset = circ * (1 - pct / 100);

  var circStr = _fixedStr(circ, 2);
  var dashStr = _fixedStr(dashOffset, 2);

  var cxStr = (cx === Math.floor(cx)) ? _textLoose(cx) : _textLoose(_rhu(cx, 1));
  var cyStr = (cy === Math.floor(cy)) ? _textLoose(cy) : _textLoose(_rhu(cy, 1));
  var rStr = (r === Math.floor(r)) ? _textLoose(r) : _textLoose(_rhu(r, 1));

  var f1 = Math.floor(size * 0.18 + 0.5);
  var f2 = Math.floor(size * 0.1 + 0.5);
  var y1 = Math.floor(cy - 4 + 0.5);
  var y2 = Math.floor(cy + Math.floor(size * 0.14 + 0.5) + 0.5);

  var vRound = Math.floor(val + 0.5);
  var centerValStr = _textLoose(vRound);

  var labelHtml = label ? ('<div class="a2ui-donut-label" style="margin-top:4px;font-size:13px;color:var(--muted,#5f6368);">' + _esc(label) + '</div>') : '';
  var nodeKey = _esc(label);

  return '<style>'
    + '@keyframes donut-spin-' + uid + '{from{stroke-dashoffset:' + circStr + ';}to{stroke-dashoffset:' + dashStr + ';}}'
    + '@media (prefers-reduced-motion:reduce){.a2ui-donut-arc-' + uid + '{animation:none !important;stroke-dashoffset:' + dashStr + ' !important;}}'
    + '</style>'
    + '<div data-cb="node" data-key="' + nodeKey + '" class="a2ui-donut-stat" style="display:inline-block;text-align:center;">'
    + '<svg role="img" aria-label="Donut statistic" viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '">'
    + '<circle cx="' + cxStr + '" cy="' + cyStr + '" r="' + rStr + '" fill="none" stroke="#e2e8f0" stroke-width="12"/>'
    + '<circle class="a2ui-donut-arc-' + uid + '" cx="' + cxStr + '" cy="' + cyStr + '" r="' + rStr + '" fill="none" stroke="' + color + '" stroke-width="12" stroke-linecap="round" '
    + 'stroke-dasharray="' + circStr + '" stroke-dashoffset="' + circStr + '" transform="rotate(-90 ' + cxStr + ' ' + cyStr + ')" '
    + 'style="animation:donut-spin-' + uid + ' 1s ease-out forwards;stroke-dashoffset:' + dashStr + ';"/>'
    + '<text x="' + cxStr + '" y="' + y1 + '" text-anchor="middle" font-size="' + f1 + '" font-weight="bold" fill="#1e293b">' + _esc(centerValStr) + '</text>'
    + '<text x="' + cxStr + '" y="' + y2 + '" text-anchor="middle" font-size="' + f2 + '" fill="#64748b">' + _esc(unit) + '</text>'
    + '</svg>'
    + labelHtml
    + '</div>';
};

// ─────────────────────────────────────────────────────────
// 9. status_dashboard — grid of status items
// ─────────────────────────────────────────────────────────
_RENDERERS['status_dashboard'] = function(b) {
  var title = b.title || 'System Status';
  var items = b.items || [];

  var statusColors = {
    operational:  '#15793a',
    degraded:     '#925d06',
    outage:       '#ef4444',
    maintenance:  '#4f46e5'
  };
  var statusLabels = {
    operational: 'Operational',
    degraded:    'Degraded',
    outage:      'Outage',
    maintenance: 'Maintenance'
  };

  // Overall status
  var hasOutage      = items.some(function(i){ return i.status === 'outage'; });
  var hasDegraded    = items.some(function(i){ return i.status === 'degraded'; });
  var hasMaintenance = items.some(function(i){ return i.status === 'maintenance'; });
  var overallStatus  = hasOutage ? 'outage' : hasDegraded ? 'degraded' : hasMaintenance ? 'maintenance' : 'operational';
  var overallMessages = {
    operational: 'All systems operational',
    degraded:    'Some systems are experiencing degraded performance',
    outage:      'One or more systems are experiencing an outage',
    maintenance: 'Scheduled maintenance in progress'
  };

  var html = '<div class="a2ui-status-dashboard">';
  html += '<div class="a2ui-status-header" style="background:' + statusColors[overallStatus] + ';">';
  html += '<span class="a2ui-status-dot-lg" style="background:#fff;opacity:0.9;"></span>';
  html += '<div>';
  if (title) html += '<div class="a2ui-status-title">' + _esc(title) + '</div>';
  html += '<div class="a2ui-status-overall">' + _esc(overallMessages[overallStatus]) + '</div>';
  html += '</div></div>';

  html += '<div class="a2ui-status-list">';
  items.forEach(function(item) {
    var st    = item.status || 'operational';
    var color = statusColors[st] || '#94a3b8';
    var stLbl = statusLabels[st] || st;
    html += '<div class="a2ui-status-item">';
    html += '<span class="a2ui-status-dot" style="background:' + color + ';"></span>';
    html += '<div class="a2ui-status-info">';
    html += '<span class="a2ui-status-name">' + _esc(item.name || '') + '</span>';
    if (item.description) html += '<span class="a2ui-status-desc">' + _esc(item.description) + '</span>';
    html += '</div>';
    html += '<span class="a2ui-status-pill" style="background:' + color + '20;color:' + color + ';border:1px solid ' + color + '40;">' + _esc(stLbl) + '</span>';
    html += '</div>';
  });
  html += '</div></div>';
  return html;
};

// ─────────────────────────────────────────────────────────
// 10. uptime_timeline — horizontal uptime bar
// ─────────────────────────────────────────────────────────
_RENDERERS['uptime_timeline'] = function(b) {
  var label = _textLoose(b.label);
  var pct = _numLoose(b.uptime);
  if (pct === null) pct = _numLoose(b.uptime_percent);
  if (pct !== null) pct = Math.max(0, Math.min(100, pct));
  var period = _textLoose(b.period);
  var days = Array.isArray(b.days) ? b.days.slice(-240) : [];

  function dayColor(d) {
    var s = (d && typeof d === 'object' && !Array.isArray(d)) ? d.status : d;
    var v = s === true ? 1 : (s === false ? 0 : _numLoose(s));
    if (v === null) return '#94a3b8';
    if (v >= 1) return '#22c55e';
    if (v >= 0.5) return '#f59e0b';
    return '#ef4444';
  }
  function dayTitle(d, i) {
    var t = (d && typeof d === 'object' && !Array.isArray(d)) ? _textLoose(d.date) : '';
    return t || ('Day ' + (i + 1));
  }

  var blockW = days.length > 0 ? Math.max(2, Math.min(8, Math.floor(480 / days.length))) : 6;
  var blockH = 24, gap = 1, padL = 10, padR = 70, padT = 20, width = 560;
  var svgW = width - padL - padR;
  var hundredths = pct === null ? null : Math.floor(pct * 100 + 0.5);
  var pctTxt = hundredths === null ? '' : Math.floor(hundredths / 100) + '.' + ('0' + (hundredths % 100)).slice(-2);
  var aria = (label || 'Uptime') + (pctTxt ? ' ' + pctTxt + '%' : '') + (period ? ', ' + period : '');
  var svg = '<svg role="img" aria-label="' + _esc(aria) + '" viewBox="0 0 ' + width + ' ' + (blockH + padT + 10) + '" width="100%" preserveAspectRatio="xMidYMid meet">';
  if (label) svg += '<text x="' + padL + '" y="14" font-size="12" font-weight="600" style="fill:var(--a2ui-text,#171717)">' + _esc(label) + '</text>';
  var x = padL;
  for (var i = 0; i < days.length; i++) {
    svg += '<rect x="' + x + '" y="' + padT + '" width="' + (blockW - gap) + '" height="' + blockH + '" rx="1.5" fill="' + dayColor(days[i]) + '"><title>'
      + _esc(dayTitle(days[i], i)) + '</title></rect>';
    x += blockW;
  }
  if (!days.length) {
    svg += '<rect x="' + padL + '" y="' + padT + '" width="' + svgW + '" height="' + blockH + '" rx="3" style="fill:var(--asw-border,#eaeaea)"/>';
  }
  var bx = width - padR + 4;
  if (pct !== null) {
    var badge = pct >= 99 ? '#22c55e' : (pct >= 95 ? '#f59e0b' : '#ef4444');
    svg += '<text x="' + bx + '" y="' + (padT + Math.floor(blockH / 2) + 5) + '" font-size="12" font-weight="700" fill="' + badge + '">' + pctTxt + '%</text>';
  }
  if (period) svg += '<text x="' + bx + '" y="' + (padT + blockH + 10) + '" font-size="9" style="fill:var(--a2ui-muted,#666666)">' + _esc(period) + '</text>';
  svg += '</svg>';
  return '<div class="a2ui-uptime-row">' + svg + '</div>';
};

// ─────────────────────────────────────────────────────────
// 11. command_palette — searchable command list
// ─────────────────────────────────────────────────────────
_RENDERERS['command_palette'] = function(b) {
  var commands    = b.commands || [];
  var placeholder = b.placeholder || 'Search commands…';
  var uid         = Math.random().toString(36).substr(2,6);

  // Group by category
  var groups = {};
  var order  = [];
  commands.forEach(function(cmd) {
    if (!cmd || typeof cmd !== 'object') return;
    var cat = cmd.group || cmd.category || 'General';
    if (!groups[cat]) { groups[cat] = []; order.push(cat); }
    groups[cat].push(cmd);
  });

  var html = '<div class="a2ui-cmd-palette" id="cp-' + uid + '">';
  html += '<div class="a2ui-cmd-search-wrap">';
  html += '<svg aria-hidden="true" class="a2ui-cmd-search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#5f738f" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
  html += '<input class="a2ui-cmd-input" type="text" placeholder="' + _esc(placeholder) + '"' +
          ' oninput="(function(v){var items=document.querySelectorAll(\'#cp-' + uid + ' .a2ui-cmd-item\');var cats=document.querySelectorAll(\'#cp-' + uid + ' .a2ui-cmd-cat\');' +
          'items.forEach(function(el){var t=el.textContent.toLowerCase();el.style.display=t.indexOf(v.toLowerCase())>-1?\'\':\'none\';});' +
          'cats.forEach(function(cat){var anyVis=false;var next=cat.nextElementSibling;while(next&&!next.classList.contains(\'a2ui-cmd-cat\')){if(next.classList.contains(\'a2ui-cmd-item\')&&next.style.display!==\'none\')anyVis=true;next=next.nextElementSibling;}cat.style.display=anyVis?\'\':\'none\';});' +
          '})(this.value)"/>';
  html += '</div>';
  html += '<div class="a2ui-cmd-list">';

  order.forEach(function(cat) {
    html += '<div class="a2ui-cmd-cat">' + _esc(cat) + '</div>';
    groups[cat].forEach(function(cmd) {
      // `text` is the documented field (schema: {text, shortcut}); `name` is what this renderer read first, so both work.
      var glyph = Array.from(String(cmd.icon === undefined || cmd.icon === null ? '' : cmd.icon).trim()).slice(0, 4).join('');
      html += '<div class="a2ui-cmd-item"' + (cmd.id ? ' data-id="' + _esc(cmd.id) + '"' : '') + '>';
      if (glyph) html += '<span aria-hidden="true">' + _esc(glyph) + '</span>';
      html += '<span class="a2ui-cmd-name">' + _esc(cmd.text || cmd.name || '') + '</span>';
      if (cmd.description) html += '<span class="a2ui-cmd-desc">' + _esc(cmd.description) + '</span>';
      if (cmd.shortcut) html += '<kbd class="a2ui-cmd-shortcut">' + _esc(cmd.shortcut) + '</kbd>';
      html += '</div>';
    });
  });

  html += '</div></div>';
  return html;
};

// ─────────────────────────────────────────────────────────
// 12. search_result_card — Google-style search result
// ─────────────────────────────────────────────────────────
_RENDERERS['search_result_card'] = function(b) {
  var urlRaw = typeof b.url === 'string' ? b.url : '';
  var safeUrl = _hrefIsSafe(urlRaw);

  var faviconRaw = typeof b.favicon_url === 'string' ? b.favicon_url : '';
  var safeFavicon = _hrefIsSafe(faviconRaw);

  var bcList = Array.isArray(b.breadcrumb) ? b.breadcrumb : [];
  var bcStrings = [];
  for (var i = 0; i < bcList.length; i++) {
    if (typeof bcList[i] === 'string' && bcList[i]) {
      bcStrings.push(_esc(bcList[i]));
    }
  }

  var metaContent = '';
  if (safeFavicon) {
    metaContent += '<img src="' + _esc(safeFavicon) + '" width="16" height="16" style="border-radius:3px;" onerror="this.style.display=\'none\'"/>';
  }

  var bcText = '';
  if (bcStrings.length > 0) {
    bcText = bcStrings.join(' › ');
  } else if (urlRaw) {
    bcText = _esc(urlRaw);
  }

  if (bcText) {
    metaContent += (metaContent ? ' ' : '') + '<span>' + bcText + '</span>';
  }

  var metaRow = metaContent ? '<div style="display:flex;align-items:center;gap:6px;font-size:0.7rem;color:var(--muted,#5f6368);margin-bottom:4px;">' + metaContent + '</div>' : '';

  var titleText = _textLoose(b.title);
  var titleHtml = '';
  if (titleText) {
    if (safeUrl) {
      titleHtml = '<a href="' + _esc(safeUrl) + '" target="_blank" rel="noopener noreferrer" style="font-weight:600;font-size:0.9rem;color:#7c3aed;text-decoration:none;display:inline-block;margin-bottom:4px;">' + _esc(titleText) + '</a>';
    } else {
      titleHtml = '<div style="font-weight:600;font-size:0.9rem;color:#7c3aed;margin-bottom:4px;">' + _esc(titleText) + '</div>';
    }
  }

  var dateText = _textLoose(b.date);
  var descText = _textLoose(b.description);
  var descHtml = '';
  if (dateText || descText) {
    var datePrefix = dateText ? '<span>' + _esc(dateText) + ' — </span>' : '';
    descHtml = '<div style="font-size:0.8rem;color:var(--muted,#5f6368);">' + datePrefix + _esc(descText) + '</div>';
  }

  return '<div data-cb="node" data-key="' + _ckey(b.url, 'search_result_card') + '" ' +
    'style="margin:1rem 0;padding:12px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);">' +
    metaRow + titleHtml + descHtml + '</div>';
};

// ─────────────────────────────────────────────────────────
// 13. punch_card — day-of-week × hour heatmap
// ─────────────────────────────────────────────────────────
// Was built against a flat {day,hour,count} object array that shares no shape with the
// documented schema (`data`: a list of 7 rows x 24 numbers) and ignored labels_days/color/
// subtitle entirely (surface-parity debt). Ported to the real schema shape, keeping this
// renderer's own rect-grid visual style rather than the web renderer's glow-bubble SVG (a
// deliberate surface-appropriate difference, not a gap -- the CONTENT is now the same).
// 2026-09-27.
_RENDERERS['punch_card'] = function(b) {
  if (!b || typeof b !== 'object') return '';
  var dataRaw = Array.isArray(b.data) ? b.data : [];
  var data = [];
  for (var i = 0; i < dataRaw.length && i < 200; i++) {
    if (Array.isArray(dataRaw[i])) {
      data.push(dataRaw[i].slice(0, 200));
    }
  }

  if (!data.length || !data[0].length) {
    return '<div class="a2ui-punch-card"></div>';
  }

  var labelsRaw = Array.isArray(b.labels_days) ? b.labels_days : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var labelsDays = [];
  for (var li = 0; li < labelsRaw.length && li < 200; li++) {
    labelsDays.push(_textLoose(labelsRaw[li]));
  }
  while (labelsDays.length < data.length) {
    labelsDays.push('');
  }

  var color = _safe_css(b.color, '#00f2ff');
  var title = _firstText(b.title, '');
  var subtitle = _firstText(b.subtitle, '');

  var numRows = data.length;
  var numCols = data[0].length;

  var flatData = [];
  for (var r = 0; r < numRows; r++) {
    for (var c = 0; c < data[r].length; c++) {
      var num = _numLoose(data[r][c]);
      flatData.push(num !== null ? num : 0);
    }
  }

  var mn = flatData.length ? Math.min.apply(null, flatData) : 0;
  var mx = flatData.length ? Math.max.apply(null, flatData) : 0;
  var rng = (mx - mn) || 1;

  var cellSize = 28;
  var cellGap = 5;
  var padL = 60, padR = 25, padT = 40, padB = 25;

  var gridW = numCols * cellSize + (numCols - 1) * cellGap;
  var gridH = numRows * cellSize + (numRows - 1) * cellGap;

  var w = padL + gridW + padR;
  var h = padT + gridH + padB;

  var xLabels = '';
  for (var cIdx = 0; cIdx < numCols; cIdx++) {
    var x = padL + cIdx * (cellSize + cellGap) + cellSize / 2;
    var xStr = (x === Math.floor(x)) ? _textLoose(x) : _textLoose(_rhu(x, 1));
    var lbl = (cIdx < 10 ? '0' : '') + cIdx;
    xLabels += '<text x="' + xStr + '" y="' + (padT - 12) + '" fill="rgba(255,255,255,0.4)" font-size="8" font-family="monospace" text-anchor="middle">' + lbl + '</text>';
  }

  var yLabels = '';
  for (var rIdx = 0; rIdx < numRows && rIdx < labelsDays.length; rIdx++) {
    var dLbl = labelsDays[rIdx];
    var y = padT + rIdx * (cellSize + cellGap) + cellSize / 2 + 3;
    var yStr = (y === Math.floor(y)) ? _textLoose(y) : _textLoose(_rhu(y, 1));
    yLabels += '<text x="' + (padL - 12) + '" y="' + yStr + '" fill="rgba(255,255,255,0.65)" font-size="9" font-family="monospace" text-anchor="end">' + _esc(dLbl) + '</text>';
  }

  var uid = 'punch-' + _payloadUid(b);
  var bubblesHtml = '';

  for (var ri = 0; ri < numRows; ri++) {
    var curDay = ri < labelsDays.length ? labelsDays[ri] : '';
    for (var ci = 0; ci < numCols; ci++) {
      var valRaw = ci < data[ri].length ? data[ri][ci] : 0;
      var valNum = _numLoose(valRaw);
      var val = valNum !== null ? valNum : 0;
      var bx = padL + ci * (cellSize + cellGap) + cellSize / 2;
      var by = padT + ri * (cellSize + cellGap) + cellSize / 2;
      var bxStr = (bx === Math.floor(bx)) ? _textLoose(bx) : _textLoose(_rhu(bx, 1));
      var byStr = (by === Math.floor(by)) ? _textLoose(by) : _textLoose(_rhu(by, 1));

      if (val <= 0) {
        bubblesHtml += '<circle cx="' + bxStr + '" cy="' + byStr + '" r="2" fill="rgba(255,255,255,0.06)" />';
        continue;
      }

      var weight = rng > 0 ? (val - mn) / rng : 0.5;
      // the area of a dot is its figure: twice the commits, twice the ink
      var rVal = 13 * Math.sqrt(val / mx);
      var opacity = 0.3 + weight * 0.7;
      var glowAttr = weight > 0.6 ? ' filter="url(#' + uid + '_glow)"' : '';
      var rStr = _fixedStr(rVal, 1);
      var opStr = _fixedStr(opacity, 2);
      var cLabel = (ci < 10 ? '0' : '') + ci;
      var vInt = Math.floor(val + 0.5);
      var valStr = vInt.toLocaleString('en-US');
      var titleText = curDay + ' ' + cLabel + ':00 - ' + valStr + ' commits';

      bubblesHtml += '<circle cx="' + bxStr + '" cy="' + byStr + '" r="' + rStr + '" fill="' + color + '" fill-opacity="' + opStr + '"' + glowAttr + '>'
        + '<title>' + _esc(titleText) + '</title>'
        + '</circle>';
    }
  }

  var headerHtml = '';
  if (title || subtitle) {
    var titleTag = title ? '<div style="font-size:1.1rem;font-weight:800;color:#f1f5f9;margin-bottom:2px;">' + _esc(title) + '</div>' : '';
    var subTag = subtitle ? '<div style="font-size:0.75rem;color:rgba(255,255,255,0.62);font-family:monospace;">' + _esc(subtitle) + '</div>' : '';
    headerHtml = '<div style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:flex-end;">'
      + '<div>' + titleTag + subTag + '</div>'
      + '<div style="display:flex;gap:12px;font-size:0.75rem;color:rgba(255,255,255,0.62);font-family:monospace;align-items:center;">'
      + '<span>Less</span>'
      + '<span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:' + color + ';opacity:0.3;"></span>'
      + '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + color + ';opacity:0.6;"></span>'
      + '<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:' + color + ';opacity:1.0;"></span>'
      + '<span>More</span>'
      + '</div></div>';
  }

  var ariaLbl = title || _firstText(b.label, 'Chart');
  var svgHtml = '<svg role="img" aria-label="' + _esc(ariaLbl) + '" viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style="overflow:visible;">'
    + '<defs>'
    + '<filter id="' + uid + '_glow" x="-30%" y="-30%" width="160%" height="140%">'
    + '<feGaussianBlur stdDeviation="2" result="blur" />'
    + '<feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>'
    + '</filter>'
    + '</defs>'
    + yLabels
    + xLabels
    + bubblesHtml
    + '</svg>';

  return '<div class="a2ui-punch-card" style="margin:1.5rem 0;padding:24px;background:rgb(15,23,42);border:1px solid rgba(255,255,255,0.06);border-radius:12px;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);">'
    + headerHtml
    + '<div style="width:100%;overflow-x:auto;">'
    + '<div style="min-width:' + w + 'px;max-width:100%;height:' + h + 'px;margin:0 auto;">'
    + svgHtml
    + '</div></div></div>';
};

// ── sankey_flow ────────────────────────────────────────────────────────────────────────────────────────────────
// Layout is a hand port of d3-sankey 0.12.3 (BSD-3-Clause, Copyright 2015 Mike Bostock; see THIRD-PARTY-NOTICES.md): node value = max(in, out),
// the 6 relaxation passes with alpha/beta, ascendingTargetBreadth / ascendingSourceBreadth link ordering, sankeyLinkHorizontal link paths.
// Python twin: _sk_* in renderers/web_article.py (same names, snake_case). Output is server-side SVG; no script is shipped.
var _SK_W = 640, _SK_H = 340, _SK_COL_W = 220, _SK_NODE_W = 16, _SK_PAD = 16, _SK_ITER = 6, _SK_MAXCOL = 15;
var _SK_PAL = ['#38bdf8', '#10b981', '#a78bfa', '#f59e0b', '#f472b6'];
var _SK_SR = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;';

// d3 sums `value`; a flow value is a finite number, a numeric string, or (when absent) 1. Anything else is 0 and the flow is not drawn.
function _skVal(v) {
  if (v === undefined || v === null) return 1;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  if (typeof v === 'string') {
    var t = v.replace(/^\s+|\s+$/g, '');
    if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) { var n = Number(t); return isFinite(n) ? n : 0; }
  }
  return 0;
}
function _skStr(v) {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' && isFinite(v)) return String(v);
  return '';
}
// A number rounded half-up to 2 decimals, built from integers so Python and JavaScript print the same text.
function _skR(x) {
  if (typeof x !== 'number' || !isFinite(x)) return 0;
  return Math.max(-9e15, Math.min(9e15, Math.floor(x * 100 + 0.5)));
}
function _skN(x) {
  var r = _skR(x), a = Math.abs(r), w = Math.floor(a / 100), f = a % 100, s = String(w);
  if (f) { s += '.' + (f < 10 ? '0' + f : String(f)); if (f % 10 === 0) s = s.slice(0, -1); }
  return (r < 0 ? '-' : '') + s;
}
function _skFmt(x) {
  var r = _skR(x), a = Math.abs(r), w = Math.floor(a / 100), f = a % 100, s = String(w).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (f) { s += '.' + (f < 10 ? '0' + f : String(f)); if (f % 10 === 0) s = s.slice(0, -1); }
  return (r < 0 ? '-' : '') + s;
}
function _skHash(s) {
  var h = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
}

// d3-sankey 0.12.3 layout. nodes: [{layer}]; links: [{source: node, target: node, value}]. Sets node.x0/x1/y0/y1/value and link.width/y0/y1.
function _skLayout(nodes, links, x0, y0, x1, y1, dx, dy, iterations) {
  var py;
  nodes.forEach(function(n, i) { n.index = i; n.sourceLinks = []; n.targetLinks = []; });
  links.forEach(function(l, i) { l.index = i; l.source.sourceLinks.push(l); l.target.targetLinks.push(l); });
  function sum(a, f) { var s = 0; a.forEach(function(d) { var v = f(d); if (v === v) s += v; }); return s; }
  function value(d) { return d.value; }
  function ascBreadth(a, b) { return a.y0 - b.y0; }
  function ascSource(a, b) { return ascBreadth(a.source, b.source) || a.index - b.index; }
  function ascTarget(a, b) { return ascBreadth(a.target, b.target) || a.index - b.index; }
  nodes.forEach(function(n) { n.value = Math.max(sum(n.sourceLinks, value), sum(n.targetLinks, value)); });
  var nl = 1;
  nodes.forEach(function(n) { if (n.layer + 1 > nl) nl = n.layer + 1; });
  var kx = nl > 1 ? (x1 - x0 - dx) / (nl - 1) : 0;
  var byLayer = [];
  nodes.forEach(function(n) {
    (byLayer[n.layer] = byLayer[n.layer] || []).push(n);
    n.x0 = x0 + n.layer * kx; n.x1 = n.x0 + dx;
  });
  var columns = byLayer.filter(function(c) { return c && c.length; });
  var maxLen = 0;
  columns.forEach(function(c) { if (c.length > maxLen) maxLen = c.length; });
  py = Math.min(dy, maxLen > 1 ? (y1 - y0) / (maxLen - 1) : Infinity);

  function reorderLinks(ns) { ns.forEach(function(n) { n.sourceLinks.sort(ascTarget); n.targetLinks.sort(ascSource); }); }
  function reorderNodeLinks(n) {
    n.targetLinks.forEach(function(l) { l.source.sourceLinks.sort(ascTarget); });
    n.sourceLinks.forEach(function(l) { l.target.targetLinks.sort(ascSource); });
  }
  var ky = Infinity;
  columns.forEach(function(c) { var k = (y1 - y0 - (c.length - 1) * py) / sum(c, value); if (k < ky) ky = k; });
  columns.forEach(function(ns) {
    var y = y0;
    ns.forEach(function(n) {
      n.y0 = y; n.y1 = y + n.value * ky; y = n.y1 + py;
      n.sourceLinks.forEach(function(l) { l.width = l.value * ky; });
    });
    y = (y1 - y + py) / (ns.length + 1);
    ns.forEach(function(n, i) { n.y0 += y * (i + 1); n.y1 += y * (i + 1); });
    reorderLinks(ns);
  });
  function targetTop(source, target) {
    var y = source.y0 - (source.sourceLinks.length - 1) * py / 2, i, l;
    for (i = 0; i < source.sourceLinks.length; i++) { l = source.sourceLinks[i]; if (l.target === target) break; y += l.width + py; }
    for (i = 0; i < target.targetLinks.length; i++) { l = target.targetLinks[i]; if (l.source === source) break; y -= l.width; }
    return y;
  }
  function sourceTop(source, target) {
    var y = target.y0 - (target.targetLinks.length - 1) * py / 2, i, l;
    for (i = 0; i < target.targetLinks.length; i++) { l = target.targetLinks[i]; if (l.source === source) break; y += l.width + py; }
    for (i = 0; i < source.sourceLinks.length; i++) { l = source.sourceLinks[i]; if (l.target === target) break; y -= l.width; }
    return y;
  }
  function collideDown(ns, y, i, alpha) {
    for (; i < ns.length; ++i) { var n = ns[i], d = (y - n.y0) * alpha; if (d > 1e-6) { n.y0 += d; n.y1 += d; } y = n.y1 + py; }
  }
  function collideUp(ns, y, i, alpha) {
    for (; i >= 0; --i) { var n = ns[i], d = (n.y1 - y) * alpha; if (d > 1e-6) { n.y0 -= d; n.y1 -= d; } y = n.y0 - py; }
  }
  function resolveCollisions(ns, alpha) {
    var i = ns.length >> 1, subject = ns[i];
    collideUp(ns, subject.y0 - py, i - 1, alpha);
    collideDown(ns, subject.y1 + py, i + 1, alpha);
    collideUp(ns, y1, ns.length - 1, alpha);
    collideDown(ns, y0, 0, alpha);
  }
  function leftToRight(alpha, beta) {
    for (var i = 1; i < columns.length; ++i) {
      var column = columns[i];
      column.forEach(function(target) {
        var y = 0, w = 0;
        target.targetLinks.forEach(function(l) { var v = l.value * (target.layer - l.source.layer); y += targetTop(l.source, target) * v; w += v; });
        if (!(w > 0)) return;
        var d = (y / w - target.y0) * alpha;
        target.y0 += d; target.y1 += d;
        reorderNodeLinks(target);
      });
      column.sort(ascBreadth);
      resolveCollisions(column, beta);
    }
  }
  function rightToLeft(alpha, beta) {
    for (var i = columns.length - 2; i >= 0; --i) {
      var column = columns[i];
      column.forEach(function(source) {
        var y = 0, w = 0;
        source.sourceLinks.forEach(function(l) { var v = l.value * (l.target.layer - source.layer); y += sourceTop(source, l.target) * v; w += v; });
        if (!(w > 0)) return;
        var d = (y / w - source.y0) * alpha;
        source.y0 += d; source.y1 += d;
        reorderNodeLinks(source);
      });
      column.sort(ascBreadth);
      resolveCollisions(column, beta);
    }
  }
  // d3 uses Math.pow(0.99, i); the running product agrees to the last bit or two and cannot differ between Python and JavaScript.
  var alpha = 1;
  for (var it = 0; it < iterations; ++it) {
    var beta = Math.max(1 - alpha, (it + 1) / iterations);
    rightToLeft(alpha, beta);
    leftToRight(alpha, beta);
    alpha *= 0.99;
  }
  nodes.forEach(function(n) {
    var a = n.y0, b = a;
    n.sourceLinks.forEach(function(l) { l.y0 = a + l.width / 2; a += l.width; });
    n.targetLinks.forEach(function(l) { l.y1 = b + l.width / 2; b += l.width; });
  });
}

// Reads the payload into nodes + drawable flows. Flows that cannot be drawn are listed in `dropped`: a flow on a cycle (every flow whose two ends
// can reach each other, so A->B and B->A are both listed), and a flow that would not run left to right once `column` hints and graph depth have
// placed its ends. Flows with no usable end or a value that is not positive are ignored, as are nodes left with no flow.
function _skModel(b) {
  b = b || {};
  var rawN = Array.isArray(b.nodes) ? b.nodes : [], rawL = Array.isArray(b.links) ? b.links : [];
  var ids = [], at = {}, decl = {};
  function nodeAt(id) { return at['$' + id]; }
  rawN.forEach(function(n) {
    if (!n || typeof n !== 'object') return;
    var id = _skStr(n.id); if (id === '') return;
    if (nodeAt(id) === undefined) { at['$' + id] = ids.length; ids.push(id); }
    decl['$' + id] = n;
  });
  var flows = [];
  rawL.forEach(function(l) {
    if (!l || typeof l !== 'object') return;
    var s = _skStr(l.source), t = _skStr(l.target), v = _skVal(l.value);
    if (s === '' || t === '' || !(v > 0)) return;
    [s, t].forEach(function(id) { if (nodeAt(id) === undefined) { at['$' + id] = ids.length; ids.push(id); } });
    flows.push({ s: nodeAt(s), t: nodeAt(t), value: v, color: typeof l.color === 'string' && l.color ? l.color : '' });
  });
  var N = ids.length;
  function labelOf(i) {
    var d = decl['$' + ids[i]];
    if (d) { var lb = _skStr(d.label); return lb !== '' ? lb : ids[i]; }
    return ids[i].charAt(0).toUpperCase() + ids[i].slice(1).toLowerCase();
  }
  var dropped = [], gone = [];
  // cycles: a flow is on one when its target can reach its source
  var adj = [], i;
  for (i = 0; i < N; i++) adj.push([]);
  flows.forEach(function(f) { adj[f.s].push(f.t); });
  flows.forEach(function(f, k) {
    var seen = {}, stack = [f.t], hit = false;
    while (stack.length && !hit) {
      var u = stack.pop();
      if (u === f.s) { hit = true; break; }
      if (seen[u]) continue;
      seen[u] = true;
      adj[u].forEach(function(w) { if (!seen[w]) stack.push(w); });
    }
    if (hit) gone[k] = true;
  });
  var hint = [];
  for (i = 0; i < N; i++) {
    var dn = decl['$' + ids[i]], c = dn ? dn.column : undefined;
    hint.push(typeof c === 'number' && isFinite(c) ? Math.min(_SK_MAXCOL, Math.max(0, Math.floor(c))) : -1);
  }
  var layer = [], used = [], ncols = 2;
  for (;;) {
    var live = flows.filter(function(f, k) { return !gone[k]; });
    used = []; for (i = 0; i < N; i++) used.push(false);
    live.forEach(function(f) { used[f.s] = true; used[f.t] = true; });
    // depth as d3-sankey computes it: longest path from a node with no incoming flow
    var depth = [], cur = [], nxt, x = 0, nOut = [];
    for (i = 0; i < N; i++) { depth.push(0); nOut.push(0); if (used[i]) cur.push(i); }
    live.forEach(function(f) { nOut[f.s]++; });
    while (cur.length) {
      nxt = []; var inN = {};
      cur.forEach(function(u) { depth[u] = x; live.forEach(function(f) { if (f.s === u && !inN[f.t]) { inN[f.t] = true; nxt.push(f.t); } }); });
      x++; cur = nxt;
    }
    var md = 0, mh = 0;
    for (i = 0; i < N; i++) if (used[i]) { if (depth[i] > md) md = depth[i]; if (hint[i] > mh) mh = hint[i]; }
    ncols = Math.max(md + 1, mh + 1, 2);
    layer = [];
    for (i = 0; i < N; i++) layer.push(!used[i] ? -1 : hint[i] >= 0 ? Math.min(hint[i], ncols - 1) : (nOut[i] ? depth[i] : ncols - 1));
    var bad = false;
    flows.forEach(function(f, k) { if (!gone[k] && layer[f.t] <= layer[f.s]) { gone[k] = true; bad = true; } });
    if (!bad) break;
  }
  var top = 0;
  for (i = 0; i < N; i++) if (layer[i] > top) top = layer[i];
  ncols = Math.max(2, top + 1);
  flows.forEach(function(f, k) {
    if (gone[k]) dropped.push({ source: labelOf(f.s), target: labelOf(f.t), value: f.value });
  });
  var nodes = [], map = {};
  for (i = 0; i < N; i++) if (used[i]) {
    var d2 = decl['$' + ids[i]];
    map[i] = nodes.length;
    nodes.push({ id: ids[i], label: labelOf(i), layer: layer[i], color: d2 && typeof d2.color === 'string' && d2.color ? d2.color : '' });
  }
  var links = [];
  flows.forEach(function(f, k) { if (!gone[k]) links.push({ source: nodes[map[f.s]], target: nodes[map[f.t]], value: f.value, color: f.color }); });
  var W = _SK_W + _SK_COL_W * (ncols - 2), H = _SK_H;
  // label room: layer 0 labels sit left of their node and the last layer's right of theirs; 60px unless a longer label needs more
  function room(l) { var m = 0; nodes.forEach(function(n) { if (n.layer === l) { var c = Math.min(_skShort(n.label).length, 22); if (c > m) m = c; } }); return Math.min(190, Math.max(60, Math.ceil(m * 6.7) + 16)); }
  var padL = room(0), padR = room(ncols - 1);
  if (links.length) _skLayout(nodes, links, padL, 50, W - padR, 300, _SK_NODE_W, _SK_PAD, _SK_ITER);
  return { nodes: nodes, links: links, dropped: dropped, ncols: ncols, w: W, h: H, padL: padL, padR: padR };
}
function _skShort(s) { return s.length > 22 ? s.slice(0, 21) + '…' : s; }

function _skSvg(m, title, sid, keyed) {
  var g = [], lk = [], nd = [], tx = [], seen = {};
  m.links.forEach(function(l, i) {
    var s = l.source, t = l.target, a = s.x1, c = t.x0, mx = (a + c) / 2, col = l.color;
    var d = 'M' + _skN(a) + ',' + _skN(l.y0) + 'C' + _skN(mx) + ',' + _skN(l.y0) + ',' + _skN(mx) + ',' + _skN(l.y1) + ',' + _skN(c) + ',' + _skN(l.y1);
    var stroke;
    if (col) stroke = _esc(col);
    else {
      stroke = 'url(#' + sid + 'g' + i + ')';
      g.push('<linearGradient id="' + sid + 'g' + i + '" gradientUnits="userSpaceOnUse" x1="' + _skN(a) + '" y1="0" x2="' + _skN(c) + '" y2="0"><stop offset="0%" stop-color="' + _esc(_skColor(s)) + '"/><stop offset="100%" stop-color="' + _esc(_skColor(t)) + '"/></linearGradient>');
    }
    var ck = '';
    if (keyed) { var k0 = s.id + '>' + t.id; seen[k0] = (seen[k0] || 0) + 1; ck = ' data-cb="link" data-key="' + _esc(seen[k0] === 1 ? k0 : k0 + '#' + seen[k0]) + '"'; }
    lk.push('<path class="sk-l"' + ck + ' d="' + d + '" stroke="' + stroke + '" stroke-width="' + _skN(Math.max(1, l.width)) + '"><title>' + _esc(s.label) + ' → ' + _esc(t.label) + ': ' + _skFmt(l.value) + '</title></path>');
  });
  m.nodes.forEach(function(n, i) {
    var c = _skColor(n), h = n.y1 - n.y0, mid = n.y0 + h / 2, last = n.layer === m.ncols - 1, first = n.layer === 0;
    g.push('<linearGradient id="' + sid + 'n' + i + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="' + _esc(c) + '"/><stop offset="100%" stop-color="' + _esc(c) + '" stop-opacity="0.6"/></linearGradient>');
    nd.push('<rect' + (keyed ? ' data-cb="node" data-key="' + _esc(n.id) + '"' : '') + ' x="' + _skN(n.x0) + '" y="' + _skN(n.y0) + '" width="' + _skN(n.x1 - n.x0) + '" height="' + _skN(Math.max(h, 1)) + '" rx="3" ry="3" fill="url(#' + sid + 'n' + i + ')"><title>' + _esc(n.label) + ': ' + _skFmt(n.value) + '</title></rect>');
    var left = first && !last ? true : false, ax = left ? _skN(n.x0 - 8) : _skN(n.x1 + 8), anc = left ? 'end' : 'start';
    var halo = (!first && !last) ? ' stroke="rgb(15,23,42)" stroke-width="3" stroke-linejoin="round" paint-order="stroke"' : '';
    tx.push('<text' + (keyed ? ' data-cb="label" data-key="' + _esc(n.id) + '"' : '') + ' x="' + ax + '" y="' + _skN(mid + 4) + '" fill="#f1f5f9" font-size="11" font-weight="700" font-family="monospace" text-anchor="' + anc + '"' + halo + '>' + _esc(_skShort(n.label)) + '</text>'
      + '<text x="' + ax + '" y="' + _skN(mid + 15) + '" fill="rgba(255,255,255,0.65)" font-size="9" font-family="monospace" text-anchor="' + anc + '"' + halo + '>' + _skFmt(n.value) + '</text>');
  });
  var minw = Math.round(m.w * 0.8);
  return '<svg role="img" aria-label="' + _esc(title || 'Sankey flow chart') + '" viewBox="0 0 ' + m.w + ' ' + m.h + '" width="100%" xmlns="http://www.w3.org/2000/svg" style="display:block;width:100%;height:auto;min-width:' + minw + 'px;overflow:visible;">'
    + '<style>#' + sid + ' .sk-l{fill:none;stroke-opacity:0.35;transition:stroke-opacity 0.2s}#' + sid + ' .sk-l:hover{stroke-opacity:0.65}</style>'
    + '<defs>' + g.join('') + '</defs><g id="' + sid + '">' + lk.join('') + '</g>' + nd.join('') + tx.join('') + '</svg>';
}
function _skColor(n) { return n.color || _SK_PAL[n.layer % _SK_PAL.length]; }

_RENDERERS['sankey_flow'] = function(b) {
  var m = _skModel(b), title = _skStr((b || {}).title);
  if (!m.links.length && !m.dropped.length) return '';
  var head = title ? '<div style="margin-bottom:16px;"><div style="font-size:1.1rem;font-weight:800;color:#f1f5f9;letter-spacing:-0.2px;">' + _esc(title) + '</div></div>' : '';
  var body = '';
  if (m.links.length) {
    var key = m.nodes.map(function(n) { return n.id; }).join('\u0001') + '\u0002' + m.links.map(function(l) { return l.source.id + '\u0003' + l.target.id + '\u0003' + _skFmt(l.value); }).join('\u0001');
    var sid = 'sk' + _skHash(key);
    body = '<div style="width:100%;max-width:100%;overflow-x:auto;">' + _skSvg(m, title, sid, (b || {}).keyed === true) + '</div>'
      + '<table style="' + _SK_SR + '"><thead><tr><th scope="col">Source</th><th scope="col">Target</th><th scope="col">Value</th></tr></thead><tbody>'
      + m.links.map(function(l) { return '<tr><th scope="row">' + _esc(l.source.label) + '</th><td>' + _esc(l.target.label) + '</td><td>' + _skFmt(l.value) + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  var note = '';
  if (m.dropped.length) {
    var c = m.dropped.length;
    note = '<div role="note" style="margin-top:14px;padding:10px 14px;border:1px solid rgba(248,113,113,0.45);border-radius:8px;background:rgba(248,113,113,0.1);color:#fecaca;font-size:0.82rem;line-height:1.5;">'
      + '<strong>' + c + ' flow' + (c !== 1 ? 's' : '') + ' not shown.</strong> This chart draws flows from left to right; a flow that closes a cycle (A → B → A) or that would run backwards or sideways between the columns set by `column` can\'t be drawn, so it is listed here:'
      + '<ul style="margin:6px 0 0;padding-left:18px;">' + m.dropped.map(function(d) { return '<li>' + _esc(d.source) + ' → ' + _esc(d.target) + ': ' + _skFmt(d.value) + '</li>'; }).join('') + '</ul></div>';
  }
  return '<div style="margin:1.5rem 0;padding:24px;background:rgb(15,23,42);border:1px solid rgba(255,255,255,0.06);border-radius:12px;border-radius:var(--a2ui-radius,12px);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);position:relative;max-width:100%;min-width:0;box-sizing:border-box;">'
    + head + body + note + '</div>';
};

// ─────────────────────────────────────────────────────────
// 15. cohort_retention — retention grid
// ─────────────────────────────────────────────────────────
_RENDERERS['cohort_retention'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var cohorts = Array.isArray(b.cohorts) ? b.cohorts : [];
  var periods = Array.isArray(b.periods) ? b.periods : [];
  var title = _firstText(b.title, '');

  if (!cohorts.length) return '<div class="a2ui-chart-empty">No cohort data</div>';

  var colNames = [];
  if (periods.length) {
    for (var p = 0; p < Math.min(periods.length, 200); p++) {
      colNames.push(_textLoose(periods[p]));
    }
  } else {
    var maxLen = 0;
    for (var i = 0; i < Math.min(cohorts.length, 200); i++) {
      var c = cohorts[i];
      if (c && typeof c === 'object' && !Array.isArray(c)) {
        var r = Array.isArray(c.retention_rates) ? c.retention_rates : c.data;
        if (Array.isArray(r) && r.length > maxLen) {
          maxLen = r.length;
        }
      }
    }
    maxLen = Math.min(maxLen, 200);
    for (var w = 0; w < maxLen; w++) {
      colNames.push('Week ' + w);
    }
  }

  var numCols = colNames.length;
  var scale = [];
  var scRaw = Array.isArray(b.color_scale) ? b.color_scale.slice(0, 8) : [];
  for (var si = 0; si < scRaw.length; si++) {
    if (typeof scRaw[si] === 'string' && /^#[0-9a-fA-F]{6}$/.test(scRaw[si])) {
      scale.push([parseInt(scRaw[si].slice(1, 3), 16), parseInt(scRaw[si].slice(3, 5), 16), parseInt(scRaw[si].slice(5, 7), 16)]);
    }
  }
  if (scale.length < 2) scale = [[237, 233, 254], [99, 102, 241]];
  var hasSize = false;
  for (var hs = 0; hs < Math.min(cohorts.length, 200); hs++) {
    if (cohorts[hs] && typeof cohorts[hs] === 'object' && !Array.isArray(cohorts[hs]) && _textLoose(cohorts[hs].original_size)) hasSize = true;
  }
  var thHtml = '<th class="a2ui-cohort-th" style="padding:10px 12px;text-align:left;font-weight:700;color:#64748b;border-bottom:1px solid #e2e8f0;font-size:0.75rem;text-transform:uppercase;letter-spacing:0.05em;">Cohort</th>';
  if (hasSize) {
    thHtml += '<th class="a2ui-cohort-th" style="padding:10px 12px;text-align:right;font-weight:700;color:#64748b;border-bottom:1px solid #e2e8f0;font-size:0.75rem;text-transform:uppercase;letter-spacing:0.05em;">Size</th>';
  }
  for (var j = 0; j < numCols; j++) {
    thHtml += '<th class="a2ui-cohort-th" style="padding:10px 12px;text-align:center;font-weight:700;color:#64748b;border-bottom:1px solid #e2e8f0;font-size:0.75rem;text-transform:uppercase;letter-spacing:0.05em;">' + _esc(colNames[j]) + '</th>';
  }

  var rowsHtml = '';
  for (var rowIdx = 0; rowIdx < Math.min(cohorts.length, 200); rowIdx++) {
    var item = cohorts[rowIdx];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    var cName = _firstText(item.cohort_name, item.label, '');
    var ratesArr = Array.isArray(item.retention_rates) ? item.retention_rates : item.data;
    var rates = Array.isArray(ratesArr) ? ratesArr : [];

    var cells = '<td class="a2ui-cohort-label" style="padding:10px 12px;font-weight:600;color:#1e293b;border-bottom:1px solid #f1f5f9;white-space:nowrap;">' + _esc(cName) + '</td>';
    if (hasSize) {
      var szN = _numLoose(item.original_size);
      var szTxt = szN !== null ? (szN < 1e15 ? Math.floor(Math.max(szN, 0) + 0.5).toLocaleString('en-US') : '') : _textLoose(item.original_size);
      cells += '<td class="a2ui-cohort-size" style="padding:10px 12px;text-align:right;font-family:monospace;color:#64748b;border-bottom:1px solid #f1f5f9;">' + _esc(szTxt) + '</td>';
    }
    for (var cIdx = 0; cIdx < numCols; cIdx++) {
      var valNum = null;
      if (cIdx < rates.length) {
        valNum = _numLoose(rates[cIdx]);
      }
      if (valNum === null) {
        cells += '<td class="a2ui-cohort-cell" style="padding:8px;background:#f8fafc;border-bottom:1px solid #f1f5f9;"></td>';
      } else {
        var pct = Math.max(0, Math.min(100, valNum));
        var alpha = pct / 100;
        var pos = alpha * (scale.length - 1);
        var lo = Math.min(Math.floor(pos), scale.length - 2);
        var fr = pos - lo;
        var r = Math.floor(scale[lo][0] + (scale[lo + 1][0] - scale[lo][0]) * fr + 0.5);
        var g = Math.floor(scale[lo][1] + (scale[lo + 1][1] - scale[lo][1]) * fr + 0.5);
        var bv = Math.floor(scale[lo][2] + (scale[lo + 1][2] - scale[lo][2]) * fr + 0.5);
        var bg = 'rgb(' + r + ',' + g + ',' + bv + ')';
        var fg = (0.299 * r + 0.587 * g + 0.114 * bv) / 255 < 0.64 ? '#ffffff' : '#2e3b4d';
        var pctStr = _fixedStr(pct, 1);
        cells += '<td class="a2ui-cohort-cell" style="padding:8px;text-align:center;font-family:monospace;font-weight:700;font-size:0.8rem;background:' + bg + ';color:' + fg + ';border-bottom:1px solid #f1f5f9;">' + pctStr + '%</td>';
      }
    }
    rowsHtml += '<tr>' + cells + '</tr>';
  }

  var titleHtml = title ? '<div class="a2ui-cohort-title" style="font-size:1rem;font-weight:700;color:#0f172a;margin-bottom:12px;">' + _esc(title) + '</div>' : '';

  return '<div class="a2ui-cohort-retention" style="margin:1.5rem 0;padding:16px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;">' +
    titleHtml +
    '<div style="overflow-x:auto;">' +
    '<table class="a2ui-cohort-table" style="border-collapse:collapse;font-size:12px;width:100%;min-width:320px;">' +
    '<thead><tr>' + thHtml + '</tr></thead>' +
    '<tbody>' + rowsHtml + '</tbody>' +
    '</table></div></div>';
};

// ─────────────────────────────────────────────────────────
// 16. heatmap — generic 2D heatmap
// ─────────────────────────────────────────────────────────
_RENDERERS['heatmap'] = function(b) {
  var rowLabels   = b.rows  || [];
  var colLabels   = b.cols  || [];
  var data        = b.data  || [];
  var title       = b.title || '';
  var colorScheme = b.color_scheme || 'purple';

  if (!rowLabels.length || !colLabels.length) return '<div class="a2ui-chart-empty">No heatmap data</div>';

  // Color schemes: [lightR,lightG,lightB, darkR,darkG,darkB]
  var schemes = {
    purple: [237,233,254, 88,28,135],
    blue:   [219,234,254, 30,58,138],
    green:  [220,252,231, 22,101,52],
    red:    [254,226,226, 127,29,29]
  };
  var cs = schemes[colorScheme] || schemes.purple;

  // Flatten to find min/max
  var allVals = [];
  data.forEach(function(row){ row.forEach(function(v){ allVals.push(parseFloat(v)||0); }); });
  var minV = Math.min.apply(null, allVals);
  var maxV = Math.max.apply(null, allVals);
  if (maxV === minV) maxV += 1;

  var padL = 80, padT = 30, cellW = Math.min(60, Math.max(28, Math.floor(480/colLabels.length))), cellH = 28;
  var svgW = padL + colLabels.length * cellW + 10;
  var svgH = padT + rowLabels.length * cellH + 16;

  var svg = '<svg viewBox="0 0 ' + svgW + ' ' + svgH + '" width="100%" preserveAspectRatio="xMidYMid meet">';
  if (title) svg += '<text x="' + (svgW/2) + '" y="16" text-anchor="middle" font-size="12" font-weight="bold" fill="#1e293b">' + _esc(title) + '</text>';

  // Column labels
  colLabels.forEach(function(cl, ci) {
    svg += '<text x="' + (padL + ci*cellW + cellW/2) + '" y="' + (padT - 4) + '" text-anchor="middle" font-size="9" fill="#64748b">' + _esc(String(cl).substr(0,8)) + '</text>';
  });

  // Rows
  rowLabels.forEach(function(rl, ri) {
    svg += '<text x="' + (padL - 4) + '" y="' + (padT + ri*cellH + cellH/2 + 4) + '" text-anchor="end" font-size="9" fill="#64748b">' + _esc(String(rl).substr(0,12)) + '</text>';
    var rowData = data[ri] || [];
    colLabels.forEach(function(cl, ci) {
      var val   = parseFloat(rowData[ci]) || 0;
      var alpha = (val - minV) / (maxV - minV);
      var r = Math.round(cs[0] + alpha * (cs[3] - cs[0]));
      var g = Math.round(cs[1] + alpha * (cs[4] - cs[1]));
      var bv= Math.round(cs[2] + alpha * (cs[5] - cs[2]));
      var bg = 'rgb(' + r + ',' + g + ',' + bv + ')';
      var fg = alpha > 0.55 ? '#fff' : '#334155';
      var cx = padL + ci * cellW;
      var cy = padT + ri * cellH;
      svg += '<rect x="' + cx + '" y="' + cy + '" width="' + (cellW-1) + '" height="' + (cellH-1) + '" fill="' + bg + '"><title>' + _esc(String(rl)) + ' / ' + _esc(String(cl)) + ': ' + val + '</title></rect>';
      if (cellW > 30) {
        svg += '<text x="' + (cx+cellW/2) + '" y="' + (cy+cellH/2+4) + '" text-anchor="middle" font-size="9" fill="' + fg + '">' + val + '</text>';
      }
    });
  });

  svg += '</svg>';
  return '<div class="a2ui-heatmap">' + svg + '</div>';
};

// ─────────────────────────────────────────────────────────
// 17. github_activity_grid — contribution graph
// ─────────────────────────────────────────────────────────
_RENDERERS['github_activity_grid'] = function(b) {
  var weeks = b.weeks || [];
  var title = b.title || '';
  var year  = b.year  || '';

  var cellS = 11, cellG = 2;
  var padL  = 24, padT = 24, padR = 6, padB = 6;
  var colors = ['#161b22','#0e4429','#006d32','#26a641','#39d353'];
  // 0 commits = light grey in our light-mode rendering
  var emptyColor = '#ebedf0';

  var dayLabels = {1:'Mon', 3:'Wed', 5:'Fri'};
  var svgW = padL + (weeks.length || 53) * (cellS + cellG) + padR;
  var svgH = padT + 7 * (cellS + cellG) + padB;

  var svg = '<svg viewBox="0 0 ' + svgW + ' ' + svgH + '" width="100%" preserveAspectRatio="xMidYMid meet" style="background:#fff;">';
  if (title || year) svg += '<text x="' + padL + '" y="14" font-size="11" font-weight="600" fill="#24292e">' + _esc(title + (year ? ' '+year : '')) + '</text>';

  // Day labels (left)
  [1,3,5].forEach(function(d) {
    svg += '<text x="' + (padL-2) + '" y="' + (padT + d*(cellS+cellG) + cellS/2 + 3) + '" text-anchor="end" font-size="8" fill="#57606a">' + dayLabels[d] + '</text>';
  });

  // Month labels (top) — detect first day of each month from data
  var lastMonth = '';
  weeks.forEach(function(week, wi) {
    if (week && week[0] && week[0].date) {
      var mo = week[0].date.substr(0,7); // YYYY-MM
      if (mo !== lastMonth) {
        var monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        var mIdx = parseInt(mo.substr(5,2)) - 1;
        svg += '<text x="' + (padL + wi*(cellS+cellG)) + '" y="' + (padT-4) + '" font-size="8" fill="#57606a">' + (monthNames[mIdx]||'') + '</text>';
        lastMonth = mo;
      }
    }
  });

  // All data — find max count for quartile
  var allCounts = [];
  weeks.forEach(function(week){ (week||[]).forEach(function(d){ if(d) allCounts.push(d.count||0); }); });
  allCounts.sort(function(a,b){return a-b;});
  var q = allCounts.length;
  function getLevel(count) {
    if (!count) return 0;
    var rank = allCounts.indexOf(count);
    if (rank < 0) rank = allCounts.filter(function(c){return c<=count;}).length - 1;
    var pct = rank / (q-1||1);
    return pct < 0.25 ? 1 : pct < 0.5 ? 2 : pct < 0.75 ? 3 : 4;
  }

  weeks.forEach(function(week, wi) {
    (week||[]).forEach(function(day, di) {
      if (!day) return;
      var cnt   = day.count || 0;
      var lvl   = getLevel(cnt);
      var color = cnt === 0 ? emptyColor : colors[lvl];
      var cx    = padL + wi*(cellS+cellG);
      var cy    = padT + di*(cellS+cellG);
      var ttl   = (day.date || ('Week '+(wi+1)+' Day '+(di+1))) + ': ' + cnt + ' contribution' + (cnt!==1?'s':'');
      svg += '<rect x="' + cx + '" y="' + cy + '" width="' + cellS + '" height="' + cellS + '" rx="2" fill="' + color + '"><title>' + _esc(ttl) + '</title></rect>';
    });
  });

  svg += '</svg>';
  return '<div class="a2ui-github-grid">' + svg + '</div>';
};

// ─────────────────────────────────────────────────────────
// 18. entity_list — structured entity/person list
// ─────────────────────────────────────────────────────────
_RENDERERS['entity_list'] = function(b) {
  if (!b || typeof b !== 'object') return '';

  var itemsRaw = Array.isArray(b.items) ? b.items : (Array.isArray(b.entities) ? b.entities : []);
  var entities = itemsRaw.slice(0, 200);
  var title = _firstText(b.title, '');

  var typeColors = {
    person: '#4f46e5',
    organization: '#22d3ee',
    location: '#34d399',
    product: '#fb923c',
    event: '#f472b6'
  };
  var statusColors = {
    active: ['#d1fae5', '#059669'],
    inactive: ['#f3f4f6', '#6b7280'],
    error: ['#fee2e2', '#dc2626'],
    pending: ['#fef9c3', '#ca8a04'],
    'in-progress': ['#dbeafe', '#2563eb']
  };

  var cards = '';
  for (var i = 0; i < entities.length; i++) {
    var entity = (entities[i] && typeof entities[i] === 'object') ? entities[i] : {};
    var name = _firstText(entity.name, _firstText(entity.label, ''));
    var rawK = _firstText(entity.id, name);
    var k = _esc(rawK);

    var itemType = _firstText(entity.type, '').toLowerCase();
    var typeColor = typeColors.hasOwnProperty(itemType) ? typeColors[itemType] : '#94a3b8';

    var desc = _firstText(entity.description, _firstText(entity.subtitle, ''));
    var icon = _firstText(entity.icon, '');
    var avatarUrl = _safe_href(entity.avatar_url, ['http', 'https']);
    var link = _safe_href(entity.link, ['http', 'https']);
    var status = _firstText(entity.status, '');
    var meta = _firstText(entity.meta, '');

    var initial = name ? Array.from(name)[0].toUpperCase() : '?';

    var avatarInner = '';
    if (icon) {
      avatarInner = '<div class="a2ui-entity-initials" style="background:' + typeColor + ';">' + _esc(icon) + '</div>';
    } else if (avatarUrl) {
      avatarInner = '<img src="' + _esc(avatarUrl) + '" width="40" height="40" style="border-radius:50%;object-fit:cover;" onerror="this.style.display=\'none\';this.nextSibling.style.display=\'flex\'"/>'
        + '<div class="a2ui-entity-initials" style="display:none;background:' + typeColor + ';">' + _esc(initial) + '</div>';
    } else {
      avatarInner = '<div class="a2ui-entity-initials" style="background:' + typeColor + ';">' + _esc(initial) + '</div>';
    }
    var avatarHtml = '<div class="a2ui-entity-avatar">' + avatarInner + '</div>';

    var typeBadge = itemType ? ('<span class="a2ui-entity-type" style="background:' + typeColor + '20;color:' + typeColor + ';border:1px solid ' + typeColor + '40;">' + _esc(itemType) + '</span>') : '';

    var statusBadge = '';
    if (status) {
      var stLower = status.toLowerCase();
      var sc = statusColors.hasOwnProperty(stLower) ? statusColors[stLower] : ['#f3f4f6', '#6b7280'];
      statusBadge = '<span class="a2ui-entity-status" style="display:inline-block;font-size:0.72rem;font-weight:600;padding:2px 8px;border-radius:100px;background:' + sc[0] + ';color:' + sc[1] + ';">' + _esc(status) + '</span>';
    }

    var descHtml = desc ? ('<div class="a2ui-entity-desc">' + _esc(desc) + '</div>') : '';
    var metaHtml = meta ? ('<div class="a2ui-entity-meta">' + _esc(meta) + '</div>') : '';

    var infoHtml = '<div class="a2ui-entity-info">'
      + '<div data-cb="label" data-key="' + k + '" class="a2ui-entity-name">' + _esc(name) + '</div>'
      + typeBadge
      + statusBadge
      + descHtml
      + metaHtml
      + '</div>';

    if (link) {
      cards += '<a data-cb="item" data-key="' + k + '" class="a2ui-entity-card" href="' + _esc(link) + '" target="_blank" rel="noopener" style="text-decoration:none;">' + avatarHtml + infoHtml + '</a>';
    } else {
      cards += '<div data-cb="item" data-key="' + k + '" class="a2ui-entity-card">' + avatarHtml + infoHtml + '</div>';
    }
  }

  var titleHtml = title ? ('<div class="a2ui-entity-list-title">' + _esc(title) + '</div>') : '';
  return '<style>' + _ENTITY_CSS + '</style><div class="a2ui-entity-list">' + titleHtml + '<div class="a2ui-entity-grid">' + cards + '</div></div>';
};



// === Batch 6: Misc Atoms + Animation Degraded Fallbacks ===

_RENDERERS['markdown_block'] = function(b) {
  if (!b || typeof b !== 'object') b = {};
  var text = _textLoose(b.content) || _textLoose(b.text);
  var style = b.variant === 'compact' ? 'margin:0.5rem 0;' : 'margin:1rem 0;';
  var html = _md_inline(text);
  return '<div data-cb="node" data-key="' + _ckey(undefined, 'markdown_block') + '" class="markdown-content asw-markdown-block" style="' + style + '">' + html + '</div>';
};

_RENDERERS['bento_grid'] = function(b) {
  var tiles   = (Array.isArray(b.tiles) ? b.tiles : (Array.isArray(b.items) ? b.items : [])).filter(function(t) { return t && typeof t === 'object'; });
  var heading = b.heading || '';
  var cols    = parseInt(b.columns || b.cols || 3, 10);

  var heading_html = heading
    ? '<h3 style="font-size:1.3rem;font-weight:700;color:#202124;margin:0 0 16px;">' + _esc(heading) + '</h3>'
    : '';

  var _COLORS = ['#1a73e8', '#34a853', '#ea4335', '#fbbc04', '#9c27b0', '#00bcd4', '#ff6d00', '#00897b'];
  var _SCHEME_COLORS = {
    'purple': '#7c3aed',
    'green':  '#34a853',
    'blue':   '#1a73e8',
    'orange': '#ea580c'
  };

  var tiles_html = '';
  for (var i = 0; i < tiles.length; i++) {
    var tile = tiles[i];
    var title    = tile.title || '';
    var subtitle = tile.subtitle || tile.description || tile.body || '';
    var icon     = tile.icon || '';
    var span     = parseInt(tile.span !== undefined ? tile.span : 1, 10);
    if (isNaN(span)) { span = 1; }
    var color    = tile.color || (tile.color_scheme && _SCHEME_COLORS[tile.color_scheme] ? _SCHEME_COLORS[tile.color_scheme] : _COLORS[i % _COLORS.length]);
    var bg       = tile.background || (_esc(color) + '0d');
    var col_span = (span > 1) ? ('1 / span ' + Math.min(span, cols)) : 'auto';
    var icon_html = icon ? ('<span style="font-size:1.7rem;margin-bottom:4px;">' + _esc(icon) + '</span>') : '';
    tiles_html += '<div style="grid-column:' + col_span + ';background:' + _esc(bg) + ';border:1px solid ' + _esc(color) + '28;'
      + 'border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:20px 22px;display:flex;flex-direction:column;gap:6px;">'
      + icon_html
      + '<div style="font-size:' + (span > 1 ? '1.05rem' : '0.92rem') + ';'
      + 'font-weight:700;color:#202124;">' + _esc(title) + '</div>'
      + '<div style="font-size:0.82rem;color:#5f6368;line-height:1.55;">' + _esc(subtitle) + '</div>'
      + '</div>';
  }

  return '<div style="margin:1.5rem 0;">' + heading_html
    + '<div style="display:grid;grid-template-columns:repeat(' + cols + ',1fr);gap:12px;">'
    + tiles_html + '</div></div>';
};

_RENDERERS['cta_section'] = function(b) {
  var heading   = b.heading || b.headline || '';
  var body      = b.body !== undefined ? b.body : (b.description !== undefined ? b.description : (b.subheadline || ''));
  var primary   = b.primary_cta || (b.primary_label ? { label: b.primary_label, url: b.primary_url } : null);
  var secondary = b.secondary_cta || (b.secondary_label ? { label: b.secondary_label, url: b.secondary_url } : null);
  var bg        = b.background || '#1a73e8';
  var align     = b.alignment === 'left' ? 'left' : 'center';
  var marginAuto = b.alignment === 'left' ? '0 0 24px' : '0 auto 24px';
  var justify   = b.alignment === 'left' ? 'flex-start' : 'center';

  var primary_html = primary ? (
    '<a href="' + _esc(primary.url !== undefined ? primary.url : '#') + '" ' +
    'style="display:inline-flex;align-items:center;padding:11px 22px;' +
    'background:#ffffff;background:var(--a2ui-surface,#ffffff);color:' + _esc(bg) + ';font-size:0.9rem;font-weight:700;' +
    'border-radius:12px;border-radius:var(--a2ui-radius,12px);text-decoration:none;">' + _esc(primary.label !== undefined ? primary.label : '') + '</a>'
  ) : '';

  var secondary_html = secondary ? (
    '<a href="' + _esc(secondary.url !== undefined ? secondary.url : '#') + '" ' +
    'style="display:inline-flex;align-items:center;padding:11px 22px;' +
    'background:rgba(255,255,255,0.15);color:#fff;font-size:0.9rem;font-weight:600;' +
    'border-radius:8px;text-decoration:none;border:1px solid rgba(255,255,255,0.4);">' +
    _esc(secondary.label !== undefined ? secondary.label : '') + '</a>'
  ) : '';

  return (
    '<div style="margin:1.5rem 0;background:' + _esc(bg) + ';border-radius:14px;padding:36px 32px;text-align:' + align + ';">' +
    '<h3 style="font-size:1.4rem;font-weight:800;color:#fff;margin:0 0 10px;">' + _esc(heading) + '</h3>' +
    '<p style="font-size:0.93rem;color:rgba(255,255,255,0.85);margin:' + marginAuto + ';' +
    'max-width:480px;line-height:1.65;">' + _esc(body) + '</p>' +
    '<div style="display:flex;justify-content:' + justify + ';gap:12px;flex-wrap:wrap;">' +
    primary_html + secondary_html + '</div></div>'
  );
};

_RENDERERS['lozenge'] = function(b) {
  var text = b.text || '';
  var color = b.color || 'default';
  var colorMap = {
    'default': {bg:'#f3f4f6',fg:'#374151'},
    'success':  {bg:'#dcfce7',fg:'#166534'},
    'warning':  {bg:'#fef3c7',fg:'#92400e'},
    'danger':   {bg:'#fee2e2',fg:'#991b1b'},
    'info':     {bg:'#dbeafe',fg:'#1d4ed8'}
  };
  var c = colorMap[color] || colorMap['default'];
  return '<span data-cb="node" data-key="' + _ckey(b.text, 'lozenge') + '" style="display:inline-block;background:' + c.bg + ';color:' + c.fg + ';font-size:0.78rem;font-weight:600;padding:3px 10px;border-radius:999px;letter-spacing:0.02em;">' + _esc(text) + '</span>';
};

_RENDERERS['task_list'] = function(b) {
  var title = b.title || '';
  var tasks = (Array.isArray(b.tasks) ? b.tasks : (Array.isArray(b.items) ? b.items : [])).filter(function(t) { return t && typeof t === 'object'; });

  var headerHtml = '';
  if (title) {
    headerHtml = '\n        <div style="margin-bottom:20px; display:flex; align-items:center; justify-content:space-between;">\n' +
      '          <div style="font-size:1.15rem;font-weight:800;color:#f1f5f9;letter-spacing:-0.2px; display:flex; align-items:center; gap:8px;">\n' +
      '            <span style="color:#00f2ff; font-weight:900;">⬡</span> ' + _esc(title) + '\n' +
      '          </div>\n' +
      '          <div style="font-size:0.75rem; font-family:monospace; color:rgba(255,255,255,0.4); background:rgba(255,255,255,0.04); padding:4px 8px; border-radius:12px;border-radius:var(--a2ui-radius,12px); border:1px solid rgba(255,255,255,0.06);">\n' +
      '            ' + tasks.length + ' Tasks\n' +
      '          </div>\n' +
      '        </div>\n        ';
  }

  var tasksHtml = [];
  for (var i = 0; i < tasks.length; i++) {
    var task = tasks[i];
    var text = task.text || '';
    var completed = !!(task.completed || task.done);
    var priority = String(task.priority || 'medium').toLowerCase();
    var dueDate = task.due_date || task.due || '';
    var assignee = task.assignee || '';

    var checkboxStyle = '';
    var checkboxInner = '';
    var textStyle = '';

    if (completed) {
      checkboxStyle = 'background:#10b981; border-color:#10b981; color:#0f172a; box-shadow: 0 0 10px rgba(16,185,129,0.4);';
      checkboxInner = '<span style="font-size:11px; font-weight:900;">✓</span>';
      textStyle = 'text-decoration:line-through; color:rgba(255,255,255,0.4);';
    } else {
      checkboxStyle = 'background:rgba(255,255,255,0.03); border-color:rgba(255,255,255,0.2); color:transparent;';
      checkboxInner = '';
      textStyle = 'color:#f3f4f6;';
    }

    var pStyle = '';
    var pLabel = '';
    if (priority === 'high') {
      pStyle = 'background:rgba(239, 68, 68, 0.1); color:#ef4444; border: 1px solid rgba(239,68,68,0.25);';
      pLabel = 'HIGH';
    } else if (priority === 'low') {
      pStyle = 'background:rgba(59, 130, 246, 0.1); color:#3b82f6; border: 1px solid rgba(59,130,246,0.25);';
      pLabel = 'LOW';
    } else {
      pStyle = 'background:rgba(245, 158, 11, 0.1); color:#f59e0b; border: 1px solid rgba(245,158,11,0.25);';
      pLabel = 'MED';
    }

    var assigneeHtml = '';
    if (assignee) {
      assigneeHtml = '\n            <div style="width:24px; height:24px; border-radius:50%; background:linear-gradient(135deg, #00f2ff 0%, #0072ff 100%); display:flex; align-items:center; justify-content:center; font-size:10px; font-weight:800; color:#fff; font-family:monospace; border:1px solid rgba(255,255,255,0.2); flex-shrink:0;" title="Assignee: ' + _esc(assignee) + '">\n' +
        '              ' + _esc(assignee.slice(0, 2).toUpperCase()) + '\n' +
        '            </div>\n            ';
    }

    var dueHtml = '';
    if (dueDate) {
      dueHtml = '\n            <div style="font-size:0.75rem; font-family:monospace; color:rgba(255,255,255,0.5); display:flex; align-items:center; gap:4px; padding:3px 8px; border-radius:4px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.04); flex-shrink:0;">\n' +
        '              <span style="font-size:0.7rem;">📅</span> ' + _esc(dueDate) + '\n' +
        '            </div>\n            ';
    }

    tasksHtml.push('\n        <div style="display:flex; align-items:center; justify-content:space-between; padding:12px 16px; background:rgba(15,23,42,0.2); border:1px solid rgba(255,255,255,0.04); border-radius:8px; gap:16px; transition:all 0.2s ease-in-out;" onmouseover="this.style.background=\'rgba(255,255,255,0.03)\';this.style.borderColor=\'rgba(0,242,255,0.15)\';" onmouseout="this.style.background=\'rgba(15,23,42,0.2)\';this.style.borderColor=\'rgba(255,255,255,0.04)\';">\n' +
      '          <div style="display:flex; align-items:center; gap:12px; flex-grow:1; min-width:0;">\n' +
      '            <div style="width:18px; height:18px; border-radius:4px; border:1.5px solid; display:flex; align-items:center; justify-content:center; flex-shrink:0; cursor:pointer; transition:all 0.15s ease-in-out; ' + checkboxStyle + '">\n' +
      '              ' + checkboxInner + '\n' +
      '            </div>\n' +
      '            <div style="font-size:0.9rem; font-weight:500; font-family:sans-serif; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; ' + textStyle + '">\n' +
      '              ' + _esc(text) + '\n' +
      '            </div>\n' +
      '          </div>\n          \n' +
      '          <div style="display:flex; align-items:center; gap:10px; flex-shrink:0;">\n' +
      '            <div style="font-size:0.65rem; font-weight:800; font-family:monospace; padding:3px 6px; border-radius:4px; letter-spacing:0.05em; ' + pStyle + '">\n' +
      '              ' + pLabel + '\n' +
      '            </div>\n' +
      '            ' + dueHtml + '\n' +
      '            ' + assigneeHtml + '\n' +
      '          </div>\n' +
      '        </div>\n        ');
  }

  var tasksContainer = '<div style="display:flex; flex-direction:column; gap:8px;">' + tasksHtml.join('') + '</div>';

  return '\n    <div style="margin:1.5rem 0;padding:24px;background:rgb(15,23,42);border:1px solid rgba(255,255,255,0.06);border-radius:12px;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);">' +
    headerHtml +
    '\n      ' + tasksContainer + '\n    </div>\n    ';
};

_RENDERERS['vote_button_group'] = function(b) {
  var options = b.options || [];
  var question = b.question || '';
  var uid = Math.random().toString(36).substr(2, 6);
  var rows = '';
  for (var i = 0; i < options.length; i++) {
    var opt = options[i];
    var id = 'vote-' + uid + '-' + i;
    rows += '<label for="' + id + '" style="display:flex;align-items:center;gap:12px;padding:12px 16px;border:1.5px solid #e5e7eb;border-radius:12px;border-radius:var(--a2ui-radius,12px);cursor:pointer;background:#ffffff;background:var(--a2ui-surface,#ffffff);transition:border-color 0.15s;">'
      + '<input type="radio" name="vote-' + uid + '" id="' + id + '" value="' + i + '" style="accent-color:#7c3aed;">'
      + '<span style="flex:1;font-size:0.9rem;color:#111827;font-weight:500;">' + _esc(opt.label || '') + '</span>'
      + '<span style="font-size:0.82rem;color:var(--muted,#5f6368);background:#f3f4f6;padding:2px 8px;border-radius:999px;">' + _esc(opt.votes || 0) + ' votes</span>'
      + '</label>';
  }
  return '<div style="margin:1rem 0;">'
    + (question ? '<p style="margin:0 0 12px;font-weight:700;color:#111827;font-size:1rem;">' + _esc(question) + '</p>' : '')
    + '<div style="display:flex;flex-direction:column;gap:8px;">' + rows + '</div>'
    + '</div>';
};

_RENDERERS['sprint_board'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var sprintName = _firstText(b.sprint_name, b.title);
  var rawColumns = Array.isArray(b.columns) ? b.columns : [];
  var columns = rawColumns.slice(0, 200);

  var typeIcons = {
    'bug': '🐛', 'story': '📖', 'task': '✓', 'epic': '⚡', 'subtask': '↗'
  };
  var priorityColors = {
    'highest': '#e34935', 'high': '#ff7a00', 'medium': '#f79e1b',
    'low': '#0065ff', 'lowest': '#6b778c'
  };

  var colsHtml = '';
  for (var c = 0; c < columns.length; c++) {
    var col = columns[c];
    if (!col || typeof col !== 'object' || Array.isArray(col)) continue;
    var cname = _firstText(col.name, col.title);
    var rawItems = Array.isArray(col.items) ? col.items : (Array.isArray(col.cards) ? col.cards : []);
    var items = rawItems.slice(0, 200);

    var cardsHtml = '';
    for (var i = 0; i < items.length; i++) {
      var t = items[i];
      if (!t || typeof t !== 'object' || Array.isArray(t)) continue;
      var ttype = _textLoose(t.type).toLowerCase();
      var icon = typeIcons.hasOwnProperty(ttype) ? typeIcons[ttype] : '✓';
      var tpriority = _textLoose(t.priority).toLowerCase();
      var pColor = priorityColors.hasOwnProperty(tpriority) ? priorityColors[tpriority] : '#d1d5db';
      var summary = _firstText(t.summary, t.title);
      var key = _firstText(t.key, t.id);

      var assignee = _textLoose(t.assignee);
      var assigneeHtml = assignee ?
        '<div style="width:20px;height:20px;border-radius:50%;background:#7c3aed;color:#fff;' +
        'font-size:0.65rem;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0;">' +
        _esc(Array.from(assignee)[0].toUpperCase()) + '</div>' : '';

      var labelsHtml = '';
      if (Array.isArray(t.labels) && t.labels.length) {
        var lbls = '';
        var lmax = Math.min(t.labels.length, 20);
        for (var l = 0; l < lmax; l++) {
          var lt = _textLoose(t.labels[l]);
          if (lt) {
            lbls += '<span style="background:#ede9fe;color:#5b21b6;font-size:0.65rem;padding:1px 5px;border-radius:999px;">' + _esc(lt) + '</span>';
          }
        }
        if (lbls) {
          labelsHtml = '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;">' + lbls + '</div>';
        }
      }

      cardsHtml +=
        '<div style="background:#ffffff;background:var(--a2ui-surface,#ffffff);border:1px solid #dfe1e6;' +
        'border-radius:3px;padding:10px;margin-bottom:6px;">' +
        '<div style="display:flex;align-items:flex-start;gap:6px;">' +
        '<span style="font-size:11px;flex-shrink:0;margin-top:1px;" aria-hidden="true">' + icon + '</span>' +
        '<div style="flex:1;min-width:0;">' +
        '<div style="font-size:12px;font-weight:500;color:#172b4d;line-height:1.3;margin-bottom:4px;">' + _esc(summary) + '</div>' +
        '<div style="display:flex;align-items:center;gap:6px;">' +
        '<span style="font-size:10px;color:#0052cc;font-weight:600;">' + _esc(key) + '</span>' +
        '<span style="width:7px;height:7px;border-radius:50%;background:' + pColor + ';flex-shrink:0;" aria-hidden="true"></span>' +
        '</div>' +
        labelsHtml +
        '</div>' +
        assigneeHtml +
        '</div>' +
        '</div>';
    }

    colsHtml +=
      '<div style="background:#f4f5f7;border-radius:3px;padding:10px;flex:1;min-width:160px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">' +
      '<span style="font-size:11px;font-weight:700;color:#5e6c84;text-transform:uppercase;letter-spacing:0.05em;">' + _esc(cname) + '</span>' +
      '<span style="background:#dfe1e6;color:#172b4d;font-size:11px;font-weight:600;padding:1px 6px;border-radius:20px;">' + items.length + '</span>' +
      '</div>' +
      cardsHtml +
      '</div>';
  }

  var nameHtml = sprintName ? '<div style="font-size:14px;font-weight:700;color:#172b4d;margin-bottom:12px;">' + _esc(sprintName) + '</div>' : '';
  return '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;margin:1rem 0;">' +
    nameHtml +
    '<div style="display:flex;gap:10px;overflow-x:auto;padding-bottom:4px;">' + colsHtml + '</div>' +
    '</div>';
};

_RENDERERS['jira_ticket'] = function(b) {
  var key = b.key !== undefined ? b.key : 'PROJ-1';
  var issue_type = b.issue_type !== undefined ? b.issue_type : (b.type !== undefined ? b.type : 'task');
  var summary = b.summary !== undefined ? b.summary : '';
  var status = b.status !== undefined ? b.status : 'To Do';
  var priority = (typeof b.priority === 'string' && b.priority) ? b.priority : 'medium';
  var assignee = b.assignee !== undefined ? b.assignee : '';
  var description = b.description !== undefined ? b.description : '';
  var labels = Array.isArray(b.labels) ? b.labels : [];
  issue_type = String(issue_type);
  status = String(status);

  var TYPE_ICONS = {
    'bug': '🐛',
    'story': '📖',
    'task': '✓',
    'epic': '⚡',
    'subtask': '↗'
  };
  var icon = TYPE_ICONS.hasOwnProperty(issue_type) ? TYPE_ICONS[issue_type] : '✓';

  var PRIORITY_ICONS = {
    'highest': '🔴', 'high': '🟠', 'medium': '🟡', 'low': '🔵', 'lowest': '⚪'
  };
  var p_icon = PRIORITY_ICONS.hasOwnProperty(priority) ? PRIORITY_ICONS[priority] : '🟡';

  var STATUS_COLORS = {
    'To Do': ['#dfe1e6', '#42526e'],
    'In Progress': ['#deebff', '#0747a6'],
    'Done': ['#e3fcef', '#006644'],
    'Blocked': ['#ffebe6', '#bf2600'],
    'Review': ['#fffae6', '#172b4d']
  };
  var s_pair = STATUS_COLORS.hasOwnProperty(status) ? STATUS_COLORS[status] : ['#dfe1e6', '#42526e'];
  var s_bg = s_pair[0];
  var s_fg = s_pair[1];

  var labels_html = '';
  for (var i = 0; i < labels.length; i++) {
    labels_html += '<span style="background:#dfe1e6;color:#172b4d;font-size:11px;padding:2px 6px;border-radius:3px;">' + _esc(labels[i]) + '</span>';
  }

  var capitalizedPriority = priority ? (priority.charAt(0).toUpperCase() + priority.slice(1).toLowerCase()) : '';

  return (
    '<div data-cb="node" data-key="' + _ckey(b.key, 'jira_ticket') + '" style="background:#ffffff;background:var(--a2ui-surface,#ffffff);border:1px solid #dfe1e6;border-radius:3px;padding:16px;font-family:-apple-system,sans-serif;">' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">' +
    '<span style="font-size:15px;">' + icon + '</span>' +
    '<span style="font-size:12px;font-weight:600;color:#0052cc;">' + _esc(key) + '</span>' +
    '<span style="margin-left:auto;background:' + s_bg + ';color:' + s_fg + ';font-size:10px;font-weight:700;padding:2px 8px;border-radius:3px;text-transform:uppercase;letter-spacing:0.05em;">' + _esc(status) + '</span>' +
    '</div>' +
    '<div style="font-size:15px;font-weight:500;color:#172b4d;margin-bottom:10px;line-height:1.4;">' + _esc(summary) + '</div>' +
    (description ? '<div style="font-size:13px;color:#5e6c84;margin-bottom:12px;line-height:1.5;">' + _esc(description) + '</div>' : '') +
    '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">' +
    '<span style="font-size:12px;color:#5e6c84;">' + p_icon + ' ' + _esc(capitalizedPriority) + '</span>' +
    (assignee ? '<span style="font-size:12px;color:#5e6c84;">👤 ' + _esc(assignee) + '</span>' : '') +
    labels_html +
    '</div></div>'
  );
};

_RENDERERS['feature_grid'] = function(b) {
  var heading     = b.heading || '';
  var description = b.description || '';
  var features    = b.features || [];
  var columns     = parseInt(b.columns !== undefined ? b.columns : (b.cols !== undefined ? b.cols : 3), 10);

  var heading_html = heading
    ? '<h3 style="font-size:1.3rem;font-weight:700;color:#202124;margin:0 0 8px;">' + _esc(heading) + '</h3>'
    : '';
  var desc_html = description
    ? '<p style="font-size:0.93rem;color:#5f6368;margin:0 0 28px;max-width:560px;line-height:1.6;">' + _esc(description) + '</p>'
    : '';

  var _COLORS = ["#1a73e8","#34a853","#ea4335","#fbbc04","#9c27b0","#00bcd4","#ff6d00","#00897b"];
  var items_html = '';
  for (var i = 0; i < features.length; i++) {
    var feat = features[i];
    var icon  = feat.icon !== undefined ? feat.icon : '◆';
    var title = feat.title || '';
    var desc  = feat.description || '';
    var badge = feat.badge || '';
    var color = feat.color || _COLORS[i % _COLORS.length];
    var badge_html = badge
      ? '<span style="font-size:0.68rem;font-weight:600;letter-spacing:.05em;' +
        'text-transform:uppercase;color:' + _esc(color) + ';background:' + _esc(color) + '1a;' +
        'padding:2px 7px;border-radius:10px;margin-left:8px;">' + _esc(badge) + '</span>'
      : '';
    var k = _esc(String(title));
    items_html += (
      '<div data-cb="tile" data-key="' + k + '" style="display:flex;flex-direction:column;gap:10px;">' +
      '<div style="width:42px;height:42px;border-radius:10px;background:' + _esc(color) + '18;' +
      'display:flex;align-items:center;justify-content:center;font-size:1.15rem;">' + _esc(icon) + '</div>' +
      '<div data-cb="label" data-key="' + k + '" style="font-size:0.95rem;font-weight:600;color:#202124;">' +
      _esc(title) + badge_html + '</div>' +
      '<div style="font-size:0.85rem;color:#5f6368;line-height:1.6;">' + _esc(desc) + '</div>' +
      '</div>'
    );
  }

  return (
    '<div style="margin:1.5rem 0;">' +
    heading_html + desc_html +
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,max(140px,calc((100% - 24px*' + (columns - 1) + ')/' + columns + '))),1fr));gap:28px 24px;">' +   // G5: fewer columns when the cards would be narrower than 140px
    items_html +
    '</div>' +
    '</div>'
  );
};

_RENDERERS['navigation_menu'] = function(b) {
  var items = b.items || [];
  var itemsHtml = '';
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var iconHtml = item.icon ? '<span style="margin-right:6px;">' + _esc(item.icon) + '</span>' : '';
    if (item.children && item.children.length) {
      var subItems = '';
      for (var j = 0; j < item.children.length; j++) {
        var child = item.children[j];
        subItems += '<li><a href="' + _esc(child.url || '#') + '" style="display:block;padding:8px 16px;font-size:0.875rem;color:#374151;text-decoration:none;white-space:nowrap;">' + _esc(child.label || '') + '</a></li>';
      }
      itemsHtml += '<li style="position:relative;">'
        + '<details style="display:inline;">'
        + '<summary style="display:flex;align-items:center;gap:4px;padding:8px 12px;font-size:0.9rem;font-weight:500;color:#111827;cursor:pointer;list-style:none;border-radius:6px;">' + iconHtml + _esc(item.label || '') + ' <span style="font-size:0.7rem;">▾</span></summary>'
        + '<ul style="position:absolute;top:100%;left:0;background:#ffffff;background:var(--a2ui-surface,#ffffff);border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);box-shadow:0 4px 16px rgba(0,0,0,0.1);list-style:none;margin:4px 0 0;padding:6px 0;min-width:180px;z-index:10;">' + subItems + '</ul>'
        + '</details>'
        + '</li>';
    } else {
      itemsHtml += '<li><a href="' + _esc(item.url || '#') + '" style="display:flex;align-items:center;padding:8px 12px;font-size:0.9rem;font-weight:500;color:#111827;text-decoration:none;border-radius:6px;">' + iconHtml + _esc(item.label || '') + '</a></li>';
    }
  }
  return '<nav style="margin:0.75rem 0;"><ul style="display:flex;list-style:none;margin:0;padding:8px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:12px;gap:4px;flex-wrap:wrap;">' + itemsHtml + '</ul></nav>';
};

_RENDERERS['order_status_card'] = function(b) {
  if (!b || typeof b !== 'object') return '';

  var orderNum = _firstText(b.order_number, _firstText(b.order_id, ''));
  var date = _firstText(b.date, '');
  var rawStatus = _firstText(b.status, 'unfulfilled').toLowerCase();
  var customer = _firstText(b.customer, '');
  var total = _firstText(b.total, '');
  var estDelivery = _firstText(b.estimated_delivery, '');

  var steps = ['Placed', 'Processing', 'Shipped', 'Delivered'];
  var statusIndex = {placed: 0, processing: 1, shipped: 2, delivered: 3, cancelled: -1};
  var schemaStatus = {fulfilled: 3, unfulfilled: 0, partial: 2, refunded: -1};

  var st = schemaStatus.hasOwnProperty(rawStatus) ? schemaStatus[rawStatus] : (statusIndex.hasOwnProperty(rawStatus) ? statusIndex[rawStatus] : null);
  var currentStep = (st !== null && st >= 0) ? st : 0;
  var cancelled = rawStatus === 'cancelled' || rawStatus === 'refunded';

  var stepperHtml = '<div style="display:flex;align-items:center;margin:16px 0 24px;">';
  for (var s = 0; s < steps.length; s++) {
    var done = !cancelled && s <= currentStep;
    var active = !cancelled && s === currentStep;
    var dotBg = cancelled ? '#fee2e2' : (done ? '#7c3aed' : '#e5e7eb');
    var dotColor = cancelled ? '#991b1b' : (done ? '#fff' : '#9ca3af');
    var stepContent = (done && !active) ? '✓' : _textLoose(s + 1);
    var nameColor = active ? '#7c3aed' : '#6b7280';
    var nameWeight = active ? '700' : '400';

    stepperHtml += '<div style="display:flex;flex-direction:column;align-items:center;flex:1;">'
      + '<div style="width:28px;height:28px;border-radius:50%;background:' + dotBg + ';color:' + dotColor + ';font-size:0.75rem;font-weight:700;display:flex;align-items:center;justify-content:center;">' + stepContent + '</div>'
      + '<div style="font-size:0.72rem;margin-top:4px;color:' + nameColor + ';font-weight:' + nameWeight + ';text-align:center;">' + steps[s] + '</div>'
      + '</div>';
    if (s < steps.length - 1) {
      var lineBg = (!cancelled && s < currentStep) ? '#7c3aed' : '#e5e7eb';
      stepperHtml += '<div style="flex:1;height:2px;background:' + lineBg + ';margin-bottom:16px;"></div>';
    }
  }
  stepperHtml += '</div>';

  var itemsRaw = Array.isArray(b.items) ? b.items : [];
  var itemsHtml = '';
  for (var i = 0; i < itemsRaw.length && i < 200; i++) {
    var item = (itemsRaw[i] && typeof itemsRaw[i] === 'object') ? itemsRaw[i] : {};
    var name = _firstText(item.title, _firstText(item.name, ''));
    var qtyNum = _numLoose(item.qty);
    var qty = _textLoose(qtyNum !== null ? Math.min(Math.max(Math.floor(qtyNum + 0.5), 0), 1e9) : 1);
    var price = _firstText(item.price, '');
    itemsHtml += '<tr><td style="padding:8px 4px;font-size:0.875rem;color:#111827;">' + _esc(name) + '</td>'
      + '<td style="padding:8px 4px;font-size:0.875rem;color:var(--muted,#5f6368);text-align:center;">×' + _esc(qty) + '</td>'
      + '<td style="padding:8px 4px;font-size:0.875rem;color:#111827;text-align:right;">' + _esc(price) + '</td></tr>';
  }

  var subParts = [];
  if (customer) subParts.push(customer);
  if (date) subParts.push(date);
  var subMeta = subParts.length ? ('<span style="font-size:0.8rem;color:var(--muted,#5f6368);">' + _esc(subParts.join(' · ')) + '</span>') : '';

  var badgeTitle = _firstText(b.status) ? (Array.from(rawStatus)[0].toUpperCase() + Array.from(rawStatus).slice(1).join('')) : '';
  var bstyle = cancelled ? 'background:#fee2e2;color:#991b1b' : 'background:#ede9fe;color:#5b21b6';
  var cancelledBadge = badgeTitle ? ('<span style="' + bstyle + ';font-size:0.78rem;font-weight:600;padding:3px 10px;border-radius:999px;">' + _esc(badgeTitle) + '</span>') : '';

  var delivHtml = estDelivery ? ('<div style="margin-top:10px;font-size:0.82rem;color:var(--muted,#5f6368);">Estimated delivery: <strong style="color:#111827;">' + _esc(estDelivery) + '</strong></div>') : '';
  var orderTitle = orderNum ? ('Order ' + orderNum) : 'Order';
  var nodeKey = _esc(orderNum || 'order');

  return '<div data-cb="node" data-key="' + nodeKey + '" style="border:1px solid #e5e7eb;border-radius:14px;padding:20px;margin:1rem 0;background:#fff;">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">'
    + '<span style="font-weight:700;color:#111827;font-size:1rem;">' + _esc(orderTitle) + '</span>'
    + subMeta
    + cancelledBadge
    + '</div>'
    + stepperHtml
    + '<table style="width:100%;border-collapse:collapse;border-top:1px solid #f3f4f6;">' + itemsHtml + '</table>'
    + '<div style="display:flex;justify-content:space-between;padding-top:10px;border-top:1px solid #e5e7eb;margin-top:8px;font-weight:700;color:#111827;">'
    + '<span>Total</span><span>' + _esc(total) + '</span>'
    + '</div>'
    + delivHtml
    + '</div>';
};

_RENDERERS['roadmap_card'] = function(b) {
  var STATUS = {
    'done': ['#d1fae5', '#065f46', '✓', 'done'],
    'in-progress': ['#dbeafe', '#1d4ed8', '→', 'in progress'],
    'planned': ['#f3f4f6', '#4b5563', '○', 'planned'],
    'deferred': ['#fef3c7', '#92400e', '⏸', 'deferred']
  };
  function norm(s) { return typeof s === 'string' ? s.toLowerCase().replace(/[_ ]/g, '-') : 'planned'; }
  function isObj(o) { return o && typeof o === 'object' && !Array.isArray(o); }
  var title = _textLoose(b.title);
  var description = _textLoose(b.description);
  var periods;
  if (Array.isArray(b.periods)) {
    periods = b.periods.slice(0, 50).filter(isObj);
  } else if (Array.isArray(b.items) || _textLoose(b.quarter)) {
    var legacy = Array.isArray(b.items) ? b.items : [];
    periods = [{ label: b.quarter, items: legacy.map(function(t) { return { text: t, status: b.status }; }) }];
  } else {
    periods = [];
  }
  var titleHtml = title ? '<div style="font-size:0.9rem;font-weight:700;color:#111827;margin-bottom:14px;">' + _esc(title) + '</div>' : '';
  var descHtml = description ? '<p style="font-size:0.875rem;color:#4b5563;margin:0 0 12px;line-height:1.5;">' + _esc(description) + '</p>' : '';
  var cols = '';
  for (var p = 0; p < periods.length; p++) {
    var label = _textLoose(periods[p].label);
    var ri = periods[p].items;
    var itemRows = '';
    var list = Array.isArray(ri) ? ri.slice(0, 100) : [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i], text, status;
      if (isObj(item)) { text = _textLoose(item.text); status = norm(item.status); }
      else { text = _textLoose(item); status = 'planned'; }
      if (!text) continue;
      var st = STATUS.hasOwnProperty(status) ? STATUS[status] : STATUS['planned'];
      itemRows += '<div style="display:flex;align-items:flex-start;gap:7px;padding:5px 0;">'
        + '<span style="font-size:0.72rem;font-weight:700;padding:1px 5px;border-radius:4px;background:' + st[0] + ';color:' + st[1] + ';flex-shrink:0;">'
        + '<span aria-hidden="true">' + st[2] + '</span>'
        + '<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;">' + st[3] + ': </span></span>'
        + '<span style="font-size:0.8rem;color:#374151;">' + _esc(text) + '</span></div>';
    }
    cols += '<div style="flex:1;min-width:120px;">'
      + (label ? '<div style="font-size:0.72rem;font-weight:700;color:var(--muted,#5f6368);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px;">' + _esc(label) + '</div>' : '')
      + itemRows + '</div>';
  }
  return '<div style="margin:1rem 0;padding:16px 18px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);'
    + 'border-radius:12px;border-radius:var(--a2ui-radius,12px);background:#ffffff;background:var(--a2ui-surface,#ffffff);">'
    + titleHtml + descHtml
    + '<div style="display:flex;gap:16px;flex-wrap:wrap;">' + cols + '</div></div>';
};

_RENDERERS['notification_stack'] = function(b) {
  var title = b.title || '';
  var items = b.items || b.notifications || [];
  var titleHtml = title
    ? '<div style="font-size:0.82rem;font-weight:700;color:#374151;padding:0 14px 8px;border-bottom:1px solid #f1f1f1;border-bottom:1px solid var(--a2ui-border-soft,#f1f1f1);">' + _esc(title) + '</div>'
    : '';
  var rows = '';
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var icon = item.icon !== undefined ? item.icon : '🔔';
    var ntitle = item.title !== undefined ? item.title : '';
    var body = item.body !== undefined ? item.body : '';
    var time = item.time !== undefined ? item.time : '';
    var unread = item.unread || false;
    var nkey = _esc(item.id || item.title || (i + 1));
    var bodyHtml = body
      ? '<div style="font-size:0.75rem;color:#6b7280;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + _esc(body) + '</div>'
      : '';
    var timeHtml = time
      ? '<div style="font-size:0.7rem;color:#9ca3af;white-space:nowrap;flex-shrink:0;">' + _esc(time) + '</div>'
      : '';
    var dot = unread
      ? '<div style="width:8px;height:8px;border-radius:50%;background:#1a73e8;flex-shrink:0;margin-top:4px;"></div>'
      : '<div style="width:8px;"></div>';
    rows += '<div data-cb="item" data-key="' + nkey + '" style="display:flex;align-items:flex-start;gap:10px;padding:10px 14px;'
      + 'background:' + (unread ? '#f0f7ff' : '#fff') + ';'
      + 'border-bottom:1px solid #f3f4f6;">'
      + '<span style="font-size:1.2rem;line-height:1;flex-shrink:0;">' + _esc(icon) + '</span>'
      + '<div style="flex:1;min-width:0;">'
      + '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;">'
      + '<span data-cb="label" data-key="' + nkey + '" style="font-size:0.82rem;font-weight:' + (unread ? '700' : '500') + ';'
      + 'color:#111827;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + _esc(ntitle) + '</span>'
      + timeHtml
      + '</div>'
      + bodyHtml
      + '</div>'
      + dot
      + '</div>';
  }
  return '<div style="margin:1rem 0;border:1px solid #e0e0e0;border-radius:10px;overflow:hidden;background:#fff;">'
    + titleHtml
    + rows
    + '</div>';
};

_RENDERERS['inline_alert'] = function(b) {
  var text = b.message !== undefined ? b.message : (b.text !== undefined ? b.text : '');
  var detail = b.detail !== undefined ? b.detail : '';
  var variant = b.variant !== undefined ? b.variant : 'info';
  if (variant === 'critical') {
    variant = 'error';
  }
  var cols = {'info': '#3b82f6', 'success': '#10b981', 'warning': '#f59e0b', 'error': '#ef4444'};
  var col = cols[variant] || '#3b82f6';
  var tcols = {'info': '#1d4ed8', 'success': '#047857', 'warning': '#92400e', 'error': '#b91c1c'};
  var tcol = tcols[variant] || '#1d4ed8';
  var icons = {'info': 'ℹ️', 'success': '✅', 'warning': '⚠️', 'error': '❌'};
  var icon = b.icon || icons[variant] || 'ℹ️';
  var detail_html = detail ? '<div style="font-size:0.76rem;opacity:0.85;margin-top:2px;">' + _markdownToHtml(detail) + '</div>' : '';
  var dismiss_btn = b.dismissible ? '<button style="background:none;border:none;cursor:pointer;color:currentColor;opacity:0.7;font-size:1rem;padding:0;line-height:1;margin-left:6px;" aria-label="Dismiss">×</button>' : '';
  return '<div data-cb="node" data-key="' + _ckey(b.variant, 'inline_alert') + '" style="display:inline-flex;align-items:center;gap:6px;background:' + col + '18;'
       + 'color:' + tcol + ';border:1px solid ' + col + '40;border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);padding:4px 12px;'
       + 'font-size:0.83rem;font-weight:500;">' + _esc(icon) + ' <span>' + _markdownToHtml(text) + detail_html + '</span>' + dismiss_btn + '</div>';
};

_RENDERERS['source_citation'] = function(b) {
  var headingText = (b.heading !== undefined && b.heading !== null) ? _firstText(b.heading) : 'Sources';

  var sources = [];
  if (Array.isArray(b.sources)) {
    sources = b.sources.slice(0, 100);
  } else if (_firstText(b.title)) {
    var authorStr = '';
    var authorsVal = Array.isArray(b.authors) ? b.authors : b.author;
    if (Array.isArray(authorsVal)) {
      var escapedArr = [];
      for (var k = 0; k < authorsVal.length; k++) {
        var strA = _textLoose(authorsVal[k]);
        if (strA) { escapedArr.push(strA); }
      }
      authorStr = escapedArr.join(', ');
    } else {
      authorStr = _firstText(b.author);
    }
    sources = [{
      number: 1,
      title: _firstText(b.title),
      url: _firstText(b.url),
      author: authorStr,
      date: _firstText(b.year, b.date),
      publisher: _firstText(b.publisher),
      note: _firstText(b.note)
    }];
  }

  var headingHtml = headingText
    ? '<div style="font-size:0.78rem;font-weight:700;color:#374151;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:8px;">' + _esc(headingText) + '</div>'
    : '';

  var cards = [];
  for (var i = 0; i < sources.length; i++) {
    var s = sources[i];
    var num = '', title = '', url = '', excerpt = '', author = '', date = '', publisher = '', note = '';
    if (s !== null && typeof s === 'object' && !Array.isArray(s)) {
      num = _firstText(s.number) || String(i + 1);
      title = _firstText(s.title);
      url = _firstText(s.url);
      excerpt = _firstText(s.excerpt);
      var authorsVal = Array.isArray(s.authors) ? s.authors : s.author;
      if (Array.isArray(authorsVal)) {
        var auths = [];
        for (var a = 0; a < authorsVal.length; a++) {
          var authStr = _textLoose(authorsVal[a]);
          if (authStr) { auths.push(authStr); }
        }
        author = auths.join(', ');
      } else {
        author = _firstText(s.author);
      }
      date = _firstText(s.date, s.year);
      publisher = _firstText(s.publisher);
      note = _firstText(s.note);
    } else if (typeof s === 'string' || typeof s === 'number') {
      num = String(i + 1);
      title = _textLoose(s);
    } else {
      continue;
    }

    var metaArr = [];
    if (author) { metaArr.push(author); }
    if (date) { metaArr.push(date); }
    var meta = metaArr.join(' · ');
    var safeUrl = _safe_href(url, ['https', 'mailto']);

    var titleEl = safeUrl
      ? '<a href="' + _esc(safeUrl) + '" target="_blank" rel="noopener" style="font-size:0.82rem;font-weight:600;color:#1a73e8;text-decoration:none;">' + _esc(title) + '</a>'
      : '<span style="font-size:0.82rem;font-weight:600;color:#111827;">' + _esc(title) + '</span>';

    var excerptEl = excerpt ? '<div style="font-size:0.75rem;color:var(--muted,#5f6368);margin-top:3px;font-style:italic;border-left:2px solid #e5e7eb;padding-left:8px;">"' + _esc(excerpt) + '"</div>' : '';
    var metaEl = meta ? '<div style="font-size:0.7rem;color:var(--muted,#5f6368);margin-top:2px;">' + _esc(meta) + '</div>' : '';
    var publisherEl = publisher ? '<div style="font-size:0.7rem;color:var(--muted,#5f6368);margin-top:2px;font-style:italic;">' + _esc(publisher) + '</div>' : '';
    var noteEl = note ? '<div style="font-size:0.75rem;color:#4b5563;margin-top:4px;background:#f3f4f6;padding:4px 8px;border-radius:4px;">' + _esc(note) + '</div>' : '';

    cards.push(
      '<li style="display:flex;gap:10px;padding:8px 10px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);">' +
      '<span style="font-size:0.72rem;font-weight:700;color:#fff;background:#6b7280;border-radius:3px;padding:1px 5px;flex-shrink:0;align-self:flex-start;margin-top:1px;"><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;">Source </span>[' + _esc(num) + ']</span>' +
      '<div style="flex:1;min-width:0;">' + titleEl + excerptEl + metaEl + publisherEl + noteEl + '</div>' +
      '</li>'
    );
  }

  return '<div style="margin:1rem 0;">' +
    headingHtml +
    '<ol style="list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px;">' + cards.join('') + '</ol>' +
    '</div>';
};

_RENDERERS['llm_comparison_table'] = function(b) {
  if (!b || typeof b !== 'object') return '';

  var prompt = _firstText(b.prompt, '');
  var modelsRaw = Array.isArray(b.models) ? b.models : [];
  var models = modelsRaw.slice(0, 200);

  var showMeta;
  if (b.show_meta !== undefined && b.show_meta !== null) {
    showMeta = b.show_meta === true;
  } else {
    showMeta = false;
    for (var mi = 0; mi < models.length; mi++) {
      var cur = (models[mi] && typeof models[mi] === 'object') ? models[mi] : {};
      if (cur.latency_ms !== undefined || cur.cost_usd !== undefined || cur.tokens !== undefined) {
        showMeta = true;
        break;
      }
    }
  }

  var modelColors = ['#2d5fd0', '#c2185b', '#2e7d32', '#b45309', '#8e24aa'];

  var promptHtml = prompt ? (
    '<div style="margin-bottom:10px;padding:8px 12px;background:#f8fafc;'
    + 'border:1px solid #e2e8f0;border-radius:6px;font-size:0.8rem;'
    + 'color:#475569;font-family:monospace;">'
    + '<span style="font-weight:700;color:#374151;">Prompt: </span>' + _esc(prompt) + '</div>'
  ) : '';

  var colCount = models.length > 0 ? models.length : 1;
  var colW = Math.floor(100 / colCount) + '%';
  var headers = '';
  var outputs = '';
  var metaRow = '';

  for (var idx = 0; idx < models.length; idx++) {
    var mObj = (models[idx] && typeof models[idx] === 'object') ? models[idx] : {};
    var color = modelColors[idx % modelColors.length];
    var name = _firstText(mObj.name, 'Model ' + (idx + 1));
    var out = _firstText(mObj.output, '');

    var latNum = _numLoose(mObj.latency_ms);
    var costNum = _numLoose(mObj.cost_usd);
    var toksNum = _numLoose(mObj.tokens);

    headers += '<th data-cb="label" data-key="' + _esc(name) + '" style="width:' + colW + ';padding:8px 10px;text-align:left;'
      + 'border-bottom:2px solid ' + color + ';font-size:0.8rem;font-weight:700;'
      + 'color:' + color + ';">' + _esc(name) + '</th>';

    outputs += '<td data-cb="item" data-key="' + _esc(name) + '" style="width:' + colW + ';padding:8px 10px;vertical-align:top;'
      + 'border-right:1px solid #f3f4f6;font-size:0.8rem;color:#111827;'
      + 'line-height:1.55;">' + _esc(out) + '</td>';

    if (showMeta) {
      var parts = [];
      if (latNum !== null) {
        var latStr = (latNum === Math.floor(latNum)) ? _textLoose(latNum) : _textLoose(_rhu(latNum, 1));
        parts.push(latStr + ' ms');
      }
      if (toksNum !== null) {
        var tokStr = (toksNum === Math.floor(toksNum)) ? _textLoose(toksNum) : _textLoose(_rhu(toksNum, 1));
        parts.push(tokStr + ' tok');
      }
      if (costNum !== null) {
        parts.push('$' + _fixedStr(costNum, 4));
      }
      metaRow += '<td style="padding:6px 10px;font-size:0.7rem;color:var(--muted,#5f6368);'
        + 'border-right:1px solid #f3f4f6;">' + _esc(parts.join(' · ')) + '</td>';
    }
  }

  var metaTr = (showMeta && metaRow) ? ('<tr style="background:#f9fafb;">' + metaRow + '</tr>') : '';

  return '<div style="margin:1rem 0;overflow-x:auto;">'
    + promptHtml
    + '<table style="width:100%;border-collapse:collapse;'
    + 'border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">'
    + '<thead><tr style="background:#f9fafb;">' + headers + '</tr></thead>'
    + '<tbody>'
    + '<tr>' + outputs + '</tr>'
    + metaTr
    + '</tbody></table></div>';
};

_RENDERERS['confidence_bar'] = function(b) {
  var colorOverride = _safe_css(b.color, '');

  function renderSingle(lbl, valRaw, isPct) {
    var num = _numLoose(valRaw);
    var val = num === null ? 0 : num;
    if (val > 0 && val <= 1 && !isPct) val = val * 100;
    var pct = Math.max(0, Math.min(100, val));
    var rounded = Math.floor(pct + 0.5);

    var barColor = '';
    var textColor = '';
    if (colorOverride) {
      barColor = colorOverride;
      textColor = colorOverride;
    } else if (rounded >= 70) {
      barColor = '#22c55e';
      textColor = '#15803d';
    } else if (rounded >= 40) {
      barColor = '#f59e0b';
      textColor = '#b45309';
    } else {
      barColor = '#ef4444';
      textColor = '#dc2626';
    }

    var ariaLabel = lbl ? (lbl + ': ' + rounded + '%') : (rounded + '%');
    return '<div style="margin-bottom:8px;">'
      + '<div style="display:flex;justify-content:space-between;font-size:0.78rem;color:#374151;margin-bottom:3px;">'
      + '<span>' + _esc(lbl) + '</span>'
      + '<span style="font-weight:700;color:' + textColor + ';">' + rounded + '%</span>'
      + '</div>'
      + '<div role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + rounded + '" aria-label="' + _esc(ariaLabel) + '" style="background:#f3f4f6;border-radius:4px;height:8px;overflow:hidden;">'
      + '<div style="width:' + rounded + '%;height:100%;background:' + barColor + ';border-radius:4px;transition:width .4s;"></div>'
      + '</div></div>';
  }

  var rawItems = Array.isArray(b.items) ? b.items : [];
  var blockLabel = _firstText(b.label);

  var content = '';
  if (rawItems.length > 0) {
    var headHtml = blockLabel ? '<div style="font-size:0.875rem;font-weight:600;color:#374151;margin-bottom:8px;">' + _esc(blockLabel) + '</div>' : '';
    var bars = [];
    var limit = Math.min(rawItems.length, 20);
    for (var i = 0; i < limit; i++) {
      var item = rawItems[i];
      if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
        var iLbl = _firstText(item.label, item.name);
        var iVal = item.value !== undefined ? item.value : 0;
        bars.push(renderSingle(iLbl, iVal, item.isPercent === true || b.isPercent === true));
      } else {
        bars.push(renderSingle('', item, b.isPercent === true));
      }
    }
    content = headHtml + bars.join('');
  } else {
    var labelVal = blockLabel ? blockLabel : 'Confidence';
    content = renderSingle(labelVal, b.value !== undefined ? b.value : 0, b.isPercent === true);
  }

  return '<div data-cb="node" data-key="' + _ckey(b.label, 'confidence_bar') + '" style="margin:0.75rem 0;">' + content + '</div>';
};

_RENDERERS['token_budget_meter'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var usedRaw = _numLoose(b.used);
  var used = (usedRaw !== null && usedRaw >= 0) ? Math.min(Math.floor(usedRaw + 0.5), 1e14) : 0;
  var totalRaw = _numLoose(b.total);
  var total = (totalRaw !== null && totalRaw > 0) ? Math.max(1, Math.min(Math.floor(totalRaw + 0.5), 1e14)) : 1;

  var label = _firstText(b.label, 'Context window');
  var model = _textLoose(b.model);
  var unitTxt = _textLoose(b.unit) ? ' ' + _textLoose(b.unit) : '';
  var warnAtRaw = _numLoose(b.warn_at);
  var warnAt = warnAtRaw !== null ? warnAtRaw : 70;
  var critAtRaw = _numLoose(b.critical_at);
  var critAt = critAtRaw !== null ? critAtRaw : 90;
  var animate = b.animate === true;
  var durRaw = _numLoose(b.duration);
  var duration = (durRaw !== null && durRaw > 0) ? Math.min(Math.max(durRaw, 0.05), 3600) : 2.0;

  var pct = (used / total) * 100.0;
  var pctInt = Math.floor(pct + 0.5);
  var pctClamped = Math.min(pct, 100.0);

  var color = pct >= critAt ? '#ef4444' : (pct >= warnAt ? '#f59e0b' : '#15803d');

  function fmt(n) {
    if (n >= 1000) {
      var t = Math.floor((n * 10 + 500) / 1000);
      return Math.floor(t / 10) + '.' + (t % 10) + 'k';
    }
    return String(n);
  }

  var ckVal = _firstText(b.model, 'token_budget_meter');
  var modelHtml = model ? '<span style="font-size:0.72rem;color:#9ca3af;margin-left:6px;">' + _esc(model) + '</span>' : '';

  if (animate) {
    var uid = _payloadUid(b);
    var durStr = _textLoose(duration);
    return '<style>' +
      '@property --tok_' + uid + '{syntax:"<integer>";initial-value:0;inherits:false;}' +
      '.tbm_' + uid + '{--tok_' + uid + ':0;counter-reset:tbct_' + uid + ' var(--tok_' + uid + ');' +
      'animation:tbmc_' + uid + ' ' + durStr + 's ease-in-out forwards;}' +
      '.tbm_' + uid + '::before{content:counter(tbct_' + uid + ');}' +
      '.tbf_' + uid + '{width:0%;animation:tbmb_' + uid + ' ' + durStr + 's ease-in-out forwards;}' +
      '@keyframes tbmc_' + uid + '{from{--tok_' + uid + ':0;}to{--tok_' + uid + ':' + used + ';}}' +
      '@keyframes tbmb_' + uid + '{from{width:0%;}to{width:' + _fixedStr(pctClamped, 2) + '%;}}' +
      '@media (prefers-reduced-motion:reduce){' +
      '.tbm_' + uid + '{animation:none;--tok_' + uid + ':' + used + ';}' +
      '.tbf_' + uid + '{animation:none;width:' + _fixedStr(pctClamped, 2) + '%;}' +
      '}' +
      '</style>' +
      '<div data-cb="node" data-key="' + _esc(ckVal) + '" style="margin:0.75rem 0;padding:10px 14px;border:1px solid #374151;' +
      'border-radius:12px;border-radius:var(--a2ui-radius,12px);background:#111827;">' +
      '<div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:6px;">' +
      '<span style="font-size:1rem;font-weight:700;color:#ffffff;">' +
      _esc(label) + modelHtml + '</span>' +
      '<span style="font-size:2rem;font-weight:800;color:#ffffff;font-family:monospace;">' +
      '<span class="tbm_' + uid + '" aria-hidden="true"></span>' +
      '<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;">' + used + ' of ' + total + '</span>' +
      '<span style="color:#6b7280;"> / ' + fmt(total) + _esc(unitTxt) + '</span>' +
      '<span style="font-size:1rem;color:#9ca3af;margin-left:8px;">(' + pctInt + '%)</span>' +
      '</span>' +
      '</div>' +
      '<div style="background:#374151;border-radius:4px;height:10px;overflow:hidden;">' +
      '<div class="tbf_' + uid + '" style="height:100%;background:' + color + ';border-radius:4px;"></div>' +
      '</div>' +
      '</div>';
  }

  return '<div data-cb="node" data-key="' + _esc(ckVal) + '" style="margin:0.75rem 0;padding:10px 14px;border:1px solid #e5e7eb;' +
    'border-radius:8px;background:#fafafa;">' +
    '<div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:6px;">' +
    '<span style="font-size:0.8rem;font-weight:600;color:#374151;">' +
    _esc(label) + modelHtml + '</span>' +
    '<span style="font-size:0.78rem;font-weight:700;color:' + color + ';">' +
    fmt(used) + ' / ' + fmt(total) + _esc(unitTxt) + ' (' + pctInt + '%)</span>' +
    '</div>' +
    '<div style="background:#e5e7eb;border-radius:4px;height:10px;overflow:hidden;">' +
    '<div style="width:' + _fixedStr(pctClamped, 1) + '%;height:100%;background:' + color + ';border-radius:4px;"></div>' +
    '</div>' +
    '</div>';
};

_RENDERERS['text_callout'] = function(b) {
  // Schema shape (atoms/schema.yaml): variant / title / description -> tinted note block (same palettes as web)
  if (b.text === undefined && (b.description !== undefined || b.title !== undefined || b.variant !== undefined)) {
    var pal = {
      info:    {bg: '#eff6ff', border: '#dbeafe', title: '#1e40af', body: '#1e3a8a'},
      success: {bg: '#f0fdf4', border: '#dcfce7', title: '#166534', body: '#14532d'},
      warning: {bg: '#fffbeb', border: '#fef3c7', title: '#92400e', body: '#78350f'},
      neutral: {bg: '#f9fafb', border: '#e5e7eb', title: '#374151', body: '#4b5563'}
    };
    var p = pal[b.variant] || pal.neutral;
    return '<div data-cb="node" data-key="' + _ckey(b.title, 'text_callout') + '" style="margin:0.5rem 0;padding:8px 12px;border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);background:' + p.bg + ';border:1px solid ' + p.border + ';">'
      + (b.title ? '<span style="font-weight:700;color:' + p.title + ';margin-right:6px;">' + _esc(b.title) + '</span>' : '')
      + '<span style="color:' + p.body + ';">' + _esc(b.description || '') + '</span></div>';
  }
  var text = b.text || '';
  var style = b.style || 'highlight';
  if (style === 'quote') {
    return '<blockquote data-cb="node" data-key="' + _ckey(b.title, 'text_callout') + '" style="border-left:4px solid #7c3aed;padding:12px 16px;margin:1rem 0;color:#4b5563;font-style:italic;background:#fafafa;border-radius:0 8px 8px 0;">' + _esc(text) + '</blockquote>';
  } else if (style === 'bold') {
    return '<div data-cb="node" data-key="' + _ckey(b.title, 'text_callout') + '" style="font-weight:700;color:#7c3aed;font-size:1.05rem;margin:0.75rem 0;">' + _esc(text) + '</div>';
  } else {
    return '<mark data-cb="node" data-key="' + _ckey(b.title, 'text_callout') + '" style="background:#fef9c3;color:#111827;padding:2px 6px;border-radius:4px;">' + _esc(text) + '</mark>';
  }
};

_RENDERERS['tag_block'] = function(b) {
  var tags = b.tags || [];
  var pillsHtml = '';
  for (var i = 0; i < tags.length; i++) {
    var tag = tags[i];
    var text, color, url;
    if (typeof tag === 'string') {
      text = tag; color = null; url = null;
    } else {
      text = tag.text || ''; color = tag.color || null; url = tag.url || null;
    }
    var bg = color || '#f3f4f6';
    var fg = color ? '#fff' : '#374151';
    var pill = '<span style="display:inline-flex;align-items:center;background:' + _esc(bg) + ';color:' + fg + ';font-size:0.78rem;font-weight:500;padding:4px 12px;border-radius:999px;white-space:nowrap;">' + _esc(text) + '</span>';
    if (url) {
      pillsHtml += '<a href="' + _esc(url) + '" style="text-decoration:none;">' + pill + '</a>';
    } else {
      pillsHtml += pill;
    }
  }
  return '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:0.5rem 0;">' + pillsHtml + '</div>';
};

_RENDERERS['variant_selector'] = function(b) {
  var name = _textLoose(b.name) || ('variant-' + _payloadUid(b));
  var label = _textLoose(b.label);
  var raw = (Array.isArray(b.items) && b.items.length) ? b.items : b.variants;
  var items = Array.isArray(raw) ? raw.slice(0, 100).filter(function(v) { return (v && typeof v === 'object' && !Array.isArray(v)) || _textLoose(v); }) : [];
  var def = _textLoose(b.default_value);
  var uid = 'vs-' + _payloadUid(b);
  var labelHtml = label ? '<div style="font-size:0.82rem;font-weight:600;color:var(--a2ui-ink,#374151);margin-bottom:8px;">' + _esc(label) + '</div>' : '';
  var style = '<style>'
    + '.' + uid + ' label{display:block;padding:10px 14px;border:1px solid #d1d5db;border-radius:8px;cursor:pointer;transition:border-color .15s,background .15s;background:#fff;}'
    + '.' + uid + ' label:has(input:checked){border-color:#1a73e8;background:#eff6ff;}'
    + '.' + uid + ' label:has(input:focus-visible){outline:2px solid #1a73e8;outline-offset:2px;}'
    + '.' + uid + ' label:has(input:disabled){opacity:0.4;cursor:not-allowed;}'
    + '.' + uid + ' label:hover{border-color:#9ca3af;}'
    + '.' + uid + ' input{position:absolute;opacity:0;width:0;height:0;}'
    + '</style>';
  var cards = '';
  var checkedDone = false;
  for (var i = 0; i < items.length; i++) {
    var v = items[i], val, title, desc, color, disabled;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      val = _textLoose(v.value);
      title = _firstText(v.title, v.label, v.value);
      desc = _textLoose(v.description);
      color = _safe_css(v.color, '');
      disabled = v.disabled === true;
    } else {
      val = title = _textLoose(v);
      desc = color = '';
      disabled = false;
    }
    var chk = '';
    if (!checkedDone && def && val === def) { chk = ' checked'; checkedDone = true; }
    var dot = color ? '<span aria-hidden="true" style="display:inline-block;width:12px;height:12px;border-radius:50%;background:' + color + ';margin-right:8px;vertical-align:middle;"></span>' : '';
    var descHtml = desc ? '<div style="font-size:0.75rem;color:var(--muted,#5f6368);margin-top:2px;">' + _esc(desc) + '</div>' : '';
    cards += '<label><input type="radio" name="' + _esc(name) + '" value="' + _esc(val) + '"' + chk + (disabled ? ' disabled' : '') + '>'
      + '<div style="font-size:0.85rem;font-weight:600;color:#111827;">' + dot + _esc(title) + '</div>' + descHtml + '</label>';
  }
  return style + '<div style="margin:0.75rem 0;">' + labelHtml
    + '<div class="' + uid + '" role="radiogroup" aria-label="' + _esc(label || name) + '" style="display:flex;flex-direction:column;gap:8px;">' + cards + '</div></div>';
};

_RENDERERS['shortcut_legend'] = function(b) {
  var title = b.title || '';
  var items = (Array.isArray(b.items) ? b.items : (Array.isArray(b.shortcuts) ? b.shortcuts : [])).filter(function(s) { return s && typeof s === 'object'; });

  var titleHtml = title ? (
    '<div style="font-size:0.8rem;font-weight:700;color:#374151;margin-bottom:10px;">' + _esc(title) + '</div>'
  ) : '';

  var rows = '';
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var keys = Array.isArray(item.keys) ? item.keys : [];
    var action = (item.action !== undefined && item.action !== null) ? item.action : (item.description || '');

    var kbdHtml = '';
    for (var k = 0; k < keys.length; k++) {
      kbdHtml += '<kbd style="display:inline-block;padding:2px 7px;border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);' +
        'border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);font-family:monospace;' +
        'font-size:0.78rem;color:#374151;box-shadow:0 1px 0 #d1d5db;">' + _esc(String(keys[k])) + '</kbd>';
    }

    rows += '<div style="display:flex;align-items:center;justify-content:space-between;' +
      'padding:6px 0;border-bottom:1px solid #f3f4f6;">' +
      '<span style="font-size:0.82rem;color:#374151;">' + _esc(String(action)) + '</span>' +
      '<div style="display:flex;gap:3px;align-items:center;">' + kbdHtml + '</div>' +
      '</div>';
  }

  return '<div style="margin:1rem 0;padding:12px 16px;border:1px solid #e5e7eb;' +
    'border-radius:8px;background:#fff;">' +
    titleHtml +
    rows +
    '</div>';
};

_RENDERERS['rating_summary_bar'] = function(b) {
  var average = (b.average !== undefined && b.average !== null) ? Number(b.average) : (Number(b.overall) || 0.0);
  var total = (b.total !== undefined && b.total !== null) ? Number(b.total) : (Number(b.total_reviews) || 0);
  var breakdown = b.breakdown;
  var accent = b.accent || '#f59e0b';

  if (!breakdown && b.distribution) {
    breakdown = [];
    for (var r = 5; r >= 1; r--) {
      breakdown.push({ stars: r, count: b.distribution[String(r)] || 0 });
    }
  }
  breakdown = (Array.isArray(breakdown) ? breakdown : []).filter(function(e) { return e && typeof e === 'object'; });

  var maxCount = 1;
  for (var i = 0; i < breakdown.length; i++) {
    var c = breakdown[i].count || 0;
    if (c > maxCount) maxCount = c;
  }

  function fmtComma(n) {
    var parts = String(n).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  var header = '<div style="display:flex;align-items:baseline;gap:8px;margin-bottom:12px;">' +
    '<span style="font-size:2rem;font-weight:700;color:#111827;">' + average.toFixed(1) + '</span>' +
    '<span style="font-size:0.85rem;color:var(--muted,#5f6368);">/ 5 · ' + fmtComma(total) + ' ratings</span>' +
    '</div>';

  var bars = '';
  for (var i = 0; i < breakdown.length; i++) {
    var entry = breakdown[i];
    var stars = (entry.stars !== undefined && entry.stars !== null) ? entry.stars : 0;
    var count = (entry.count !== undefined && entry.count !== null) ? entry.count : 0;
    var pct = total ? Math.round(count / total * 100) : 0;
    var width = Math.round(count / maxCount * 100);
    bars += '<div style="display:flex;align-items:center;gap:8px;">' +
      '<span style="font-size:0.78rem;color:#374151;width:2ch;text-align:right;">' + _esc(String(stars)) + '</span>' +
      '<span style="font-size:0.82rem;color:' + _esc(accent) + ';">★</span>' +
      '<div style="flex:1;height:8px;border-radius:100px;background:#f3f4f6;">' +
      '<div style="width:' + width + '%;height:100%;border-radius:100px;background:' + _esc(accent) + ';"></div>' +
      '</div>' +
      '<span style="font-size:0.75rem;color:var(--muted,#5f6368);width:3ch;text-align:right;">' + pct + '%</span>' +
      '</div>';
  }

  return '<div style="margin:1rem 0;padding:16px 18px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);' +
    'border-radius:12px;border-radius:var(--a2ui-radius,12px);background:#ffffff;background:var(--a2ui-surface,#ffffff);">' +
    header +
    '<div style="display:flex;flex-direction:column;gap:6px;">' + bars + '</div>' +
    '</div>';
};

// Was built against an older, unrelated field shape (metrics/tags/name/version/type/
// license/description/link) that shares no field with the current schema
// (name/provider/context_window/pricing/capabilities/accent) except `name` -- every other
// field silently rendered nothing (surface-parity debt). Ported from the web renderer's
// current, schema-correct design; alpha-hex suffix (e.g. accent+'14') is this codebase's
// established idiom for a translucent variant of a caller-supplied hex, matching
// follow_button/badge_showcase elsewhere in this file rather than a full rgba() conversion.
// 2026-09-27.
_RENDERERS['model_card'] = function(b) {
  var name = b.name || '';
  var provider = b.provider || '';
  var contextWin = b.context_window || '';
  var pricing = b.pricing || '';
  // Schema says capabilities are plain badge strings, but a common alternate shape sends
  // {label, supported} objects; String(obj) here stringified to the literal text
  // "[object Object]", losing every badge (surface-parity debt). Normalise explicitly.
  // 2026-09-27.
  var capabilities = (b.capabilities || []).map(function(c) {
    return (typeof c === 'string') ? c : (c.label || c.text || String(c));
  });
  var accent = b.accent || '#7c3aed';

  var providerHtml = provider ? '<span style="font-size:0.72rem;font-weight:600;color:' + _esc(accent) + ';text-transform:uppercase;letter-spacing:0.07em;">' + _esc(provider) + '</span>' : '';

  var metaItems = [];
  if (contextWin) metaItems.push(['context', contextWin]);
  if (pricing) metaItems.push(['pricing', pricing]);
  var metaHtml = metaItems.map(function(kv) {
    return '<div style="display:flex;flex-direction:column;gap:1px;">'
      + '<span style="font-size:0.68rem;color:var(--muted,#5f6368);text-transform:uppercase;letter-spacing:0.05em;">' + kv[0] + '</span>'
      + '<span style="font-size:0.82rem;font-weight:600;color:#374151;">' + _esc(kv[1]) + '</span></div>';
  }).join('');
  var metaWrap = metaItems.length ? '<div style="display:flex;gap:24px;margin-top:10px;padding-top:10px;border-top:1px solid #f3f4f6;">' + metaHtml + '</div>' : '';

  var badges = capabilities.map(function(cap) {
    return '<span style="font-size:0.72rem;padding:3px 8px;border-radius:100px;background:' + _esc(accent) + '14;color:' + _esc(accent) + ';border:1px solid ' + _esc(accent) + '4d;font-weight:500;">' + _esc(cap) + '</span>';
  }).join('');
  var badgesHtml = badges ? '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">' + badges + '</div>' : '';

  return '<div data-cb="node" data-key="' + _ckey(b.name, 'model_card') + '" style="margin:1rem 0;padding:16px 18px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);background:#ffffff;background:var(--a2ui-surface,#ffffff);">'
    + providerHtml
    + '<div style="font-size:1.1rem;font-weight:700;color:#111827;margin-top:2px;">' + _esc(name) + '</div>'
    + badgesHtml
    + metaWrap
    + '</div>';
};

_RENDERERS['conversation_snippet'] = function(b) {
  var accent     = (typeof b.accent === 'string' && /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(b.accent)) ? b.accent : '#1a73e8';

  function hexToRgba(hex_color, alpha) {
    var h = hex_color.replace(/^#/, '');
    if (h.length === 3) {
      h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    }
    var r = parseInt(h.substring(0, 2), 16);
    var g = parseInt(h.substring(2, 4), 16);
    var b = parseInt(h.substring(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  var user_bg = hexToRgba(accent, 0.10);
  var user_bd = hexToRgba(accent, 0.25);

  function bubble(label, text, align, bg, bd, label_color) {
    return '<div style="display:flex;flex-direction:column;'
      + 'align-items:' + (align === 'right' ? 'flex-end' : 'flex-start') + ';gap:4px;">'
      + '<span style="font-size:0.7rem;font-weight:600;color:' + _esc(label_color) + ';'
      + 'padding:0 4px;">' + _esc(label) + '</span>'
      + '<div style="max-width:80%;padding:10px 14px;border-radius:12px;border-radius:var(--a2ui-radius,12px);'
      + 'border:1px solid ' + bd + ';background:' + bg + ';font-size:0.86rem;'
      + 'color:#374151;line-height:1.5;white-space:pre-wrap;">' + _esc(text) + '</div>'
      + '</div>';
  }

  var key = (typeof _ckey === 'function') ? _ckey(b.user_label, 'conversation_snippet') : _esc(b.user_label || 'conversation_snippet');

  if (Array.isArray(b.messages) && b.messages.length) {
    var bubbles = '';
    for (var i = 0; i < b.messages.length; i++) {
      var msg = b.messages[i];
      if (!msg || typeof msg !== 'object') msg = {content: (msg === null || msg === undefined) ? '' : String(msg)};
      var role = msg.role || 'user';
      var isUser = role === 'user';
      var lbl = msg.label || (isUser ? 'You' : 'Assistant');
      var content = msg.content || '';
      var bBg = isUser ? user_bg : '#f9fafb';
      var bBd = isUser ? user_bd : '#e5e7eb';
      var bColor = isUser ? accent : '#6b7280';
      bubbles += bubble(lbl, content, isUser ? 'right' : 'left', bBg, bBd, bColor);
    }
    return '<div data-cb="node" data-key="' + key + '" style="margin:1rem 0;display:flex;flex-direction:column;gap:12px;">'
      + bubbles
      + '</div>';
  }

  var user_label = b.user_label !== undefined ? b.user_label : 'You';
  var user_text  = b.user !== undefined ? b.user : '';
  var ai_label   = b.ai_label !== undefined ? b.ai_label : 'Assistant';
  var ai_text    = b.response !== undefined ? b.response : '';

  return '<div data-cb="node" data-key="' + key + '" style="margin:1rem 0;display:flex;flex-direction:column;gap:12px;">'
    + bubble(user_label, user_text, 'right', user_bg, user_bd, accent)
    + bubble(ai_label, ai_text, 'left', '#f9fafb', '#e5e7eb', '#6b7280')
    + '</div>';
};

_RENDERERS['prompt_template'] = function(b) {
  var template = _textLoose(b.template);
  var accent = _safe_css(b.accent, '#7c3aed');
  var copyable = b.copyable !== false;
  var label = _textLoose(b.label);
  var title = _textLoose(b.title) || 'prompt template';
  var useCase = _textLoose(b.use_case);
  var variables = Array.isArray(b.variables) ? b.variables : [];
  var pid = 'pt_' + _payloadUid(b);
  var hm = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(accent);
  var slotBg;
  if (hm) {
    var h = hm[1];
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    slotBg = 'rgba(' + parseInt(h.substr(0, 2), 16) + ',' + parseInt(h.substr(2, 2), 16) + ',' + parseInt(h.substr(4, 2), 16) + ',0.1)';
  } else {
    slotBg = 'color-mix(in srgb, ' + accent + ' 10%, transparent)';
  }
  var highlighted = _esc(template).replace(/\{\{[^{}]+\}\}|\{[^{}]+\}/g, function(m) {
    return '<span style="background:' + slotBg + ';color:' + accent + ';font-weight:600;border-radius:3px;padding:0 3px;">' + m + '</span>';
  }).replace(/\n/g, '<br>');
  var labelHtml = label ? '<div style="font-size:0.72rem;font-weight:600;color:var(--muted,#5f6368);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px;">' + _esc(label) + '</div>' : '';
  var copyBtn = copyable ? '<button type="button" onclick="navigator.clipboard.writeText(document.getElementById(\'' + pid + '-src\').innerText)" '
    + 'style="padding:4px 10px;border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);'
    + 'background:#ffffff;background:var(--a2ui-surface,#ffffff);font-size:0.75rem;color:#5f6368;cursor:pointer;flex-shrink:0;">Copy</button>' : '';
  var useHtml = useCase ? '<span style="font-size:0.72rem;color:var(--muted,#5f6368);">' + _esc(useCase) + '</span>' : '';
  var right = (useHtml && copyBtn) ? '<span style="display:flex;align-items:center;gap:10px;">' + useHtml + copyBtn + '</span>' : (useHtml + copyBtn);
  var dbl = template.indexOf('{{') !== -1;
  var rows = '';
  var n = 0;
  for (var i = 0; i < variables.length; i++) {
    var v = variables[i];
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    var name = _textLoose(v.name), desc = _textLoose(v.description), ex = _textLoose(v.example);
    if (!(name || desc || ex)) continue;
    rows += '<tr' + (n % 2 === 0 ? '' : ' style="background:#f9fafb;"') + '>'
      + '<td style="padding:8px 10px;font-family:monospace;font-size:0.82rem;color:' + accent + ';white-space:nowrap;">' + (name ? _esc((dbl ? '{{' : '{') + name + (dbl ? '}}' : '}')) : '') + '</td>'
      + '<td style="padding:8px 10px;font-size:0.82rem;color:#374151;">' + _esc(desc) + '</td>'
      + '<td style="padding:8px 10px;font-size:0.78rem;color:#6b7280;font-style:italic;">' + _esc(ex) + '</td></tr>';
    n++;
  }
  var varsHtml = rows ? '<div style="padding:14px 16px;border-top:1px solid #e0e0e0;"><div style="font-size:0.72rem;font-weight:700;color:var(--muted,#5f6368);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px;">Variables</div>'
    + '<table style="width:100%;border-collapse:collapse;font-size:0.82rem;"><thead><tr style="background:#f3f4f6;">'
    + '<th scope="col" style="padding:7px 10px;text-align:left;font-size:0.75rem;color:#6b7280;">Variable</th>'
    + '<th scope="col" style="padding:7px 10px;text-align:left;font-size:0.75rem;color:#6b7280;">Description</th>'
    + '<th scope="col" style="padding:7px 10px;text-align:left;font-size:0.75rem;color:#6b7280;">Example</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '';
  return '<div data-cb="node" data-key="' + _ckey(b.label, 'prompt_template') + '" style="margin:1rem 0;">'
    + labelHtml
    + '<div style="border:1px solid #e0e0e0;border-radius:8px;overflow:hidden;">'
    + '<div style="display:flex;align-items:center;justify-content:space-between;padding:6px 12px;background:#f9fafb;border-bottom:1px solid #e0e0e0;">'
    + '<span style="font-size:0.72rem;color:var(--muted,#5f6368);font-family:monospace;">' + _esc(title) + '</span>'
    + right
    + '</div>'
    + '<pre id="' + pid + '-src" style="margin:0;padding:14px 16px;font-size:0.84rem;font-family:monospace;line-height:1.6;color:#374151;background:#fff;white-space:pre-wrap;word-break:break-word;">'
    + highlighted + '</pre>'
    + varsHtml
    + '</div></div>';
};

// === Animation atoms — GAS-native implementations ===
// All use CSS @keyframes or inline <script> vanilla JS. No external CDN required.

// Keep fallback only for atoms that genuinely need canvas/physics engines
function _animFallback(atomName, label) {
  return '<div style="border:1px dashed #d1d5db;border-radius:10px;padding:16px;margin:1rem 0;background:#fafafa;text-align:center;color:#9ca3af;font-size:0.82rem;">[' + atomName + ' — requires canvas/physics engine]' + (label ? '<br><strong style=\'color:#374151;\'>' + _esc(label) + '</strong>' : '') + '</div>';
}

// ── CSS @keyframes only ──────────────────────────────────────────────────────

_RENDERERS['sonar_pulse'] = function(atom) {
  var uid = 'sp-' + _payloadUid(atom);
  var COLORS = {critical: '#ef4444', success: '#34d399', info: '#38bdf8', warning: '#f59e0b'};
  var variant = atom.variant;
  var vkey = (typeof variant === 'string' && COLORS.hasOwnProperty(variant)) ? variant : 'critical';
  var color = _safe_css(atom.color, COLORS[vkey]);
  var active = atom.active !== false;
  var label = _firstText(atom.label, atom.title, atom.text);
  var body = _textLoose(atom.body);
  var SIZES = {sm: 60, md: 90, lg: 130};
  var sz = (typeof atom.size === 'string' && SIZES.hasOwnProperty(atom.size)) ? SIZES[atom.size] : 90;
  var dotR = Math.max(8, Math.floor(sz / 8));
  var sr = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;';
  var labelHtml = label ? '<span style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:' + (dotR - 1) + 'px;font-weight:700;color:' + color
    + ';z-index:2;white-space:nowrap;">' + _esc(label) + '</span>' : '';
  var bodyHtml = body ? '<div style="font-size:0.82rem;color:var(--muted,#5f6368);margin-top:10px;text-align:center;">' + _esc(body) + '</div>' : '';
  var ringsCss = '', ringsHtml = '';
  if (active) {
    ringsCss = '@keyframes ' + uid + '{0%{transform:scale(0.8);opacity:0.55;}100%{transform:scale(2.6);opacity:0;}}'
      + '@media (prefers-reduced-motion:reduce){.' + uid + '-r{animation:none!important;}}';
    for (var i = 0; i < 3; i++) {
      ringsHtml += '<div aria-hidden="true" class="' + uid + '-r" style="position:absolute;inset:0;border-radius:50%;border:2px solid ' + color + ';opacity:0;animation:' + uid + ' 3s ease-out ' + i + 's infinite;"></div>';
    }
  }
  return '<style>' + ringsCss + '</style>'
    + '<div data-cb="node" data-key="' + _ckey(atom.label, 'sonar_pulse') + '" style="display:flex;flex-direction:column;align-items:center;margin:1rem 0;">'
    + '<div style="position:relative;width:' + sz + 'px;height:' + sz + 'px;">'
    + ringsHtml
    + '<div aria-hidden="true" style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:' + (dotR * 2) + 'px;height:' + (dotR * 2) + 'px;border-radius:50%;background:' + color + ';'
    + 'box-shadow:0 0 ' + (dotR * 2) + 'px color-mix(in srgb,' + color + ' 53%,transparent);z-index:1;"></div>'
    + '<span style="' + sr + '">' + vkey + '</span>'
    + labelHtml
    + '</div>' + bodyHtml + '</div>';
};

_RENDERERS['typing_indicator'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var uid = _payloadUid(b);
  var name = _firstText(b.name, b.label, b.text, 'Agent');
  var variant = _textLoose(b.variant).toLowerCase();
  var isLight = variant === 'light';

  var bgDefault = isLight ? '#f1f5f9' : '#1e293b';
  var bg = _safe_css(b.bg, bgDefault);
  var dotDefault = isLight ? '#64748b' : '#617592';
  var dotCol = _safe_css(_firstText(b.color, b.accent), dotDefault);
  var textCol = isLight ? '#64748b' : '#617592';

  var initial = name.length > 0 ? Array.from(name)[0].toUpperCase() : 'A';
  var prefix = 'ti_' + uid;
  var ckVal = _firstText(b.name, 'typing_indicator');

  return '<style>' +
    '@keyframes ' + prefix + '_bounce{0%,80%,100%{transform:translateY(0);}40%{transform:translateY(-6px);}}' +
    '.' + prefix + '_dot{width:8px;height:8px;border-radius:50%;background:' + dotCol + ';display:inline-block;margin:0 2px;}' +
    '.' + prefix + '_dot:nth-child(1){animation:' + prefix + '_bounce 1.2s ease-in-out 0s infinite;}' +
    '.' + prefix + '_dot:nth-child(2){animation:' + prefix + '_bounce 1.2s ease-in-out 0.2s infinite;}' +
    '.' + prefix + '_dot:nth-child(3){animation:' + prefix + '_bounce 1.2s ease-in-out 0.4s infinite;}' +
    '@media (prefers-reduced-motion:reduce){.' + prefix + '_dot{animation:none!important;}}' +
    '</style>' +
    '<div data-cb="node" data-key="' + _esc(ckVal) + '" role="status" style="display:flex;align-items:flex-end;gap:8px;margin:1rem 0;">' +
    '<div style="width:32px;height:32px;border-radius:50%;background:' + dotCol + ';display:flex;align-items:center;justify-content:center;' +
    'font-size:13px;font-weight:700;color:#fff;flex-shrink:0;" aria-hidden="true">' + _esc(initial) + '</div>' +
    '<div style="display:flex;flex-direction:column;gap:3px;">' +
    '<span style="font-size:11px;color:' + textCol + ';font-weight:500;">' + _esc(name) + '</span>' +
    '<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;">is typing</span>' +
    '<div style="background:' + bg + ';border-radius:18px 18px 18px 4px;padding:12px 16px;display:inline-flex;align-items:center;gap:2px;">' +
    '<span class="' + prefix + '_dot" aria-hidden="true"></span>' +
    '<span class="' + prefix + '_dot" aria-hidden="true"></span>' +
    '<span class="' + prefix + '_dot" aria-hidden="true"></span>' +
    '</div>' +
    '</div>' +
    '</div>';
};

_RENDERERS['blur_fade_in'] = function(b) {
  // Schema's field is `body`; this read the non-existent `text`/`content`, so the
  // payload's actual body never appeared (surface-parity debt). 2026-09-27.
  var text = b.body || b.text || b.content || '';
  var title = b.title || '';
  var delay = parseFloat(b.delay || 0);
  var uid = Math.random().toString(36).substr(2, 6);
  return '<style>@keyframes bfi-' + uid + '{from{opacity:0;filter:blur(10px);transform:translateY(14px);}to{opacity:1;filter:blur(0);transform:translateY(0);}}</style>'
    + '<div style="margin:1rem 0;animation:bfi-' + uid + ' 0.9s ease-out ' + delay + 's both;">'
    + (title ? '<div style="font-size:1.1rem;font-weight:700;color:#111827;margin-bottom:8px;">' + _esc(title) + '</div>' : '')
    + (text ? '<div style="color:#374151;line-height:1.7;">' + _markdownToHtml(text) + '</div>' : '')
    + '</div>';
};

_RENDERERS['dot_grid_background'] = function(b) {
  var title = b.title || '';
  var text = b.text || b.content || '';
  var color = b.color || '#4f46e5';
  var bg = b.bg || '#0f172a';
  return '<div style="position:relative;border-radius:16px;overflow:hidden;padding:40px 32px;margin:1rem 0;background:' + _esc(bg) + ';background-image:radial-gradient(' + _esc(color) + '33 1.5px,transparent 1.5px);background-size:22px 22px;">'
    + (title ? '<div style="position:relative;z-index:1;font-size:1.25rem;font-weight:700;color:#fff;margin-bottom:10px;">' + _esc(title) + '</div>' : '')
    + (text ? '<div style="position:relative;z-index:1;color:rgba(255,255,255,0.8);line-height:1.7;">' + _markdownToHtml(text) + '</div>' : '')
    + '</div>';
};
_RENDERERS['pattern_background'] = _RENDERERS['dot_grid_background'];

_RENDERERS['animated_border_card'] = function(b) {
  var title = b.title || '';
  var text = b.text || b.content || b.body || '';
  var uid = Math.random().toString(36).substr(2, 6);
  return '<style>'
    + '.abc-' + uid + '{position:relative;border-radius:16px;padding:2px;margin:1rem 0;overflow-x:clip;}'
    + '.abc-' + uid + '::before{content:"";position:absolute;inset:-2px;border-radius:16px;background:conic-gradient(from 0deg,#4f46e5,#a855f7,#ec4899,#f59e0b,#4f46e5);z-index:0;animation:abc-spin-' + uid + ' 3s linear infinite;}'
    + '.abc-inner-' + uid + '{position:relative;z-index:1;background:#fff;border-radius:14px;padding:24px;}'
    + '@keyframes abc-spin-' + uid + '{to{transform:rotate(360deg);}}'
    + '</style>'
    + '<div data-cb="node" data-key="' + (b.title ? _esc(String(b.title)) : 'animated_border_card') + '" class="abc-' + uid + '"><div class="abc-inner-' + uid + '">'
    + (title ? '<div style="font-size:1rem;font-weight:700;color:#111827;margin-bottom:8px;">' + _esc(title) + '</div>' : '')
    + (text ? '<div style="color:#374151;font-size:0.9rem;line-height:1.6;">' + _markdownToHtml(text) + '</div>' : '')
    + '</div></div>';
};

_RENDERERS['aurora_background'] = function(b) {
  var title = b.title || '';
  var text = b.text || b.content || '';
  var uid = Math.random().toString(36).substr(2, 6);
  return '<style>'
    + '.aur-' + uid + '{position:relative;border-radius:20px;overflow:hidden;padding:44px 36px;margin:1rem 0;background:#060617;}'
    + '.aur-' + uid + '::before{content:"";position:absolute;width:360px;height:360px;top:-80px;left:-80px;border-radius:50%;background:radial-gradient(circle,#4f46e588,#a855f744);filter:blur(60px);animation:aur-a-' + uid + ' 9s ease-in-out infinite alternate;}'
    + '.aur-' + uid + '::after{content:"";position:absolute;width:300px;height:300px;bottom:-60px;right:-60px;border-radius:50%;background:radial-gradient(circle,#ec489944,#3b82f666);filter:blur(60px);animation:aur-a-' + uid + ' 9s ease-in-out infinite alternate-reverse;}'
    + '@keyframes aur-a-' + uid + '{from{transform:translate(0,0);}to{transform:translate(70px,50px);}}'
    + '</style>'
    + '<div class="aur-' + uid + '"><div style="position:relative;z-index:1;">'
    + (title ? '<div style="font-size:1.4rem;font-weight:800;color:#fff;margin-bottom:12px;">' + _esc(title) + '</div>' : '')
    + (text ? '<div style="color:rgba(255,255,255,0.82);line-height:1.75;">' + _markdownToHtml(text) + '</div>' : '')
    + '</div></div>';
};
_RENDERERS['ambient_gradient'] = _RENDERERS['aurora_background'];

_RENDERERS['card_stack'] = function(b) {
  var cards = b.cards || b.items || [];
  var title = b.title || (cards[0] && cards[0].title) || '';
  var text  = b.text  || (cards[0] && cards[0].text)  || '';
  var count = cards.length || b.count || 1;
  var uid = Math.random().toString(36).substr(2, 6);
  return '<style>'
    + '.cs-' + uid + '{position:relative;margin:1rem 0;padding-bottom:18px;}'
    + '.cs-bg2-' + uid + '{position:absolute;bottom:0;left:16px;right:16px;height:56px;background:#e5e7eb;border-radius:12px;}'
    + '.cs-bg1-' + uid + '{position:absolute;bottom:8px;left:8px;right:8px;height:56px;background:#f3f4f6;border-radius:12px;}'
    + '.cs-front-' + uid + '{position:relative;z-index:2;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:22px;box-shadow:0 4px 16px rgba(0,0,0,0.07);}'
    + '.cs-badge-' + uid + '{display:inline-block;margin-bottom:10px;background:#4f46e5;color:#fff;font-size:0.72rem;font-weight:700;padding:2px 10px;border-radius:20px;}'
    + '</style>'
    + '<div class="cs-' + uid + '">'
    + (count > 1 ? '<div class="cs-bg2-' + uid + '"></div><div class="cs-bg1-' + uid + '"></div>' : '')
    + '<div class="cs-front-' + uid + '">'
    + (count > 1 ? '<div class="cs-badge-' + uid + '">' + count + ' items</div>' : '')
    + (title ? '<div style="font-size:1rem;font-weight:700;color:#111827;margin-bottom:8px;">' + _esc(title) + '</div>' : '')
    + (text  ? '<div style="font-size:0.875rem;color:var(--muted,#5f6368);line-height:1.6;">' + _markdownToHtml(text) + '</div>' : '')
    + '</div></div>';
};
_RENDERERS['depth_stack'] = function(b) {
  function usable(v) {
    if (!Array.isArray(v)) return [];
    return v.filter(function(c) { return (c && typeof c === 'object' && !Array.isArray(c)) || _textLoose(c); });
  }
  var cards = usable(b.cards);
  if (!cards.length) cards = usable(b.items);
  if (!cards.length) return '<p style="opacity:0.6;font-size:0.85rem;">No cards supplied.</p>';
  var n = _numLoose(b.count);
  var count = n === null ? Math.min(50, cards.length) : Math.max(1, Math.min(50, Math.floor(n)));
  var items = cards.slice(0, count);
  var stackHtml = '';
  for (var i = items.length - 1; i >= 0; i--) {
    var card = items[i];
    var offset = i * 8;
    var scale = Math.max(40, 100 - i * 4);
    var opacity = Math.max(10, 100 - i * 15);
    var title = '', text = '';
    if (card && typeof card === 'object' && !Array.isArray(card)) {
      title = _firstText(card.title);
      text = _firstText(card.text, card.body);
    } else {
      text = _textLoose(card);
    }
    var k = _esc(title);
    stackHtml = '<div data-cb="tile" data-key="' + k + '" style="position:absolute;top:' + offset + 'px;left:' + offset + 'px;'
      + 'right:' + offset + 'px;padding:20px;border-radius:12px;border-radius:var(--a2ui-radius,12px);background:#ffffff;background:var(--a2ui-surface,#ffffff);'
      + 'border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);box-shadow:0 4px 12px rgba(0,0,0,0.08);'
      + 'transform:scale(' + (scale / 100) + ');opacity:' + (opacity / 100) + ';'
      + 'transform-origin:top center;z-index:' + (items.length - i) + ';">'
      + (title ? '<div data-cb="label" data-key="' + k + '" style="font-weight:700;color:#111827;">' + _esc(title) + '</div>' : '')
      + (text ? '<div style="font-size:0.875rem;color:var(--muted,#5f6368);">' + _markdownToHtml(text) + '</div>' : '')
      + '</div>' + stackHtml;
  }
  var height = 80 + items.length * 40;
  var hint = cards.length > items.length ? '<div style="font-size:0.72rem;color:var(--muted,#5f6368);margin-top:-1.4rem;margin-bottom:1rem;">' + cards.length + ' items</div>' : '';
  return '<div style="position:relative;height:' + height + 'px;margin:2rem 0;">' + stackHtml + '</div>' + hint;
};

_RENDERERS['shimmer_button'] = function(b) {
  var sid = 'sb-' + _payloadUid(b);
  var label = _firstText(b.label, b.text, b.title) || 'Click me';
  var href = _safe_href(b.href);
  var size = b.size;
  var accent = _safe_css(b.accent, '#38bdf8');
  var bg = _safe_css(b.background, '#1e293b');
  var speed = b.speed;
  var description = _textLoose(b.description);
  var DUR = {slow: '3s', normal: '1.8s', fast: '0.9s'};
  var SIZES = {sm: ['8px 18px', '0.82rem'], md: ['12px 28px', '0.92rem'], lg: ['16px 40px', '1.05rem']};
  var dur = (typeof speed === 'string' && DUR.hasOwnProperty(speed)) ? DUR[speed] : '1.8s';
  var ps = (typeof size === 'string' && SIZES.hasOwnProperty(size)) ? SIZES[size] : SIZES.md;
  var hm = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(accent);
  var hl;
  if (hm) {
    var h = hm[1];
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    hl = 'rgba(' + parseInt(h.substr(0, 2), 16) + ',' + parseInt(h.substr(2, 2), 16) + ',' + parseInt(h.substr(4, 2), 16) + ',0.5)';
  } else {
    hl = 'color-mix(in srgb, ' + accent + ' 50%, transparent)';
  }
  var tag = href ? 'a' : 'button';
  var hrefAttr = href ? ' href="' + _esc(href) + '" target="_top" rel="noopener"' : ' type="button"';
  var descHtml = description ? '<div style="margin-top:6px;font-size:0.78rem;color:var(--muted,#5f6368);">' + _esc(description) + '</div>' : '';
  return '<style>'
    + '@keyframes ' + sid + '-sw{0%{background-position:-200% center}100%{background-position:200% center}}'
    + '.' + sid + '{display:inline-block;padding:' + ps[0] + ';font-size:' + ps[1] + ';font-weight:600;'
    + 'color:#f1f5f9;border:1px solid rgba(255,255,255,0.14);border-radius:8px;cursor:pointer;'
    + 'background:linear-gradient(105deg,' + bg + ' 38%,' + hl + ' 50%,' + bg + ' 62%);'
    + 'background-size:200% auto;animation:' + sid + '-sw ' + dur + ' linear infinite;'
    + 'text-decoration:none;letter-spacing:0.01em;}'
    + '@media (prefers-reduced-motion:reduce){.' + sid + '{animation:none;}}'
    + '</style>'
    + '<div data-cb="node" data-key="' + _ckey(b.label, 'shimmer_button') + '" style="margin:1rem 0;">'
    + '<' + tag + hrefAttr + ' class="' + sid + '">' + _esc(label) + '</' + tag + '>'
    + descHtml + '</div>';
};

_RENDERERS['glow_button'] = function(atom) {
  var uid = 'gb-' + _payloadUid(atom);
  var label = _firstText(atom.label, atom.text, atom.title) || 'Button';
  var st = atom.state;
  var state = (st === 'disabled' || st === 'fired') ? st : 'ready';
  var href = state === 'disabled' ? '' : _safe_href(atom.href);
  var colorR = _safe_css(atom.color_ready, _safe_css(atom.color, '#38bdf8'));
  var colorF = _safe_css(atom.color_fired, '#34d399');
  var desc = _textLoose(atom.description);
  var SIZES = {sm: ['12px 22px', '13px'], md: ['14px 28px', '15px'], lg: ['18px 36px', '17px']};
  var ps = (typeof atom.size === 'string' && SIZES.hasOwnProperty(atom.size)) ? SIZES[atom.size] : SIZES.md;
  function mix(c, p) { return 'color-mix(in srgb,' + c + ' ' + p + '%,transparent)'; }
  var bg, shadow, cursor, textColor, pulse;
  if (state === 'disabled') {
    bg = '#374151'; shadow = '0 0 0 transparent'; cursor = 'not-allowed'; textColor = '#6b7280'; pulse = '';
  } else if (state === 'fired') {
    bg = '#0f2e1e'; cursor = 'default'; textColor = colorF;
    shadow = '0 0 16px ' + colorF + ', 0 0 32px ' + mix(colorF, 27);
    pulse = '@keyframes ' + uid + '-pulse{0%,100%{box-shadow:' + shadow + ';}50%{box-shadow:0 0 8px ' + mix(colorF, 53) + ';}}'
      + '.' + uid + '{animation:' + uid + '-pulse 1.8s ease-in-out infinite;}';
  } else {
    bg = '#0c1e2e'; cursor = 'pointer'; textColor = colorR;
    shadow = '0 0 14px ' + colorR + ', 0 0 28px ' + mix(colorR, 27);
    pulse = '@keyframes ' + uid + '-pulse{0%,100%{box-shadow:' + shadow + ';}50%{box-shadow:0 0 6px ' + mix(colorR, 40) + ';}}'
      + '.' + uid + '{animation:' + uid + '-pulse 2.4s ease-in-out infinite;}';
  }
  var descHtml = desc ? '<div style="font-size:12px;color:var(--muted,#5f6368);margin-top:6px;text-align:center;">' + _esc(desc) + '</div>' : '';
  var openTag, closeTag;
  if (href) { openTag = '<a href="' + _esc(href) + '" target="_top" rel="noopener" class="' + uid + '">'; closeTag = '</a>'; }
  else if (state === 'disabled') { openTag = '<button type="button" disabled class="' + uid + '">'; closeTag = '</button>'; }
  else { openTag = '<button type="button" class="' + uid + '">'; closeTag = '</button>'; }
  return '<style>'
    + '.' + uid + '{display:inline-block;background:' + bg + ';color:' + textColor + ';font-size:' + ps[1] + ';font-weight:600;padding:' + ps[0] + ';border-radius:8px;'
    + 'border:1px solid ' + mix(textColor, 27) + ';box-shadow:' + shadow + ';cursor:' + cursor + ';text-decoration:none;transition:box-shadow 0.2s;}'
    + pulse
    + '@media (prefers-reduced-motion:reduce){.' + uid + '{animation:none;}}'
    + '</style>'
    + '<div data-cb="node" data-key="' + _ckey(atom.label, 'glow_button') + '" style="margin:1rem 0;display:inline-block;">'
    + openTag + _esc(label) + closeTag + descHtml + '</div>';
};

_RENDERERS['gradient_text'] = function(b) {
  var text = b.text !== undefined ? b.text : (b.label !== undefined ? b.label : (b.title !== undefined ? b.title : ''));
  var from_color = _safe_css(b['from'], '#4f46e5');
  var to_color = _safe_css(b['to'], '#a855f7');
  var size = _safe_css(b.size, '2rem');
  var validTags = ['span', 'div', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'em'];
  var tag = (b.tag && validTags.indexOf(b.tag) !== -1) ? b.tag : 'span';
  var bgGradient = b.gradient ? _esc(b.gradient) : ('linear-gradient(135deg,' + _esc(from_color) + ',' + _esc(to_color) + ')');
  var style = 'background:' + bgGradient + ';'
            + '-webkit-background-clip:text;-webkit-text-fill-color:transparent;'
            + 'background-clip:text;font-size:' + _esc(size) + ';font-weight:800;display:inline-block;';
  var keyVal = b.text !== undefined ? b.text : text;
  return '<' + _esc(tag) + ' data-cb="node" data-key="' + _ckey(keyVal, 'gradient_text') + '" style="' + style + '">' + _esc(text) + '</' + _esc(tag) + '>';
};

_RENDERERS['glitch_text'] = function(b) {
  var text = _firstText(b.text, b.title, b.label);
  var size = _safe_css(b.size, '2rem');
  var uid = 'gl-' + _payloadUid(b);
  return '<style>'
    + '.' + uid + '{position:relative;font-size:' + size + ';font-weight:800;color:#0b8092;display:inline-block;letter-spacing:0.04em;}'
    + '.' + uid + '::before{content:attr(data-t);position:absolute;top:0;left:-2px;color:#f43f5e;clip-path:polygon(0 0,100% 0,100% 38%,0 38%);animation:' + uid + '-a 3.5s infinite;}'
    + '.' + uid + '::after{content:attr(data-t);position:absolute;top:0;left:2px;color:#3b82f6;clip-path:polygon(0 62%,100% 62%,100% 100%,0 100%);animation:' + uid + '-b 3.5s infinite;}'
    + '@keyframes ' + uid + '-a{0%,88%,100%{transform:none;}89%{transform:translateX(-3px);}92%{transform:translateX(3px);}95%{transform:translateX(-1px);}}'
    + '@keyframes ' + uid + '-b{0%,88%,100%{transform:none;}89%{transform:translateX(3px);}92%{transform:translateX(-3px);}95%{transform:translateX(1px);}}'
    + '@media (prefers-reduced-motion:reduce){.' + uid + '::before,.' + uid + '::after{animation:none;}}'
    + '</style>'
    + '<div data-cb="node" data-key="' + _ckey(b.text, 'glitch_text') + '" style="margin:1rem 0;"><span class="' + uid + '" data-t="' + _esc(text) + '">' + _esc(text) + '</span></div>';
};

_RENDERERS['neon_glow'] = function(b) {
  var text = b.text || b.title || b.label || '';
  var color = b.color || '#22d3ee';
  var size  = b.size  || '2rem';
  var uid = Math.random().toString(36).substr(2, 6);
  return '<style>'
    + '.ng-' + uid + '{font-size:' + _esc(size) + ';font-weight:800;color:' + _esc(color) + ';text-shadow:0 0 8px ' + _esc(color) + ',0 0 24px ' + _esc(color) + ';animation:ng-pulse-' + uid + ' 2.2s ease-in-out infinite alternate;display:inline-block;}'
    + '@keyframes ng-pulse-' + uid + '{from{text-shadow:0 0 4px ' + _esc(color) + ',0 0 10px ' + _esc(color) + ';}to{text-shadow:0 0 10px ' + _esc(color) + ',0 0 32px ' + _esc(color) + ',0 0 64px ' + _esc(color) + ';opacity:0.88;}}'
    + '</style>'
    + '<div data-cb="node" data-key="' + _ckey(b.text, 'neon_glow') + '" style="background:#090909;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:28px;text-align:center;margin:1rem 0;"><span class="ng-' + uid + '">' + _esc(text) + '</span></div>';
};

_RENDERERS['skeleton_stage_card'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  return '<style>@keyframes sk-' + uid + '{0%,100%{opacity:0.4;}50%{opacity:1;}}</style>'
    + '<div style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:20px;margin:1rem 0;background:#ffffff;background:var(--a2ui-surface,#ffffff);">'
    + ['100%','80%','90%','60%'].map(function(w, i) {
        return '<div style="height:' + (i===0?'18px':'13px') + ';width:' + w + ';background:#e5e7eb;border-radius:6px;margin-bottom:10px;animation:sk-' + uid + ' 1.4s ease-in-out ' + (i*0.15) + 's infinite;"></div>';
      }).join('')
    + '</div>';
};

_RENDERERS['svg_path_draw'] = function(b) {
  var color = b.color || '#4f46e5';
  var dur = (b.duration !== undefined && b.duration !== null) ? Number(b.duration) : 1.5;
  var label = b.label || b.title || '';
  var labelHtml = label ? (
    '<div style="font-size:0.8rem;color:var(--muted,#5f6368);text-align:center;margin-top:4px;">' + _esc(label) + '</div>'
  ) : '';

  var uid = _payloadUid(b);

  var width = (b.width !== undefined && b.width !== null) ? parseInt(b.width, 10) : 3;
  var shape = b.shape || 'arrow';

  var shapes = {
    check: { d: 'M 20 55 L 42 78 L 80 28', len: 80, vb: '0 0 100 100', w: 160, h: 160 },
    arrow: { d: 'M 10 50 L 80 50 M 55 25 L 80 50 L 55 75', len: 120, vb: '0 0 100 100', w: 160, h: 160 },
    circle: { d: 'M 50 10 A 40 40 0 1 1 49.9 10', len: 252, vb: '0 0 100 100', w: 160, h: 160 },
    zigzag: { d: 'M 10 50 L 30 20 L 50 80 L 70 20 L 90 50', len: 180, vb: '0 0 100 100', w: 160, h: 160 },
    infinity: { d: 'M 50 50 C 30 20 10 35 10 50 C 10 65 30 80 50 50 C 70 20 90 35 90 50 C 90 65 70 80 50 50', len: 240, vb: '0 0 100 100', w: 160, h: 160 }
  };

  var info = shapes[shape] || shapes.arrow;
  var d = b.path || info.d;
  var plen = info.len;
  var vb = info.vb;
  var w = info.w;
  var h = info.h;

  var durStr = (dur % 1 === 0) ? dur.toFixed(1) : String(dur);
  var sid = 'sp_' + uid;
  var nodeKey = _ckey(b.label, 'svg_path_draw');
  var ariaLabel = _esc(label || 'Path drawing animation');

  return '<style>@keyframes ' + sid + '{from{stroke-dashoffset:' + plen + '}to{stroke-dashoffset:0}}.' +
    sid + '{stroke-dasharray:' + plen + ';stroke-dashoffset:' + plen + ';animation:' + sid + ' ' + durStr + 's ease-out forwards;}</style>' +
    '<div data-cb="node" data-key="' + nodeKey + '" style="display:flex;flex-direction:column;align-items:center;margin:1rem 0;">' +
    '<svg role="img" aria-label="' + ariaLabel + '" viewBox="' + vb + '" width="' + w + '" height="' + h + '" fill="none" ' +
    'stroke="' + _esc(color) + '" stroke-width="' + width + '" stroke-linecap="round" stroke-linejoin="round">' +
    '<path class="' + sid + '" d="' + _esc(d) + '"/>' +
    '</svg>' +
    labelHtml +
    '</div>';
};

// 2026-08-24, redesigned 2026-08-24: agent_sketchpad -- a composite
// multi-shape canvas, for an agent to build ONE coherent picture across
// multiple real updates (designed for a2a_counterpart/agui_adapter.py's
// real streaming use case, but a generic real atom, not specific to
// A2A). Every re-render (this catalogue's model is always full
// re-render, never incremental DOM patching) draws all elements except
// the LAST as already-complete (dashoffset 0, no animation); only the
// newest element gets the real draw-in animation -- a stateless rule,
// no memory of prior renders needed. Redesigned from path-only strokes
// to general SVG primitives (with fill) to match what a real freeform
// tool-calling loop actually produces (streaming-testbench's demos/
// sketch/sketch_agent.py) -- see _validateSketchpadElement below, a
// direct port of that module's own validate_svg_fragment (same
// allowlist, mirrored in renderers/web_article.py's Python renderer too
// -- see that file for the GAS/Python parity test).
var _SKETCHPAD_ALLOWED_TAGS = {
  circle: true, ellipse: true, rect: true, line: true,
  polyline: true, polygon: true, path: true, g: true,
};
var _SKETCHPAD_ALLOWED_ATTRS = {
  cx: true, cy: true, r: true, rx: true, ry: true, x: true, y: true,
  width: true, height: true, x1: true, y1: true, x2: true, y2: true,
  points: true, d: true, fill: true, stroke: true, 'stroke-width': true,
  opacity: true, 'fill-opacity': true, 'stroke-opacity': true,
  'stroke-linecap': true, 'stroke-linejoin': true, transform: true,
};
var _SKETCHPAD_SAFE_VALUE = /^[A-Za-z0-9#.,\-\s()%]*$/;

// Hand-rolled, dependency-free tag/attribute parser -- GAS's own
// XmlService (and any real DOM/XML parser) is unavailable in the plain-
// JS contexts this renderer ALSO runs in unmodified: the MCP Apps
// bundle, and this repo's own Node test harness (see
// tests/test_agent_sketchpad.py's own "global.window = global" driver).
// Deliberately rejects any real text content (SVG shape elements never
// need it here) and any trailing unparsed characters -- both are just
// more injection surface for no real benefit to this atom.
function _sketchpadParseTag(s, pos) {
  while (pos < s.length && /\s/.test(s[pos])) pos++;
  var m = /^<([a-zA-Z][a-zA-Z0-9]*)/.exec(s.slice(pos));
  if (!m) return null;
  var tag = m[1];
  pos += m[0].length;
  var attrs = {};
  while (true) {
    while (pos < s.length && /\s/.test(s[pos])) pos++;
    if (s.slice(pos, pos + 2) === '/>') return { tag: tag, attrs: attrs, children: [], pos: pos + 2 };
    if (s[pos] === '>') { pos++; break; }
    var am = /^([a-zA-Z][a-zA-Z0-9-]*)\s*=\s*"([^"]*)"|^([a-zA-Z][a-zA-Z0-9-]*)\s*=\s*'([^']*)'/.exec(s.slice(pos));
    if (!am) return null; // stray/unquoted/malformed attribute text -- reject
    var name = (am[1] || am[3]).toLowerCase();
    var value = am[2] !== undefined ? am[2] : am[4];
    attrs[name] = value;
    pos += am[0].length;
  }
  var closeTag = '</' + tag + '>';
  var children = [];
  while (true) {
    while (pos < s.length && /\s/.test(s[pos])) pos++;
    if (s.slice(pos, pos + closeTag.length) === closeTag) {
      return { tag: tag, attrs: attrs, children: children, pos: pos + closeTag.length };
    }
    if (s[pos] !== '<') return null; // real text content is never valid here
    var child = _sketchpadParseTag(s, pos);
    if (!child) return null;
    children.push(child);
    pos = child.pos;
  }
}

function _validateSketchpadSubtree(el) {
  if (!_SKETCHPAD_ALLOWED_TAGS[el.tag]) return false;
  for (var name in el.attrs) {
    if (!_SKETCHPAD_ALLOWED_ATTRS[name] || !_SKETCHPAD_SAFE_VALUE.test(el.attrs[name])) return false;
  }
  for (var i = 0; i < el.children.length; i++) {
    if (!_validateSketchpadSubtree(el.children[i])) return false;
  }
  return true;
}

function _sketchpadSerialize(el) {
  var out = '<' + el.tag;
  for (var name in el.attrs) out += ' ' + name + '="' + _esc(el.attrs[name]) + '"';
  if (el.children.length === 0) return out + '/>';
  out += '>';
  for (var i = 0; i < el.children.length; i++) out += _sketchpadSerialize(el.children[i]);
  return out + '</' + el.tag + '>';
}

// Real, defensive validation -- never trusts `element` as pre-cleaned
// just because the calling agent already validates its own output
// (streaming-testbench's sketch_agent.py); this atom is a generic
// a2uicatalog atom, reachable from any caller. Mirrors the same
// allowlist as renderers/web_article.py's Python renderer (see that
// file's GAS/Python parity test) and the origin implementation
// (sketch_agent.py's own validate_svg_fragment). Returns the parsed
// element (a plain {tag, attrs, children} tree, not yet serialized --
// the caller may still set draw-in-animation attrs on it) if `fragment`
// is exactly ONE element (nesting allowed under <g>) built entirely
// from the allowlist, with no trailing content, else null.
function _validateSketchpadElement(fragment) {
  if (fragment.length > 4096) return null; // resource-exhaustion defense, checked before parsing -- see the Python renderer's own note
  var parsed = _sketchpadParseTag(fragment, 0);
  if (!parsed) return null;
  if (/\S/.test(fragment.slice(parsed.pos))) return null; // trailing content after the one element
  if (!_validateSketchpadSubtree(parsed)) return null;
  return parsed;
}

_RENDERERS['agent_sketchpad'] = function(b) {
  var strokes = Array.isArray(b.strokes) ? b.strokes : [];
  var viewBox = b.viewBox || '0 0 400 200';
  var label = b.label || '';
  var uid = Math.random().toString(36).substr(2, 6);
  var lastIdx = strokes.length - 1;
  var elements = '';
  for (var i = 0; i < strokes.length; i++) {
    if (i >= 250) { elements += '<!-- agent_sketchpad: element ' + i + ' skipped, over the 250-element cap -->'; break; }
    var s = strokes[i];
    var raw = (s && typeof s.element === 'string') ? s.element : '';
    var el = raw ? _validateSketchpadElement(raw) : null;
    if (!el) { elements += '<!-- agent_sketchpad: element ' + i + ' skipped, failed validation -->'; continue; }
    var k = (s && (s.id || s.label || s.title)) || String(i);
    el.attrs['data-cb'] = 'link';
    el.attrs['data-key'] = k;
    if (i === lastIdx) {
      el.attrs['stroke-dasharray'] = '1000';
      el.attrs['stroke-dashoffset'] = '1000';
      el.attrs.style = 'animation:sketch-draw-' + uid + ' 1.2s ease-out forwards;';
    }
    elements += _sketchpadSerialize(el);
  }
  return '<div style="margin:1rem 0;">'
    + '<style>@keyframes sketch-draw-' + uid + '{to{stroke-dashoffset:0;}}</style>'
    + (label ? '<div style="font-size:0.85rem;font-weight:600;color:var(--muted,#5f6368);margin-bottom:8px;">' + _esc(label) + '</div>' : '')
    + '<svg viewBox="' + _esc(viewBox) + '" role="img" aria-label="' + _esc(label || 'Agent sketchpad drawing') + '" style="width:100%;height:auto;border:1px solid #e5e7eb;border-radius:8px;" xmlns="http://www.w3.org/2000/svg">'
    + elements
    + '</svg></div>';
};

// ── Inline JS atoms ──────────────────────────────────────────────────────────

_RENDERERS['typewriter_text'] = function(b) {
  var text = _firstText(b.text, b.content, b.label);
  var size = _safe_css(b.size, '28px');
  var weight = _safe_css(b.weight, '700');
  var color = _safe_css(b.color, '#1a1a1a');
  var speed = b.speed;
  var cursor = b.cursor !== false;
  var delay = b.delay;
  if (!(typeof delay === 'string' && /^[0-9]{1,4}(\.[0-9]{1,3})?(s|ms)$/.test(delay))) delay = '0s';
  var tid = 'tw-' + _payloadUid(b);
  var cps = Array.from(text);
  var chars = Math.max(1, cps.length);
  var typing = chars <= 30 && text.indexOf('\n') === -1 && text.indexOf('\r') === -1 && cps.every(function(c) { return c.codePointAt(0) < 0x2E80; });
  var PER = {slow: 12, normal: 7, fast: 4};
  var per = (typeof speed === 'string' && PER.hasOwnProperty(speed)) ? PER[speed] : 7;
  var sn = _numLoose(speed);
  if (sn !== null) per = sn >= 90 ? 12 : (sn <= 25 ? 4 : 7);
  var tenths = Math.floor((chars * per + 5) / 10);
  var dur = Math.floor(tenths / 10) + '.' + (tenths % 10) + 's';
  var cursorCss = (cursor && typing) ? '.' + tid + '::after{content:"|";animation:' + tid + '-blink 0.75s step-end infinite;color:' + color + ';margin-left:2px;}'
    + '@keyframes ' + tid + '-blink{0%,100%{opacity:1}50%{opacity:0}}' : '';
  var rule = typing
    ? '.' + tid + '{display:inline-block;overflow:hidden;white-space:nowrap;width:0;animation:' + tid + '-type ' + dur + ' steps(' + chars + ',end) forwards;animation-delay:' + delay + ';}'
      + '@keyframes ' + tid + '-type{to{width:' + chars + 'ch}}'
    : '.' + tid + '{display:block;white-space:pre-wrap;overflow-wrap:anywhere;}';
  return '<style>'
    + rule + cursorCss
    + '@media (prefers-reduced-motion:reduce){.' + tid + '{animation:none;width:auto;white-space:pre-wrap;overflow:visible;}.' + tid + '::after{animation:none;}}'
    + '</style>'
    + '<div data-cb="node" data-key="' + _ckey(b.text, 'typewriter_text') + '" style="margin:1rem 0;font-size:' + size + ';font-weight:' + weight + ';'
    + 'color:' + color + ';line-height:1.2;font-family:monospace;">'
    + '<span class="' + tid + '">' + _esc(text) + '</span>'
    + '</div>';
};
_RENDERERS['typewriter'] = function(b) {
  var text  = b.text || b.content || b.label || '';
  var speed = parseInt(b.speed || 38, 10);
  var uid = Math.random().toString(36).substr(2, 6);
  return '<div data-cb="node" data-key="' + _ckey(b.text, 'typewriter_text') + '" style="border:1px solid #374151;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:16px;margin:1rem 0;background:#1e1e2e;">'
    + '<style>@keyframes blink-' + uid + '{0%,100%{opacity:1;}50%{opacity:0;}}</style>'
    + '<pre id="tw-' + uid + '" data-text="' + _esc(text) + '" style="margin:0;font-family:\'Courier New\',monospace;font-size:0.875rem;color:#4365d6;white-space:pre-wrap;line-height:1.6;min-height:1.4em;"></pre>'
    + '<span id="twc-' + uid + '" style="display:inline-block;width:2px;height:1em;background:#a855f7;vertical-align:text-bottom;animation:blink-' + uid + ' 1s step-end infinite;margin-left:2px;"></span>'
    + '<script>(function(){'
    + 'var el=document.getElementById("tw-' + uid + '");'
    + 'var t=el.getAttribute("data-text");var i=0;'
    + 'function next(){if(i<t.length){el.textContent+=t[i++];setTimeout(next,' + speed + ');}else{var c=document.getElementById("twc-' + uid + '");if(c)c.style.display="none";}}'
    + 'next();'
    + '})();<\/script>'
    + '</div>';
};

_RENDERERS['animated_counter'] = function(b) {
  var end   = parseFloat(b.value !== undefined ? b.value : (b.end !== undefined ? b.end : 0));
  var start = parseFloat(b.start !== undefined ? b.start : 0);
  var dur   = parseInt(b.duration || 1600, 10);
  var pre   = b.prefix || '';
  var suf   = b.suffix || '';
  var label = b.label || b.title || '';
  var dec   = b.decimals !== undefined ? parseInt(b.decimals, 10) : (String(end).indexOf('.') > -1 ? String(end).split('.')[1].length : 0);
  var uid = Math.random().toString(36).substr(2, 6);
  return '<div id="ac-wrap-' + uid + '" style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:28px;margin:1rem 0;text-align:center;background:#ffffff;background:var(--a2ui-surface,#ffffff);">'
    + '<div id="ac-' + uid + '" style="font-size:2.6rem;font-weight:800;color:#1f2937;">' + _esc(pre) + start.toFixed(dec) + _esc(suf) + '</div>'
    + (label ? '<div style="font-size:0.85rem;color:var(--muted,#5f6368);margin-top:6px;font-weight:500;">' + _esc(label) + '</div>' : '')
    + '<script>(function(){'
    + 'var el=document.getElementById("ac-' + uid + '");'
    + 'var wrap=document.getElementById("ac-wrap-' + uid + '");'
    + 'var s=' + start + ',e=' + end + ',d=' + dur + ',dec=' + dec + ';'
    + 'var pre="' + _escJs(pre) + '",suf="' + _escJs(suf) + '";'
    + 'var done=false;'
    + 'function run(){if(done)return;done=true;var t0=null;'
    + 'function step(ts){if(!t0)t0=ts;var p=Math.min((ts-t0)/d,1);var ease=p<0.5?2*p*p:1-Math.pow(-2*p+2,2)/2;'
    + 'el.textContent=pre+(s+(e-s)*ease).toFixed(dec)+suf;if(p<1)requestAnimationFrame(step);}'
    + 'requestAnimationFrame(step);}'
    + 'if("IntersectionObserver" in window){new IntersectionObserver(function(es,ob){if(es[0].isIntersecting){run();ob.disconnect();}},{threshold:0.3}).observe(wrap);}else{run();}'
    + '})();<\/script>'
    + '</div>';
};
_RENDERERS['live_metric'] = _RENDERERS['animated_counter'];
_RENDERERS['number_odometer'] = _RENDERERS['animated_counter'];

_RENDERERS['countdown_timer'] = function(b) {
  var target = b.target_date || b.target || '';
  var label  = b.label || b.title || '';
  var uid = Math.random().toString(36).substr(2, 6);
  if (!target) {
    return '<div data-cb="node" data-key="' + _ckey(b.label, 'countdown_timer') + '" style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:20px;margin:1rem 0;text-align:center;background:#ffffff;background:var(--a2ui-surface,#ffffff);">'
      + (label ? '<div style="font-size:0.78rem;font-weight:600;color:var(--muted,#5f6368);text-transform:uppercase;letter-spacing:0.08em;margin-bottom:10px;">⏱ ' + _esc(label) + '</div>' : '')
      + '<div id="cd-' + uid + '" style="font-size:2.2rem;font-weight:800;color:#1f2937;font-family:monospace;">00:00:00</div>'
      + '<script>(function(){var s=0,el=document.getElementById("cd-' + uid + '");setInterval(function(){s++;var h=Math.floor(s/3600),m=Math.floor((s%3600)/60),sec=s%60;el.textContent=[h,m,sec].map(function(n){return n<10?"0"+n:n}).join(":");},1000);})();<\/script>'
      + '</div>';
  }
  return '<div style="border:1px solid #e5e7eb;border-radius:12px;padding:22px;margin:1rem 0;background:#fff;">'
    + (label ? '<div style="font-size:0.78rem;font-weight:600;color:var(--muted,#5f6368);text-transform:uppercase;letter-spacing:0.08em;text-align:center;margin-bottom:16px;">' + _esc(label) + '</div>' : '')
    + '<div style="display:flex;justify-content:center;gap:12px;">'
    + ['days','hrs','min','sec'].map(function(u) {
        return '<div style="text-align:center;min-width:60px;background:#f9fafb;border-radius:10px;padding:12px 8px;">'
          + '<div id="cd-' + uid + '-' + u + '" style="font-size:1.9rem;font-weight:800;color:#1f2937;font-family:monospace;line-height:1;">--</div>'
          + '<div style="font-size:0.68rem;color:var(--muted,#5f6368);font-weight:700;margin-top:4px;text-transform:uppercase;letter-spacing:0.06em;">' + u + '</div>'
          + '</div>';
      }).join('')
    + '</div>'
    + '<script>(function(){'
    + 'var end=new Date("' + _escJs(target) + '").getTime();'
    + 'function set(id,v){var el=document.getElementById(id);if(el)el.textContent=v<10?"0"+v:v;}'
    + 'function tick(){var diff=Math.max(end-Date.now(),0);'
    + 'set("cd-' + uid + '-days",Math.floor(diff/86400000));'
    + 'set("cd-' + uid + '-hrs",Math.floor((diff%86400000)/3600000));'
    + 'set("cd-' + uid + '-min",Math.floor((diff%3600000)/60000));'
    + 'set("cd-' + uid + '-sec",Math.floor((diff%60000)/1000));'
    + 'if(diff>0)setTimeout(tick,1000);}'
    + 'tick();'
    + '})();<\/script>'
    + '</div>';
};
_RENDERERS['deadline_ticker'] = _RENDERERS['countdown_timer'];

_RENDERERS['encrypted_reveal'] = function(b) {
  var text  = b.text || b.content || b.label || '';
  var title = b.title || '';
  var uid = Math.random().toString(36).substr(2, 6);
  return '<div data-cb="node" data-key="' + _ckey(undefined, 'encrypted_reveal') + '" style="border:1px solid #1f2937;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:20px;margin:1rem 0;background:#0f172a;">'
    + (title ? '<div style="font-size:0.75rem;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:0.1em;margin-bottom:10px;">' + _esc(title) + '</div>' : '')
    + '<div id="er-' + uid + '" data-text="' + _esc(text) + '" style="font-family:\'Courier New\',monospace;font-size:1.05rem;font-weight:600;color:#22d3ee;line-height:1.6;min-height:1.5em;cursor:pointer;" title="click to reveal"></div>'
    + '<div style="font-size:0.7rem;color:#475569;margin-top:8px;">↑ click to reveal</div>'
    + '<script>(function(){'
    + 'var el=document.getElementById("er-' + uid + '");'
    + 'var target=el.getAttribute("data-text");'
    + 'var chars="!<>-_\\/[]{}=+*^?#@";var itr=0,iv,done=false;'
    + 'function scramble(){el.textContent=target.split("").map(function(c,i){return c===" "?" ":(i<Math.floor(itr)?target[i]:chars[Math.floor(Math.random()*chars.length)]);}).join("");'
    + 'if(itr>=target.length){clearInterval(iv);el.textContent=target;done=true;}itr+=0.5;}'
    + 'function start(){if(done)return;if(iv)clearInterval(iv);itr=0;iv=setInterval(scramble,30);}'
    + 'el.addEventListener("click",start);'
    + 'setTimeout(start,600);'
    + '})();<\/script>'
    + '</div>';
};
_RENDERERS['scramble_reveal'] = _RENDERERS['encrypted_reveal'];

_RENDERERS['word_flip'] = function(b) {
  var words    = b.words || b.items || ['One','Two','Three'];
  var prefix   = b.prefix || b.text || '';
  var suffix   = b.suffix || '';
  var interval = parseInt(b.interval || 2200, 10);
  var color    = b.color || '#4f46e5';
  var uid = Math.random().toString(36).substr(2, 6);
  var wordsJson = _jsJson(words.map(function(w) { return String(w); }));
  return '<div data-cb="node" data-key="' + _ckey((b.words && b.words.length) ? b.words[0] : null, 'word_flip') + '" style="margin:1rem 0;font-size:1.3rem;font-weight:700;color:#1f2937;line-height:1.5;">'
    + (prefix ? '<span>' + _esc(prefix) + ' </span>' : '')
    + '<span id="wf-' + uid + '" style="color:' + _esc(color) + ';transition:opacity 0.28s ease;">' + _esc(String(words[0] || '')) + '</span>'
    + (suffix ? '<span> ' + _esc(suffix) + '</span>' : '')
    + '<script>(function(){'
    + 'var el=document.getElementById("wf-' + uid + '");'
    + 'var words=' + wordsJson + ';var i=0;'
    + 'setInterval(function(){el.style.opacity="0";setTimeout(function(){i=(i+1)%words.length;el.textContent=words[i];el.style.opacity="1";},280);},' + interval + ');'
    + '})();<\/script>'
    + '</div>';
};

_RENDERERS['word_scramble'] = function(b) {
  var words = b.words || b.items || ['HELLO','WORLD'];
  var uid = Math.random().toString(36).substr(2, 6);
  var wordsJson = _jsJson(words.map(function(w) { return String(w).toUpperCase(); }));
  return '<div data-cb="node" data-key="' + _ckey(null, 'word_scramble') + '" style="border:1px solid #1e293b;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:28px;margin:1rem 0;background:#0f172a;text-align:center;">'
    + '<div id="ws-' + uid + '" style="font-family:\'Courier New\',monospace;font-size:1.6rem;font-weight:800;color:#22d3ee;letter-spacing:0.12em;min-height:2rem;"></div>'
    + '<script>(function(){'
    + 'var el=document.getElementById("ws-' + uid + '");'
    + 'var words=' + wordsJson + ';var chars="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";var wi=0,itr=0,iv;'
    + 'function tick(){var t=words[wi];el.textContent=t.split("").map(function(c,i){return i<Math.floor(itr)?c:chars[Math.floor(Math.random()*chars.length)];}).join("");'
    + 'itr+=0.4;if(itr>=t.length+4){clearInterval(iv);setTimeout(function(){wi=(wi+1)%words.length;itr=0;iv=setInterval(tick,40);},1400);}}'
    + 'iv=setInterval(tick,40);'
    + '})();<\/script>'
    + '</div>';
};

_RENDERERS['reveal_on_scroll'] = function(b) {
  var title = _textLoose(b.title);
  var body = _firstText(b.body, b.text, b.content);
  var direction = b.direction;
  var DRIFT = {up: 'translateY(32px)', down: 'translateY(-32px)', left: 'translateX(32px)', right: 'translateX(-32px)'};
  var fromT = (typeof direction === 'string' && DRIFT.hasOwnProperty(direction)) ? DRIFT[direction] : 'translateY(32px)';
  var dn = _numLoose(b.duration);
  var durH = dn === null ? 70 : Math.max(0, Math.min(3000, Math.floor(dn * 100 + 0.5)));
  var wn = _numLoose(b.delay);
  var waitH = wn === null ? 0 : Math.max(0, Math.min(3000, Math.floor(wn * 100 + 0.5)));
  var dur = (durH / 100) + 's ease' + (waitH > 0 ? ' ' + (waitH / 100) + 's' : '');
  var bg = _safe_css(b.background, '#f8fafc');
  var accent = _safe_css(b.accent, '#4f46e5');
  var uid = 'ros-' + _payloadUid(b);
  return '<style>'
    + '.' + uid + '.ros-js{opacity:0;transform:' + fromT + ';transition:opacity ' + dur + ',transform ' + dur + ';}'
    + '.' + uid + '.ros-js.visible{opacity:1;transform:translate(0);}'
    + '@media (prefers-reduced-motion:reduce){.' + uid + '.ros-js{opacity:1;transform:none;transition:none;}}'
    + '</style>'
    + '<div data-cb="node" data-key="' + _ckey(b.title, 'reveal_on_scroll') + '" id="' + uid + '" class="' + uid + '" style="padding:24px 28px;background:' + bg + ';border-left:3px solid ' + accent + ';'
    + 'border-radius:0 10px 10px 0;margin:1rem 0;">'
    + (title ? '<div style="font-weight:700;color:#0f172a;margin-bottom:6px;">' + _esc(title) + '</div>' : '')
    + (body ? '<div style="font-size:0.9rem;color:var(--muted,#5f6368);line-height:1.6;">' + _markdownToHtml(body) + '</div>' : '')
    + '</div>'
    + '<script>(function(){var el=document.getElementById("' + uid + '");if(!el)return;el.classList.add("ros-js");'
    + 'function show(){el.classList.add("visible");}'
    + 'if("IntersectionObserver" in window){var io=new IntersectionObserver(function(es){if(es[0].isIntersecting){show();io.disconnect();}},{threshold:0.15});io.observe(el);}else{show();}'
    + '})();<\/script>';
};
_RENDERERS['scroll_trigger'] = function(b) {
  var text  = b.text || b.content || '';
  var title = b.title || '';
  var delay = parseFloat(b.delay || 0);
  var dir   = b.direction || 'up';
  var uid = Math.random().toString(36).substr(2, 6);
  var startT = dir==='left'?'translateX(-28px)':dir==='right'?'translateX(28px)':dir==='down'?'translateY(-18px)':'translateY(20px)';
  return '<div data-cb="node" data-key="' + _ckey(b.title, 'reveal_on_scroll') + '" id="ros-' + uid + '" style="margin:1rem 0;opacity:0;transform:' + startT + ';transition:opacity 0.65s ease ' + delay + 's,transform 0.65s ease ' + delay + 's;">'
    + (title ? '<div style="font-size:1.1rem;font-weight:700;color:#111827;margin-bottom:8px;">' + _esc(title) + '</div>' : '')
    + (text  ? '<div style="color:#374151;line-height:1.7;">' + _markdownToHtml(text) + '</div>' : '')
    + '<script>(function(){'
    + 'var el=document.getElementById("ros-' + uid + '");'
    + 'function show(){el.style.opacity="1";el.style.transform="none";}'
    + 'if("IntersectionObserver" in window){new IntersectionObserver(function(es,ob){if(es[0].isIntersecting){show();ob.disconnect();}},{threshold:0.12}).observe(el);}else{show();}'
    + '})();<\/script>'
    + '</div>';
};

_RENDERERS['magnetic_button'] = function(b) {
  var label = b.text || b.label || b.title || 'Click me';
  var color = b.color || '#4f46e5';
  var uid = Math.random().toString(36).substr(2, 6);
  return '<div data-cb="node" data-key="' + _ckey(b.text, 'magnetic_button') + '" style="margin:1rem 0;text-align:center;">'
    + '<button id="mag-' + uid + '" style="background:' + _esc(color) + ';color:#fff;font-weight:700;font-size:1rem;padding:14px 36px;border:none;border-radius:50px;cursor:pointer;transition:transform 0.12s ease,box-shadow 0.12s ease;box-shadow:0 4px 24px rgba(0,0,0,0.14);">' + _esc(label) + '</button>'
    + '<script>(function(){'
    + 'var el=document.getElementById("mag-' + uid + '");'
    + 'el.addEventListener("mousemove",function(e){var r=el.getBoundingClientRect();var x=(e.clientX-r.left-r.width/2)*0.28;var y=(e.clientY-r.top-r.height/2)*0.28;el.style.transform="translate("+x+"px,"+y+"px)";});'
    + 'el.addEventListener("mouseleave",function(){el.style.transform="";});'
    + '})();<\/script>'
    + '</div>';
};

// Per-payload id for scoped @keyframes/class names: a 6-hex FNV-1a hash of the payload JSON, the content-hash counterpart of the
// Python twins' md5(str(atom))[:6]. Needs no Utilities, so it is the same in the Apps Script and every browser bundle.
function _payloadUid(b) {
  var s;
  try { s = JSON.stringify(b); } catch (e) { s = String(b); }
  var h = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  var hex = (h >>> 0).toString(16);
  while (hex.length < 6) hex = '0' + hex;
  return hex.slice(0, 6);
}

_RENDERERS['animated_beam'] = function(b) {
  var from_lbl = String(b.from_label || b.from || 'Source');
  var to_lbl   = String(b.to_label || b.to || 'Target');
  var label    = b.label || b.text || '';
  var body     = b.body || '';
  var active   = b.active !== false;
  var color    = b.color || '#38bdf8';
  var curved   = b.curved !== false;
  var speed_map = {'slow': '3s', 'normal': '1.8s', 'fast': '1s'};
  var dur      = speed_map.hasOwnProperty(b.speed) ? speed_map[b.speed] : '1.8s';

  var uid = _payloadUid(b);

  var W = 340, H = 90, NR = 18;
  var lx = NR + 10, rx = W - NR - 10;
  var cy = Math.floor(H / 2);
  var ctrl = curved
    ? ('M' + lx + ',' + cy + ' C' + (lx + 70) + ',' + (cy - 30) + ' ' + (rx - 70) + ',' + (cy - 30) + ' ' + rx + ',' + cy)
    : ('M' + lx + ',' + cy + ' L' + rx + ',' + cy);
  var path_len = 260;

  var anim_css = active
    ? ('@keyframes beam_' + uid + '{0%{stroke-dashoffset:' + path_len + ';opacity:0;}'
       + '10%{opacity:1;}90%{opacity:1;}100%{stroke-dashoffset:0;opacity:0;}}'
       + '.bm_' + uid + '{stroke-dasharray:' + path_len + ';stroke-dashoffset:' + path_len + ';'
       + 'animation:beam_' + uid + ' ' + dur + ' linear infinite;}')
    : '';

  var label_html = label
    ? ('<div style="font-size:12px;font-weight:600;color:#64748b;margin-bottom:6px;letter-spacing:.05em;text-transform:uppercase;">' + _esc(label) + '</div>')
    : '';
  var body_html = body
    ? ('<div style="font-size:0.85rem;color:#94a3b8;margin-top:6px;">' + _esc(body) + '</div>')
    : '';
  var k = b.label ? _esc(String(b.label)) : 'animated_beam';

  return '<style>' + anim_css + '</style>'
    + '<div data-cb="node" data-key="' + k + '" style="background:#0f172a;border:1px solid #1e293b;border-radius:14px;padding:20px 24px;margin:1rem 0;">'
    + label_html
    + '<svg role="img" aria-label="Animated beam diagram" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="display:block;max-width:100%;">'
    + '<path d="' + ctrl + '" fill="none" stroke="' + _esc(color) + '22" stroke-width="2"/>'
    + '<path class="bm_' + uid + '" d="' + ctrl + '" fill="none" stroke="' + _esc(color) + '" stroke-width="2.5" stroke-linecap="round"/>'
    + '<circle cx="' + lx + '" cy="' + cy + '" r="' + NR + '" fill="#1e293b" stroke="' + _esc(color) + '" stroke-width="2"/>'
    + '<circle cx="' + rx + '" cy="' + cy + '" r="' + NR + '" fill="#1e293b" stroke="' + _esc(color) + '" stroke-width="2"/>'
    + '<text x="' + lx + '" y="' + (cy + 1) + '" text-anchor="middle" dominant-baseline="middle" font-size="9" font-family="monospace" fill="' + _esc(color) + '">' + _esc(from_lbl.slice(0, 6)) + '</text>'
    + '<text x="' + rx + '" y="' + (cy + 1) + '" text-anchor="middle" dominant-baseline="middle" font-size="9" font-family="monospace" fill="' + _esc(color) + '">' + _esc(to_lbl.slice(0, 6)) + '</text>'
    + '</svg>'
    + body_html
    + '</div>';
};
// flow_connector now has its own implementation (2026-07-24) rather than
// aliasing animated_beam — mirrors renderers/web_article.py's
// _render_flow_connector exactly (simple pill nodes, or a richer
// role/name/detail card when nodes is a multi-hop chain), so the two
// surfaces render this atom identically instead of animated_beam's
// fancier bordered-box + SVG-beam look diverging from the Python side.
function _flowConnectorNode(node, color, theme) {
  if (typeof node !== 'object' || node === null) {
    var val = _esc(String(node));
    return '<span style="padding:6px 14px;border-radius:6px;background:' + color + '18;color:' + color + ';font-weight:600;font-size:0.875rem;border:1px solid ' + color + '44;">' + val + '</span>';
  }
  var role = _esc(node.role || '');
  var name = _esc(node.name || '');
  var detail = _esc(node.detail || '');
  var _t = _themeTokens(theme);
  return '<div style="min-width:150px;background:' + _t.surface + ';border:1px solid ' + color + '55;border-radius:8px;padding:12px 14px;display:flex;flex-direction:column;gap:4px;">'
    + (role ? '<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:' + color + ';">' + role + '</div>' : '')
    + (name ? '<div style="font-size:14px;font-weight:700;color:' + _t.text + ';">' + name + '</div>' : '')
    + (detail ? '<div style="font-size:12px;color:' + _t.dim + ';">' + detail + '</div>' : '')
    + '</div>';
}

_RENDERERS['flow_connector'] = function(b) {
  var color = b.color || '#4f46e5';
  var theme = b.theme;

  if (b.nodes && b.nodes.length) {
    var nodes = b.nodes;
    var connectors = b.connectors || [];
    var dimC = theme === 'dark' ? '#94a3b8' : (theme === 'site' ? 'var(--text-muted,#9ca3af)' : '#9ca3af');
    // v3 (2026-07-24, mirrors Python): group each node with its OWN
    // outgoing arrow into one non-splitting inline-flex unit, flex-wrap
    // the row of units. v2 (nowrap + scroll) silently clipped the last
    // node(s) off-screen with no visual cue; grouping means a wrap only
    // happens BETWEEN complete units, so nothing is ever clipped or left
    // disconnected — it just reflows to more rows.
    var units = nodes.map(function(node, i) {
      var k = _esc(String((node && typeof node === 'object') ? (node.id || node.name || node.label || node.title || '') : (node || '')));
      var nodeHtml = _flowConnectorNode(node, color, theme);
      if (nodeHtml.indexOf('<div ') === 0) {
        nodeHtml = '<div data-cb="node" data-key="' + k + '"' + nodeHtml.substring(4);
      } else if (nodeHtml.indexOf('<div>') === 0) {
        nodeHtml = '<div data-cb="node" data-key="' + k + '">' + nodeHtml.substring(5);
      }
      if (i < nodes.length - 1) {
        var midLabel = connectors[i] ? _esc(connectors[i]) : '';
        var mid = midLabel ? ('→ ' + midLabel + ' →') : '→';
        var arrowHtml = '<span style="color:' + dimC + ';font-size:0.78rem;white-space:nowrap;padding:0 2px;">' + mid + '</span>';
        return '<div style="display:inline-flex;align-items:center;gap:10px;">' + nodeHtml + arrowHtml + '</div>';
      }
      return nodeHtml;
    });
    var wrapBg = theme === 'dark' ? 'background:#0f172a;padding:16px;border-radius:10px;'
              : theme === 'site' ? 'background:var(--surface-2,#f8fafc);padding:16px;border-radius:10px;' : '';
    return '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:1rem 0;' + wrapBg + '">'
      + units.join('') + '</div>';
  }

  var frm = b.from || '';
  var to = b.to || '';
  var kFrm = _esc(String((frm && typeof frm === 'object') ? (frm.id || frm.name || frm.label || frm.title || '') : (frm || '')));
  var kTo = _esc(String((to && typeof to === 'object') ? (to.id || to.name || to.label || to.title || '') : (to || '')));
  var frmHtml = _flowConnectorNode(frm, color, theme);
  if (frmHtml.indexOf('<div ') === 0) {
    frmHtml = '<div data-cb="node" data-key="' + kFrm + '"' + frmHtml.substring(4);
  } else if (frmHtml.indexOf('<div>') === 0) {
    frmHtml = '<div data-cb="node" data-key="' + kFrm + '">' + frmHtml.substring(5);
  }
  var toHtml = _flowConnectorNode(to, color, theme);
  if (toHtml.indexOf('<div ') === 0) {
    toHtml = '<div data-cb="node" data-key="' + kTo + '"' + toHtml.substring(4);
  } else if (toHtml.indexOf('<div>') === 0) {
    toHtml = '<div data-cb="node" data-key="' + kTo + '">' + toHtml.substring(5);
  }
  var label = b.label || '';
  var mid = label ? ('→ ' + _esc(label) + ' →') : '→';
  return '<div style="display:flex;align-items:center;gap:12px;margin:1rem 0;flex-wrap:wrap;">'
    + frmHtml
    + '<span style="color:#9ca3af;font-size:0.82rem;">' + mid + '</span>'
    + toHtml
    + '</div>';
};

_RENDERERS['confetti_burst'] = function(b) {
  var label  = b.label || b.text || b.title || '🎉 Achievement Unlocked!';
  var uid = Math.random().toString(36).substr(2, 6);
  return '<style>@keyframes cf-' + uid + '{0%{opacity:1;transform:translate(var(--tx),0) rotate(0deg);}100%{opacity:0;transform:translate(var(--tx),var(--ty)) rotate(720deg);}}</style>'
    + '<div id="cfb-' + uid + '" style="position:relative;overflow:hidden;border-radius:16px;padding:36px;margin:1rem 0;background:linear-gradient(135deg,#1e1b4b,#312e81);text-align:center;">'
    + '<div style="position:relative;z-index:1;font-size:1.2rem;font-weight:700;color:#fff;">' + _esc(label) + '</div>'
    + '</div>'
    + '<script>(function(){'
    + 'var wrap=document.getElementById("cfb-' + uid + '");'
    + 'var colors=["#f43f5e","#f59e0b","#10b981","#3b82f6","#a855f7","#ec4899"];'
    + 'for(var i=0;i<40;i++){var p=document.createElement("span");var c=colors[i%colors.length];var sz=6+Math.random()*9;var tx=(Math.random()*200-100);var ty=120+Math.random()*80;var del=Math.random()*0.5;var dur=0.85+Math.random()*0.65;'
    + 'p.style.cssText="position:absolute;left:"+Math.random()*100+"%;top:20%;width:"+sz+"px;height:"+sz+"px;background:"+c+";border-radius:"+(Math.random()>0.5?"50%":"2px")+";pointer-events:none;animation:cf-' + uid + ' "+dur+"s ease-in "+del+"s both;--tx:"+tx+"px;--ty:"+ty+"px;";'
    + 'wrap.appendChild(p);}'
    + '})();<\/script>';
};

_RENDERERS['confetti_trigger'] = function(b) {
  var label   = b.label  || b.text  || '🎉 Congratulations!';
  var trigger = b.trigger || b.button || 'Celebrate';
  var uid = Math.random().toString(36).substr(2, 6);
  return '<style>@keyframes cft-' + uid + '{0%{opacity:1;transform:translate(var(--tx),0) rotate(0deg);}100%{opacity:0;transform:translate(var(--tx),var(--ty)) rotate(720deg);}}</style>'
    + '<div id="cft-wrap-' + uid + '" style="position:relative;overflow:hidden;border-radius:16px;padding:32px;margin:1rem 0;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);text-align:center;transition:background 0.5s;">'
    + '<button id="cft-btn-' + uid + '" style="background:#4f46e5;color:#fff;font-weight:700;padding:12px 28px;border:none;border-radius:10px;font-size:0.95rem;cursor:pointer;">' + _esc(trigger) + '</button>'
    + '<div id="cft-msg-' + uid + '" style="display:none;font-size:1.2rem;font-weight:700;color:#fff;">' + _esc(label) + '</div>'
    + '</div>'
    + '<script>(function(){'
    + 'var wrap=document.getElementById("cft-wrap-' + uid + '");'
    + 'document.getElementById("cft-btn-' + uid + '").addEventListener("click",function(){'
    + 'this.style.display="none";'
    + 'document.getElementById("cft-msg-' + uid + '").style.display="block";'
    + 'wrap.style.background="linear-gradient(135deg,#1e1b4b,#312e81)";'
    + 'var colors=["#f43f5e","#f59e0b","#10b981","#3b82f6","#a855f7","#ec4899"];'
    + 'for(var i=0;i<44;i++){var p=document.createElement("span");var c=colors[i%colors.length];var sz=6+Math.random()*9;var tx=(Math.random()*200-100);var ty=100+Math.random()*90;var del=Math.random()*0.55;var dur=0.9+Math.random()*0.65;'
    + 'p.style.cssText="position:absolute;left:"+Math.random()*100+"%;top:20%;width:"+sz+"px;height:"+sz+"px;background:"+c+";border-radius:"+(Math.random()>0.5?"50%":"2px")+";pointer-events:none;animation:cft-' + uid + ' "+dur+"s ease-in "+del+"s both;--tx:"+tx+"px;--ty:"+ty+"px;";'
    + 'wrap.appendChild(p);}});'
    + '})();<\/script>';
};

// Atoms that genuinely require canvas or physics — kept as informational placeholders

// meteor_shower and effect_overlay were _animFallback placeholders here until
// 2026-09-19 (a dashed "requires canvas/physics engine" box on GAS and MCP Apps
// while the Python web renderer drew the real thing). Now 1:1 twins of
// renderers/web_article.py; timings are integer hundredths of a second formatted
// by _ffHund on both sides so the markup is identical. tests/test_placeholders_made_real.py.
_RENDERERS['meteor_shower'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var count = _ffInt(b.count, 20, 0, 40);
  var color = _ffHex(b.color, '#38bdf8');
  var bg = _ffHex(b.background, '#0a0f1d');
  var base = _ffPick(b.speed, {slow: 220, normal: 120, fast: 60}, 'normal');
  var title = b.title || '', body = b.body || '';
  var meteors = '';
  for (var i = 0; i < count; i++) {
    var left = (i * 41 + 11) % 100, delay = (i * 21) % 400, dur = base + (i % 7) * 18, len = 40 + (i % 5) * 20, thick = 1 + (i % 2);
    meteors += '<span style="position:absolute;left:' + left + '%;top:-' + len + 'px;width:' + thick + 'px;height:' + len + 'px;border-radius:9999px;background:linear-gradient(transparent,' + color + ');transform:rotate(35deg);animation:met-' + uid + '-fall ' + _ffHund(dur) + 's linear ' + _ffHund(delay) + 's infinite;"></span>';
  }
  var has = !!(title || body);
  var content = has ? '<div style="position:relative;z-index:1;">'
    + (title ? '<div style="font-size:1.1rem;font-weight:700;color:#f1f5f9;margin-bottom:8px;">' + _esc(title) + '</div>' : '')
    + (body ? '<div style="font-size:0.9rem;color:var(--muted,#5f6368);line-height:1.65;">' + _markdownToHtml(body) + '</div>' : '')
    + '</div>' : '';
  return '<style>@keyframes met-' + uid + '-fall{0%{opacity:0;transform:translateX(0) translateY(-80px) rotate(35deg)}10%{opacity:1}90%{opacity:1}100%{opacity:0;transform:translateX(160px) translateY(420px) rotate(35deg)}}</style>'
    + '<div style="position:relative;overflow:hidden;border-radius:16px;background:' + bg + ';padding:' + (has ? '40px 36px' : '60px 0') + ';margin:1rem 0;min-height:' + (has ? 140 : 120) + 'px;">' + meteors + content + '</div>';
};

_RENDERERS['effect_overlay'] = function(b) {
  var uid = Math.random().toString(36).substr(2, 6);
  var trigger = _ffPick(b.trigger, {confetti: 'confetti', trophy: 'trophy', pulse: 'pulse', fireworks: 'fireworks'}, 'confetti');
  var status = b.status || '', message = b.message || '';
  var color = _ffHex(b.color, '#00f2ff');
  var statusHtml = status ? '<div style="font-size:0.68rem;color:#64748b;text-align:center;padding:6px 0 0;text-transform:uppercase;letter-spacing:.09em;">' + _esc(status) + '</div>' : '';
  var msgHtml = message ? '<div style="font-size:0.95rem;font-weight:700;color:#fff;z-index:1;margin-top:6px;">' + _esc(message) + '</div>' : '';
  var css, content;
  if (trigger === 'pulse') {
    css = '<style>@keyframes ep-pulse-' + uid + '{0%,100%{transform:scale(1);box-shadow:0 0 0 0 ' + color + '50}50%{transform:scale(1.06);box-shadow:0 0 0 18px ' + color + '00}}</style>';
    content = '<div style="display:flex;align-items:center;justify-content:center;gap:14px;padding:28px 0;"><div style="width:44px;height:44px;border-radius:50%;background:' + color + ';flex-shrink:0;animation:ep-pulse-' + uid + ' 1.6s ease-in-out infinite;"></div>' + msgHtml + '</div>';
  } else {
    var cols = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#ff6bd6', '#00f2ff', '#ff8c00', '#c084fc'];
    var icon = trigger === 'trophy' ? '🏆' : trigger === 'fireworks' ? '🎆' : '🎉';
    var trophyAnim = trigger === 'trophy' ? 'animation:ep-trophy-' + uid + ' 0.5s cubic-bezier(.34,1.56,.64,1) forwards;' : '';
    css = '<style>@keyframes ep-fall-' + uid + '{0%{transform:translateY(-10px) rotate(0deg);opacity:1}100%{transform:translateY(220px) rotate(540deg);opacity:0}}'
      + '@keyframes ep-trophy-' + uid + '{0%{transform:scale(0) rotate(-12deg);opacity:0}60%{transform:scale(1.15) rotate(4deg);opacity:1}100%{transform:scale(1) rotate(0);opacity:1}}'
      + '.ep-p-' + uid + '{position:absolute;border-radius:2px;animation:ep-fall-' + uid + ' var(--d,1.4s) var(--dl,0s) ease-in forwards;}</style>';
    var particles = '';
    for (var i = 0; i < 26; i++) {
      var c = cols[i % 8], lp = (i * 37 + 5) % 96, dl = (i * 7) % 110, d = 110 + (i * 6) % 90, w = i % 3 === 0 ? 7 : 9, h = i % 4 === 0 ? 11 : 7, r = (i * 21) % 360;
      particles += '<div class="ep-p-' + uid + '" style="left:' + lp + '%;background:' + c + ';width:' + w + 'px;height:' + h + 'px;--d:' + _ffHund(d) + 's;--dl:' + _ffHund(dl) + 's;transform:rotate(' + r + 'deg);"></div>';
    }
    content = '<div style="position:relative;overflow:hidden;height:160px;display:flex;align-items:center;justify-content:center;flex-direction:column;"><div style="position:absolute;inset:0;pointer-events:none;">' + particles + '</div><div style="font-size:3.2rem;z-index:1;' + trophyAnim + '">' + icon + '</div>' + msgHtml + '</div>';
  }
  return css + '<div style="margin:1rem 0;background:#0a0f1e;border:1px solid #1e293b;border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;">' + statusHtml + content + '</div>';
};

// ── New GAS-native atoms ─────────────────────────────────────────────────────

_RENDERERS['scroll_progress'] = function(b) {
  var color  = b.color  || '#4f46e5';
  var height = parseInt(b.height || 3, 10);
  return '<style>#a2ui-sp-bar{position:fixed;top:0;left:0;width:0%;height:' + height + 'px;background:' + _esc(color) + ';z-index:9999;transition:width 0.08s linear;pointer-events:none;}</style>'
    + '<div id="a2ui-sp-bar"></div>'
    + '<script>(function(){if(document.getElementById("a2ui-sp-bar-init"))return;var m=document.createElement("meta");m.id="a2ui-sp-bar-init";document.head.appendChild(m);var bar=document.getElementById("a2ui-sp-bar");window.addEventListener("scroll",function(){var s=document.documentElement.scrollTop||document.body.scrollTop;var h=document.documentElement.scrollHeight-document.documentElement.clientHeight;bar.style.width=(h>0?Math.min(s/h*100,100):0)+"%";},{passive:true});})();<\/script>';
};

_RENDERERS['live_clock'] = function(b) {
  var label  = b.label || b.title || '';
  var format = b.format || '24h';
  var tz     = b.timezone || '';
  var uid = Math.random().toString(36).substr(2, 6);
  return '<div data-cb="node" data-key="' + _ckey(b.label, 'live_clock') + '" style="display:inline-flex;flex-direction:column;align-items:center;background:#0f172a;border-radius:16px;padding:24px 36px;margin:1rem 0;">'
    + (label ? '<div style="font-size:0.72rem;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:0.12em;margin-bottom:10px;">' + _esc(label) + '</div>' : '')
    + '<div id="lc-' + uid + '" style="font-size:2.6rem;font-weight:800;font-family:monospace;color:#22d3ee;letter-spacing:0.07em;">--:--:--</div>'
    + (tz ? '<div style="font-size:0.7rem;color:#475569;margin-top:6px;">' + _esc(tz) + '</div>' : '')
    + '<script>(function(){'
    + 'var el=document.getElementById("lc-' + uid + '");var f=' + _jsJson(String(format)) + ';'
    + 'function tick(){var now=new Date();var h=now.getHours(),m=now.getMinutes(),s=now.getSeconds(),suf="";'
    + 'if(f==="12h"){suf=h>=12?" PM":" AM";h=h%12||12;}'
    + 'el.textContent=[h,m,s].map(function(n){return n<10?"0"+n:n}).join(":")+suf;}'
    + 'tick();setInterval(tick,1000);'
    + '})();<\/script>'
    + '</div>';
};

// ── decision_tree `layout: "tree"` (I44): the nested {text, children} payload as org_chart's static top-down tidy tree (d3-hierarchy 3.1.2 tree(), _ocLayout),
// drawn by _ocRenderFlat in atoms_infographic.gs. Twin: _dt_flatten / _dt_gate in renderers/web_article.py. Limits: 31 nodes, 6 levels, labels of at most 32 characters;
// beyond them the outline is shown with a note.
var _DT_MAX_NODES = 31, _DT_MAX_LEVELS = 6, _DT_MAX_LABEL = 32;
var _DT_WHY = { nodes: 'This tree has more than 31 nodes, more than the tree layout draws; shown as the outline.',
  levels: 'This tree has more than 6 levels, more than the tree layout draws; shown as the outline.',
  label: 'A label is longer than 32 characters, more than a tree box holds; shown as the outline.',
  form: 'The tree layout draws the nested {text, children} form; shown as the outline.' };
function _dtLabel(n) {
  var ks = ['text', 'label', 'question'], i, v;
  for (i = 0; i < ks.length; i++) {
    v = n[ks[i]];
    if (v) return typeof v === 'string' ? v : (typeof v === 'number' && isFinite(v)) ? String(v) : '';
  }
  return '';
}
function _dtKids(n) {
  var c = n.children || n.branches;
  return Array.isArray(c) ? c : [];
}
function _dtFlatten(nodes) {
  var flat = [], fail = '';
  var build = function(lst, depth, par) {
    var out = [], i, n, lab, f;
    for (i = 0; i < lst.length; i++) {
      n = lst[i];
      if (fail) return out;
      if (!n || typeof n !== 'object' || Array.isArray(n)) continue;
      if (depth >= _DT_MAX_LEVELS) { fail = 'levels'; return out; }
      if (flat.length >= _DT_MAX_NODES) { fail = 'nodes'; return out; }
      lab = _dtLabel(n);
      if (lab.length > _DT_MAX_LABEL) { fail = 'label'; return out; }
      f = { l: lab, t: lab, depth: depth, par: par, kids: [] };
      flat.push(f); out.push(flat.length - 1);
      f.kids = build(_dtKids(n), depth + 1, flat.length - 1);
    }
    return out;
  };
  var top = build(nodes, 0, -1);
  return fail ? { reason: fail } : { flat: flat, top: top };
}
function _dtGate(b, nodes) {
  var vn = _hgVersionNote(b, 'decision_tree');
  if (b.layout !== 'tree' || !Array.isArray(nodes) || !nodes.length) return { html: '', tail: vn };
  var nested = nodes.some(function(n) { return n && typeof n === 'object' && !Array.isArray(n) && !('id' in n); });
  if (!nested) return { html: '', tail: nodes.some(function(n) { return n && typeof n === 'object' && !Array.isArray(n); }) ? _hgNote(_DT_WHY.form) + vn : vn };
  var r = _dtFlatten(nodes);
  if (r.reason) return { html: '', tail: _hgNote(_DT_WHY[r.reason]) + vn };
  if (!r.flat.length) return { html: '', tail: vn };
  return { html: _ocRenderFlat(b, r.flat, r.top, vn, 'tree', _DT_MAX_LABEL), tail: '' };
}

_RENDERERS['decision_tree'] = function(b) {
  var nodes = b.nodes || b.tree || [];
  var title = b.title || '';
  var _dt = _dtGate(b, nodes);   // reads b.layout and b.version
  if (_dt.html) return _dt.html;

  function renderNode(node, depth) {
    depth = depth || 0;
    var children = node.children || node.branches || [];
    if (!children.length) {
      return '<div style="padding:10px 14px;margin:4px 0;background:#f0fdf4;border:1px solid #86efac;border-radius:12px;border-radius:var(--a2ui-radius,12px);font-size:0.875rem;color:#166534;font-weight:500;">✓ ' + _esc(node.text || node.label || '') + '</div>';
    }
    return '<details style="margin:4px 0;"' + ' open' + '>'
      + '<summary style="cursor:pointer;list-style:none;padding:10px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:0.875rem;font-weight:600;color:#0f172a;user-select:none;">'
      + '▸ ' + _esc(node.text || node.label || node.question || '')
      + '</summary>'
      + '<div style="padding-left:20px;border-left:2px solid #e2e8f0;margin-left:14px;margin-top:4px;">'
      + children.map(function(c) { return renderNode(c, depth + 1); }).join('')
      + '</div></details>';
  }

  return '<div style="border:1px solid #e5e7eb;border-radius:12px;padding:20px;margin:1rem 0;">'
    + (title ? '<div style="font-size:1rem;font-weight:700;color:#111827;margin-bottom:14px;">' + _esc(title) + '</div>' : '')
    + nodes.map(function(n) { return renderNode(n, 0); }).join('')
    + '</div>' + _dt.tail;
};

_RENDERERS['step_reveal_sequence'] = function(b) {
  var raw = b.steps;
  var steps = Array.isArray(raw) ? raw.slice(0, 50).filter(function(s) { return (s && typeof s === 'object' && !Array.isArray(s)) || _textLoose(s); }) : [];
  if (!steps.length) return '';
  var uid = 'srs-' + _payloadUid(b);
  var css = '<style>';
  for (var i = 0; i < steps.length; i++) {
    css += '#' + uid + '-' + i + ':checked ~ .' + uid + '-nav .' + uid + '-lbl:nth-child(' + (i + 1) + '){background:#4f46e5;color:#fff;border-color:#4f46e5;}';
    css += '#' + uid + '-' + i + ':checked ~ .' + uid + '-body .' + uid + '-panel:nth-child(' + (i + 1) + '){display:block;}';
    css += '#' + uid + '-' + i + ':focus-visible ~ .' + uid + '-nav .' + uid + '-lbl:nth-child(' + (i + 1) + '){outline:2px solid #4f46e5;outline-offset:2px;}';
  }
  css += '.' + uid + '-panel{display:none;padding:20px;animation:' + uid + '-in 0.3s ease;}';
  css += '@keyframes ' + uid + '-in{from{opacity:0;transform:translateY(8px);}to{opacity:1;transform:none;}}';
  css += '@media (prefers-reduced-motion:reduce){.' + uid + '-panel{animation:none;}}';
  css += '</style>';
  var parts = steps.map(function(s) {
    if (s && typeof s === 'object' && !Array.isArray(s)) return [_firstText(s.title), _firstText(s.text, s.content, s.body)];
    return [_textLoose(s), ''];
  });
  var inputs = '', nav = '', panels = '';
  for (var j = 0; j < parts.length; j++) {
    inputs += '<input type="radio" id="' + uid + '-' + j + '" name="' + uid + '"' + (j === 0 ? ' checked' : '') + ' style="position:absolute;opacity:0;width:1px;height:1px;margin:0;">';
    nav += '<label for="' + uid + '-' + j + '" class="' + uid + '-lbl" style="cursor:pointer;padding:6px 14px;border-radius:20px;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);font-size:0.8rem;font-weight:600;color:var(--muted,#5f6368);transition:all 0.15s;">'
      + (j + 1) + (parts[j][0] ? '. ' + _esc(parts[j][0]) : '') + '</label>';
    panels += '<div class="' + uid + '-panel">'
      + (parts[j][0] ? '<div style="font-size:1rem;font-weight:700;color:#111827;margin-bottom:10px;">' + _esc(parts[j][0]) + '</div>' : '')
      + (parts[j][1] ? '<div style="color:#374151;line-height:1.7;">' + _markdownToHtml(parts[j][1]) + '</div>' : '')
      + '</div>';
  }
  return css + '<div role="radiogroup" aria-label="Steps" style="border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;margin:1rem 0;">' + inputs
    + '<div class="' + uid + '-nav" style="display:flex;gap:6px;flex-wrap:wrap;padding:12px 16px;border-bottom:1px solid #e5e7eb;">' + nav + '</div>'
    + '<div class="' + uid + '-body">' + panels + '</div></div>';
};

_RENDERERS['chat_sequence'] = function(b) {
  var messages = b.messages || [];
  if (!messages.length) return '';
  var html = '<style>@keyframes chat-in{from{opacity:0;transform:translateY(10px);}to{opacity:1;transform:none;}}</style>'
    + '<div style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:16px;padding:16px;margin:1rem 0;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);display:flex;flex-direction:column;gap:12px;">';
  messages.forEach(function(msg, i) {
    var isUser = msg.role === 'user' || msg.align === 'right';
    var delay  = (i * 0.28) + 's';
    var k = _esc(msg.id || msg.text || msg.content || msg.name || msg.role || '');
    html += '<div data-cb="item" data-key="' + k + '" style="display:flex;flex-direction:column;align-items:' + (isUser?'flex-end':'flex-start') + ';animation:chat-in 0.4s ease ' + delay + ' both;">'
      + '<div data-cb="label" data-key="' + k + '" style="font-size:0.7rem;color:#6c7586;margin-bottom:4px;">' + _esc(msg.name || (isUser ? 'You' : 'Assistant')) + '</div>'
      + '<div style="max-width:82%;background:' + (isUser?'#4f46e5':'#fff') + ';color:' + (isUser?'#fff':'#1f2937') + ';border-radius:' + (isUser?'16px 4px 16px 16px':'4px 16px 16px 16px') + ';padding:10px 14px;font-size:0.875rem;line-height:1.55;' + (isUser?'':'box-shadow:0 1px 4px rgba(0,0,0,0.07);') + '">' + _markdownToHtml(msg.text || msg.content || '') + '</div>'
      + '</div>';
  });
  return html + '</div>';
};

_RENDERERS['sequence_diagram'] = function(b) {
  // Mirrors renderers/web_article.py's _render_sequence_diagram (v4).
  // Full-width readable labels + swimlane arrow beneath; participant boxes;
  // solid=call / dashed=return (message kind:"return") per the mermaid /
  // Google-A2A convention; theme:"site" follows the host page.
  var accent = b.accent || '#4f46e5';
  var theme = b.theme;
  // No block theme + a dark host page (MCP view following the host theme):
  // follow the page, exactly like theme:"site", instead of a white card.
  if (!theme && typeof document !== 'undefined' && document.body &&
      document.body.classList.contains('asw-dark-theme')) theme = 'site';
  var t = _themeTokens(theme);
  // Participant aliases: actor is a string OR {id,label}; messages/notes may
  // reference the short id, the box shows the label. Mirrors Python.
  var rawActors = b.actors || [];
  var actorLabels = [], indexBy = {};
  rawActors.forEach(function(a, i) {
    var aid, label;
    if (a && typeof a === 'object') {
      label = a.label || a.name || a.id || '';
      aid = a.id || a.name || label;
    } else { aid = label = String(a); }
    actorLabels.push(label);
    if (!(aid in indexBy)) indexBy[aid] = i;
    if (!(label in indexBy)) indexBy[label] = i;
  });
  var messages = b.messages || [];
  var n = Math.max(1, actorLabels.length);
  var bg = theme === 'site' ? t.surface2 : (theme === 'dark' ? '#0f172a' : '#fff');
  var border = t.border;
  var textC = t.text;
  var dimC = t.dim;
  var lifelineC = t.border;
  var surfaceC = t.surface;

  function idx(name) { return (name in indexBy) ? indexBy[name] : 0; }
  function label(name) { return (name in indexBy) ? actorLabels[indexBy[name]] : String(name); }

  var centers = actorLabels.map(function(_, i) { return (i + 0.5) / n * 100; });
  var laneW = 100 / n;

  var header = actorLabels.map(function(lbl) {
    return '<div style="flex:1;display:flex;justify-content:center;padding:0 4px;">'
      + '<div style="border:1.5px solid ' + accent + '66;background:' + surfaceC + ';border-radius:7px;padding:6px 14px;font-weight:700;font-size:12.5px;color:' + textC + ';letter-spacing:0.01em;text-align:center;white-space:nowrap;">' + _esc(lbl) + '</div></div>';
  }).join('');

  var lifelines = centers.map(function(c) {
    return '<div style="position:absolute;left:' + c.toFixed(3) + '%;top:0;bottom:0;width:0;border-left:1px dashed ' + lifelineC + ';"></div>';
  }).join('');

  var noteBg = (theme === 'dark' || theme === 'site') ? (accent + '1c') : (accent + '10');
  var autonumber = !!b.autonumber;
  var counter = 0;
  // Optional CSS-only reveal (animate:true) — mirrors web_article.py: rows fade in
  // in order, frames/actor boxes/lifelines visible from the start, opacity only.
  var animate = b.animate === true;
  var stepMs = b.animate_step_ms;
  if (typeof stepMs !== 'number' || Math.floor(stepMs) !== stepMs || stepMs < 100 || stepMs > 2000) stepMs = 600;
  var animN = 0;
  function countItems(items) {
    var c = 0;
    (items || []).forEach(function(it) {
      if (it.frame) {
        c += countItems(it.messages);
        (it['else'] || []).forEach(function(br) { c += countItems(br.messages); });
      } else c++;
    });
    return c;
  }
  if (animate) stepMs = Math.min(stepMs, Math.max(1, Math.floor(20000 / Math.max(1, countItems(messages)))));
  function anim() {
    if (!animate) return ['', ''];
    var d = animN * stepMs; animN++;
    return [' class="a2ui-seq-row"', 'animation:a2ui-seq-in .45s ease ' + d + 'ms both;'];
  }

  function renderNote(m) {
    if (m.over) {
      // Anchored note (mermaid `Note over X` / `Note over X,Y`).
      var tgt = (m.over instanceof Array) ? m.over : [m.over];
      var cs = tgt.map(function(x) { return centers[idx(x)]; });
      var lo = Math.min.apply(null, cs), hi = Math.max.apply(null, cs);
      var left, width;
      if (lo === hi) {
        left = Math.max(0, lo - laneW * 0.5);
        width = Math.max(Math.min(laneW, 100 - left), Math.min(laneW * 1.3, 100 - left));
      } else {
        left = Math.max(0, lo - laneW * 0.28);
        width = Math.min((hi - lo) + laneW * 0.56, 100 - left);
      }
      var an1 = anim();
      return '<div' + an1[0] + ' style="' + an1[1] + 'position:relative;z-index:1;margin:14px 0;">'
        + '<div style="margin-left:' + left.toFixed(2) + '%;width:' + width.toFixed(2) + '%;background:' + surfaceC + ';border:1px solid ' + accent + '55;border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);padding:8px 12px;font-size:12px;line-height:1.45;color:' + dimC + ';text-align:center;box-sizing:border-box;">' + _markdownToHtml(m.text || '') + '</div></div>';
    }
    var an2 = anim();
    return '<div' + an2[0] + ' style="' + an2[1] + 'position:relative;z-index:1;margin:14px 0;padding:11px 16px;background:' + noteBg + ';border-left:3px solid ' + accent + ';border-radius:0 6px 6px 0;font-size:13px;line-height:1.5;color:' + dimC + ';">' + _markdownToHtml(m.text || '') + '</div>';
  }
  function renderMessage(m) {
    var iFrom = idx(m.from || '');
    var iTo = idx(m.to || '');
    var forward = iTo >= iFrom;
    var dashed = m.kind === 'return' || m.reply === true || m.dashed === true;
    var lineStyle = dashed ? 'dashed' : 'solid';
    var dirGlyph = dashed ? '&#8620;' : '&#8594;';
    var left = Math.min(centers[iFrom], centers[iTo]);
    var width = Math.max(Math.abs(centers[iTo] - centers[iFrom]), 5);
    var origin = centers[iFrom];
    var arrowHtml = forward
      ? '<span style="position:absolute;right:-1px;top:-4px;width:0;height:0;border-style:solid;border-width:4px 0 4px 8px;border-color:transparent transparent transparent ' + accent + ';"></span>'
      : '<span style="position:absolute;left:-1px;top:-4px;width:0;height:0;border-style:solid;border-width:4px 8px 4px 0;border-color:transparent ' + accent + ' transparent transparent;"></span>';
    var originDot = '<span style="position:absolute;left:' + origin.toFixed(3) + '%;top:-2.5px;width:5px;height:5px;margin-left:-2.5px;border-radius:50%;background:' + accent + ';"></span>';
    var numHtml = '';
    if (autonumber) {
      counter++;
      numHtml = '<span style="display:inline-block;min-width:18px;height:18px;line-height:18px;text-align:center;border-radius:50%;background:' + accent + ';color:#fff;font-size:10.5px;font-weight:700;margin-right:8px;vertical-align:1px;">' + counter + '</span>';
    }
    var labelHtml = numHtml + '<span style="font-weight:700;color:' + textC + ';">' + _esc(label(m.from || '')) + '</span>'
      + '<span style="color:' + accent + ';padding:0 5px;">' + dirGlyph + '</span>'
      + '<span style="font-weight:700;color:' + textC + ';">' + _esc(label(m.to || '')) + '</span>'
      + '<span style="color:' + dimC + ';">&nbsp;&nbsp;' + _esc(m.text || '') + '</span>';
    var an3 = anim();
    return '<div' + an3[0] + ' style="' + an3[1] + 'position:relative;z-index:1;padding:11px 0 2px;">'
      + '<div style="font-size:13px;line-height:1.5;">' + labelHtml + '</div>'
      + '<div style="position:relative;height:0;margin-top:11px;">'
      + '<div style="position:absolute;left:' + left.toFixed(3) + '%;width:' + width.toFixed(3) + '%;border-top:1.5px ' + lineStyle + ' ' + accent + ';top:0;">' + arrowHtml + '</div>'
      + originDot
      + '</div></div>';
  }
  function renderItems(items) {
    return (items || []).map(function(m) {
      if (m.frame) return renderFrame(m);
      if (m.note) return renderNote(m);
      return renderMessage(m);
    }).join('');
  }
  function frameBranch(labelText, innerItems, kindChip, first) {
    var chip = kindChip ? '<span style="display:inline-block;font-family:ui-monospace,monospace;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;background:' + accent + ';color:#fff;border-radius:4px;padding:2px 7px;margin-right:8px;">' + _esc(kindChip) + '</span>' : '';
    var divider = first ? '' : '<div style="border-top:1px dashed ' + accent + '66;margin:6px -14px 0;padding:6px 14px 0;font-size:11.5px;color:' + dimC + ';"><b style="color:' + textC + ';">else</b> ' + _esc(labelText) + '</div>';
    var head = (first && (kindChip || labelText)) ? '<div style="margin-bottom:2px;">' + chip + '<span style="font-size:12px;color:' + dimC + ';">' + _esc(labelText) + '</span></div>' : '';
    return head + divider + renderItems(innerItems);
  }
  function renderFrame(m) {
    var kind = m.frame || 'group';
    var branches = frameBranch(m.label || '', m.messages || [], kind, true);
    (m['else'] || []).forEach(function(br) { branches += frameBranch(br.label || '', br.messages || [], null, false); });
    return '<div style="position:relative;z-index:1;border:1px solid ' + accent + '55;border-radius:8px;padding:10px 14px 4px;margin:16px 0;">' + branches + '</div>';
  }

  var rows = renderItems(messages);
  var animCss = animate
    ? '<style>@keyframes a2ui-seq-in{from{opacity:0}to{opacity:1}}@media (prefers-reduced-motion:reduce){.a2ui-seq-row{animation:none!important}}</style>'
    : '';

  return animCss + '<div style="background:' + bg + ';border:1px solid ' + border + ';border-radius:10px;padding:18px 22px 22px;margin:1.5rem 0;overflow-x:auto;">'
    + '<div style="position:relative;min-width:320px;">'
    + '<div style="display:flex;">' + header + '</div>'
    + '<div style="position:relative;padding-top:8px;">' + lifelines + rows + '</div>'
    + '</div></div>';
};

_RENDERERS['tooltip_glossary'] = function(b) {
  function usable(v) {
    if (!Array.isArray(v)) return [];
    return v.filter(function(t) { return (t && typeof t === 'object' && !Array.isArray(t)) || _textLoose(t); });
  }
  var terms = usable(b.terms);
  if (!terms.length) terms = usable(b.items);
  var intro = _firstText(b.text, b.intro);
  var introHtml = intro ? '<div style="color:#374151;line-height:1.7;margin-bottom:14px;">' + _markdownToHtml(intro) + '</div>' : '';
  var rows = '';
  for (var i = 0; i < terms.length; i++) {
    var t = terms[i], term, definition;
    if (t && typeof t === 'object' && !Array.isArray(t)) {
      term = _firstText(t.term, t.word);
      definition = _firstText(t.definition, t.def);
    } else {
      term = _textLoose(t);
      definition = '';
    }
    if (!(term || definition)) continue;
    rows += '<div style="display:flex;gap:14px;align-items:baseline;padding:10px 0;border-bottom:1px solid #f3f4f6;">'
      + '<span class="tg-term" tabindex="0" style="flex-shrink:0;min-width:100px;">' + _esc(term)
      + (definition ? '<span class="tg-tip" aria-hidden="true">' + _esc(definition) + '</span>' : '') + '</span>'
      + '<span style="color:#6b7280;font-size:0.875rem;">' + _markdownToHtml(definition) + '</span>'
      + '</div>';
  }
  return '<style>.tg-term{position:relative;cursor:help;color:#4f46e5;font-weight:600;border-bottom:1px dashed #4f46e5;}'
    + '.tg-tip{display:none;position:absolute;bottom:120%;left:50%;transform:translateX(-50%);background:#1f2937;color:#fff;font-size:0.78rem;padding:6px 12px;border-radius:8px;white-space:nowrap;z-index:20;box-shadow:0 4px 14px rgba(0,0,0,0.22);}'
    + '.tg-tip::after{content:"";position:absolute;top:100%;left:50%;transform:translateX(-50%);border:5px solid transparent;border-top-color:#1f2937;}'
    + '.tg-term:hover .tg-tip,.tg-term:focus .tg-tip{display:block;}</style>'
    + '<div style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:20px;margin:1rem 0;">'
    + introHtml + rows + '</div>';
};

_RENDERERS['focus_lens'] = function(b) {
  var title = b.title || '';
  var text = b.text || b.content || '';
  var titleDiv = title ? ('<div style="font-weight:700;font-size:1rem;color:#4338ca;margin-bottom:8px;">🔍 ' + _esc(title) + '</div>') : '';
  return '<div data-cb="node" data-key="' + _ckey(b.title, 'focus_lens') + '" style="margin:1.5rem 0;padding:20px 24px;border-radius:12px;border-radius:var(--a2ui-radius,12px);' +
    'background:linear-gradient(135deg,#eff6ff,#f5f3ff);border:1px solid #c7d2fe;">' +
    titleDiv +
    '<div style="font-size:0.9rem;line-height:1.7;color:#374151;">' + _md_inline(text) + '</div></div>';
};

// ── Gap atoms ────────────────────────────────────────────────────────────────

_RENDERERS['terminal_boot'] = function(b) {
  var raw = b.lines;
  var lines = Array.isArray(raw) ? raw.slice(0, 200).map(_textLoose).filter(function(t) { return t; }) : [];
  var title = _textLoose(b.title);
  var sn = _numLoose(b.speed);
  var speed = sn === null ? 380 : Math.max(30, Math.min(10000, Math.floor(sn)));
  var uid = _payloadUid(b);
  var okRe = /✓|(?<![A-Za-z0-9_])[Oo][Kk](?![A-Za-z0-9_])/;
  var errRe = /✗|(?<![A-Za-z0-9_])(?:[Ee][Rr][Rr]|[Ff][Aa][Ii][Ll])/;
  var linesHtml = '';
  for (var i = 0; i < lines.length; i++) {
    var col = okRe.test(lines[i]) ? '#22c55e' : (errRe.test(lines[i]) ? '#f87171' : '#94a3b8');
    linesHtml += '<div id="tb-' + uid + '-' + i + '" style="line-height:1.9;color:' + col + ';">'
      + '<span aria-hidden="true" style="color:#64748b;margin-right:10px;user-select:none;">$</span>' + _esc(lines[i]) + '</div>';
  }
  return '<div style="background:#0a0f1e;border:1px solid #1e293b;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:20px 24px;margin:1rem 0;font-family:\'Courier New\',monospace;font-size:0.84rem;">'
    + (title ? '<div style="font-size:0.7rem;font-weight:700;color:#8b9bb0;text-transform:uppercase;letter-spacing:0.12em;margin-bottom:14px;">' + _esc(title) + '</div>' : '')
    + '<div>' + linesHtml + '</div>'
    + '<span aria-hidden="true" id="tb-cur-' + uid + '" style="display:inline-block;width:8px;height:14px;background:#22c55e;vertical-align:middle;margin-left:2px;animation:tb-bl-' + uid + ' 1s step-end infinite;"></span>'
    + '<style>@keyframes tb-bl-' + uid + '{0%,100%{opacity:1;}50%{opacity:0;}}@media (prefers-reduced-motion:reduce){#tb-cur-' + uid + '{animation:none;}}</style>'
    + '<script>(function(){'
    + 'var els=[];for(var i=0;i<' + lines.length + ';i++){var el=document.getElementById("tb-' + uid + '-"+i);if(el)els.push(el);}'
    + 'var cur=document.getElementById("tb-cur-' + uid + '");'
    + 'if(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches){if(cur)cur.style.display="none";return;}'
    + 'els.forEach(function(e){e.style.opacity="0";});'
    + 'var n=0;function next(){if(n<els.length){els[n].style.opacity="1";n++;setTimeout(next,' + speed + ');}else if(cur){cur.style.display="none";}}'
    + 'setTimeout(next,400);'
    + '})();<\/script>'
    + '</div>';
};

_RENDERERS['stagger_list'] = function(b) {
  var rawItems = Array.isArray(b.items) ? b.items : [];
  var dir = _textLoose(b.direction);
  var staggerNum = _numLoose(b.stagger);
  if (staggerNum === null) {
    staggerNum = 0.1;
  }
  if (staggerNum < 0) staggerNum = 0;
  if (staggerNum > 2) staggerNum = 2;

  var uid = _payloadUid(b);
  var startT = dir === 'left' ? 'translateX(-22px)' :
               dir === 'right' ? 'translateX(22px)' :
               dir === 'down' ? 'translateY(-14px)' : 'translateY(16px)';

  var css = '<style>' +
    '.sl-' + uid + '{opacity:0;animation:sl-' + uid + ' 0.45s ease both;}' +
    '@keyframes sl-' + uid + '{from{opacity:0;transform:' + startT + ';}to{opacity:1;transform:none;}}' +
    '@media (prefers-reduced-motion:reduce){.sl-' + uid + '{opacity:1;animation:none;}}' +
    '</style>';

  var itemsHtml = '';
  var count = 0;
  for (var i = 0; i < rawItems.length && count < 100; i++) {
    var it = rawItems[i];
    if (it === null || it === undefined) continue;
    var dlyVal = Math.floor(count * staggerNum * 100 + 0.5) / 100;
    var delayStr = String(dlyVal) + 's';

    if (typeof it === 'string') {
      itemsHtml += '<div class="sl-' + uid + '" style="animation-delay:' + delayStr + ';padding:10px 14px;background:#fafafa;background:var(--a2ui-surface-muted,#fafafa);border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);font-size:0.9rem;color:#374151;">' + _md_inline(it) + '</div>';
      count++;
    } else if (typeof it === 'object' && !Array.isArray(it)) {
      var icon = _textLoose(it.icon);
      if (!icon) icon = '•';
      var text = _textLoose(it.text != null ? it.text : it.label);
      var sub = _textLoose(it.sub != null ? it.sub : it.description);
      itemsHtml += '<div class="sl-' + uid + '" style="animation-delay:' + delayStr + ';padding:12px 16px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;display:flex;gap:12px;align-items:flex-start;">' +
        '<span style="font-size:1.2rem;flex-shrink:0;line-height:1.4;">' + _esc(icon) + '</span>' +
        '<div><div style="font-size:0.9rem;font-weight:600;color:#111827;">' + _esc(text) + '</div>' +
        (sub ? '<div style="font-size:0.8rem;color:var(--muted,#5f6368);margin-top:2px;">' + _esc(sub) + '</div>' : '') +
        '</div></div>';
      count++;
    }
  }

  return css + '<div style="margin:1rem 0;display:flex;flex-direction:column;gap:8px;">' + itemsHtml + '</div>';
};

_RENDERERS['liquid_button'] = function(b) {
  var label = b.text || b.label || b.title || 'Action';
  var color = b.color || '#4f46e5';
  var uid = Math.random().toString(36).substr(2, 6);
  return '<style>'
    + '.lq-' + uid + '{background:' + _esc(color) + ';color:#fff;font-weight:700;font-size:0.95rem;padding:14px 36px;border:none;border-radius:50%;cursor:pointer;transition:border-radius 0.45s cubic-bezier(0.34,1.56,0.64,1),transform 0.2s ease,box-shadow 0.2s ease;box-shadow:0 4px 22px ' + _esc(color) + '55;}'
    + '.lq-' + uid + ':hover{border-radius:14px;transform:scale(1.05);box-shadow:0 6px 30px ' + _esc(color) + '77;}'
    + '.lq-' + uid + ':active{transform:scale(0.96);border-radius:50%;}'
    + '</style>'
    + '<div data-cb="node" data-key="' + _ckey(b.text, 'liquid_button') + '" style="margin:1rem 0;text-align:center;"><button class="lq-' + uid + '">' + _esc(label) + '</button></div>';
};

_RENDERERS['highlight_sweep'] = function(b) {
  var rawText = b.text !== undefined ? b.text : (b.content !== undefined ? b.content : '');
  var text = _esc(rawText);
  var color = _esc(b.color !== undefined ? b.color : '#4f46e5');
  var delay = parseFloat(b.delay !== undefined ? b.delay : 0);
  var size = _esc(b.size !== undefined ? b.size : '1.5rem');

  function md5(string) {
    function rotateLeft(lValue, iShiftBits) {
      return (lValue << iShiftBits) | (lValue >>> (32 - iShiftBits));
    }
    function addUnsigned(lX, lY) {
      var lX4, lY4, lX8, lY8, lResult;
      lX8 = (lX & 0x80000000);
      lY8 = (lY & 0x80000000);
      lX4 = (lX & 0x40000000);
      lY4 = (lY & 0x40000000);
      lResult = (lX & 0x3FFFFFFF) + (lY & 0x3FFFFFFF);
      if (lX4 & lY4) return (lResult ^ 0x80000000 ^ lX8 ^ lY8);
      if (lX4 | lY4) {
        if (lResult & 0x40000000) return (lResult ^ 0xC0000000 ^ lX8 ^ lY8);
        else return (lResult ^ 0x40000000 ^ lX8 ^ lY8);
      } else {
        return (lResult ^ lX8 ^ lY8);
      }
    }
    function F(x, y, z) { return (x & y) | ((~x) & z); }
    function G(x, y, z) { return (x & z) | (y & (~z)); }
    function H(x, y, z) { return (x ^ y ^ z); }
    function I(x, y, z) { return (y ^ (x | (~z))); }
    function FF(a, b, c, d, x, s, ac) {
      a = addUnsigned(a, addUnsigned(addUnsigned(F(b, c, d), x), ac));
      return addUnsigned(rotateLeft(a, s), b);
    }
    function GG(a, b, c, d, x, s, ac) {
      a = addUnsigned(a, addUnsigned(addUnsigned(G(b, c, d), x), ac));
      return addUnsigned(rotateLeft(a, s), b);
    }
    function HH(a, b, c, d, x, s, ac) {
      a = addUnsigned(a, addUnsigned(addUnsigned(H(b, c, d), x), ac));
      return addUnsigned(rotateLeft(a, s), b);
    }
    function II(a, b, c, d, x, s, ac) {
      a = addUnsigned(a, addUnsigned(addUnsigned(I(b, c, d), x), ac));
      return addUnsigned(rotateLeft(a, s), b);
    }
    function convertToWordArray(string) {
      var lWordCount;
      var lMessageLength = string.length;
      var lNumberOfWords_temp1 = lMessageLength + 8;
      var lNumberOfWords_temp2 = (lNumberOfWords_temp1 - (lNumberOfWords_temp1 % 64)) / 64;
      var lNumberOfWords = (lNumberOfWords_temp2 + 1) * 16;
      var lWordArray = Array(lNumberOfWords - 1);
      var lBytePosition = 0;
      var lByteCount = 0;
      while (lByteCount < lMessageLength) {
        lWordCount = (lByteCount - (lByteCount % 4)) / 4;
        lBytePosition = (lByteCount % 4) * 8;
        lWordArray[lWordCount] = (lWordArray[lWordCount] | (string.charCodeAt(lByteCount) << lBytePosition));
        lByteCount++;
      }
      lWordCount = (lByteCount - (lByteCount % 4)) / 4;
      lBytePosition = (lByteCount % 4) * 8;
      lWordArray[lWordCount] = lWordArray[lWordCount] | (0x80 << lBytePosition);
      lWordArray[lNumberOfWords - 2] = lMessageLength << 3;
      lWordArray[lNumberOfWords - 1] = lMessageLength >>> 29;
      return lWordArray;
    }
    function wordToHex(lValue) {
      var wordToHexValue = '', wordToHexValue_temp = '', lByte, lCount;
      for (lCount = 0; lCount <= 3; lCount++) {
        lByte = (lValue >>> (lCount * 8)) & 255;
        wordToHexValue_temp = '0' + lByte.toString(16);
        wordToHexValue = wordToHexValue + wordToHexValue_temp.substr(wordToHexValue_temp.length - 2, 2);
      }
      return wordToHexValue;
    }
    function utf8Encode(string) {
      string = string.replace(/\r\n/g, '\n');
      var utftext = '';
      for (var n = 0; n < string.length; n++) {
        var c = string.charCodeAt(n);
        if (c < 128) {
          utftext += String.fromCharCode(c);
        } else if ((c > 127) && (c < 2048)) {
          utftext += String.fromCharCode((c >> 6) | 192);
          utftext += String.fromCharCode((c & 63) | 128);
        } else {
          utftext += String.fromCharCode((c >> 12) | 224);
          utftext += String.fromCharCode(((c >> 6) & 63) | 128);
          utftext += String.fromCharCode((c & 63) | 128);
        }
      }
      return utftext;
    }
    var x = convertToWordArray(utf8Encode(string));
    var k, AA, BB, CC, DD, a, b, c, d;
    var S11 = 7, S12 = 12, S13 = 17, S14 = 22;
    var S21 = 5, S22 = 9, S23 = 14, S24 = 20;
    var S31 = 4, S32 = 11, S33 = 16, S34 = 23;
    var S41 = 6, S42 = 10, S43 = 15, S44 = 21;
    a = 0x67452301; b = 0xEFCDAB89; c = 0x98BADCFE; d = 0x10325476;
    for (k = 0; k < x.length; k += 16) {
      AA = a; BB = b; CC = c; DD = d;
      a = FF(a, b, c, d, x[k + 0], S11, 0xD76AA478);
      d = FF(d, a, b, c, x[k + 1], S12, 0xE8C7B756);
      c = FF(c, d, a, b, x[k + 2], S13, 0x242070DB);
      b = FF(b, c, d, a, x[k + 3], S14, 0xC1BDCEEE);
      a = FF(a, b, c, d, x[k + 4], S11, 0xF57C0FAF);
      d = FF(d, a, b, c, x[k + 5], S12, 0x4787C62A);
      c = FF(c, d, a, b, x[k + 6], S13, 0xA8304613);
      b = FF(b, c, d, a, x[k + 7], S14, 0xFD469501);
      a = FF(a, b, c, d, x[k + 8], S11, 0x698098D8);
      d = FF(d, a, b, c, x[k + 9], S12, 0x8B44F7AF);
      c = FF(c, d, a, b, x[k + 10], S13, 0xFFFF5BB1);
      b = FF(b, c, d, a, x[k + 11], S14, 0x895CD7BE);
      a = FF(a, b, c, d, x[k + 12], S11, 0x6B901122);
      d = FF(d, a, b, c, x[k + 13], S12, 0xFD987193);
      c = FF(c, d, a, b, x[k + 14], S13, 0xA679438E);
      b = FF(b, c, d, a, x[k + 15], S14, 0x49B40821);
      a = GG(a, b, c, d, x[k + 1], S21, 0xF61E2562);
      d = GG(d, a, b, c, x[k + 6], S22, 0xC040B340);
      c = GG(c, d, a, b, x[k + 11], S23, 0x265E5A51);
      b = GG(b, c, d, a, x[k + 0], S24, 0xE9B6C7AA);
      a = GG(a, b, c, d, x[k + 5], S21, 0xD62F105D);
      d = GG(d, a, b, c, x[k + 10], S22, 0x2441453);
      c = GG(c, d, a, b, x[k + 15], S23, 0xD8A1E681);
      b = GG(b, c, d, a, x[k + 4], S24, 0xE7D3FBC8);
      a = GG(a, b, c, d, x[k + 9], S21, 0x21E1CDE6);
      d = GG(d, a, b, c, x[k + 14], S22, 0xC33707D6);
      c = GG(c, d, a, b, x[k + 3], S23, 0xF4D50D87);
      b = GG(b, c, d, a, x[k + 8], S24, 0x455A14ED);
      a = GG(a, b, c, d, x[k + 13], S21, 0xA9E3E905);
      d = GG(d, a, b, c, x[k + 2], S22, 0xFCEFA3F8);
      c = GG(c, d, a, b, x[k + 7], S23, 0x676F02D9);
      b = GG(b, c, d, a, x[k + 12], S24, 0x8D2A4C8A);
      a = HH(a, b, c, d, x[k + 5], S31, 0xFFFA3942);
      d = HH(d, a, b, c, x[k + 8], S32, 0x8771F681);
      c = HH(c, d, a, b, x[k + 11], S33, 0x6D9D6122);
      b = HH(b, c, d, a, x[k + 14], S34, 0xFDE5380C);
      a = HH(a, b, c, d, x[k + 1], S31, 0xA4BEEA44);
      d = HH(d, a, b, c, x[k + 4], S32, 0x4BDECFA9);
      c = HH(c, d, a, b, x[k + 7], S33, 0xF6BB4B60);
      b = HH(b, c, d, a, x[k + 10], S34, 0xBEBFBC70);
      a = HH(a, b, c, d, x[k + 13], S31, 0x289B7EC6);
      d = HH(d, a, b, c, x[k + 0], S32, 0xEAA127FA);
      c = HH(c, d, a, b, x[k + 3], S33, 0xD4EF3085);
      b = HH(b, c, d, a, x[k + 6], S34, 0x4881D05);
      a = HH(a, b, c, d, x[k + 9], S31, 0xD9D4D039);
      d = HH(d, a, b, c, x[k + 12], S32, 0xE6DB99E5);
      c = HH(c, d, a, b, x[k + 15], S33, 0x1FA27CF8);
      b = HH(b, c, d, a, x[k + 2], S34, 0xC4AC5665);
      a = II(a, b, c, d, x[k + 0], S41, 0xF4292244);
      d = II(d, a, b, c, x[k + 7], S42, 0x432AFF97);
      c = II(c, d, a, b, x[k + 14], S43, 0xAB9423A7);
      b = II(b, c, d, a, x[k + 5], S44, 0xFC93A039);
      a = II(a, b, c, d, x[k + 12], S41, 0x655B59C3);
      d = II(d, a, b, c, x[k + 3], S42, 0x8F0CCC92);
      c = II(c, d, a, b, x[k + 10], S43, 0xFFEFF47D);
      b = II(b, c, d, a, x[k + 1], S44, 0x85845DD1);
      a = II(a, b, c, d, x[k + 8], S41, 0x6FA87E4F);
      d = II(d, a, b, c, x[k + 15], S42, 0xFE2CE6E0);
      c = II(c, d, a, b, x[k + 6], S43, 0xA3014314);
      b = II(b, c, d, a, x[k + 13], S44, 0x4E0811A1);
      a = II(a, b, c, d, x[k + 4], S41, 0xF7537E82);
      d = II(d, a, b, c, x[k + 11], S42, 0xBD3AF235);
      c = II(c, d, a, b, x[k + 2], S43, 0x2AD7D2BB);
      b = II(b, c, d, a, x[k + 9], S44, 0xEB86D391);
      a = addUnsigned(a, AA);
      b = addUnsigned(b, BB);
      c = addUnsigned(c, CC);
      d = addUnsigned(d, DD);
    }
    return (wordToHex(a) + wordToHex(b) + wordToHex(c) + wordToHex(d)).toLowerCase();
  }

  var uid = 'hs' + md5(text).substr(0, 5);
  var dly = delay.toFixed(2) + 's';
  var kf = '@keyframes ' + uid + '{from{background-size:0% 40%;}to{background-size:100% 40%;}}';
  return '<style>' + kf + '</style>' +
    '<span data-cb="node" data-key="' + _ckey(b.text, 'highlight_sweep') + '" style="font-size:' + size + ';font-weight:700;' +
    'background-image:linear-gradient(' + color + '44,' + color + '44);' +
    'background-repeat:no-repeat;background-position:0 85%;background-size:0% 40%;' +
    'animation:' + uid + ' 0.6s ease ' + dly + 's forwards;display:inline;">' +
    text + '</span>';
};

_RENDERERS['progress_reveal'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var valRaw = _numLoose(b.value);
  if (valRaw === null) valRaw = _numLoose(b.percent);
  var value = valRaw !== null ? valRaw : 0;
  var label = _firstText(b.label, b.title);
  var color = _safe_css(b.color, '#4f46e5');
  var suffix = (b.suffix !== undefined && b.suffix !== null) ? _textLoose(b.suffix) : '%';
  var heightRaw = _numLoose(b.height);
  var height = (heightRaw !== null && heightRaw > 0) ? Math.min(Math.floor(heightRaw + 0.5), 400) : 10;
  var prefix = 'pr-' + _payloadUid(b);
  var ckVal = _firstText(b.label, 'progress_reveal');
  var targetVal = _textLoose(Math.max(-1e15, Math.min(value, 1e15)));
  var labelHtml = label ?
    ('<span style="font-size:0.875rem;font-weight:600;color:#374151;">' + _esc(label) + '</span>') :
    '<span></span>';
  return '<div data-cb="node" data-key="' + _esc(ckVal) + '" id="' + prefix + '-wrap" data-target="' + _esc(targetVal) + '" data-suffix="' + _esc(suffix) + '" style="margin:1rem 0;">' +
    '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;">' +
    labelHtml +
    '<span id="' + prefix + '-val" aria-hidden="true" style="font-size:0.875rem;font-weight:700;color:' + color + ';">0' + _esc(suffix) + '</span>' +
    '<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;">' + _esc(targetVal + suffix) + '</span>' +
    '</div>' +
    '<div style="height:' + height + 'px;background:#f3f4f6;border-radius:999px;overflow:hidden;">' +
    '<div id="' + prefix + '-bar" style="height:100%;width:0%;background:' + color + ';border-radius:999px;transition:width 1.3s cubic-bezier(0.34,1.1,0.64,1);"></div>' +
    '</div>' +
    '<script>(function(){' +
    'var wrap=document.getElementById("' + prefix + '-wrap");' +
    'var bar=document.getElementById("' + prefix + '-bar");' +
    'var val=document.getElementById("' + prefix + '-val");' +
    'if(!wrap||!bar||!val)return;' +
    'var target=Number(wrap.getAttribute("data-target"))||0;var suf=wrap.getAttribute("data-suffix")||"";var done=false;' +
    'var calm=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;' +
    'function run(){if(done)return;done=true;' +
    'bar.style.width=Math.max(0,Math.min(target,100))+"%";' +
    'if(calm){bar.style.transition="none";val.textContent=Math.round(target)+suf;return;}' +
    'var t0=null,dur=1300;' +
    'function step(ts){if(!t0)t0=ts;var p=Math.min((ts-t0)/dur,1);val.textContent=Math.round(target*p)+suf;if(p<1)requestAnimationFrame(step);}' +
    'requestAnimationFrame(step);}' +
    'if("IntersectionObserver" in window){' +
    'new IntersectionObserver(function(es,ob){if(es[0].isIntersecting){run();ob.disconnect();}},{threshold:0.3}).observe(wrap);' +
    '}else{run();}' +
    '})();<\/script>' +
    '</div>';
};

// ── High-impact visual atoms ─────────────────────────────────────────────────

_RENDERERS['big_reveal'] = function(b) {
  var text  = b.text  || b.value || b.label || '';
  var sub   = b.sub   || b.subtitle || '';
  var color = b.color || '#1f2937';
  var size  = b.size  || '5rem';
  var delay = parseFloat(b.delay !== undefined ? b.delay : 0.1);
  var uid = Math.random().toString(36).substr(2, 6);
  var k = b.text ? _esc(String(b.text)) : 'big_reveal';
  return '<style>@keyframes br-' + uid + '{from{opacity:0;transform:scale(0.35);}to{opacity:1;transform:scale(1);}}</style>'
    + '<div data-cb="node" data-key="' + k + '" style="text-align:center;padding:44px 24px;margin:1rem 0;">'
    + '<div style="font-size:' + _esc(size) + ';font-weight:900;color:' + _esc(color) + ';line-height:1.05;overflow-wrap:anywhere;animation:br-' + uid + ' 0.75s cubic-bezier(0.34,1.56,0.64,1) ' + delay + 's both;">' + _esc(text) + '</div>'
    + (sub ? '<div style="font-size:1.05rem;color:#6b7280;margin-top:14px;font-weight:500;animation:br-' + uid + ' 0.75s cubic-bezier(0.34,1.56,0.64,1) ' + (delay+0.18) + 's both;">' + _esc(sub) + '</div>' : '')
    + '</div>';
};

_RENDERERS['kinetic_headline'] = function(b) {
  var text  = b.text || b.title || '';
  var size  = b.size  || '2.6rem';
  var color = b.color || '#111827';
  var gap   = parseFloat(b.stagger !== undefined ? b.stagger : 0.08);
  var style = b.style || 'up';
  var uid = Math.random().toString(36).substr(2, 6);
  var fromT = style==='down'?'translateY(-22px)':style==='scale'?'scale(0.5)':style==='fade'?'none':'translateY(26px)';
  var words = text.split(' ');
  return '<style>@keyframes kh-' + uid + '{from{opacity:0;transform:' + fromT + ';}to{opacity:1;transform:none;}}</style>'
    + '<div data-cb="node" data-key="' + _ckey(b.text, 'kinetic_headline') + '" style="margin:1rem 0;font-size:' + _esc(size) + ';font-weight:800;color:' + _esc(color) + ';line-height:1.2;">'
    + words.map(function(w, i) {
        return '<span style="display:inline-block;opacity:0;animation:kh-' + uid + ' 0.55s ease ' + (i*gap) + 's both;margin-right:0.22em;">' + _esc(w) + '</span>';
      }).join('')
    + '</div>';
};

_RENDERERS['text_reveal_mask'] = function(b) {
  var text  = b.text  || b.title || '';
  var size  = b.size  || '2rem';
  var color = b.color || '#111827';
  var delay = parseFloat(b.delay !== undefined ? b.delay : 0.2);
  var uid = Math.random().toString(36).substr(2, 6);
  return '<style>@keyframes trm-' + uid + '{from{clip-path:inset(0 100% 0 0);}to{clip-path:inset(0 0% 0 0);}}</style>'
    + '<div data-cb="node" data-key="' + _ckey(b.text, 'text_reveal_mask') + '" style="margin:1rem 0;overflow:hidden;">'
    + '<div style="font-size:' + _esc(size) + ';font-weight:800;color:' + _esc(color) + ';line-height:1.3;animation:trm-' + uid + ' 1s cubic-bezier(0.77,0,0.175,1) ' + delay + 's both;">' + _esc(text) + '</div>'
    + '</div>';
};

_RENDERERS['split_reveal'] = function(b) {
  var title = _textLoose(b.title);
  var text = _textLoose(b.text) || _textLoose(b.content);
  var color = (typeof b.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(b.color)) ? b.color : '#4f46e5';

  var delayNum = 0.2;
  if (typeof b.delay === 'number' && isFinite(b.delay)) {
    delayNum = b.delay;
  } else if (typeof b.delay === 'string' && /^\s*-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?\s*$/.test(b.delay) && isFinite(Number(b.delay))) {
    delayNum = Number(b.delay);
  }
  if (delayNum < 0) delayNum = 0;
  if (delayNum > 10) delayNum = 10;
  var delayStr = String(Math.floor(delayNum * 100 + 0.5) / 100);

  var uid = _payloadUid(b);
  return '<style>'
    + '.sr-t-' + uid + '{position:absolute;top:0;left:0;right:0;height:51%;background:' + color + ';z-index:2;animation:sr-top-' + uid + ' 0.75s cubic-bezier(0.77,0,0.175,1) ' + delayStr + 's both;}'
    + '.sr-b-' + uid + '{position:absolute;bottom:0;left:0;right:0;height:51%;background:' + color + ';z-index:2;animation:sr-bot-' + uid + ' 0.75s cubic-bezier(0.77,0,0.175,1) ' + delayStr + 's both;}'
    + '@keyframes sr-top-' + uid + '{from{transform:translateY(0);}to{transform:translateY(-100%);}}'
    + '@keyframes sr-bot-' + uid + '{from{transform:translateY(0);}to{transform:translateY(100%);}}'
    + '@media (prefers-reduced-motion:reduce){.sr-t-' + uid + ',.sr-b-' + uid + '{display:none;}}'
    + '</style>'
    + '<div data-cb="node" data-key="' + _ckey(b.title, 'split_reveal') + '" style="position:relative;border-radius:16px;overflow:hidden;margin:1rem 0;">'
    + '<div style="padding:32px;background:#ffffff;background:var(--a2ui-surface,#ffffff);border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:16px;">'
    + (title ? '<div style="font-size:1.2rem;font-weight:700;color:#111827;margin-bottom:10px;">' + _esc(title) + '</div>' : '')
    + (text  ? '<div style="color:#374151;line-height:1.7;">' + _md_inline(text) + '</div>' : '')
    + '</div>'
    + '<div class="sr-t-' + uid + '"></div>'
    + '<div class="sr-b-' + uid + '"></div>'
    + '</div>';
};

_RENDERERS['mesh_gradient'] = function(b) {
  var title  = b.title  || '';
  var text   = b.text   || b.content || '';
  var bg     = b.bg     || '#0f0a1e';
  var colors = b.colors || ['#f43f5e','#4f46e5','#22d3ee','#f59e0b'];
  var positions = ['12% 18%','82% 8%','18% 82%','78% 78%','50% 45%'];
  var gradients = colors.map(function(c, i) {
    return 'radial-gradient(ellipse 55% 45% at ' + positions[i % positions.length] + ',' + _esc(c) + '44,transparent)';
  }).join(',');
  return '<div data-cb="node" data-key="' + _ckey(b.title, 'mesh_gradient') + '" style="border-radius:20px;overflow:hidden;padding:44px 36px;margin:1rem 0;background:' + _esc(bg) + ';background-image:' + gradients + ';">'
    + (title ? '<div style="font-size:1.3rem;font-weight:800;color:#fff;margin-bottom:12px;">' + _esc(title) + '</div>' : '')
    + (text  ? '<div style="color:rgba(255,255,255,0.82);line-height:1.75;">' + _markdownToHtml(text) + '</div>' : '')
    + '</div>';
};

_RENDERERS['marquee_strip'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var uid = _payloadUid(b);
  var prefix = 'mqs_' + uid;

  var rawItems = Array.isArray(b.items) ? b.items : (Array.isArray(b.tags) ? b.tags : (Array.isArray(b.words) ? b.words : []));
  var items = rawItems.slice(0, 200);

  var speedRaw = b.speed;
  var dur = '25s';
  var speedNum = _numLoose(speedRaw);
  if (speedNum !== null && speedNum > 0) {
    dur = _textLoose(Math.min(Math.max(speedNum, 1), 3600)) + 's';
  } else {
    var speedStr = _textLoose(speedRaw).trim().toLowerCase();
    if (speedStr === 'slow') dur = '40s';
    else if (speedStr === 'fast') dur = '12s';
    else dur = '25s';
  }

  var direction = _textLoose(b.direction).toLowerCase();
  var animDir = direction === 'right' ? 'reverse' : 'normal';
  var pauseOnHover = b.pause_on_hover !== false;
  var label = _firstText(b.label, b.title);
  var gap = (typeof b.gap === 'number' && _textLoose(b.gap)) ? _textLoose(b.gap) + 'px' : _safe_css(b.gap, '40px');
  var bg = _safe_css(_firstText(b.background, b.bg), '');
  var color = _safe_css(b.color, '');
  var separator = _textLoose(b.separator);

  function renderItem(item, isDup) {
    var sepSpan = separator ? '<span style="opacity:0.3;margin-left:8px;" aria-hidden="true">' + _esc(separator) + '</span>' : '';
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      var img = _safe_href(item.image_url, ['http', 'https', 'data']);
      var text = _firstText(item.text, item.label);
      var icon = _textLoose(item.icon);
      var k = text || img || icon;
      var attr = !isDup ? (' data-cb="tile" data-key="' + _esc(k) + '"') : '';
      var imgHtml = img ?
        ('<img src="' + img + '" alt="' + _esc(text) + '" style="height:28px;object-fit:contain;vertical-align:middle;opacity:0.75;">') : '';
      var iconHtml = icon ? ('<span style="margin-right:4px;">' + _esc(icon) + '</span>') : '';
      return '<span' + attr + ' style="display:inline-flex;align-items:center;gap:8px;white-space:nowrap;font-size:0.9rem;font-weight:500;">' +
        imgHtml + iconHtml + _esc(text) + sepSpan + '</span>';
    }
    var t = _textLoose(item);
    var attrStr = !isDup ? (' data-cb="tile" data-key="' + _esc(t) + '"') : '';
    return '<span' + attrStr + ' style="display:inline-block;white-space:nowrap;font-size:0.9rem;font-weight:500;">' +
      _esc(t) + sepSpan + '</span>';
  }

  var itemsContent = '';
  var itemsContentDup = '';
  for (var i = 0; i < items.length; i++) {
    itemsContent += renderItem(items[i], false);
    itemsContentDup += renderItem(items[i], true);
  }

  var trackContent =
    '<span style="display:inline-flex;align-items:center;gap:' + gap + ';padding-right:' + gap + ';">' +
    itemsContent + '</span>' +
    '<span aria-hidden="true" style="display:inline-flex;align-items:center;gap:' + gap + ';padding-right:' + gap + ';">' +
    itemsContentDup + '</span>';

  var labelHtml = label ?
    ('<div style="font-size:0.75rem;font-weight:600;color:var(--muted,#5f6368);letter-spacing:0.08em;text-transform:uppercase;margin-bottom:10px;">' +
    _esc(label) + '</div>') : '';

  var pauseCss = pauseOnHover ? ('.' + prefix + '-track:hover{animation-play-state:paused!important;}') : '';
  var containerBg = bg ? ('background:' + bg + ';border-radius:12px;') : 'border-top:1px solid #f0f0f0;border-bottom:1px solid #f0f0f0;';
  var containerColor = color ? ('color:' + color + ';') : 'color:#5f6368;';

  return '<style>' +
    '@keyframes ' + prefix + '-scroll{from{transform:translateX(0);}to{transform:translateX(-50%);}}' +
    '.' + prefix + '-track{display:flex;animation:' + prefix + '-scroll ' + dur + ' linear infinite;' +
    'animation-direction:' + animDir + ';will-change:transform;}' +
    pauseCss +
    '@media (prefers-reduced-motion:reduce){.' + prefix + '-track{animation:none;}}' +
    '</style>' +
    '<div style="margin:1rem 0;overflow:hidden;padding:12px 0;' + containerBg + containerColor + '">' +
    labelHtml +
    '<div class="' + prefix + '-track">' + trackContent + '</div>' +
    '</div>';
};

_RENDERERS['stripe_background'] = function(b) {
  var title  = b.title  || '';
  var text   = b.text   || b.content || '';
  var color1 = b.color1 || '#4f46e5';
  var color2 = b.color2 || '#4f46e5';
  var speed  = parseInt(b.speed || 5, 10);
  var uid = Math.random().toString(36).substr(2, 6);
  return '<style>'
    + '.strp-' + uid + '{background:repeating-linear-gradient(45deg,' + _esc(color1) + ',' + _esc(color1) + ' 10px,' + _esc(color2) + ' 10px,' + _esc(color2) + ' 20px);background-size:28px 28px;animation:strp-' + uid + ' ' + speed + 's linear infinite;}'
    + '@keyframes strp-' + uid + '{from{background-position:0 0;}to{background-position:56px 56px;}}'
    + '</style>'
    + '<div data-cb="node" data-key="' + _ckey(b.title, 'stripe_background') + '" class="strp-' + uid + '" style="border-radius:16px;overflow:hidden;padding:40px 32px;margin:1rem 0;">'
    + '<div style="background:rgba(0,0,0,0.38);backdrop-filter:blur(2px);border-radius:12px;padding:24px;">'
    + (title ? '<div style="font-size:1.3rem;font-weight:700;color:#fff;margin-bottom:10px;">' + _esc(title) + '</div>' : '')
    + (text  ? '<div style="color:rgba(255,255,255,0.92);line-height:1.7;">' + _markdownToHtml(text) + '</div>' : '')
    + '</div>'
    + '</div>';
};

_RENDERERS['status_timeline'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var events = Array.isArray(b.events) ? b.events : (Array.isArray(b.items) ? b.items : []);
  var title  = _firstText(b.title, '');
  var uid = 'st-' + _payloadUid(b);
  var dotColors = { done:'#22c55e', active:'#3b82f6', pending:'#d1d5db', error:'#ef4444', warning:'#f59e0b' };
  var bgColors  = { done:'#f0fdf4', active:'#eff6ff', pending:'#f9fafb', error:'#fef2f2', warning:'#fffbeb' };
  var bdColors  = { done:'#86efac', active:'#93c5fd', pending:'#e5e7eb', error:'#fecaca', warning:'#fde68a' };

  var nEvents = Math.min(events.length, 200);
  var evHtml = '';
  for (var i = 0; i < nEvents; i++) {
    var ev = events[i];
    if (!ev || typeof ev !== 'object' || Array.isArray(ev)) continue;
    var statusRaw = _firstText(ev.status, 'pending').toLowerCase();
    var dot = dotColors.hasOwnProperty(statusRaw) ? dotColors[statusRaw] : dotColors.pending;
    var bg  = bgColors.hasOwnProperty(statusRaw) ? bgColors[statusRaw] : bgColors.pending;
    var bd  = bdColors.hasOwnProperty(statusRaw) ? bdColors[statusRaw] : bdColors.pending;
    var isLast = (i === nEvents - 1);
    var delay  = (i * 0.14).toFixed(2) + 's';
    var activeShadow = statusRaw === 'active' ? 'box-shadow:0 0 0 4px ' + dot + '33;' : '';

    var titleText = _firstText(ev.title, ev.label, '');
    var dateText  = _firstText(ev.date, ev.timestamp, '');
    var descText  = _firstText(ev.text, ev.description, '');

    var lineDiv = !isLast ? '<div style="width:2px;flex:1;background:#e5e7eb;margin:4px 0;min-height:16px;"></div>' : '';
    var mb = isLast ? '0' : '10px';

    var titlePart = titleText ? '<div style="font-size:0.9rem;font-weight:600;color:#111827;">' + _esc(titleText) + '</div>' : '';
    var datePart  = dateText ? '<div style="font-size:0.72rem;color:' + dot + ';font-weight:600;text-transform:uppercase;letter-spacing:0.06em;margin-top:2px;">' + _esc(dateText) + '</div>' : '';
    var descPart  = descText ? '<div style="font-size:0.82rem;color:var(--muted,#5f6368);line-height:1.5;margin-top:5px;">' + _esc(descText) + '</div>' : '';

    evHtml += '<div style="display:flex;gap:16px;opacity:0;animation:' + uid + ' 0.4s ease ' + delay + ' both;">'
      + '<div style="display:flex;flex-direction:column;align-items:center;flex-shrink:0;width:16px;">'
      + '<div style="width:14px;height:14px;border-radius:50%;background:' + dot + ';flex-shrink:0;margin-top:5px;' + activeShadow + '"></div>'
      + lineDiv
      + '</div>'
      + '<div style="background:' + bg + ';border:1px solid ' + bd + ';border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:12px 16px;flex:1;margin-bottom:' + mb + ';">'
      + titlePart + datePart + descPart
      + '</div>'
      + '</div>';
  }

  var titleHtml = title ? '<div style="font-size:1rem;font-weight:700;color:#111827;margin-bottom:16px;">' + _esc(title) + '</div>' : '';
  var kfStyle = '<style>'
    + '@keyframes ' + uid + '{from{opacity:0;transform:translateX(-14px);}to{opacity:1;transform:none;}}'
    + '@media (prefers-reduced-motion:reduce){'
    + 'div[style*="animation:' + uid + '"]{animation:none !important;opacity:1 !important;transform:none !important;}'
    + '}'
    + '</style>';

  return kfStyle
    + '<div style="border:1px solid #e5e7eb;border-radius:12px;padding:20px;margin:1rem 0;">'
    + titleHtml
    + evHtml
    + '</div>';
};

_RENDERERS['counter_group'] = function(b) {
  var stats = b.stats || b.items || [];
  var uid = Math.random().toString(36).substr(2, 6);
  var cellsHtml = stats.map(function(stat, i) {
    var val   = parseFloat(stat.value || stat.end || 0);
    var dec   = stat.decimals !== undefined ? parseInt(stat.decimals, 10) : (String(val).indexOf('.')>-1?String(val).split('.')[1].length:0);
    var pre   = stat.prefix  || '';
    var suf   = stat.suffix  || '';
    var label = stat.label   || stat.title || '';
    var color = stat.color   || '#4f46e5';
    var notLast = i < stats.length - 1;
    var sKey = _esc(String(label));
    return '<div data-cb="bar" data-key="' + sKey + '" style="flex:1;min-width:90px;text-align:center;padding:0 16px;' + (notLast?'border-right:1px solid #eaeaea;border-right:1px solid var(--asw-border,#eaeaea);':'') + '">'
      + '<div id="cg-' + uid + '-' + i + '" data-e="' + val + '" data-d="' + dec + '" data-p="' + _esc(pre) + '" data-s="' + _esc(suf) + '" style="font-size:2.4rem;font-weight:800;color:' + _esc(color) + ';line-height:1;">' + _esc(pre) + '0' + _esc(suf) + '</div>'
      + (label ? '<div data-cb="label" data-key="' + sKey + '" style="font-size:0.78rem;color:var(--muted,#5f6368);font-weight:500;margin-top:6px;">' + _esc(label) + '</div>' : '')
      + '</div>';
  }).join('');
  return '<div id="cg-wrap-' + uid + '" style="border:1px solid #e5e7eb;border-radius:16px;padding:28px 8px;margin:1rem 0;display:flex;flex-wrap:wrap;gap:0;background:#fff;align-items:center;">'
    + cellsHtml
    + '</div>'
    + '<script>(function(){'
    + 'var wrap=document.getElementById("cg-wrap-' + uid + '");'
    + 'var n=' + stats.length + ';var els=[];for(var i=0;i<n;i++){var el=document.getElementById("cg-' + uid + '-"+i);if(el)els.push(el);}'
    + 'var done=false,dur=1600;'
    + 'function run(){if(done)return;done=true;var t0=null;'
    + 'function step(ts){if(!t0)t0=ts;var p=Math.min((ts-t0)/dur,1);var ease=p<0.5?2*p*p:1-Math.pow(-2*p+2,2)/2;'
    + 'els.forEach(function(el){var e=parseFloat(el.dataset.e||0),d=parseInt(el.dataset.d||0),p2=el.dataset.p||"",s=el.dataset.s||"";el.textContent=p2+(e*ease).toFixed(d)+s;});'
    + 'if(p<1)requestAnimationFrame(step);}'
    + 'requestAnimationFrame(step);}'
    + 'if("IntersectionObserver" in window){new IntersectionObserver(function(es,ob){if(es[0].isIntersecting){run();ob.disconnect();}},{threshold:0.3}).observe(wrap);}else{run();}'
    + '})();<\/script>';
};

_RENDERERS['orbit_diagram'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var center = _firstText(b.center, 'Core');
  var nodesRaw = Array.isArray(b.nodes) ? b.nodes : (Array.isArray(b.items) ? b.items : []);
  var nodes = [];
  for (var ni = 0; ni < Math.min(nodesRaw.length, 200); ni++) {
    nodes.push(nodesRaw[ni]);
  }
  var color = _safe_css(b.color, '#4f46e5');
  var speedNum = _numLoose(b.speed);
  var speed = (speedNum !== null && speedNum > 0) ? speedNum : 10;
  speed = Math.min(Math.max(speed, 0.1), 3600);

  var uid = 'orb-' + _payloadUid(b);
  var n = Math.max(nodes.length, 1);
  var radius = 95;
  var size = 280;
  var cx = size / 2;
  var cy = size / 2;

  var nodeElems = '';
  var svgLines = '';
  for (var i = 0; i < nodes.length; i++) {
    var nd = nodes[i];
    var label = '';
    var nc = color;
    if (nd && typeof nd === 'object' && !Array.isArray(nd)) {
      label = _firstText(nd.label, nd.text, '');
      nc = _safe_css(nd.color, color);
    } else {
      label = _textLoose(nd);
    }

    var angle = (i / n) * 2 * Math.PI - Math.PI / 2;
    var x = Math.floor(cx + Math.cos(angle) * radius + 0.5);
    var y = Math.floor(cy + Math.sin(angle) * radius + 0.5);

    svgLines += '<line x1="' + Math.floor(cx) + '" y1="' + Math.floor(cy) + '" x2="' + x + '" y2="' + y + '" stroke="' + color + '" stroke-width="1" opacity="0.18"/>';
    nodeElems += '<div data-cb="node" data-key="' + _esc(label) + '" style="position:absolute;left:' + x + 'px;top:' + y + 'px;transform:translate(-50%,-50%);background:' + nc + ';color:#fff;font-size:0.7rem;font-weight:700;padding:5px 11px;border-radius:20px;white-space:nowrap;box-shadow:0 2px 10px rgba(0,0,0,0.15);z-index:3;">' + _esc(label) + '</div>';
  }

  var animDur = _fixedStr(speed / 4, 2) + 's';
  var styleBlock = '<style>'
    + '@keyframes ' + uid + '{to{stroke-dashoffset:-24;}}'
    + '@media (prefers-reduced-motion:reduce){'
    + 'circle[style*="' + uid + '"]{animation:none !important;}'
    + '}'
    + '</style>';

  return styleBlock
    + '<div style="display:flex;justify-content:center;margin:1rem 0;">'
    + '<div style="position:relative;width:' + size + 'px;height:' + size + 'px;">'
    + '<svg style="position:absolute;inset:0;width:100%;height:100%;" viewBox="0 0 ' + size + ' ' + size + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Orbit diagram">'
    + svgLines
    + '<circle cx="' + Math.floor(cx) + '" cy="' + Math.floor(cy) + '" r="' + radius + '" fill="none" stroke="' + color + '" stroke-width="1.5" stroke-dasharray="5 7" opacity="0.4" style="animation:' + uid + ' ' + animDur + ' linear infinite;"/>'
    + '</svg>'
    + nodeElems
    + '<div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:' + color + ';color:#fff;font-weight:700;font-size:0.85rem;width:68px;height:68px;border-radius:50%;display:flex;align-items:center;justify-content:center;text-align:center;box-shadow:0 4px 22px ' + color + '55;z-index:5;">' + _esc(center) + '</div>'
    + '</div></div>';
};

_RENDERERS['noise_card'] = function(b) {
  var title = _textLoose(b.title);
  var text = _firstText(b.text, b.content);
  var bg = _safe_css(b.bg, '#1e1b4b');
  var color = _safe_css(b.color, '#fff');
  var uid = _payloadUid(b);
  return '<div data-cb="node" data-key="' + _ckey(b.title, 'noise_card') + '" style="position:relative;border-radius:16px;overflow:hidden;padding:28px;margin:1rem 0;background:' + bg + ';">'
    + '<svg aria-hidden="true" width="0" height="0" style="position:absolute;pointer-events:none;">'
    + '<defs><filter id="nf-' + uid + '" x="0%" y="0%" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="4" stitchTiles="stitch" result="noise"/><feColorMatrix in="noise" type="saturate" values="0" result="grey"/><feBlend in="SourceGraphic" in2="grey" mode="overlay" result="blend"/><feComposite in="blend" in2="SourceGraphic" operator="in"/></filter></defs>'
    + '</svg>'
    + '<div aria-hidden="true" style="position:absolute;inset:0;opacity:0.055;background:#aaa;filter:url(#nf-' + uid + ');pointer-events:none;"></div>'
    + '<div style="position:relative;z-index:1;">'
    + (title ? '<div style="font-size:1.1rem;font-weight:700;color:' + color + ';margin-bottom:10px;">' + _esc(title) + '</div>' : '')
    + (text ? '<div style="color:' + color + ';opacity:0.8;line-height:1.7;font-size:0.9rem;">' + _markdownToHtml(text) + '</div>' : '')
    + '</div></div>';
};

_RENDERERS['comparison_morph'] = function(b) {
  var before = b.before || {};
  var after  = b.after  || {};
  var title  = b.title  || '';
  var uid = Math.random().toString(36).substr(2, 6);
  return '<div style="margin:1rem 0;">'
    + (title ? '<div style="font-size:1rem;font-weight:700;color:#111827;margin-bottom:12px;">' + _esc(title) + '</div>' : '')
    + '<style>'
    + '.cm-after-' + uid + '{position:absolute;top:0;left:0;width:100%;height:100%;padding:22px;background:#f0fdf4;border:2px solid #86efac;border-radius:12px;clip-path:inset(0 50% 0 0);box-sizing:border-box;overflow:hidden;}'
    + '.cm-hdl-' + uid + '{position:absolute;top:0;left:50%;transform:translateX(-50%);height:100%;width:2px;background:#4f46e5;pointer-events:none;}'
    + '.cm-hdl-' + uid + '::after{content:"\\u29FA";position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);background:#4f46e5;color:#fff;font-size:0.75rem;padding:4px 8px;border-radius:20px;white-space:nowrap;}'
    + '</style>'
    + '<div style="position:relative;border-radius:12px;overflow:hidden;">'
    + '<div style="padding:22px;background:#fef2f2;border:2px solid #fecaca;border-radius:12px;">'
    + '<div style="font-size:0.72rem;font-weight:700;color:#dc2626;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:10px;">' + _esc(before.label || 'Before') + '</div>'
    + '<div style="font-size:0.9rem;color:#374151;line-height:1.65;">' + _markdownToHtml(before.text || '') + '</div>'
    + '</div>'
    + '<div class="cm-after-' + uid + '" id="cm-after-' + uid + '">'
    + '<div style="font-size:0.72rem;font-weight:700;color:#11813b;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:10px;">' + _esc(after.label || 'After') + '</div>'
    + '<div style="font-size:0.9rem;color:#374151;line-height:1.65;">' + _markdownToHtml(after.text || '') + '</div>'
    + '</div>'
    + '<div class="cm-hdl-' + uid + '" id="cm-hdl-' + uid + '"></div>'
    + '</div>'
    + '<input type="range" aria-label="Compare before and after" min="0" max="100" value="50" style="width:100%;margin-top:10px;accent-color:#4f46e5;cursor:pointer;"'
    + ' oninput="(function(v){document.getElementById(\'cm-after-' + uid + '\').style.clipPath=\'inset(0 \'+(100-v)+\'% 0 0)\';document.getElementById(\'cm-hdl-' + uid + '\').style.left=v+\'%\';})(this.value)">'
    + '</div>';
};

// word_cloud — static, local-input, or live Google Sheets backed
// Schema: { type:"word_cloud", words:[{text,weight}], sheet_url:"...", write_url:"...", poll:5, palette:["#..."], placeholder:"..." }
_RENDERERS['word_cloud'] = function(b) {
  var uid         = Math.random().toString(36).substr(2, 6);
  var palette     = b.palette || ['#4f46e5','#8b5cf6','#ec4899','#f59e0b','#10b981','#3b82f6','#ef4444','#14b8a6'];
  var poll        = parseInt(b.poll || 5, 10) * 1000;
  var sheetUrl    = b.sheet_url || '';
  var writeUrl    = b.write_url || '';
  var ph          = b.placeholder || 'Type a word…';
  var accent      = b.accent || '#4f46e5';
  var staticWords = b.words || [];
  var paletteJson = _jsJson(palette);
  var staticJson  = _jsJson(staticWords.map(function(w) {
    return { text: String(w.text || w.word || w.label || ''), weight: Number(w.weight || w.count || w.size || 1) };
  }));

  return '<style>'
    // cloud canvas: relative container, words absolutely placed
    + '#wc-' + uid + '{position:relative;width:100%;min-height:calc(100vh - 80px);overflow:hidden;}'
    + '#wc-' + uid + ' span{position:absolute;display:inline-block;border-radius:6px;padding:3px 10px;cursor:default;transition:transform 0.25s,opacity 0.25s;white-space:nowrap;}'
    + '#wc-' + uid + ' span:hover{transform:scale(1.22) rotate(0deg)!important;opacity:0.85;z-index:10;}'
    + '@keyframes wc-in-' + uid + '{from{opacity:0;transform:scale(0.3) rotate(var(--r));}to{opacity:1;transform:scale(1) rotate(var(--r));}}'
    // fixed bottom input bar — same purple as accent
    + '#wc-bar-' + uid + '{position:fixed;bottom:0;left:0;right:0;display:flex;gap:10px;padding:14px 20px;'
    + 'background:' + accent + ';z-index:9999;box-shadow:0 -4px 24px rgba(0,0,0,0.18);}'
    + '#wc-inp-' + uid + '{flex:1;padding:11px 16px;border:none;border-radius:10px;font-size:1rem;outline:none;'
    + 'background:rgba(255,255,255,0.18);color:#fff;caret-color:#fff;}'
    + '#wc-inp-' + uid + '::placeholder{color:rgba(255,255,255,0.6);}'
    + '#wc-inp-' + uid + ':focus{background:rgba(255,255,255,0.28);}'
    + '#wc-btn-' + uid + '{padding:11px 22px;background:#fff;color:' + accent + ';border:none;border-radius:10px;'
    + 'font-size:1rem;font-weight:700;cursor:pointer;transition:opacity 0.2s;white-space:nowrap;}'
    + '#wc-btn-' + uid + ':hover{opacity:0.88;}'
    + (sheetUrl ? '#wc-badge-' + uid + '{position:fixed;top:10px;right:14px;font-size:0.68rem;color:var(--muted,#5f6368);z-index:9999;}' : '')
    + '</style>'
    + '<div id="wc-' + uid + '" data-static=\'' + staticJson.replace(/'/g, '&#39;') + '\' data-palette=\'' + paletteJson.replace(/'/g, '&#39;') + '\'></div>'
    + (sheetUrl ? '<div id="wc-badge-' + uid + '">● live</div>' : '')
    + '<div id="wc-bar-' + uid + '">'
    + '<input id="wc-inp-' + uid + '" type="text" placeholder="' + _esc(ph) + '" maxlength="40" autocomplete="off">'
    + '<button id="wc-btn-' + uid + '">Add ↵</button>'
    + '</div>'
    + '<script>(function(){'
    + 'var el=document.getElementById("wc-' + uid + '");'
    + 'var inp=document.getElementById("wc-inp-' + uid + '");'
    + 'var btn=document.getElementById("wc-btn-' + uid + '");'
    + 'var palette=JSON.parse(el.getAttribute("data-palette"));'
    + 'var staticWords=JSON.parse(el.getAttribute("data-static"));'
    + 'var sheetUrl=' + _jsJson(sheetUrl) + ';'
    + 'var writeUrl=' + _jsJson(writeUrl) + ';'
    + 'var poll=' + poll + ';'
    + 'var localWords=[];'

    + 'function rnd(min,max){return min+Math.random()*(max-min);}'

    + 'function render(words){'
    + '  if(!words||!words.length)return;'
    + '  var max=words.reduce(function(m,w){return Math.max(m,w.weight);},1);'
    + '  el.innerHTML="";'
    + '  var W=el.offsetWidth||window.innerWidth;'
    + '  var H=el.offsetHeight||Math.max(400,window.innerHeight-100);'
    + '  words.forEach(function(w,i){'
    + '    var norm=w.weight/max;'
    + '    var size=(0.8+norm*2.8).toFixed(2);'         // wider range: 0.8–3.6rem
    + '    var rot=rnd(-42,42).toFixed(1);'              // ±42° rotation
    + '    var col=palette[Math.floor(Math.random()*palette.length)];' // fully random color
    + '    var opacity=(0.55+Math.random()*0.45).toFixed(2);'          // random opacity 0.55–1
    + '    var left=rnd(3,88).toFixed(1);'
    + '    var top=rnd(2,88).toFixed(1);'
    + '    var sp=document.createElement("span");'
    + '    sp.textContent=w.text;'
    + '    sp.style.cssText="font-size:"+size+"rem;font-weight:"+(norm>0.5?"700":"400")+";color:"+col'
    + '      +";--r:"+rot+"deg;background:"+col+"22;opacity:"+opacity'
    + '      +";left:"+left+"%;top:"+top+"%;transform:rotate("+rot+"deg)"'
    + '      +";animation:wc-in-' + uid + ' 0.55s cubic-bezier(0.34,1.56,0.64,1) "+(i*0.035).toFixed(2)+"s both;";'
    + '    el.appendChild(sp);'
    + '  });'
    + '}'

    + 'function mergeLocal(remote){'
    + '  var map={};'
    + '  remote.forEach(function(w){map[w.text.toLowerCase()]=w;});'
    + '  localWords.forEach(function(w){'
    + '    var k=w.text.toLowerCase();'
    + '    if(!map[k])map[k]={text:w.text,weight:1};'
    + '  });'
    + '  return Object.values(map).sort(function(a,b){return b.weight-a.weight;});'
    + '}'

    + 'function parseCSV(csv){'
    + '  var lines=csv.trim().split("\\n").slice(1);'
    + '  var map={};'
    + '  lines.forEach(function(l){'
    + '    var cols=l.split(",");'
    + '    var word=(cols[0]||"").trim().replace(/^"|"$/g,"");'
    + '    var cnt=cols[1]?parseInt(cols[1].trim(),10):1;'
    + '    if(word)map[word]=(map[word]||0)+cnt;'
    + '  });'
    + '  return Object.keys(map).map(function(k){return{text:k,weight:map[k]};}).sort(function(a,b){return b.weight-a.weight;});'
    + '}'

    + 'function parseJSON(data){'
    + '  var arr=Array.isArray(data)?data:(data.words||[]);'
    + '  return arr.map(function(w){return{text:String(w.text||w.word||""),weight:Number(w.weight||w.count||1)};});'
    + '}'

    + 'function fetchAndRender(){'
    + '  fetch(sheetUrl)'
    + '  .then(function(r){var ct=r.headers.get("content-type")||"";return ct.indexOf("json")>-1?r.json().then(parseJSON):r.text().then(parseCSV);})'
    + '  .then(function(words){render(mergeLocal(words));})'
    + '  .catch(function(){});'
    + '}'

    + 'function submit(){'
    + '  var word=inp.value.trim();'
    + '  if(!word)return;'
    + '  inp.value="";inp.focus();'
    + '  localWords.push({text:word,weight:1});'
    + '  var cur=[];'
    + '  el.querySelectorAll("span").forEach(function(s){cur.push({text:s.textContent,weight:1});});'
    + '  render(mergeLocal(cur));'
    + '  if(writeUrl){'
    + '    fetch(writeUrl+"?word="+encodeURIComponent(word),{method:"GET",mode:"no-cors"}).catch(function(){});'
    + '  }'
    + '}'

    + 'btn.addEventListener("click",submit);'
    + 'inp.addEventListener("keydown",function(e){if(e.key==="Enter")submit();});'
    + 'if(staticWords.length){render(staticWords);}'
    + 'if(sheetUrl){fetchAndRender();setInterval(fetchAndRender,poll);}'
    + '})();<\/script>';
};

// quiz_set — multi-question MCQ with score, pass/fail result, badge, and URL branching
// Schema: { type:"quiz_set", title:"...", pass_score:70, accent:"#4f46e5",
//   questions:[{question,options:[],correct(0-idx),explanation}],
//   on_pass:{title,message,badge,icon,url}, on_fail:{title,message,url} }
// on_pass.url / on_fail.url: navigate to a different encoded schema URL on result — enables static branching
_RENDERERS['quiz_set'] = function(b) {
  var uid       = Math.random().toString(36).substr(2, 6);
  var title     = b.title || 'Knowledge Check';
  var questions = b.questions || [];
  var passScore = parseInt(b.pass_score || 70, 10);
  var accent    = b.accent || '#4f46e5';
  var onPass    = b.on_pass || {};
  var onFail    = b.on_fail || {};
  var qJson     = _jsJson(questions);
  var onPassJ   = _jsJson(onPass);
  var onFailJ   = _jsJson(onFail);

  return '<style>'
    + '#qs-wrap-' + uid + '{max-width:680px;margin:1.5rem auto;padding:28px;background:#fff;border-radius:14px;box-shadow:0 2px 24px rgba(0,0,0,0.07);}'
    + '#qs-title-' + uid + '{font-size:0.7rem;font-weight:700;color:var(--muted,#5f6368);text-transform:uppercase;letter-spacing:0.12em;margin-bottom:14px;}'
    + '#qs-prog-' + uid + '{height:5px;background:#e5e7eb;border-radius:3px;margin-bottom:22px;}'
    + '#qs-bar-' + uid + '{height:100%;background:' + accent + ';border-radius:3px;width:0%;transition:width 0.45s cubic-bezier(0.4,0,0.2,1);}'
    + '#qs-num-' + uid + '{font-size:0.72rem;font-weight:700;color:var(--muted,#5f6368);text-transform:uppercase;letter-spacing:0.1em;margin-bottom:10px;}'
    + '#qs-q-' + uid + '{font-size:1.08rem;font-weight:700;color:#111827;line-height:1.55;margin-bottom:18px;}'
    + '.qs-o-' + uid + '{display:block;width:100%;text-align:left;padding:12px 16px;margin-bottom:8px;background:#f9fafb;border:2px solid #e5e7eb;border-radius:10px;font-size:0.95rem;cursor:pointer;transition:all 0.15s;font-family:inherit;color:#374151;}'
    + '.qs-o-' + uid + ':hover:not([disabled]){border-color:' + accent + ';background:' + accent + '0d;}'
    + '.qs-ok-' + uid + '{border-color:#10b981!important;background:#ecfdf5!important;color:#065f46!important;font-weight:600;}'
    + '.qs-no-' + uid + '{border-color:#ef4444!important;background:#fef2f2!important;color:#991b1b!important;}'
    + '#qs-exp-' + uid + '{display:none;padding:12px 16px;background:#f0f9ff;border-left:3px solid ' + accent + ';font-size:0.875rem;color:#374151;line-height:1.65;margin:10px 0 14px;border-radius:0 8px 8px 0;}'
    + '#qs-next-' + uid + '{display:none;padding:10px 28px;background:' + accent + ';color:#fff;border:none;border-radius:8px;font-size:0.95rem;font-weight:600;cursor:pointer;font-family:inherit;transition:opacity 0.2s;}'
    + '#qs-next-' + uid + ':hover{opacity:0.87;}'
    + '#qs-result-' + uid + '{display:none;text-align:center;padding:8px 0;}'
    + '.qs-ring-' + uid + '{width:112px;height:112px;border-radius:50%;margin:0 auto 18px;display:flex;align-items:center;justify-content:center;font-size:1.9rem;font-weight:800;}'
    + '#qs-retry-' + uid + '{padding:9px 22px;background:transparent;color:var(--muted,#5f6368);border:2px solid #e5e7eb;border-radius:8px;font-size:0.88rem;font-weight:600;cursor:pointer;font-family:inherit;margin-top:8px;transition:all 0.2s;}'
    + '#qs-retry-' + uid + ':hover{border-color:#9ca3af;color:#374151;}'
    + '</style>'
    + '<div id="qs-wrap-' + uid + '">'
    + '<div id="qs-title-' + uid + '">' + _esc(title) + '</div>'
    + '<div id="qs-prog-' + uid + '"><div id="qs-bar-' + uid + '"></div></div>'
    + '<div id="qs-num-' + uid + '"></div>'
    + '<div id="qs-q-' + uid + '"></div>'
    + '<div id="qs-opts-' + uid + '"></div>'
    + '<div id="qs-exp-' + uid + '"></div>'
    + '<button id="qs-next-' + uid + '">Next →</button>'
    + '<div id="qs-result-' + uid + '"></div>'
    + '</div>'
    + '<script>(function(){'
    + 'var questions=' + qJson + ';'
    + 'var passScore=' + passScore + ';'
    + 'var accent=' + _jsJson(accent) + ';'
    + 'var onPass=' + onPassJ + ';'
    + 'var onFail=' + onFailJ + ';'
    + 'var idx=0,score=0,answered=false;'
    + 'var bar=document.getElementById("qs-bar-' + uid + '");'
    + 'var numEl=document.getElementById("qs-num-' + uid + '");'
    + 'var qEl=document.getElementById("qs-q-' + uid + '");'
    + 'var optsEl=document.getElementById("qs-opts-' + uid + '");'
    + 'var expEl=document.getElementById("qs-exp-' + uid + '");'
    + 'var nextBtn=document.getElementById("qs-next-' + uid + '");'
    + 'var resultEl=document.getElementById("qs-result-' + uid + '");'

    + 'function reset(){'
    + '  idx=0;score=0;answered=false;'
    + '  [numEl,qEl,optsEl].forEach(function(e){e.style.display="";});'
    + '  nextBtn.style.display="none";expEl.style.display="none";'
    + '  resultEl.style.display="none";resultEl.innerHTML="";'
    + '  showQ(0);'
    + '}'

    + 'function showQ(i){'
    + '  answered=false;'
    + '  var q=questions[i];'
    + '  bar.style.width=Math.round((i/questions.length)*100)+"%";'
    + '  numEl.textContent="Question "+(i+1)+" of "+questions.length;'
    + '  qEl.textContent=q.question;'
    + '  expEl.style.display="none";nextBtn.style.display="none";optsEl.innerHTML="";'
    + '  q.options.forEach(function(opt,oi){'
    + '    var btn=document.createElement("button");'
    + '    btn.className="qs-o-' + uid + '";'
    + '    btn.textContent=opt;'
    + '    btn.addEventListener("click",function(){'
    + '      if(answered)return;answered=true;'
    + '      var ok=oi===q.correct;if(ok)score++;'
    + '      btn.classList.add(ok?"qs-ok-' + uid + '":"qs-no-' + uid + '");'
    + '      optsEl.querySelectorAll("button").forEach(function(b,bi){b.disabled=true;if(bi===q.correct)b.classList.add("qs-ok-' + uid + '");});'
    + '      if(q.explanation){expEl.textContent=q.explanation;expEl.style.display="block";}'
    + '      nextBtn.style.display="inline-block";'
    + '      nextBtn.textContent=i===questions.length-1?"See Results →":"Next →";'
    + '    });'
    + '    optsEl.appendChild(btn);'
    + '  });'
    + '}'

    + 'function showResult(){'
    + '  var pct=Math.round((score/questions.length)*100);'
    + '  var pass=pct>=passScore;'
    + '  var col=pass?"#10b981":"#ef4444";'
    + '  var cfg=pass?onPass:onFail;'
    + '  bar.style.width="100%";'
    + '  [numEl,qEl,optsEl,expEl,nextBtn].forEach(function(e){e.style.display="none";});'
    + '  resultEl.style.display="block";'
    + '  var _E=function(s){return String(s==null?"":s).replace(/[&<>"\']/g,function(x){return "&#"+x.charCodeAt(0)+";";});};'
    + '  resultEl.innerHTML='
    + '    "<div class=\'qs-ring-' + uid + '\' style=\'background:"+col+"1a;color:"+col+";border:3px solid "+col+";\'>"+pct+"%</div>"'
    + '    +"<div style=\'font-size:1.22rem;font-weight:800;color:#111827;margin-bottom:6px;\'>"+_E(cfg.title||(pass?"Well done!":"Keep going!"))+"</div>"'
    + '    +"<div style=\'font-size:0.88rem;color:var(--muted,#5f6368);margin-bottom:18px;\'>"+score+" of "+questions.length+" correct"+(pass?" · Pass ✓":" · "+passScore+"% needed")+"</div>"'
    + '    +(cfg.message?"<div style=\'font-size:0.88rem;color:#374151;padding:12px 16px;background:#f9fafb;border-radius:8px;margin-bottom:16px;\'>"+_E(cfg.message)+"</div>":"")'
    + '    +(pass&&cfg.badge?"<div style=\'display:inline-flex;align-items:center;gap:8px;padding:10px 20px;background:"+col+"1a;border:2px solid "+col+";border-radius:10px;font-weight:700;color:"+col+";font-size:0.95rem;margin-bottom:18px;\'>"+_E(cfg.icon||"🏆")+" "+_E(cfg.badge)+"</div><br>":"")'
    // branch URL button (pass or fail) — if set, show a "Continue →" button that navigates to the next schema URL
    + '    +(cfg.url?"<a href=\'"+(/^(https?:|\\/|\\?|#)/i.test(String(cfg.url))?_E(cfg.url):"#")+"\' style=\'display:inline-block;padding:10px 28px;background:"+col+";color:#fff;border-radius:8px;font-weight:700;font-size:0.95rem;text-decoration:none;margin-bottom:10px;\'>Continue →</a><br>":"")'
    + '    +"<button id=\'qs-retry-' + uid + '\' style=\'margin-top:8px;\'>Try again</button>";'
    + '  var rb=document.getElementById("qs-retry-' + uid + '");'
    + '  if(rb)rb.addEventListener("click",reset);'
    // also save pass/fail to localStorage keyed by title for lightweight progress
    + '  try{var k="qs-"+btoa(unescape(encodeURIComponent(' + _jsJson(title) + ')));localStorage.setItem(k,JSON.stringify({pct:pct,pass:pass,ts:Date.now()}));}catch(e){}'
    + '}'

    + 'nextBtn.addEventListener("click",function(){'
    + '  idx++;'
    + '  if(idx<questions.length){showQ(idx);}else{showResult();}'
    + '});'
    + 'showQ(0);'
    + '})();<\/script>';
};