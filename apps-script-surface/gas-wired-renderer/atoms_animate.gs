// atoms_animate.gs — pure CSS / vanilla JS animation atoms
// All GAS-safe, no external dependencies.

// ─── Shared keyframe block (injected once per atom type via unique class) ─────
// Each atom generates its own uid to avoid CSS collisions across multiple instances.

// ─── reveal ───────────────────────────────────────────────────────────────────
// Wraps child blocks with entrance animations. animation: fade_up | fade_in |
// slide_left | slide_right | scale_in | stagger (stagger = fade_up with per-block delay)
_RENDERERS['reveal'] = function(b) {
  var uid      = 'rv' + Math.random().toString(36).substr(2, 5);
  var anim     = _esc(b.animation || 'fade_up');
  var dur      = Number(b.duration)  || 500;
  var delay    = Number(b.delay)     || 0;
  var staggerMs = Number(b.stagger_delay) || 120;
  var blocks   = b.blocks    || [];
  var isStagger = anim === 'stagger';
  // `ease`: a motion token or four numbers (atoms_motion.gs); absent keeps the original curve byte for byte.
  var easeCss = (b.ease !== undefined && typeof _moEaseCss === 'function') ? _moEaseCss(b.ease, 'standard') : 'cubic-bezier(0.4,0,0.2,1)';

  var css = '<style>'
    + '@keyframes ' + uid + '-fu{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:none}}'
    + '@keyframes ' + uid + '-fi{from{opacity:0}to{opacity:1}}'
    + '@keyframes ' + uid + '-sl{from{opacity:0;transform:translateX(-28px)}to{opacity:1;transform:none}}'
    + '@keyframes ' + uid + '-sr{from{opacity:0;transform:translateX(28px)}to{opacity:1;transform:none}}'
    + '@keyframes ' + uid + '-sc{from{opacity:0;transform:scale(0.88)}to{opacity:1;transform:scale(1)}}'
    + '.' + uid + '{animation-fill-mode:both;animation-timing-function:' + easeCss + ';}'
    + '.' + uid + '-fade_up{animation-name:' + uid + '-fu}'
    + '.' + uid + '-fade_in{animation-name:' + uid + '-fi}'
    + '.' + uid + '-slide_left{animation-name:' + uid + '-sl}'
    + '.' + uid + '-slide_right{animation-name:' + uid + '-sr}'
    + '.' + uid + '-scale_in{animation-name:' + uid + '-sc}'
    + '</style>';

  var content = blocks.map(function(blk, i) {
    var fn = _RENDERERS[blk.component || blk.type];
    if (!fn) return '';
    var effectClass = isStagger ? uid + '-fade_up' : uid + '-' + anim;
    var d = delay + (isStagger ? i * staggerMs : 0);
    return '<div class="' + uid + ' ' + effectClass + '" style="animation-duration:' + dur + 'ms;animation-delay:' + d + 'ms;">' + fn(blk) + '</div>';
  }).join('');

  return css + content;
};

// ─── skeleton ─────────────────────────────────────────────────────────────────
// Shimmer loading placeholder. type: text | card | avatar_row | image | list | table
_RENDERERS['skeleton'] = function(b) {
  var uid   = 'sk' + Math.random().toString(36).substr(2, 5);
  var type  = b.type  || 'text';
  var rows  = b.rows  || 3;
  var accent = b.accent || '#e5e7eb';

  var css = '<style>'
    + '@keyframes ' + uid + '-sh{0%{background-position:200% 0}100%{background-position:-200% 0}}'
    + '.' + uid + '{background:linear-gradient(90deg,#f0f0f0 25%,#e8e8e8 50%,#f0f0f0 75%);background-size:200% 100%;animation:' + uid + '-sh 1.4s ease infinite;border-radius:6px;}'
    + '</style>';

  var blocks = '';
  if (type === 'avatar_row') {
    var avatarRows = '';
    for (var i = 0; i < rows; i++) {
      avatarRows += '<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">'
        + '<div class="' + uid + '" style="width:40px;height:40px;border-radius:50%;flex-shrink:0;"></div>'
        + '<div style="flex:1;">'
        + '<div class="' + uid + '" style="height:12px;width:60%;margin-bottom:6px;"></div>'
        + '<div class="' + uid + '" style="height:10px;width:40%;"></div>'
        + '</div></div>';
    }
    blocks = avatarRows;
  } else if (type === 'card') {
    blocks = '<div class="' + uid + '" style="height:160px;margin-bottom:12px;border-radius:10px;"></div>'
      + '<div class="' + uid + '" style="height:14px;width:70%;margin-bottom:8px;"></div>'
      + '<div class="' + uid + '" style="height:12px;width:50%;"></div>';
  } else if (type === 'image') {
    var h = b.height || '200px';
    blocks = '<div class="' + uid + '" style="height:' + _esc(String(h)) + ';border-radius:10px;"></div>';
  } else if (type === 'table') {
    var headerRow = '<div style="display:grid;grid-template-columns:repeat(' + (_safeNum(b.cols,0)||3) + ',1fr);gap:8px;margin-bottom:8px;">';
    for (var c = 0; c < (_safeNum(b.cols,0)||3); c++) {
      headerRow += '<div class="' + uid + '" style="height:12px;border-radius:4px;"></div>';
    }
    headerRow += '</div>';
    var tableRows = '';
    for (var r = 0; r < rows; r++) {
      tableRows += '<div style="display:grid;grid-template-columns:repeat(' + (_safeNum(b.cols,0)||3) + ',1fr);gap:8px;margin-bottom:8px;">';
      for (var tc = 0; tc < (_safeNum(b.cols,0)||3); tc++) {
        tableRows += '<div class="' + uid + '" style="height:10px;border-radius:4px;opacity:' + (1 - r * 0.1) + ';"></div>';
      }
      tableRows += '</div>';
    }
    blocks = headerRow + tableRows;
  } else if (type === 'list') {
    for (var li = 0; li < rows; li++) {
      blocks += '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">'
        + '<div class="' + uid + '" style="width:8px;height:8px;border-radius:50%;flex-shrink:0;"></div>'
        + '<div class="' + uid + '" style="height:11px;width:' + (60 + li * 8 % 30) + '%;"></div></div>';
    }
  } else {
    // text (default)
    for (var ti = 0; ti < rows; ti++) {
      var w = ti === rows - 1 ? '65%' : (85 + ti % 10) + '%';
      blocks += '<div class="' + uid + '" style="height:12px;width:' + w + ';margin-bottom:10px;"></div>';
    }
  }

  return css + '<div style="margin:var(--a2ui-block-gap,1.25rem) 0;padding:' + (type === 'card' ? '16px' : '0') + (type === 'card' ? ';border:1px solid #f3f4f6;border-radius:10px;' : '') + '">' + blocks + '</div>';
};

// ─── marquee ──────────────────────────────────────────────────────────────────
// Infinite horizontal scroll ticker. items: [{text?, icon?, label?, url?, image_url?}]
_RENDERERS['marquee'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var uid = _payloadUid(b);
  var prefix = 'mq_' + uid;

  var rawItems = Array.isArray(b.items) ? b.items : [];
  var items = rawItems.slice(0, 200);

  var title = _firstText(b.title, b.label);
  var speedRaw = _numLoose(b.speed);
  var speed = (speedRaw !== null && speedRaw > 0) ? Math.min(Math.max(speedRaw, 1), 3600) : 30;
  var gapRaw = _numLoose(b.gap);
  var gap = (gapRaw !== null && gapRaw >= 0) ? Math.min(Math.floor(gapRaw + 0.5), 400) : 48;
  var direction = _textLoose(b.direction).toLowerCase();
  var animDir = direction === 'right' ? 'reverse' : 'normal';
  var separator = _textLoose(b.separator);
  var pauseOnHover = b.pause_on_hover !== false;
  var bg = _safe_css(b.bg, 'var(--surface,#f9fafb)');
  var rounded = b.rounded !== false;
  var colorIcons = b.color_icons === true;
  var accent = _safe_css(b.accent, 'var(--muted,#d1d5db)');
  var borderRadius = rounded ? '10px' : '0';

  function renderEntry(item, isDup) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      var k = _textLoose(item);
      var attr = !isDup ? (' data-cb="tile" data-key="' + _esc(k) + '"') : '';
      return '<span' + attr + ' style="font-size:0.875rem;color:var(--text,#374151);white-space:nowrap;">' + _esc(k) + '</span>';
    }

    var k = _firstText(item.text, item.label, item.image_url, item.url, item.icon);
    var attr = !isDup ? (' data-cb="tile" data-key="' + _esc(k) + '"') : '';

    var imgUrl = _safe_href(item.image_url, ['http', 'https', 'data']);
    var rawUrl = _safe_href(item.url, ['http', 'https', 'mailto']);
    var icon = _textLoose(item.icon);
    var text = _firstText(item.text, item.label);

    var inner = '';
    if (imgUrl) {
      var imgStyle = 'height:32px;object-fit:contain;' + (colorIcons ? '' : 'opacity:0.7;filter:grayscale(1);');
      inner += '<img src="' + imgUrl + '" alt="' + _esc(text) + '" style="' + imgStyle + '">';
    }
    if (icon) {
      inner += '<span style="font-size:1.1rem;">' + _esc(icon) + '</span>';
    }
    if (text) {
      inner += '<span style="font-size:0.875rem;color:var(--text,#374151);white-space:nowrap;">' + _esc(text) + '</span>';
    }

    if (rawUrl) {
      return '<a' + attr + ' href="' + rawUrl + '" target="_top" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;">' + inner + '</a>';
    }
    return '<span' + attr + ' style="display:inline-flex;align-items:center;gap:6px;">' + inner + '</span>';
  }

  var sepHtml = separator ? '<span style="color:' + accent + ';margin:0 4px;" aria-hidden="true">' + _esc(separator) + '</span>' : '';
  var itemsHtml = '';
  var itemsDupHtml = '';
  for (var i = 0; i < items.length; i++) {
    itemsHtml += '<span style="padding:0 ' + gap + 'px;display:inline-flex;align-items:center;">' + renderEntry(items[i], false) + sepHtml + '</span>';
    itemsDupHtml += '<span style="padding:0 ' + gap + 'px;display:inline-flex;align-items:center;">' + renderEntry(items[i], true) + sepHtml + '</span>';
  }

  var pauseCss = pauseOnHover ? ('#' + prefix + ':hover #' + prefix + '-track{animation-play-state:paused;}') : '';
  var speedStr = _textLoose(speed);

  var titleHtml = title ?
    ('<div style="font-size:0.75rem;font-weight:700;color:var(--muted,#9ca3af);text-transform:uppercase;letter-spacing:0.06em;padding:8px 16px 0;">' + _esc(title) + '</div>') : '';

  return '<style>' +
    '@keyframes ' + prefix + '{from{transform:translateX(0);}to{transform:translateX(-50%);}}' +
    '#' + prefix + '-track{display:inline-flex;animation:' + prefix + ' ' + speedStr + 's linear infinite ' + animDir + ';white-space:nowrap;}' +
    pauseCss +
    '@media (prefers-reduced-motion:reduce){#' + prefix + '-track{animation:none;}}' +
    '</style>' +
    titleHtml +
    '<div id="' + prefix + '" style="overflow:hidden;background:' + bg + ';border-radius:' + borderRadius + ';border:1px solid var(--border,#e5e7eb);padding:12px 0;margin:1rem 0;">' +
    '<div id="' + prefix + '-track">' + itemsHtml + '<span aria-hidden="true" style="display:inline-flex;">' + itemsDupHtml + '</span></div>' +
    '</div>';
};

// ─── pulse_dot ────────────────────────────────────────────────────────────────
// Pulsing status/attention indicator. Inline or block. size: sm | md | lg
_RENDERERS['pulse_dot'] = function(b) {
  var uid    = 'pd' + Math.random().toString(36).substr(2, 5);
  var color  = b.color || b.accent || '#10b981';
  var size   = {sm: '8px', md: '12px', lg: '16px'}[b.size] || '12px';
  var label  = b.label ? '<span style="font-size:0.82rem;color:var(--text,#374151);margin-left:8px;">' + _esc(b.label) + '</span>' : '';
  var speed  = b.speed || '1.8';
  var inline = b.inline !== false;

  var css = '<style>'
    + '@keyframes ' + uid + '{0%,100%{box-shadow:0 0 0 0 ' + color + '55}70%{box-shadow:0 0 0 ' + (parseInt(size)*1.5) + 'px transparent}}'
    + '#' + uid + '{width:' + size + ';height:' + size + ';border-radius:50%;background:' + color + ';animation:' + uid + ' ' + speed + 's ease infinite;flex-shrink:0;}'
    + '</style>';

  return css + '<span data-cb="node" data-key="' + _ckey(b.label, 'pulse_dot') + '" style="display:' + (inline ? 'inline-flex' : 'flex') + ';align-items:center;margin:' + (inline ? '0 4px' : 'var(--a2ui-block-gap,1.25rem) 0') + ';">'
    + '<span id="' + uid + '"></span>' + label + '</span>';
};

// ─── loading_dots ─────────────────────────────────────────────────────────────
// Three-dot pulsing loader. Use inline or as a standalone block.
_RENDERERS['loading_dots'] = function(b) {
  var uid   = 'ld' + Math.random().toString(36).substr(2, 5);
  var color = b.color || b.accent || 'var(--a2ui-accent,#4f46e5)';
  var size  = b.size === 'sm' ? '6px' : b.size === 'lg' ? '12px' : '8px';
  var label = b.label ? '<span style="font-size:0.82rem;color:var(--muted,#6b7280);margin-left:10px;">' + _esc(b.label) + '</span>' : '';

  var css = '<style>'
    + '@keyframes ' + uid + '{0%,80%,100%{transform:scale(0);opacity:0.3}40%{transform:scale(1);opacity:1}}'
    + '.' + uid + '-d{width:' + size + ';height:' + size + ';border-radius:50%;background:' + color + ';animation:' + uid + ' 1.2s ease infinite;display:inline-block;}'
    + '</style>';

  var dots = [0, 0.2, 0.4].map(function(d) {
    return '<span class="' + uid + '-d" style="animation-delay:' + d + 's;margin:0 2px;"></span>';
  }).join('');

  return css + '<div style="display:flex;align-items:center;justify-content:' + (b.align === 'center' ? 'center' : 'flex-start') + ';margin:var(--a2ui-block-gap,1.25rem) 0;">'
    + dots + label + '</div>';
};

// ─── progress_ring ────────────────────────────────────────────────────────────
// Animated SVG circular progress gauge. value 0–100.
_RENDERERS['progress_ring'] = function(b) {
  var uid    = 'pr' + Math.random().toString(36).substr(2, 5);
  var value  = Math.min(100, Math.max(0, parseFloat(b.value || 0)));
  var size   = parseInt(b.size || 100, 10);
  var stroke = parseInt(b.stroke_width || 8, 10);
  var color  = b.color || b.accent || 'var(--a2ui-accent,#4f46e5)';
  var track  = b.track_color || 'var(--border,#e5e7eb)';
  var label  = b.label ? '<div style="font-size:0.78rem;color:var(--muted,#6b7280);margin-top:6px;">' + _esc(b.label) + '</div>' : '';
  var showVal = b.show_value !== false;
  var unit   = _esc(b.unit || '%');

  var r     = (size / 2) - stroke;
  var circ  = 2 * Math.PI * r;
  var dash  = (value / 100) * circ;

  var css = '<style>'
    + '@keyframes ' + uid + '{from{stroke-dashoffset:' + circ + '}to{stroke-dashoffset:' + (circ - dash) + '}}'
    + '#' + uid + '-fg{animation:' + uid + ' 1s cubic-bezier(0.4,0,0.2,1) both;stroke-dasharray:' + circ + ';stroke-dashoffset:' + (circ - dash) + ';}'
    + '</style>';

  var svg = '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">'
    + '<circle cx="' + (size/2) + '" cy="' + (size/2) + '" r="' + r + '" fill="none" stroke="' + track + '" stroke-width="' + stroke + '"/>'
    + '<circle id="' + uid + '-fg" cx="' + (size/2) + '" cy="' + (size/2) + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="' + stroke + '" stroke-linecap="round" transform="rotate(-90 ' + (size/2) + ' ' + (size/2) + ')"/>'
    + (showVal ? '<text x="' + (size/2) + '" y="' + (size/2 + 6) + '" text-anchor="middle" style="font-size:' + (size*0.2) + 'px;font-weight:700;fill:var(--text,#111827);">' + value + unit + '</text>' : '')
    + '</svg>';

  return css + '<div data-cb="node" data-key="' + _ckey(b.label, 'progress_ring') + '" style="display:inline-flex;flex-direction:column;align-items:center;margin:var(--a2ui-block-gap,1.25rem) 0;">' + svg + label + '</div>';
};

// ─── confetti_burst ───────────────────────────────────────────────────────────
// JS confetti celebration. Trigger on load or via a button.
// trigger: "load" | "button" (default button)
_RENDERERS['confetti_burst'] = function(b) {
  var uid    = 'cf' + Math.random().toString(36).substr(2, 5);
  var count  = b.count || 80;
  var colors = _jsJson(b.colors || ['#4f46e5','#10b981','#f59e0b','#ef4444','#8b5cf6','#0ea5e9','#f472b6']);
  var label  = _esc(b.label || '🎉 Celebrate!');
  var trigger = b.trigger || 'button';
  var dur    = b.duration || 2000;
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';

  var css = '<style>'
    + '.' + uid + '-p{position:fixed;pointer-events:none;border-radius:2px;z-index:9999;will-change:transform,opacity;}'
    + '@keyframes ' + uid + '-fall{to{transform:var(--tx) translateY(110vh) rotate(var(--r));opacity:0;}}'
    + '</style>';

  var script = '<script>(function(){'
    + 'function burst(){'
    + 'var colors=' + colors + ';'
    + 'for(var i=0;i<' + count + ';i++){(function(i){'
    + 'var el=document.createElement("div");'
    + 'el.className="' + uid + '-p";'
    + 'var c=colors[i%colors.length];'
    + 'var w=6+Math.random()*6,h=8+Math.random()*10;'
    + 'var x=(Math.random()*100)+"vw";'
    + 'var r=(Math.random()*720-360)+"deg";'
    + 'var tx="translateX("+(Math.random()*200-100)+"px)";'
    + 'el.style.cssText="left:"+x+";top:-20px;width:"+w+"px;height:"+h+"px;background:"+c+";--tx:"+tx+";--r:"+r+";animation:' + uid + '-fall "+(1+Math.random())+"s "+(Math.random()*' + (dur/3000) + ')+"s cubic-bezier(0.25,0.46,0.45,0.94) forwards;";'
    + 'document.body.appendChild(el);'
    + 'setTimeout(function(){el.remove();},' + (dur + 2000) + ');'
    + '})(i);}'
    + '}'
    + (trigger === 'load' ? 'burst();' : 'document.getElementById("' + uid + '-btn").addEventListener("click",burst);')
    + '})();<\/script>';

  var btn = trigger === 'button'
    ? '<div style="text-align:center;margin:var(--a2ui-block-gap,1.25rem) 0;">'
      + '<button id="' + uid + '-btn" style="background:' + accent + ';color:#fff;border:none;border-radius:10px;padding:12px 28px;font-size:1rem;font-weight:700;cursor:pointer;font-family:inherit;">' + label + '</button></div>'
    : '';

  return css + btn + script;
};

// ─── ripple_button ────────────────────────────────────────────────────────────
// Button with CSS/JS ripple effect on click.
_RENDERERS['ripple_button'] = function(b) {
  var uid   = 'rb' + Math.random().toString(36).substr(2, 5);
  var label = _esc(b.label || 'Click me');
  var url   = b.url ? _safeUrl(b.url) : '';
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var size  = b.size === 'sm' ? '0.8rem' : b.size === 'lg' ? '1.1rem' : '0.9rem';
  var full  = b.full_width ? 'width:100%;' : '';
  var align = b.align === 'center' ? 'center' : b.align === 'right' ? 'flex-end' : 'flex-start';

  var css = '<style>'
    + '@keyframes ' + uid + '-rip{to{transform:scale(4);opacity:0;}}'
    + '#' + uid + '{position:relative;overflow:hidden;display:inline-flex;align-items:center;gap:8px;'
    + 'background:' + accent + ';color:' + (b.text_color || '#fff') + ';border:none;border-radius:10px;'
    + 'padding:10px 24px;font-size:' + size + ';font-weight:700;cursor:pointer;font-family:inherit;' + full + '}'
    + '#' + uid + ':disabled{opacity:0.4;cursor:not-allowed;}'
    + '.' + uid + '-r{position:absolute;border-radius:50%;background:rgba(255,255,255,0.35);'
    + 'transform:scale(0);animation:' + uid + '-rip 0.5s linear;pointer-events:none;}'
    + '</style>';

  var script = '<script>(function(){'
    + 'document.getElementById("' + uid + '").addEventListener("click",function(e){'
    + 'var btn=this,r=document.createElement("span");'
    + 'var d=Math.max(btn.offsetWidth,btn.offsetHeight);'
    + 'var rect=btn.getBoundingClientRect();'
    + 'r.className="' + uid + '-r";'
    + 'r.style.cssText="width:"+d+"px;height:"+d+"px;left:"+(e.clientX-rect.left-d/2)+"px;top:"+(e.clientY-rect.top-d/2)+"px;";'
    + 'btn.appendChild(r);'
    + 'setTimeout(function(){r.remove();},600);'
    + (url ? 'setTimeout(function(){window.open("' + url + '","_top");},100);' : '')
    + '});'
    + '})();<\/script>';

  var icon = b.icon ? _esc(b.icon) + ' ' : '';
  return css + '<div data-cb="node" data-key="' + _ckey(b.label, 'ripple_button') + '" style="display:flex;justify-content:' + align + ';margin:var(--a2ui-block-gap,1.25rem) 0;">'
    + '<button id="' + uid + '">' + icon + label + '</button></div>' + script;
};

// ─── live_refresh ─────────────────────────────────────────────────────────────
// Behaviour atom: polls a named action on a timer. Boot code in A2UIState.html
// wires the interval automatically from data-a2ui-live-refresh / data-interval.
// Optional pulsing "● Live" badge (show: false to hide).
_RENDERERS['live_refresh'] = function(b) {
  var actionId = b.action || '';
  var interval = Math.max(5, parseInt(b.interval || 30, 10)) * 1000;
  var show     = b.show !== false;
  var color    = b.color || '#15803d';
  var label    = b.label || 'Live';
  var uid      = 'lr' + Math.random().toString(36).substr(2, 5);

  var badge = show
    ? '<style>'
        + '@keyframes ' + uid + '{0%,100%{opacity:1}50%{opacity:0.35}}'
        + '.' + uid + '{display:inline-flex;align-items:center;gap:5px;font-size:0.75rem;font-weight:600;color:' + color + ';margin:0.4rem 0;}'
        + '.' + uid + ' .dot{width:7px;height:7px;border-radius:50%;background:' + color + ';animation:' + uid + ' 2s ease-in-out infinite;}'
        + '</style>'
        + '<div class="' + uid + '"><div class="dot"></div>' + _esc(label) + '</div>'
    : '';

  return '<div data-a2ui-live-refresh="' + _esc(actionId) + '" data-interval="' + interval + '">' + badge + '</div>';
};

// ─── presence_surface ─────────────────────────────────────────────────────────
// Self-contained heartbeat molecule. No wiring needed — boot code manages ping
// and query via google.script.run.a2uiSurfacePresence() directly.
_RENDERERS['presence_surface'] = function(b) {
  var surfaceId  = b.surface_id || b.id || 'default';
  var label      = b.label !== undefined ? b.label : 'On this page';
  var threshold  = parseInt(b.threshold  || 90,  10);
  var queryMs    = Math.max(10, parseInt(b.interval  || 30, 10)) * 1000;
  var pingMs     = Math.max(30, parseInt(b.ping_every || 60, 10)) * 1000;
  var guardSheet = b.guard_sheet || '';
  return '<div data-a2ui-presence-surface'
       + ' data-surface-id="'  + _esc(surfaceId)  + '"'
       + ' data-threshold="'   + threshold + '"'
       + ' data-query-ms="'    + queryMs   + '"'
       + ' data-ping-ms="'     + pingMs    + '"'
       + (guardSheet ? ' data-guard-sheet="' + _esc(guardSheet) + '"' : '')
       + ' style="display:inline-flex;align-items:center;gap:8px;min-height:32px;margin:0.3rem 0;">'
    + (label ? '<span style="font-size:0.75rem;color:var(--muted,#5f6368);font-weight:500;">' + _esc(label) + '</span>' : '')
    + '<div data-psurf-avatars style="display:inline-flex;align-items:center;flex-wrap:wrap;gap:6px;padding-left:6px;min-height:28px;"></div>'
    + '</div>';
};

// ─── me ───────────────────────────────────────────────────────────────────────
// Renders a placeholder server-side; identity resolved client-side via
// google.script.run.a2uiGetMe() to avoid server-side Session issues.
_RENDERERS['me'] = function(b) {
  var pos       = b.position || 'inline';
  var showName  = b.show_name !== false;
  var wrapStyle = pos === 'top-right'
    ? 'position:fixed;top:12px;right:16px;z-index:200;'
    : 'display:inline-flex;align-items:center;gap:8px;margin:0.3rem 0;';
  return '<div data-a2ui-me'
    + ' data-position="' + _esc(pos) + '"'
    + ' data-show-name="' + (showName ? '1' : '0') + '"'
    + ' style="' + wrapStyle + '"></div>';
};

// ─── wave_divider ─────────────────────────────────────────────────────────────
// Animated SVG wave section divider. flip: reverses the wave direction.
_RENDERERS['wave_divider'] = function(b) {
  var uid    = 'wv' + Math.random().toString(36).substr(2, 5);
  var color  = b.color || b.accent || 'var(--a2ui-accent,#4f46e5)';
  var h      = parseInt(b.height || 60, 10);
  var speed  = b.speed || '8';
  var flip   = b.flip ? 'scale(-1,1)' : '';
  var opacity = b.opacity || '0.15';
  var animate = b.animate !== false;

  var css = animate
    ? '<style>@keyframes ' + uid + '{0%{d:path("M0,' + (h*0.5) + ' C200,' + (h*0.1) + ' 400,' + (h*0.9) + ' 600,' + (h*0.5) + ' S1000,' + (h*0.2) + ' 1200,' + (h*0.5) + ' V' + h + ' H0Z")} 50%{d:path("M0,' + (h*0.5) + ' C200,' + (h*0.9) + ' 400,' + (h*0.1) + ' 600,' + (h*0.5) + ' S1000,' + (h*0.8) + ' 1200,' + (h*0.5) + ' V' + h + ' H0Z")} 100%{d:path("M0,' + (h*0.5) + ' C200,' + (h*0.1) + ' 400,' + (h*0.9) + ' 600,' + (h*0.5) + ' S1000,' + (h*0.2) + ' 1200,' + (h*0.5) + ' V' + h + ' H0Z")}}'
    + '#' + uid + '-path{animation:' + uid + ' ' + speed + 's ease-in-out infinite;}</style>'
    : '';

  return css + '<div style="margin:0;line-height:0;transform:' + flip + ';overflow:hidden;">'
    + '<svg aria-hidden="true" viewBox="0 0 1200 ' + h + '" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" style="width:100%;height:' + h + 'px;display:block;">'
    + '<path id="' + uid + '-path" d="M0,' + (h*0.5) + ' C200,' + (h*0.1) + ' 400,' + (h*0.9) + ' 600,' + (h*0.5) + ' S1000,' + (h*0.2) + ' 1200,' + (h*0.5) + ' V' + h + ' H0Z" fill="' + color + '" fill-opacity="' + opacity + '"/>'
    + '<path d="M0,' + (h*0.7) + ' C300,' + (h*0.3) + ' 500,' + (h*0.9) + ' 800,' + (h*0.6) + ' S1100,' + (h*0.4) + ' 1200,' + (h*0.7) + ' V' + h + ' H0Z" fill="' + color + '" fill-opacity="' + (parseFloat(opacity)*0.5) + '"/>'
    + '</svg></div>';
};

// ─── floating_badge ───────────────────────────────────────────────────────────
// A badge or icon that bobs up and down continuously. Great for CTAs and achievements.
_RENDERERS['floating_badge'] = function(b) {
  var uid    = 'fb' + Math.random().toString(36).substr(2, 5);
  var icon   = _esc(b.icon || '🏆');
  var label  = b.label ? '<div style="font-size:0.78rem;font-weight:700;color:var(--muted,#6b7280);margin-top:6px;">' + _esc(b.label) + '</div>' : '';
  var size   = b.size === 'sm' ? '2rem' : b.size === 'lg' ? '4rem' : '3rem';
  var speed  = b.speed || '3';
  var bg     = b.bg || 'transparent';
  var shadow = b.shadow !== false;
  var align  = b.align || 'center';

  var css = '<style>'
    + '@keyframes ' + uid + '{0%,100%{transform:translateY(0)' + (shadow ? ';filter:drop-shadow(0 8px 12px rgba(0,0,0,0.15))' : '') + '}50%{transform:translateY(-10px)' + (shadow ? ';filter:drop-shadow(0 16px 20px rgba(0,0,0,0.08))' : '') + '}}'
    + '#' + uid + '{animation:' + uid + ' ' + speed + 's ease-in-out infinite;display:inline-flex;flex-direction:column;align-items:center;}'
    + '</style>';

  return css + '<div data-cb="node" data-key="' + _ckey(b.label, 'floating_badge') + '" style="text-align:' + align + ';margin:var(--a2ui-block-gap,1.25rem) 0;">'
    + '<div id="' + uid + '">'
    + '<span style="font-size:' + size + ';display:block;background:' + bg + ';line-height:1;">' + icon + '</span>'
    + label + '</div></div>';
};

// ─── shimmer_text ─────────────────────────────────────────────────────────────
// Text with a gloss shimmer sweep. Works well for hero taglines.
_RENDERERS['shimmer_text'] = function(b) {
  var uid   = 'st' + Math.random().toString(36).substr(2, 5);
  var text  = _esc(b.text || '');
  var size  = _esc(b.size  || '2rem');
  var from  = _safe_css(b.from, '#4f46e5');
  var to    = _safe_css(b.to, '#8b5cf6');
  var via   = _safe_css(b.via, '#ffffff');
  var speed = b.speed || '2.5';
  var weight = b.weight || '800';
  var align = b.align || 'left';

  var css = '<style>'
    + '@keyframes ' + uid + '{0%{background-position:200% center}100%{background-position:-200% center}}'
    + '#' + uid + '{font-size:' + size + ';font-weight:' + weight + ';text-align:' + align + ';'
    + 'background:linear-gradient(90deg,' + from + ',' + via + ',' + to + ',' + from + ');'
    + 'background-size:200% auto;-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;'
    + 'animation:' + uid + ' ' + speed + 's linear infinite;line-height:1.2;}'
    + '</style>';

  return css + '<div data-cb="node" data-key="' + _ckey(b.text, 'shimmer_text') + '" id="' + uid + '" style="margin:var(--a2ui-block-gap,1.25rem) 0;">' + text + '</div>';
};

// ─── number_flip ──────────────────────────────────────────────────────────────
// Slot-machine style number reveal. Counts from 0 to value with a flip effect.
_RENDERERS['number_flip'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var uid = _payloadUid(b);
  var prefixId = 'nf_' + uid;

  var valStr = _textLoose(b.value);
  if (!valStr) valStr = '0';
  var chars = Array.from(valStr).slice(0, 40);
  valStr = chars.join('');

  var pre = _textLoose(b.prefix);
  var suf = _textLoose(b.suffix);
  var label = _textLoose(b.label);
  var size = _safe_css(b.size, '3rem');
  var color = _safe_css(_firstText(b.color, b.accent), 'var(--a2ui-accent,#4f46e5)');
  var align = _textLoose(b.align).toLowerCase();
  var alignStyle = align === 'left' ? 'left' : 'center';

  var durRaw = _numLoose(b.duration);
  var durMs = (durRaw !== null && durRaw > 0) ? Math.min(Math.floor(durRaw + 0.5), 600000) : 1200;
  var baseStep = durMs / (Math.max(chars.length, 1) + 2);

  var keyframes = '';
  var digitsHtml = '';
  for (var i = 0; i < chars.length; i++) {
    var ch = chars[i];
    var dDelay = Math.floor(i * baseStep);
    if (ch >= '0' && ch <= '9') {
      var target = parseInt(ch, 10);
      var pct = target * 100;
      var kf = prefixId + '_' + i;
      keyframes += '@keyframes ' + kf + '{from{transform:translateY(0);}to{transform:translateY(-' + pct + '%);}} ';
      var slots = '';
      for (var d = 0; d < 10; d++) {
        slots += '<span style="display:block;height:1em;line-height:1em;">' + d + '</span>';
      }
      digitsHtml +=
        '<span style="display:inline-flex;overflow:hidden;height:1em;vertical-align:middle;">' +
        '<span class="' + prefixId + '-roll" style="display:block;transform:translateY(-' + pct + '%);animation:' + kf + ' 0.65s cubic-bezier(.4,0,.2,1) ' + dDelay + 'ms both;">' +
        slots + '</span></span>';
    } else {
      digitsHtml += '<span style="display:inline-block;vertical-align:middle;">' + _esc(ch) + '</span>';
    }
  }

  var preHtml = pre ? ('<span>' + _esc(pre) + '</span>') : '';
  var sufHtml = suf ? ('<span>' + _esc(suf) + '</span>') : '';
  var labelHtml = label ? ('<div style="font-size:0.82rem;color:var(--muted,#5f6368);margin-top:6px;">' + _esc(label) + '</div>') : '';
  var ckVal = _firstText(b.label, 'number_flip');

  return '<style>' +
    keyframes +
    '@media (prefers-reduced-motion:reduce){.' + prefixId + '-roll{animation:none!important;}}' +
    '</style>' +
    '<div data-cb="node" data-key="' + _esc(ckVal) + '" style="margin:var(--a2ui-block-gap,1.25rem) 0;text-align:' + alignStyle + ';">' +
    '<div style="font-size:' + size + ';font-weight:700;color:' + color + ';line-height:1;font-variant-numeric:tabular-nums;">' +
    '<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;">' + _esc(pre + valStr + suf) + '</span>' +
    '<span aria-hidden="true">' + preHtml + digitsHtml + sufHtml + '</span>' +
    '</div>' +
    labelHtml +
    '</div>';
};

// ─── spotlight_card ───────────────────────────────────────────────────────────
// Card with a moving gradient spotlight that follows cursor position.
_RENDERERS['spotlight_card'] = function(b) {
  var uid    = 'sp' + Math.random().toString(36).substr(2, 5);
  var accent = b.accent || 'var(--a2ui-accent,#4f46e5)';
  var blocks = b.blocks || [];
  var content = '';
  blocks.forEach(function(blk) { var fn = _RENDERERS[blk.component||blk.type]; if(fn) content += fn(blk); });
  if (!content && b.content) content = '<p style="font-size:0.875rem;line-height:1.6;">' + _markdownToHtml(b.content) + '</p>';

  var css = '<style>'
    + '#' + uid + '{position:relative;border:1px solid var(--border,#e5e7eb);border-radius:12px;padding:20px;overflow:hidden;background:var(--bg,#fff);transition:border-color 0.3s;}'
    + '#' + uid + ':hover{border-color:' + accent + '44;}'
    + '#' + uid + '-glow{position:absolute;pointer-events:none;width:320px;height:320px;border-radius:50%;background:radial-gradient(circle,' + accent + '18 0%,transparent 70%);transform:translate(-50%,-50%);opacity:0;transition:opacity 0.3s;top:50%;left:50%;}'
    + '#' + uid + ':hover #' + uid + '-glow{opacity:1;}'
    + '</style>';

  var script = '<script>(function(){'
    + 'var card=document.getElementById("' + uid + '");'
    + 'var glow=document.getElementById("' + uid + '-glow");'
    + 'card.addEventListener("mousemove",function(e){'
    + 'var r=card.getBoundingClientRect();'
    + 'glow.style.left=(e.clientX-r.left)+"px";'
    + 'glow.style.top=(e.clientY-r.top)+"px";'
    + '});'
    + '})();<\/script>';

  return css + '<div id="' + uid + '" style="margin:var(--a2ui-block-gap,1.25rem) 0;">'
    + '<div id="' + uid + '-glow"></div>'
    + '<div style="position:relative;z-index:1;">' + content + '</div>'
    + '</div>' + script;
};

// ─── animated_border ──────────────────────────────────────────────────────────
// Card or section with an animated gradient border that rotates.
_RENDERERS['animated_border'] = function(b) {
  var uid    = 'ab' + Math.random().toString(36).substr(2, 5);
  var from   = _safe_css(b.from || b.accent, '#4f46e5');
  var to     = _safe_css(b.to, '#8b5cf6');
  var via    = _safe_css(b.via, '#0ea5e9');
  var speed  = b.speed  || '3';
  var pad    = b.padding || '20px';
  var radius = b.radius  || '12px';
  var blocks = b.blocks  || [];
  var content = '';
  blocks.forEach(function(blk){ var fn = _RENDERERS[blk.component||blk.type]; if(fn) content += fn(blk); });
  if (!content && b.content) content = '<p style="font-size:0.875rem;line-height:1.6;">' + _markdownToHtml(b.content) + '</p>';

  // @property with syntax:"<angle>" causes GAS HTML sanitizer to treat <angle> as a tag.
  // Use a rotating inner div carrying the conic gradient instead.
  var css = '<style>'
    + '@keyframes ' + uid + '{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}'
    + '#' + uid + '{position:relative;border-radius:' + radius + ';padding:2px;overflow:hidden;margin:var(--a2ui-block-gap,1.25rem) 0;}'
    + '#' + uid + '-spin{position:absolute;inset:-50%;width:200%;height:200%;background:conic-gradient(' + from + ',' + via + ',' + to + ',' + from + ');animation:' + uid + ' ' + speed + 's linear infinite;pointer-events:none;}'
    + '#' + uid + '-inner{position:relative;z-index:1;border-radius:calc(' + radius + ' - 2px);background:var(--bg,#fff);padding:' + pad + ';}'
    + '</style>';

  return css + '<div id="' + uid + '"><div id="' + uid + '-spin"></div><div id="' + uid + '-inner">' + content + '</div></div>';
};

// ─── typing_indicator ─────────────────────────────────────────────────────────
// Chat-style "someone is typing" indicator with three animated dots.
_RENDERERS['typing_indicator'] = function(b) {
  var uid   = 'ti' + Math.random().toString(36).substr(2, 5);
  var label = b.label ? _esc(b.label) : '';
  var color = b.color || b.accent || '#6b7280';
  var bg    = b.bg    || 'var(--surface,#f3f4f6)';

  var css = '<style>'
    + '@keyframes ' + uid + '{0%,60%,100%{transform:translateY(0)}30%{transform:translateY(-6px)}}'
    + '.' + uid + '-d{width:6px;height:6px;border-radius:50%;background:' + color + ';animation:' + uid + ' 1.2s ease infinite;display:inline-block;}'
    + '</style>';

  var dots = [0, 0.2, 0.4].map(function(d, i) {
    return '<span class="' + uid + '-d" style="animation-delay:' + d + 's;' + (i > 0 ? 'margin-left:4px;' : '') + '"></span>';
  }).join('');

  return css + '<div data-cb="node" data-key="' + _ckey(b.name, 'typing_indicator') + '" style="display:inline-flex;align-items:center;gap:8px;padding:10px 14px;background:' + bg + ';border-radius:18px 18px 18px 4px;margin:var(--a2ui-block-gap,1.25rem) 0;">'
    + (label ? '<span style="font-size:0.82rem;color:' + color + ';">' + label + '</span>' : '')
    + '<span>' + dots + '</span></div>';
};

// ─── countdown_ring ───────────────────────────────────────────────────────────
// Circular countdown that depletes. duration_sec sets total seconds.
// File picker that reads a CSV client-side and calls gas:sheet_import_csv via google.script.run.
_RENDERERS['csv_import'] = function(b) {
  var uid     = 'ci' + Math.random().toString(36).substr(2, 6);
  var label   = b.label   || 'Import CSV';
  var sheet   = b.sheet   || '';
  var mapping = b.mapping || 'servicenow';
  var accent  = b.accent  || '#0b7caf';
  var btnBase = 'border:none;border-radius:8px;padding:9px 18px;font-size:0.875rem;font-weight:600;display:inline-flex;align-items:center;gap:7px;white-space:nowrap;';
  var upIco   = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0;"><path d="M19 9h-4V3H9v6H5l7 7 7-7zm-8 2V5h2v6h1.17L12 13.17 9.83 11H11zm-6 7h14v2H5v-2z"/></svg>';

  var html = '<div style="display:flex;flex-direction:column;gap:6px;">'
    + '<div style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap;">'
    + '<label id="' + uid + '-lbl" style="background:' + _esc(accent) + ';color:#fff;' + btnBase + 'cursor:pointer;">'
      + upIco + _esc(label)
      + '<input type="file" id="' + uid + '-file" accept=".csv,.txt" style="display:none;">'
    + '</label>'
    + '<button id="' + uid + '-btn" disabled style="background:#94a3b8;color:#fff;' + btnBase + 'cursor:not-allowed;">Import</button>'
    + '<span id="' + uid + '-name" style="font-size:0.8rem;color:var(--muted,#5f6368);max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>'
    + '</div>'
    + '<span id="' + uid + '-status" style="font-size:0.8rem;min-height:1.1em;"></span>'
    + '</div>';

  var js = '<script>(function(){'
    + 'var fi=document.getElementById("' + uid + '-file");'
    + 'var btn=document.getElementById("' + uid + '-btn");'
    + 'var nm=document.getElementById("' + uid + '-name");'
    + 'var st=document.getElementById("' + uid + '-status");'
    + 'fi.addEventListener("change",function(){'
      + 'nm.textContent=fi.files.length?fi.files[0].name:"";'
      + 'btn.disabled=!fi.files.length;'
      + 'btn.style.background=fi.files.length?"' + _escJs(accent) + '":"#94a3b8";'
      + 'btn.style.cursor=fi.files.length?"pointer":"not-allowed";'
    + '});'
    + 'btn.addEventListener("click",function(){'
      + 'var f=fi.files[0];if(!f)return;'
      + 'btn.disabled=true;btn.style.background="#94a3b8";st.style.color="#64748b";st.textContent="Reading…";'
      + 'var r=new FileReader();'
      + 'r.onload=function(e){'
        + 'st.textContent="Importing…";'
        + 'google.script.run'
          + '.withSuccessHandler(function(res){'
            + 'if(res&&res.ok){'
              + 'var d=res.data;'
              + 'st.textContent=d.imported+" imported \xb7 "+d.updated+" updated \xb7 "+d.skipped+" skipped";'
              + 'st.style.color="#16a34a";'
            + '}else{st.textContent="Error: "+(res&&res.error||"unknown");st.style.color="#ef4444";}'
            + 'btn.disabled=false;btn.style.background="' + _escJs(accent) + '";btn.style.cursor="pointer";'
            + 'fi.value="";nm.textContent="";'
          + '})'
          + '.withFailureHandler(function(err){'
            + 'st.textContent="Failed: "+(err&&err.message||"unknown");st.style.color="#ef4444";'
            + 'btn.disabled=false;btn.style.background="' + _escJs(accent) + '";btn.style.cursor="pointer";'
          + '})'
          + '.a2uiAction("gas:sheet_import_csv",{data:{csv:e.target.result},config:{sheet:"' + _escJs(sheet) + '",mapping:"' + _escJs(mapping) + '"},appConfig:(window.__A2UI_SCHEMA__||{}).app||{}});'
      + '};'
      + 'r.readAsText(f);'
    + '});'
    + '})();<\/script>';

  return html + js;
};

// People picker with domain directory typeahead for role assignment.
// Wire: onChange→query ValueStore, onSearch→directory_search.run,
//       results→#search.results, onAssign→assign ValueStore
_RENDERERS['people_picker'] = function(b) {
  var role   = _esc(b.role        || 'Role');
  var ph     = _esc(b.placeholder || 'Search name or email…');
  var accent = b.accent || '#1568d6';
  var bgLite = accent + '18';
  return '<div style="display:flex;align-items:center;gap:10px;padding:8px 0;" data-pp-accent="' + _esc(accent) + '">'
    + '<span style="min-width:148px;padding:4px 10px;border-radius:999px;background:' + bgLite + ';border:1px solid ' + accent + '44;font-size:0.73rem;font-weight:700;color:' + accent + ';letter-spacing:.04em;flex-shrink:0;text-align:center;">' + role + '</span>'
    + '<div style="flex:1;min-width:0;position:relative;">'
      + '<div data-pp-chip style="display:none;margin-bottom:4px;"></div>'
      + '<div style="display:flex;gap:6px;align-items:center;">'
        + '<input data-pp-input type="text" placeholder="' + ph + '" autocomplete="off" style="flex:1;min-width:0;border:1px solid #d1d5db;border-radius:8px;padding:7px 12px;font-size:0.84rem;outline:none;font-family:inherit;" onfocus="this.style.borderColor=\'' + accent + '\'" onblur="this.style.borderColor=\'#d1d5db\'">'
        + '<button data-pp-search type="button" style="display:flex;align-items:center;gap:5px;padding:7px 14px;background:' + accent + ';color:#fff;border:none;border-radius:8px;cursor:pointer;font-size:0.82rem;font-weight:600;white-space:nowrap;">'
          + '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M15.5 14h-.79l-.28-.27A6.5 6.5 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>'
          + 'Search</button>'
      + '</div>'
      + '<div data-pp-drop style="display:none;position:absolute;top:calc(100% + 4px);left:0;right:0;background:#fff;border:1px solid #e5e7eb;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.1);z-index:999;max-height:220px;overflow-y:auto;"></div>'
    + '</div>'
    + '</div>';
};

// Button that posts the current incident status table to an existing Chat space.
// Wires: onClick→action.run, isPending/isSuccess/isError→visual state transitions.
// Renders a Google Chat Card v2-style preview panel on the A2UI surface.
// Wire: rows → #incidents_query.result  (array of row objects)
// Props: title, subtitle, show_resolved (bool)
_RENDERERS['chat_card'] = function(b) {
  var title      = _esc(b.title    || 'MIM War Room Status');
  var subtitle   = _esc(b.subtitle || '');
  var sevColors  = { P1: '#dc2626', P2: '#f97316', P3: '#eab308', P4: '#94a3b8' };
  var stColors   = { New: '#4f46e5', Claimed: '#f97316', Resolved: '#22c55e' };
  function sevIco(s) { return s==='P1'?'🔴':s==='P2'?'🟠':s==='P3'?'🟡':'⚪'; }
  function stIco(s)  { return s==='Claimed'?'🔧':s==='Resolved'?'✅':'🆕'; }

  var hdr = '<div style="background:#1f2937;border-radius:12px 12px 0 0;padding:14px 18px;display:flex;align-items:center;gap:12px;">'
    + '<div style="width:38px;height:38px;background:#ef4444;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:1.2rem;flex-shrink:0;">🚨</div>'
    + '<div>'
      + '<div style="font-size:0.95rem;font-weight:700;color:#f9fafb;">' + title + '</div>'
      + (subtitle ? '<div style="font-size:0.75rem;color:#9ca3af;margin-top:1px;" data-cc-sub>' + subtitle + '</div>' : '<div style="font-size:0.75rem;color:#9ca3af;" data-cc-sub></div>')
    + '</div>'
    + '</div>';

  return '<div style="border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;font-family:\'Google Sans\',sans-serif;max-width:520px;box-shadow:0 2px 8px rgba(0,0,0,0.08);">'
    + hdr
    + '<div data-cc-body style="background:#fff;padding:0;"></div>'
    + '<div data-cc-foot style="background:#f9fafb;border-top:1px solid #f3f4f6;padding:10px 18px;font-size:0.78rem;color:#6b7280;"></div>'
    + '</div>';
};

// Self-managing: no separate feedback atoms needed.
_RENDERERS['chat_send_button'] = function(b) {
  var label     = b.label      || 'Send Status to Chat';
  var labelBusy = b.label_busy || 'Sending…';
  var labelOk   = b.label_ok   || 'Sent ✓';
  var labelErr  = b.label_err  || 'Send failed';
  var accent    = b.accent     || '#1a73e8';
  var base = 'border:none;border-radius:8px;padding:10px 20px;font-size:0.875rem;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:8px;white-space:nowrap;transition:background 0.3s,opacity 0.2s;color:#fff;';
  var sendSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>';
  var checkSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>';
  var warnSvg  = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/></svg>';
  var spin = '<span style="display:inline-block;width:14px;height:14px;border:2px solid rgba(255,255,255,0.4);border-top-color:#fff;border-radius:50%;animation:csb-spin 0.7s linear infinite;"></span>'
    + '<style>@keyframes csb-spin{to{transform:rotate(360deg);}}</style>';
  return '<button data-csb'
    + ' data-accent="'     + _esc(accent)    + '"'
    + ' data-label="'      + _esc(label)     + '"'
    + ' data-label-busy="' + _esc(labelBusy) + '"'
    + ' data-label-ok="'   + _esc(labelOk)   + '"'
    + ' data-label-err="'  + _esc(labelErr)  + '"'
    + ' style="background:' + _esc(accent) + ';' + base + '">'
    + '<span data-csb-ico>' + sendSvg + '</span>'
    + '<span data-csb-txt>' + _esc(label) + '</span>'
    + '</button>';
};

// Button that creates a Google Chat Space, adds members, posts first message.
// Wire onClick → action run; spaceUrl prop shows Join link when space is created.
_RENDERERS['chat_space_button'] = function(b) {
  var createLabel = b.label      || 'Create Chat Space';
  var joinLabel   = b.join_label || 'Open Chat Space';
  var accent      = b.accent     || '#1a73e8';
  var btnBase = 'border:none;border-radius:8px;padding:9px 18px;font-size:0.875rem;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:7px;white-space:nowrap;transition:opacity 0.15s;';
  var chatIco = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0;">'
    + '<path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"/></svg>';
  return '<div style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap;">'
    + '<button data-chat-create style="background:' + _esc(accent) + ';color:#fff;' + btnBase + '">'
      + chatIco + _esc(createLabel)
    + '</button>'
    + '<a data-chat-join href="#" target="_blank" rel="noopener" style="display:none;background:#298542;color:#fff;text-decoration:none;' + btnBase + '">'
      + chatIco + _esc(joinLabel)
    + '</a>'
    + '</div>';
};

// Textarea input that fires onChange wire on every keystroke.
_RENDERERS['form_textarea'] = function(b) {
  var uid   = 'ta' + Math.random().toString(36).substr(2, 6);
  var label = b.label       || '';
  var ph    = b.placeholder || '';
  var val   = b.value       || '';
  var rows  = parseInt(b.rows || 4, 10);
  // `value` (2026-08-06) — real, editable, submittable pre-fill, distinct
  // from `placeholder`'s greyed-out hint text. Found live: a reader
  // reasonably expected an example shown via `placeholder` to already be a
  // usable value and submitted an empty prompt when it wasn't — placeholder
  // text was never a real value in any browser, but Composer's own example
  // read enough like real content that the distinction wasn't obvious.
  // Content goes BETWEEN the tags (a textarea's actual value), never a
  // `value=""` attribute — `_esc` still applies since this is unescaped
  // user/model-composed text landing inside HTML.
  return '<div style="display:flex;flex-direction:column;gap:4px;width:100%;">'
    + (label ? '<label for="' + uid + '" style="font-size:0.8rem;font-weight:600;color:#374151;">' + _esc(label) + '</label>' : '')
    + '<textarea id="' + uid + '"' + (label ? '' : ' aria-label="' + _esc(ph || 'Text') + '"') + ' rows="' + rows + '" placeholder="' + _esc(ph) + '"'
    + ' style="width:100%;box-sizing:border-box;border:1.5px solid #d1d5db;border-radius:8px;padding:9px 12px;'
    + 'font-size:0.875rem;color:#111827;background:#fff;resize:vertical;font-family:inherit;outline:none;'
    + 'transition:border-color 0.15s;" onfocus="this.style.borderColor=\'#4f46e5\'" onblur="this.style.borderColor=\'#d1d5db\'">'
    + _esc(val)
    + '</textarea>'
    + '</div>';
};

// Button that creates a Google Calendar event with a Meet link.
// Wire onClick → action run; meetLink prop toggles create↔join states; calLink shows calendar shortcut.
_RENDERERS['meet_button'] = function(b) {
  var createLabel = b.label      || 'Create Meeting';
  var joinLabel   = b.join_label || 'Join Meeting';
  var accent      = b.accent     || '#1b6cf2';
  var btnBase = 'border:none;border-radius:8px;padding:9px 18px;font-size:0.875rem;font-weight:600;cursor:pointer;'
    + 'display:inline-flex;align-items:center;gap:7px;transition:opacity 0.15s;white-space:nowrap;';
  var calIco  = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0;">'
    + '<path d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V6a2 2 0 00-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z"/></svg>';
  var meetIco = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="flex-shrink:0;">'
    + '<path d="M15 8v8H5V8h10m1-2H4a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-3.5l4 4v-11l-4 4V7a1 1 0 00-1-1z"/></svg>';

  return '<div style="display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap;">'
    + '<button data-meet-create style="background:' + _esc(accent) + ';color:#fff;' + btnBase + '">'
      + calIco + _esc(createLabel)
    + '</button>'
    + '<a data-meet-join href="#" target="_blank" rel="noopener" style="display:none;background:#12863d;color:#fff;text-decoration:none;' + btnBase + '">'
      + meetIco + _esc(joinLabel)
    + '</a>'
    + '<a data-meet-cal href="#" target="_blank" rel="noopener" style="display:none;font-size:0.75rem;color:#64748b;text-decoration:none;">'
      + 'view in Calendar ↗'
    + '</a>'
    + '</div>';
};

_RENDERERS['countdown_ring'] = function(b) {
  var uid   = 'cr' + Math.random().toString(36).substr(2, 5);
  var dur   = parseInt(b.duration_sec || 60, 10);
  var size  = parseInt(b.size || 80, 10);
  var color = b.color || b.accent || 'var(--a2ui-accent,#4f46e5)';
  var label = b.label ? '<div style="font-size:0.72rem;color:var(--muted,#6b7280);margin-top:4px;">' + _esc(b.label) + '</div>' : '';
  var r     = (size / 2) - 6;
  var circ  = 2 * Math.PI * r;

  var css = '<style>'
    + '@keyframes ' + uid + '{from{stroke-dashoffset:0}to{stroke-dashoffset:' + circ + '}}'
    + '#' + uid + '-arc{stroke-dasharray:' + circ + ';stroke-dashoffset:0;animation:' + uid + ' ' + dur + 's linear forwards;}'
    + '</style>';

  var svg = '<svg role="img" aria-label="Countdown timer" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">'
    + '<circle cx="' + (size/2) + '" cy="' + (size/2) + '" r="' + r + '" fill="none" stroke="var(--border,#e5e7eb)" stroke-width="6"/>'
    + '<circle id="' + uid + '-arc" cx="' + (size/2) + '" cy="' + (size/2) + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="6" stroke-linecap="round" transform="rotate(-90 ' + (size/2) + ' ' + (size/2) + ')"/>'
    + '<text id="' + uid + '-num" x="' + (size/2) + '" y="' + (size/2+5) + '" text-anchor="middle" style="font-size:' + Math.round(size*0.22) + 'px;font-weight:700;fill:var(--text,#111827);">' + dur + '</text>'
    + '</svg>';

  var script = '<script>(function(){'
    + 'var el=document.getElementById("' + uid + '-num");'
    + 'var t=' + dur + ';'
    + 'var iv=setInterval(function(){t--;el.textContent=t;if(t<=0){clearInterval(iv);el.textContent="✓";}},1000);'
    + '})();<\/script>';

  return css + '<div data-cb="node" data-key="' + _ckey(b.label, 'countdown_ring') + '" style="display:inline-flex;flex-direction:column;align-items:center;margin:var(--a2ui-block-gap,1.25rem) 0;">'
    + svg + label + '</div>' + script;
};
