// atoms_lms.gs — Enterprise LMS atoms for A2UI
// progress_store is the state foundation — always include it first on any LMS page.

// ── progress_store ────────────────────────────────────────────────────────────
// Invisible connector atom — no visual output.
// GAS: reads initial state from a Sheet at render time; writes async via google.script.run.
// Web: reads/writes localStorage keyed by course_id.
// Exposes window._A2UI_STORE for all other LMS atoms.
// Dispatches "a2ui:store" CustomEvent after init and every write.
_RENDERERS['progress_store'] = function(b) {
  var courseId = b.course_id || 'default';
  var initial  = '{}';
  if (typeof SpreadsheetApp !== 'undefined') {
    try { initial = _jsJson(a2uiProgressRead(courseId) || {}); } catch(e) {}
  }
  var cid = courseId.replace(/\\/g,'\\\\').replace(/"/g,'\\"');
  return (
    '<script>(function(){' +
      'var cid="' + cid + '";' +
      'var d=' + initial + ';' +
      'var isGAS=typeof google!=="undefined"&&google.script&&google.script.run&&!google.script.__polyfill;' +
      'if(!isGAS){try{var ls=localStorage.getItem("a2ui:"+cid);if(ls)d=JSON.parse(ls);}catch(e){}}' +
      'function _save(cb){' +
        'if(isGAS){google.script.run.withSuccessHandler(cb||function(){}).a2uiProgressWrite(cid,d);}' +
        'else{try{localStorage.setItem("a2ui:"+cid,JSON.stringify(d));}catch(e){}if(cb)cb();}' +
      '}' +
      'function _fire(){document.dispatchEvent(new CustomEvent("a2ui:store",{detail:window._A2UI_STORE}));}' +
      'window._A2UI_STORE={' +
        'get:function(k){return d[k]!==undefined?d[k]:null;},' +
        'set:function(k,v,cb){d[k]=v;_save(cb);_fire();},' +
        'getAll:function(){return JSON.parse(JSON.stringify(d));},' +
        'isComplete:function(id){return!!d["done:"+id];},' +
        'markComplete:function(id,cb){d["done:"+id]=true;_save(cb);_fire();},' +
        'setScore:function(id,score,cb){d["score:"+id]=score;_save(cb);_fire();},' +
        'getScore:function(id){return d["score:"+id]!=null?d["score:"+id]:null;},' +
        'getPath:function(){return d["path"]||null;},' +
        'setPath:function(p,cb){d["path"]=p;_save(cb);_fire();}' +
      '};' +
      'setTimeout(_fire,0);' +
    '})();<\/script>'
  );
};

// ── module_map ────────────────────────────────────────────────────────────────
// Visual curriculum grid — cards per module with live status from progress_store.
// Status: locked (greyed), available (Start →), complete (✓ Done).
_RENDERERS['module_map'] = function(b) {
  var uid     = 'mmap' + Math.random().toString(36).substr(2, 6);
  var title   = b.title   || 'Course Modules';
  var modules = b.modules || [];
  var cols    = Math.min(parseInt(b.columns || 3), 4);

  var cards = '';
  for (var i = 0; i < modules.length; i++) {
    var m = modules[i];
    var mk = _esc(String(m.id || m.name || m.title || m.label || i));
    cards +=
      '<a id="' + uid + 'a' + i + '" href="#" target="_top" style="text-decoration:none;">' +
      '<div data-cb="tile" data-key="' + mk + '" id="' + uid + 'c' + i + '" style="border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:20px;min-height:150px;box-sizing:border-box;' +
        'background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);' +
        'display:flex;flex-direction:column;gap:10px;position:relative;overflow:hidden;transition:all 0.2s;">' +
        '<div id="' + uid + 's' + i + '" style="position:absolute;top:12px;right:12px;"></div>' +
        '<div style="font-size:0.58rem;font-weight:700;letter-spacing:0.12em;color:#334155;text-transform:uppercase;">Module ' + (i + 1) + '</div>' +
        '<div style="display:flex;align-items:center;gap:10px;">' +
          '<span style="font-size:1.4rem;flex-shrink:0;">' + _esc(m.icon || '📚') + '</span>' +
          '<div data-cb="label" data-key="' + mk + '" style="font-size:0.88rem;font-weight:700;color:#4878a8;line-height:1.3;">' + _esc(m.title || '') + '</div>' +
        '</div>' +
        (m.description ? '<div style="font-size:0.72rem;color:var(--muted,#5f6368);line-height:1.5;">' + _esc(m.description) + '</div>' : '') +
        '<div style="display:flex;gap:12px;margin-top:auto;">' +
          (m.duration ? '<span style="font-size:0.6rem;color:#475569;">⏱ ' + _esc(m.duration) + '</span>' : '') +
          (m.lessons  ? '<span style="font-size:0.6rem;color:#475569;">' + _esc(m.lessons) + ' lessons</span>' : '') +
        '</div>' +
      '</div></a>';
  }

  // Resolve all module URLs server-side so the GAS sandbox iframe never sees
  // a relative URL. Supports three patterns:
  //   page: [atoms]          → encode inline atom list as ?p= URL (fully self-contained)
  //   url: "?nav=<slug>"     → prefix with exec URL to make absolute
  //   url: "https://..."     → used as-is
  var base = _getWebAppUrl();
  var fromSlug = (typeof _CURRENT_NAV_SLUG !== 'undefined' && _CURRENT_NAV_SLUG) ? _CURRENT_NAV_SLUG : '';
  var modsJson = _jsJson(modules.map(function(m, i) {
    var url = '#';
    var safeUrl = typeof m.url === 'string' ? _hrefIsSafe(m.url) : '';
    if (m.page && m.page.length) {
      try {
        var pg = _jsJson({ title: m.title || ('Module ' + (i+1)), theme: 'dark', blocks: m.page });
        var enc = Utilities.base64EncodeWebSafe(
          Utilities.gzip(Utilities.newBlob(pg, 'application/json')).getBytes()
        ).replace(/=+$/, '');
        url = base + '?p=' + enc + (fromSlug ? '&from=' + fromSlug : '');
      } catch(e) { url = safeUrl || '#'; }
    } else if (safeUrl) {
      var resolvedUrl = (safeUrl.charAt(0) === '?' && base) ? base + safeUrl : safeUrl;
      // Stamp &from= so back buttons work when hub was referenced by url field rather than page array
      url = (fromSlug && resolvedUrl.indexOf('from=') === -1)
        ? resolvedUrl + (resolvedUrl.indexOf('?') !== -1 ? '&' : '?') + 'from=' + fromSlug
        : resolvedUrl;
    }
    return { id: m.id || ('mod' + i), url: url, req: m.required || [] };
  }));

  return (
    '<div style="font-family:\'Inter\',system-ui,sans-serif;">' +
    '<div style="font-size:0.68rem;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:var(--muted,#5f6368);margin-bottom:16px;">📋 ' + _esc(title) + '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(' + cols + ',1fr);gap:12px;">' + cards + '</div>' +
    '<script>(function(){' +
      'var uid="' + uid + '";' +
      'var mods=' + modsJson + ';' +
      'function update(store){' +
        'mods.forEach(function(m,i){' +
          'var card=document.getElementById(uid+"c"+i);' +
          'var badge=document.getElementById(uid+"s"+i);' +
          'var link=document.getElementById(uid+"a"+i);' +
          'if(!card)return;' +
          'var done=store&&store.isComplete(m.id);' +
          'var locked=m.req.length>0&&m.req.some(function(k){return!store||!store.isComplete(k);});' +
          'card.onmouseover=null;card.onmouseout=null;' +
          'if(done){' +
            'card.style.background="rgba(52,211,153,0.07)";card.style.borderColor="rgba(52,211,153,0.25)";card.style.opacity="1";' +
            'badge.innerHTML=\'<span style="font-size:0.6rem;background:rgba(52,211,153,0.15);color:#34d399;padding:2px 8px;border-radius:99px;font-weight:700;">✓ Done</span>\';' +
            'if(link)link.href=m.url;' +
          '}else if(locked){' +
            'card.style.opacity="0.35";card.style.cursor="default";' +
            'badge.innerHTML=\'<span style="color:#334155;font-size:1rem;">🔒</span>\';' +
            'if(link){link.href="#";link.onclick=function(e){e.preventDefault();};}' +
          '}else{' +
            'card.style.background="rgba(255,255,255,0.03)";card.style.borderColor="rgba(255,255,255,0.08)";card.style.opacity="1";card.style.cursor="pointer";' +
            'badge.innerHTML=\'<span style="font-size:0.6rem;background:rgba(99,102,241,0.15);color:#4050f4;padding:2px 8px;border-radius:99px;font-weight:700;">Start →</span>\';' +
            'if(link)link.href=m.url;' +
            'card.onmouseover=function(){this.style.background="rgba(99,102,241,0.08)";this.style.transform="translateY(-2px)";};' +
            'card.onmouseout=function(){this.style.background="rgba(255,255,255,0.03)";this.style.transform="";};' +
          '}' +
        '});' +
      '}' +
      'document.addEventListener("a2ui:store",function(e){update(e.detail);});' +
      'update(window._A2UI_STORE||null);' +
    '})();<\/script>' +
    '</div>'
  );
};

// ── knowledge_check ───────────────────────────────────────────────────────────
// Lightweight inline comprehension pulse — single question, no score pressure.
// Correct → green flash + explanation. Wrong → gentle red + explanation. No retry gate.
_RENDERERS['knowledge_check'] = function(b) {
  var uid      = 'kc' + Math.random().toString(36).substr(2, 6);
  var question = b.question    || 'Comprehension check';
  // Schema says options are plain strings, but a common alternate shape sends
  // {label, value} objects; String(obj) here stringified to the literal text
  // "[object Object]", losing every option's real text (surface-parity debt: the Python
  // side's str(dict) happened to still embed the label by accident). Normalise explicitly.
  // 2026-09-27.
  var options  = (b.options || []).map(function(o) {
    return (typeof o === 'string') ? o : (o.label || o.text || o.value || String(o));
  });
  var correct  = parseInt(b.correct || 0);
  var explain  = b.explanation || '';

  var opts = '';
  for (var i = 0; i < options.length; i++) {
    opts +=
      '<button data-cb="tile" data-key="' + _esc(options[i]) + '" id="' + uid + 'o' + i + '" onclick="' + uid + 'pick(' + i + ')" ' +
        'style="display:block;width:100%;text-align:left;padding:11px 14px;border-radius:9px;margin-bottom:7px;' +
          'background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);' +
          'color:#567295;font-size:0.8rem;cursor:pointer;transition:all 0.15s;"' +
        ' onmouseover="if(!this.disabled)this.style.background=\'rgba(99,102,241,0.08)\'"' +
        ' onmouseout="if(!this.disabled)this.style.background=\'rgba(255,255,255,0.03)\'">' +
        '<span style="color:#475569;font-size:0.65rem;font-weight:700;margin-right:8px;">' + String.fromCharCode(65 + i) + '</span>' +
        _esc(options[i]) +
      '</button>';
  }

  return (
    '<div style="font-family:\'Inter\',system-ui,sans-serif;padding:18px;border-radius:12px;border-radius:var(--a2ui-radius,12px);' +
      'background:rgba(99,102,241,0.05);border:1px solid rgba(99,102,241,0.14);">' +
    '<div style="font-size:0.6rem;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#4f46e5;margin-bottom:10px;">💡 Knowledge Check</div>' +
    '<div style="font-size:0.88rem;font-weight:600;color:#4573a1;line-height:1.5;margin-bottom:14px;">' + _esc(question) + '</div>' +
    '<div id="' + uid + 'opts">' + opts + '</div>' +
    '<div id="' + uid + 'fb" style="display:none;margin-top:10px;padding:12px 14px;border-radius:9px;font-size:0.75rem;line-height:1.5;"></div>' +
    '<script>(function(){' +
      'var cor=' + correct + ',total=' + options.length + ',done=false;' +
      'var ex=' + _jsJson(String(explain)) + ';' +
      'window["' + uid + 'pick"]=function(i){' +
        'if(done)return;done=true;' +
        'for(var j=0;j<total;j++){' +
          'var b=document.getElementById("' + uid + 'o"+j);if(!b)continue;' +
          'b.disabled=true;b.onmouseover=null;b.onmouseout=null;' +
          'if(j===cor){b.style.background="rgba(52,211,153,0.12)";b.style.borderColor="rgba(52,211,153,0.35)";b.style.color="#34d399";}' +
          'else if(j===i&&i!==cor){b.style.background="rgba(248,113,113,0.1)";b.style.borderColor="rgba(248,113,113,0.3)";b.style.color="#f87171";}' +
          'else{b.style.opacity="0.35";}' +
        '}' +
        'var fb=document.getElementById("' + uid + 'fb");if(!fb)return;' +
        'fb.style.display="block";' +
        'if(i===cor){fb.style.background="rgba(52,211,153,0.09)";fb.style.color="#34d399";fb.textContent="✓ Correct! "+ex;}' +
        'else{fb.style.background="rgba(248,113,113,0.09)";fb.style.color="#f87171";fb.textContent="✗ Not quite — "+ex;}' +
      '};' +
    '})();<\/script>' +
    '</div>'
  );
};

// ── quiz_result_summary ───────────────────────────────────────────────────────
// End-of-quiz result screen: score, time, per-question dot breakdown, pass/fail badge.
// Writes score to progress_store. next_url and retry_url drive navigation.
_RENDERERS['quiz_result_summary'] = function(b) {
  if (!b || typeof b !== 'object') return '';

  var scoreNum = _numLoose(b.score);
  var score = scoreNum !== null ? Math.min(Math.max(Math.floor(scoreNum + 0.5), 0), 1e9) : 0;

  var totalNum = _numLoose(b.total);
  var total = totalNum !== null ? Math.min(Math.floor(totalNum + 0.5), 1e9) : 10;
  if (total <= 0) total = 1;

  var passNum = _numLoose(b.pass_mark);
  var passMark = passNum !== null ? Math.min(Math.max(Math.floor(passNum + 0.5), 0), 1000) : 70;

  var timeNum = _numLoose(b.time_secs);
  var timeSecs = timeNum !== null ? Math.min(Math.max(Math.floor(timeNum + 0.5), 0), 1e9) : 0;

  var quizId = _firstText(b.quiz_id, 'quiz');
  var nextUrl = _safe_href(b.next_url, ['http', 'https']);
  var retryUrl = _safe_href(b.retry_url, ['http', 'https']);

  var pct = Math.floor((score / total) * 100 + 0.5);
  var passed = pct >= passMark;
  var col = passed ? '#1c805c' : '#f87171';
  var bg = passed ? 'rgba(52,211,153,0.07)' : 'rgba(248,113,113,0.07)';
  var bdCol = passed ? 'rgba(52,211,153,0.2)' : 'rgba(248,113,113,0.2)';

  var mins = Math.floor(timeSecs / 60);
  var secs = timeSecs % 60;
  var timeStr = (mins > 0 ? mins + 'm ' : '') + secs + 's';

  var questionsRaw = Array.isArray(b.questions) ? b.questions : [];
  var dots = '';
  for (var i = 0; i < questionsRaw.length && i < 200; i++) {
    var qObj = (questionsRaw[i] && typeof questionsRaw[i] === 'object') ? questionsRaw[i] : {};
    var ok = qObj.correct === true;
    var lbl = _firstText(qObj.label, 'Q' + (i + 1));
    var mark = ok ? '✓' : '✗';
    var dotBg = ok ? '#1c805c' : '#f87171';
    dots += '<div title="' + _esc(lbl) + '" style="width:22px;height:22px;border-radius:50%;'
      + 'display:flex;align-items:center;justify-content:center;font-size:0.55rem;font-weight:700;'
      + 'color:#fff;background:' + dotBg + ';">' + mark + '</div>';
  }

  var dotsHtml = dots ? (
    '<div style="margin-bottom:20px;">'
    + '<div style="font-size:0.6rem;color:#475569;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:8px;">Question breakdown</div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;">' + dots + '</div>'
    + '</div>'
  ) : '';

  var btns = '';
  if (retryUrl) {
    btns += '<a href="' + _esc(retryUrl) + '" target="_top" style="padding:10px 22px;border-radius:9px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);color:var(--muted,#5f6368);font-size:0.8rem;font-weight:600;text-decoration:none;">↩ Retry</a>';
  }
  if (nextUrl) {
    btns += '<a href="' + _esc(nextUrl) + '" target="_top" style="padding:10px 22px;border-radius:9px;background:' + col + ';color:#0f172a;font-size:0.8rem;font-weight:700;text-decoration:none;">Continue →</a>';
  }
  var btnsHtml = btns ? '<div style="display:flex;gap:10px;justify-content:center;">' + btns + '</div>' : '';

  var verdictEmoji = passed ? '🎉' : '📚';
  var verdictTitle = passed ? 'Passed!' : 'Keep Going';
  var verdictDesc = passed ? 'Well done — you cleared the pass mark.' : ('You need ' + passMark + '% to pass. Review the material and retry.');

  var quizIdEsc = _esc(quizId);

  return '<div data-cb="node" data-key="' + quizIdEsc + '" data-quiz-id="' + quizIdEsc + '" data-pct="' + pct + '" style="font-family:\'Inter\',system-ui,sans-serif;padding:28px;border-radius:16px;background:' + bg + ';border:1px solid ' + bdCol + ';">'
    + '<div style="text-align:center;margin-bottom:24px;">'
    + '<div style="font-size:2.8rem;margin-bottom:10px;">' + verdictEmoji + '</div>'
    + '<div style="font-size:1.5rem;font-weight:800;color:' + col + ';">' + verdictTitle + '</div>'
    + '<div style="font-size:0.72rem;color:var(--muted,#5f6368);margin-top:5px;">' + verdictDesc + '</div>'
    + '</div>'
    + '<div style="display:flex;justify-content:center;align-items:center;gap:32px;margin-bottom:24px;flex-wrap:wrap;">'
    + '<div style="text-align:center;">'
    + '<div style="font-size:3.2rem;font-weight:900;color:' + col + ';line-height:1;">' + pct + '<span style="font-size:1.4rem;">%</span></div>'
    + '<div style="font-size:0.62rem;color:var(--muted,#5f6368);margin-top:4px;">' + score + ' / ' + total + ' correct</div>'
    + '</div>'
    + '<div style="display:flex;flex-direction:column;gap:8px;">'
    + '<div style="font-size:0.72rem;color:var(--muted,#5f6368);">⏱ Time: <strong style="color:#52739f;">' + timeStr + '</strong></div>'
    + '<div style="font-size:0.72rem;color:var(--muted,#5f6368);">🎯 Pass mark: <strong style="color:#52739f;">' + passMark + '%</strong></div>'
    + '</div>'
    + '</div>'
    + dotsHtml
    + btnsHtml
    + '<script>(function(){'
    + 'var s=document.currentScript,root=s&&s.parentNode;if(!root)return;'
    + 'var qid=root.getAttribute("data-quiz-id"),pct=parseInt(root.getAttribute("data-pct"),10);'
    + 'function wr(){if(window._A2UI_STORE)window._A2UI_STORE.setScore(qid,pct);}'
    + 'if(window._A2UI_STORE)wr();else document.addEventListener("a2ui:store",wr,{once:true});'
    + '})();<\/script>'
    + '</div>';
};

// ── scenario_branch ───────────────────────────────────────────────────────────
// Narrative branching learning atom. Presents a real-world situation with 2-4 choices.
// Each choice reveals a consequence with good/neutral/bad outcome styling.
_RENDERERS['scenario_branch'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var uid = 'sb-' + _payloadUid(b);
  var scene = _firstText(b.scenario, b.situation, '');
  var context = _firstText(b.context, '');
  var choices = Array.isArray(b.choices) ? b.choices : [];
  var accent = _safe_css(b.accent, '#9e6506');

  var btns = '';
  var nChoices = Math.min(choices.length, 200);
  for (var i = 0; i < nChoices; i++) {
    var c = choices[i];
    var cLabel = '';
    var cConsequence = '';
    var cOutcome = 'neutral';
    var cNextUrl = '';
    if (c && typeof c === 'object' && !Array.isArray(c)) {
      cLabel = _firstText(c.label, c.text, 'Option ' + (i + 1));
      cConsequence = _firstText(c.consequence, c.result, '');
      cOutcome = _firstText(c.outcome, 'neutral');
      var rawUrl = c.next_url || c.next;
      cNextUrl = rawUrl ? _safe_href(rawUrl, ['http', 'https', 'mailto']) : '';
    } else {
      cLabel = _textLoose(c);
    }

    var letter = String.fromCharCode(65 + (i % 26));
    btns +=
      '<button id="' + uid + 'c' + i + '" onclick="' + uid + 'pick(' + i + ')" ' +
        'data-consequence="' + _esc(cConsequence) + '" data-outcome="' + _esc(cOutcome) + '" data-next-url="' + _esc(cNextUrl) + '" ' +
        'style="display:block;width:100%;text-align:left;padding:12px 16px;border-radius:10px;margin-bottom:8px;' +
          'background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.09);' +
          'color:#59779b;font-size:0.8rem;font-weight:500;cursor:pointer;transition:all 0.15s;"' +
        ' onmouseover="if(!this.disabled){this.style.background=\'rgba(245,158,11,0.07)\';this.style.borderColor=\'rgba(245,158,11,0.22)\';}"' +
        ' onmouseout="if(!this.disabled){this.style.background=\'rgba(255,255,255,0.03)\';this.style.borderColor=\'rgba(255,255,255,0.09)\';}">' +
        '<span style="color:' + accent + ';font-weight:700;font-size:0.68rem;margin-right:8px;">' + letter + '</span>' +
        _esc(cLabel) +
      '</button>';
  }

  var contextHtml = context ? '<div style="font-size:0.72rem;color:var(--muted,#5f6368);line-height:1.5;font-style:italic;margin-bottom:10px;">' + _esc(context) + '</div>' : '';

  return (
    '<div style="font-family:\'Inter\',system-ui,sans-serif;border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;border:1px solid rgba(255,255,255,0.08);">' +
    '<div style="padding:20px 24px;background:rgba(245,158,11,0.06);border-bottom:1px solid rgba(255,255,255,0.06);">' +
      '<div style="font-size:0.6rem;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:' + accent + ';margin-bottom:8px;">🎭 Scenario</div>' +
      contextHtml +
      '<div style="font-size:0.92rem;font-weight:600;color:#4674a3;line-height:1.5;">' + _esc(scene) + '</div>' +
    '</div>' +
    '<div style="padding:20px 24px;">' +
      '<div style="font-size:0.62rem;color:#475569;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:12px;">What do you do?</div>' +
      btns +
    '</div>' +
    '<div id="' + uid + 'res" style="display:none;"></div>' +
    '<script>(function(){' +
      'var nChoices=' + nChoices + ';' +
      'window["' + uid + 'pick"]=function(idx){' +
        'for(var j=0;j<nChoices;j++){var b=document.getElementById("' + uid + 'c"+j);if(b){b.disabled=true;b.onmouseover=null;b.onmouseout=null;b.style.opacity=j===idx?"1":"0.3";}}' +
        'var activeBtn=document.getElementById("' + uid + 'c"+idx);if(!activeBtn)return;' +
        'var outcome=activeBtn.getAttribute("data-outcome")||"neutral";' +
        'var consequence=activeBtn.getAttribute("data-consequence")||"";' +
        'var nextUrl=activeBtn.getAttribute("data-next-url")||"";' +
        'var col=outcome==="good"?"#34d399":outcome==="bad"?"#f87171":"#9e6506";' +
        'var icon=outcome==="good"?"✅":outcome==="bad"?"❌":"⚠️";' +
        'var bg=outcome==="good"?"rgba(52,211,153,0.07)":outcome==="bad"?"rgba(248,113,113,0.07)":"rgba(245,158,11,0.07)";' +
        'var _E=function(s){return String(s==null?"":s).replace(/[&<>"\\\']/g,function(x){return "&#"+x.charCodeAt(0)+";";});};' +
        'var res=document.getElementById("' + uid + 'res");' +
        'if(res){' +
          'res.style.display="block";res.style.padding="20px 24px";res.style.borderTop="1px solid rgba(255,255,255,0.06)";res.style.background=bg;' +
          'var hdr=\'<div style="font-size:0.68rem;font-weight:700;color:\'+col+\';margin-bottom:8px;">\'+icon+\' Outcome</div>\';' +
          'var body=\'<div style="font-size:0.82rem;color:#59779b;line-height:1.6;">\'+_E(consequence)+\'</div>\';' +
          'var nav=nextUrl' +
            '?\'<a href="\'+_E(nextUrl)+\'" target="_top" style="display:inline-block;margin-top:14px;padding:9px 18px;border-radius:9px;background:\'+col+\';color:#0f172a;font-size:0.75rem;font-weight:700;text-decoration:none;">Continue →</a>\'' +
            ':\'<button onclick="' + uid + 'rst()" style="margin-top:14px;padding:9px 18px;border-radius:9px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);color:var(--muted,#5f6368);font-size:0.75rem;cursor:pointer;">↩ Try again</button>\';' +
          'res.innerHTML=hdr+body+nav;' +
        '}' +
      '};' +
      'window["' + uid + 'rst"]=function(){' +
        'var res=document.getElementById("' + uid + 'res");if(res)res.style.display="none";' +
        'for(var j=0;j<nChoices;j++){var b=document.getElementById("' + uid + 'c"+j);if(b){b.disabled=false;b.style.opacity="1";}}' +
      '};' +
    '})();<\/script>' +
    '</div>'
  );
};

// ── completion_gate ───────────────────────────────────────────────────────────
// Renders a locked placeholder until a module id is marked complete in progress_store.
_RENDERERS['completion_gate'] = function(b) {
  var uid     = 'cgate' + Math.random().toString(36).substr(2, 6);
  var req     = b.requires || '';
  var message = b.message  || 'Complete the previous section to unlock this content.';
  var label   = b.label    || 'Locked';

  return (
    '<div data-cb="node" data-key="' + _ckey(b.requires, 'completion_gate') + '" id="' + uid + '" style="font-family:\'Inter\',system-ui,sans-serif;padding:28px;border-radius:14px;' +
      'border:2px dashed rgba(255,255,255,0.08);text-align:center;background:rgba(255,255,255,0.01);">' +
    '<div style="font-size:2rem;margin-bottom:10px;">🔒</div>' +
    '<div style="font-size:0.88rem;font-weight:700;color:#334155;margin-bottom:6px;">' + _esc(label) + '</div>' +
    '<div style="font-size:0.72rem;color:#1e293b;">' + _esc(message) + '</div>' +
    '</div>' +
    '<script>(function(){' +
      'var req=' + _jsJson(String(req)) + ';' +
      'function check(s){if(req&&s&&s.isComplete(req)){var el=document.getElementById("' + uid + '");if(el)el.style.display="none";}}' +
      'document.addEventListener("a2ui:store",function(e){check(e.detail);});' +
      'check(window._A2UI_STORE||null);' +
    '})();<\/script>'
  );
};

// ── certification_card ────────────────────────────────────────────────────────
// Completion certificate — unlocks when requires id is marked complete in progress_store.
// On GAS, earner name is derived from active user session if not supplied.
_RENDERERS['certification_card'] = function(b) {
  var uid    = 'cert' + Math.random().toString(36).substr(2, 6);
  var course = b.course  || 'Course Title';
  var issuer = b.issuer  || 'A2UI Learning';
  var req    = b.requires || '';
  var accent = b.accent  || '#4f46e5';
  var earner = b.earner  || '';
  var date   = b.date    || new Date().toLocaleDateString('en-GB', {day:'numeric',month:'long',year:'numeric'});

  if (!earner && typeof Session !== 'undefined') {
    try {
      var email = Session.getActiveUser().getEmail();
      earner = email.split('@')[0].replace(/[._]/g,' ').replace(/\b\w/g, function(c) { return c.toUpperCase(); });
    } catch(e) {}
  }

  var cert =
    '<div style="border-radius:16px;padding:32px 28px;text-align:center;position:relative;overflow:hidden;' +
      'background:linear-gradient(135deg,rgba(99,102,241,0.1),rgba(167,139,250,0.07));' +
      'border:1px solid rgba(99,102,241,0.22);box-shadow:0 0 48px rgba(99,102,241,0.07);">' +
    '<div style="position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,' + _esc(accent) + ',#a78bfa);"></div>' +
    '<div style="font-size:2.8rem;margin-bottom:14px;">🏆</div>' +
    '<div style="font-size:0.6rem;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#4f46e5;margin-bottom:8px;">' + _esc(issuer) + '</div>' +
    '<div style="font-size:0.72rem;color:var(--muted,#5f6368);margin-bottom:14px;">This is to certify that</div>' +
    '<div id="' + uid + 'nm" style="font-size:1.6rem;font-weight:800;color:#f1f5f9;margin-bottom:6px;">' + _esc(earner || 'Learner') + '</div>' +
    '<div style="font-size:0.72rem;color:var(--muted,#5f6368);margin-bottom:6px;">has successfully completed</div>' +
    '<div style="font-size:1.1rem;font-weight:700;color:#e2e8f0;margin-bottom:16px;">' + _esc(course) + '</div>' +
    '<div style="font-size:0.65rem;color:#475569;">' + _esc(date) + '</div>' +
    '</div>';

  var locked =
    '<div id="' + uid + 'lk" style="padding:24px;border-radius:14px;border:2px dashed rgba(255,255,255,0.07);text-align:center;">' +
    '<div style="font-size:1.8rem;">🔒</div>' +
    '<div style="font-size:0.72rem;color:#334155;margin-top:8px;">Certificate unlocks on course completion.</div>' +
    '</div>';

  return (
    '<div data-cb="node" data-key="' + _ckey(b.course, 'certification_card') + '" id="' + uid + 'wrap" style="font-family:\'Inter\',system-ui,sans-serif;">' +
    '<div id="' + uid + 'cert" style="' + (req ? 'display:none;' : '') + '">' + cert + '</div>' +
    (req ? locked : '') +
    '<script>(function(){' +
      'var req=' + _jsJson(String(req)) + ';' +
      'function check(s){' +
        'if(!req||!s)return;' +
        'if(s.isComplete(req)){' +
          'var c=document.getElementById("' + uid + 'cert");var l=document.getElementById("' + uid + 'lk");' +
          'if(c)c.style.display="";if(l)l.style.display="none";' +
        '}' +
      '}' +
      'document.addEventListener("a2ui:store",function(e){check(e.detail);});' +
      'check(window._A2UI_STORE||null);' +
    '})();<\/script>' +
    '</div>'
  );
};

// ── skill_radar ───────────────────────────────────────────────────────────────
// SVG spider/radar chart of competency levels across skill dimensions.
// Optional before values overlay as a dashed polygon for growth comparison.
_RENDERERS['skill_radar'] = function(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return '';
  var title  = _firstText(b.title, 'Skill Profile');
  var accent = _safe_css(b.accent, '#4f46e5');
  var rawSkills = Array.isArray(b.skills) ? b.skills : [];
  var skills = [];
  for (var si = 0; si < Math.min(rawSkills.length, 200); si++) {
    if (rawSkills[si] && typeof rawSkills[si] === 'object' && !Array.isArray(rawSkills[si])) {
      skills.push(rawSkills[si]);
    }
  }
  var n      = Math.max(skills.length, 3);
  var SIZE   = 220;
  var CX     = SIZE / 2;
  var CY     = SIZE / 2;
  var R      = 82;
  var OUTER  = R + 22;

  function pt(angle, radius) {
    var rad = (angle - 90) * Math.PI / 180;
    return { x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad) };
  }

  function polygon(vals, r) {
    var pts = [];
    for (var i = 0; i < n; i++) {
      var v = i < vals.length ? vals[i] : 0;
      var p = pt(i * (360 / n), r * Math.max(0, Math.min(100, v)) / 100);
      pts.push(p.x.toFixed(2) + ',' + p.y.toFixed(2));
    }
    return pts.join(' ');
  }

  // Grid rings
  var grid = '';
  for (var g = 1; g <= 4; g++) {
    var rpts = [];
    for (var k = 0; k < n; k++) {
      var gp = pt(k * (360 / n), R * g / 4);
      rpts.push(gp.x.toFixed(2) + ',' + gp.y.toFixed(2));
    }
    grid += '<polygon points="' + rpts.join(' ') + '" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>';
  }

  // Axes and labels
  var axes = '', labels = '';
  for (var i = 0; i < n; i++) {
    var angle = i * (360 / n);
    var op = pt(angle, R);
    axes += '<line x1="' + CX.toFixed(2) + '" y1="' + CY.toFixed(2) + '" x2="' + op.x.toFixed(2) + '" y2="' + op.y.toFixed(2) + '" stroke="rgba(255,255,255,0.07)" stroke-width="1"/>';
    var lp = pt(angle, OUTER);
    var anchor = lp.x > CX + 5 ? 'start' : (lp.x < CX - 5 ? 'end' : 'middle');
    var labelText = i < skills.length ? _firstText(skills[i].label, 'Skill ' + (i + 1)) : ('Skill ' + (i + 1));
    labels += '<text x="' + lp.x.toFixed(2) + '" y="' + (lp.y + 4).toFixed(2) + '" text-anchor="' + anchor + '" fill="#64748b" font-size="9" font-family="Inter,sans-serif">' + _esc(labelText) + '</text>';
  }

  var hasBefore = false;
  var beforeVals = [];
  var currentVals = [];
  for (var bi = 0; bi < skills.length; bi++) {
    var s = skills[bi];
    var bNum = _numLoose(s.before);
    if (bNum !== null) hasBefore = true;
    beforeVals.push(bNum !== null ? bNum : 0);
    var vNum = _numLoose(s.value);
    currentVals.push(vNum !== null ? vNum : 0);
  }

  var before = hasBefore ?
    '<polygon points="' + polygon(beforeVals, R) + '" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.18)" stroke-width="1.5" stroke-dasharray="4,3"/>' : '';

  var current =
    '<polygon points="' + polygon(currentVals, R) + '" fill="' + accent + '1f" stroke="' + accent + '" stroke-width="2"/>';

  // Dot markers
  var dots = '';
  for (var di = 0; di < n; di++) {
    var val = di < currentVals.length ? currentVals[di] : 0;
    var vClamped = Math.max(0, Math.min(100, val));
    var dp = pt(di * (360 / n), R * vClamped / 100);
    dots += '<circle cx="' + dp.x.toFixed(2) + '" cy="' + dp.y.toFixed(2) + '" r="3" fill="' + accent + '" stroke="#0f172a" stroke-width="1.5"/>';
  }

  var svgH = SIZE + 28;
  var svg = '<svg role="img" aria-label="Skill radar chart" width="' + SIZE + '" height="' + svgH + '" viewBox="0 0 ' + SIZE + ' ' + svgH + '" style="max-width:280px;">' +
    grid + axes + before + current + dots + labels + '</svg>';

  var legend = hasBefore ?
    '<div style="display:flex;gap:16px;justify-content:center;margin-top:6px;">' +
      '<div style="display:flex;align-items:center;gap:5px;font-size:0.62rem;color:var(--muted,#5f6368);"><div style="width:18px;height:0;border-top:2px dashed rgba(255,255,255,0.3);"></div>Before</div>' +
      '<div style="display:flex;align-items:center;gap:5px;font-size:0.62rem;color:var(--muted,#5f6368);"><div style="width:18px;height:2px;background:' + accent + ';"></div>Now</div>' +
    '</div>' : '';

  return (
    '<div style="font-family:\'Inter\',system-ui,sans-serif;text-align:center;">' +
    '<div style="font-size:0.68rem;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:var(--muted,#5f6368);margin-bottom:14px;">🎯 ' + _esc(title) + '</div>' +
    '<div style="display:flex;justify-content:center;">' + svg + '</div>' +
    legend +
    '</div>'
  );
};

// ── badge_showcase ────────────────────────────────────────────────────────────
// Badge wall — earned badges glow/animate, locked badges are greyed.
// Each badge checks its required_id against progress_store.
_RENDERERS['badge_showcase'] = function(b) {
  var uid    = 'bshow' + Math.random().toString(36).substr(2, 6);
  var title  = b.title  || 'Achievements';
  var badges = b.badges || [];
  var cols   = Math.min(parseInt(b.columns || 4), 6);

  var items = '';
  for (var i = 0; i < badges.length; i++) {
    var bg = badges[i];
    var reqId = bg.required_id || bg.id || ('badge' + i);
    var badgeK = _esc(bg.id || bg.label || ('badge' + i));
    items +=
      '<div data-cb="node" data-key="' + badgeK + '" id="' + uid + 'b' + i + '" data-req="' + _esc(reqId) + '" ' +
        'style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:16px 10px;border-radius:12px;border-radius:var(--a2ui-radius,12px);text-align:center;' +
          'background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.05);transition:all 0.3s;">' +
        '<div id="' + uid + 'i' + i + '" style="font-size:2rem;filter:grayscale(1);opacity:0.25;transition:all 0.4s;">' + _esc(bg.icon || '🏅') + '</div>' +
        '<div data-cb="label" data-key="' + badgeK + '" style="font-size:0.65rem;font-weight:700;color:#334155;">' + _esc(bg.label || '') + '</div>' +
        (bg.description ? '<div style="font-size:0.58rem;color:#1e293b;line-height:1.3;">' + _esc(bg.description) + '</div>' : '') +
      '</div>';
  }

  return (
    '<div style="font-family:\'Inter\',system-ui,sans-serif;">' +
    '<div style="font-size:0.68rem;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:var(--muted,#5f6368);margin-bottom:14px;">🏆 ' + _esc(title) + '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(' + cols + ',1fr);gap:8px;">' + items + '</div>' +
    '<script>(function(){' +
      'var uid="' + uid + '";var count=' + badges.length + ';' +
      'function update(s){' +
        'for(var i=0;i<count;i++){' +
          'var w=document.getElementById(uid+"b"+i);var ic=document.getElementById(uid+"i"+i);if(!w||!s)continue;' +
          'if(s.isComplete(w.dataset.req)){' +
            'ic.style.filter="none";ic.style.opacity="1";' +
            'w.style.background="rgba(99,102,241,0.09)";w.style.borderColor="rgba(99,102,241,0.22)";w.style.boxShadow="0 0 24px rgba(99,102,241,0.12)";' +
          '}' +
        '}' +
      '}' +
      'document.addEventListener("a2ui:store",function(e){update(e.detail);});' +
      'update(window._A2UI_STORE||null);' +
    '})();<\/script>' +
    '</div>'
  );
};

// ── learning_path_selector ────────────────────────────────────────────────────
// Path chooser at course entry — learner picks a role/level path.
// Stores choice in progress_store and optionally navigates to path url.
_RENDERERS['learning_path_selector'] = function(b) {
  var uid   = 'lps' + Math.random().toString(36).substr(2, 6);
  var title = b.title || 'Choose Your Path';
  var intro = b.intro || 'Select the learning path that best matches your role and goals.';
  var paths = b.paths || [];

  var cards = '';
  for (var i = 0; i < paths.length; i++) {
    var p  = paths[i];
    var ac = p.accent || '#4f46e5';
    var pkey = _esc(p.id || p.label || p.name || '');
    cards +=
      '<div data-cb="tile" data-key="' + pkey + '" id="' + uid + 'p' + i + '" onclick="' + uid + 'pick(' + i + ')" ' +
        'style="border-radius:14px;padding:22px 18px;cursor:pointer;transition:all 0.2s;' +
          'background:rgba(255,255,255,0.03);border:2px solid rgba(255,255,255,0.08);' +
          'display:flex;flex-direction:column;gap:10px;"' +
        ' onmouseover="if(!this.dataset.sel){this.style.borderColor=\'' + ac + '55\';this.style.background=\'' + ac + '0d\';}"' +
        ' onmouseout="if(!this.dataset.sel){this.style.borderColor=\'rgba(255,255,255,0.08)\';this.style.background=\'rgba(255,255,255,0.03)\'}">' +
        '<span style="font-size:2rem;">' + _esc(p.icon || '🎯') + '</span>' +
        '<div data-cb="label" data-key="' + pkey + '" style="font-size:0.92rem;font-weight:700;color:#4878a8;">' + _esc(p.label || '') + '</div>' +
        (p.description ? '<div style="font-size:0.72rem;color:var(--muted,#5f6368);line-height:1.5;">' + _esc(p.description) + '</div>' : '') +
        (p.duration ? '<div style="font-size:0.62rem;color:#475569;margin-top:auto;">⏱ ' + _esc(p.duration) + '</div>' : '') +
      '</div>';
  }

  var lpsBase = _getWebAppUrl();
  var pathsJson = _jsJson(paths.map(function(p) {
    var purl = typeof p.url === 'string' ? _hrefIsSafe(p.url) : '';
    if (purl && purl.charAt(0) === '?' && lpsBase) purl = lpsBase + purl;
    return { id: p.id || p.label, url: purl, accent: p.accent || '#4f46e5' };
  }));

  return (
    '<div style="font-family:\'Inter\',system-ui,sans-serif;">' +
    '<div style="margin-bottom:20px;">' +
      '<div style="font-size:1.1rem;font-weight:800;color:#4878a8;margin-bottom:6px;">' + _esc(title) + '</div>' +
      '<div style="font-size:0.78rem;color:var(--muted,#5f6368);">' + _esc(intro) + '</div>' +
    '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">' + cards + '</div>' +
    '<div id="' + uid + 'msg" style="display:none;margin-top:14px;padding:12px 16px;border-radius:12px;border-radius:var(--a2ui-radius,12px);background:rgba(52,211,153,0.08);border:1px solid rgba(52,211,153,0.2);font-size:0.75rem;color:#34d399;"></div>' +
    '<script>(function(){' +
      'var ps=' + pathsJson + ';' +
      'window["' + uid + 'pick"]=function(i){' +
        'var p=ps[i];' +
        'ps.forEach(function(pp,j){var c=document.getElementById("' + uid + 'p"+j);if(!c)return;' +
          'if(j===i){c.dataset.sel="1";c.style.borderColor=p.accent;c.style.background=p.accent+"15";}' +
          'else{c.style.opacity="0.4";c.style.cursor="default";c.onmouseover=null;c.onmouseout=null;}' +
        '});' +
        'var msg=document.getElementById("' + uid + 'msg");if(msg){msg.style.display="block";msg.textContent="✓ Path selected: "+p.id+". Your curriculum has been personalised.";}' +
        'if(window._A2UI_STORE)window._A2UI_STORE.setPath(p.id);' +
        'if(p.url){setTimeout(function(){var a=document.createElement("a");a.href=p.url;a.target="_top";document.body.appendChild(a);a.click();},900);}' +
      '};' +
      // Pre-select if path already stored
      'document.addEventListener("a2ui:store",function(e){' +
        'var cur=e.detail.getPath();if(!cur)return;' +
        'ps.forEach(function(p,j){if(p.id===cur){var c=document.getElementById("' + uid + 'p"+j);if(c)c.dataset.sel="1";}});' +
      '});' +
    '})();<\/script>' +
    '</div>'
  );
};

// ── flashcard_deck ────────────────────────────────────────────────────────────
// Zero-infra flip-card study deck. Works standalone or as a playbook slide.
// Schema: cards [{front, back}], accent (hex), label_front, label_back
_RENDERERS['flashcard_deck'] = function(b) {
  var cards      = b.cards        || [];
  var accent     = b.accent       || '#4f46e5';
  var lblFront   = b.label_front  || 'QUESTION';
  var lblBack    = b.label_back   || 'ANSWER';
  var uid        = 'fcd' + Math.random().toString(36).substr(2, 8);

  if (!cards.length) return '<p style="color:#64748b;font-style:italic;text-align:center;">No flashcards provided.</p>';

  var cardsHtml = '';
  for (var i = 0; i < cards.length; i++) {
    var front = _esc(cards[i].front || '').replace(/\n/g, '<br>');
    var back  = _esc(cards[i].back  || '').replace(/\n/g, '<br>');
    var cardKey = cards[i].id !== undefined ? cards[i].id : (cards[i].front || '');
    var show  = i === 0 ? 'opacity:1;pointer-events:auto;transform:scale(1);' : 'opacity:0;pointer-events:none;transform:scale(0.96);';
    cardsHtml +=
      '<div data-cb="item" data-key="' + _esc(cardKey) + '" class="' + uid + 'w" data-idx="' + i + '" style="position:absolute;inset:0;transition:opacity 0.3s,transform 0.3s;' + show + '">' +
        '<div class="' + uid + 'i" style="position:relative;width:100%;height:100%;' +
          'transform-style:preserve-3d;transition:transform 0.6s cubic-bezier(0.4,0,0.2,1);cursor:pointer;">' +
          '<div style="position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;' +
            'display:flex;flex-direction:column;justify-content:center;align-items:center;padding:2rem;' +
            'border-radius:18px;box-sizing:border-box;text-align:center;' +
            'background:rgba(15,23,42,0.97);border:1px solid rgba(255,255,255,0.09);' +
            'box-shadow:0 24px 48px rgba(0,0,0,0.5);">' +
            '<div style="font-size:0.55rem;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;color:#334155;margin-bottom:1.2rem;">' + _esc(lblFront) + '</div>' +
            '<div data-cb="label" data-key="' + _esc(cardKey) + '" style="font-size:1.1rem;font-weight:600;line-height:1.6;color:#f1f5f9;">' + front + '</div>' +
            '<div style="position:absolute;bottom:1.1rem;font-size:0.62rem;color:#1e293b;letter-spacing:0.1em;">— space / click to flip —</div>' +
          '</div>' +
          '<div style="position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;' +
            'transform:rotateY(180deg);' +
            'display:flex;flex-direction:column;justify-content:center;align-items:center;padding:2rem;' +
            'border-radius:18px;box-sizing:border-box;text-align:center;' +
            'background:' + _esc(accent) + ';box-shadow:0 24px 48px rgba(0,0,0,0.5);">' +
            '<div style="font-size:0.55rem;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;color:#dcdafa;margin-bottom:1.2rem;">' + _esc(lblBack) + '</div>' +
            '<div style="font-size:1.05rem;font-weight:600;line-height:1.65;color:#fff;">' + back + '</div>' +
            '<div style="position:absolute;bottom:1.1rem;font-size:0.62rem;color:#dddbfa;letter-spacing:0.1em;">— space / click to flip —</div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  var n = cards.length;
  var firstPct = n > 1 ? Math.round(100 / n) : 100;

  return (
    '<div id="' + uid + '" style="display:flex;flex-direction:column;align-items:center;' +
      'width:100%;max-width:580px;margin:2rem auto;font-family:\'Inter\',system-ui,sans-serif;">' +
      '<div style="width:100%;display:flex;align-items:center;gap:12px;margin-bottom:1.2rem;">' +
        '<div style="flex:1;height:3px;background:rgba(255,255,255,0.07);border-radius:2px;">' +
          '<div id="' + uid + 'bar" style="height:100%;width:' + firstPct + '%;background:' + _esc(accent) + ';border-radius:2px;transition:width 0.35s;"></div>' +
        '</div>' +
        '<span id="' + uid + 'ctr" style="font-size:0.68rem;color:#475569;font-weight:700;white-space:nowrap;min-width:44px;text-align:right;">1 / ' + n + '</span>' +
      '</div>' +
      '<div style="position:relative;width:100%;height:300px;perspective:1200px;">' +
        cardsHtml +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:10px;margin-top:1.4rem;">' +
        '<button id="' + uid + 'P" onclick="window[\'' + uid + '\'].prev()" disabled ' +
          'style="padding:8px 18px;border-radius:12px;border-radius:var(--a2ui-radius,12px);border:1px solid rgba(255,255,255,0.08);' +
          'background:rgba(255,255,255,0.04);color:#64748b;cursor:pointer;font-size:0.78rem;font-weight:600;">← Prev</button>' +
        '<button onclick="window[\'' + uid + '\'].flip()" ' +
          'style="padding:8px 22px;border-radius:8px;border:none;background:' + _esc(accent) + ';' +
          'color:#fff;cursor:pointer;font-size:0.78rem;font-weight:700;">Flip</button>' +
        '<button id="' + uid + 'N" onclick="window[\'' + uid + '\'].next()" ' +
          'style="padding:8px 18px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);' +
          'background:rgba(255,255,255,0.04);color:#617592;cursor:pointer;font-size:0.78rem;font-weight:600;">Next →</button>' +
      '</div>' +
    '</div>' +
    '<script>(function(){' +
      'var idx=0,tot=' + n + ';' +
      'window["' + uid + '"]={' +
        'flip:function(){' +
          'var w=document.querySelector("#' + uid + ' .' + uid + 'w[data-idx=\'"+idx+"\']");' +
          'if(!w)return;' +
          'var inn=w.querySelector(".' + uid + 'i");' +
          'inn.style.transform=inn.style.transform?"":"rotateY(180deg)";' +
        '},' +
        'go:function(n){' +
          'if(n<0||n>=tot)return;' +
          'document.querySelectorAll("#' + uid + ' .' + uid + 'w").forEach(function(w){' +
            'w.style.opacity="0";w.style.pointerEvents="none";w.style.transform="scale(0.96)";' +
            'var i=w.querySelector(".' + uid + 'i");if(i)i.style.transform="";' +
          '});' +
          'idx=n;' +
          'var a=document.querySelector("#' + uid + ' .' + uid + 'w[data-idx=\'"+idx+"\']");' +
          'if(a){a.style.opacity="1";a.style.pointerEvents="auto";a.style.transform="scale(1)";}' +
          'var pb=document.getElementById("' + uid + 'bar");if(pb)pb.style.width=Math.round((idx+1)/tot*100)+"%";' +
          'var ct=document.getElementById("' + uid + 'ctr");if(ct)ct.textContent=(idx+1)+" / "+tot;' +
          'var pv=document.getElementById("' + uid + 'P");if(pv)pv.disabled=(idx===0);' +
          'var nx=document.getElementById("' + uid + 'N");if(nx)nx.disabled=(idx===tot-1);' +
        '},' +
        'next:function(){window["' + uid + '"].go(idx+1);},' +
        'prev:function(){window["' + uid + '"].go(idx-1);}' +
      '};' +
      'document.querySelectorAll("#' + uid + ' .' + uid + 'i").forEach(function(el){' +
        'el.addEventListener("click",function(){window["' + uid + '"].flip();});' +
      '});' +
      'document.addEventListener("keydown",function(e){' +
        'var el=document.getElementById("' + uid + '");if(!el)return;' +
        'var r=el.getBoundingClientRect();' +
        'if(r.bottom<0||r.top>window.innerHeight)return;' +
        'if(e.key==="ArrowRight"||e.key==="ArrowDown")window["' + uid + '"].next();' +
        'else if(e.key==="ArrowLeft"||e.key==="ArrowUp")window["' + uid + '"].prev();' +
        'else if(e.key===" "||e.key==="Enter"){window["' + uid + '"].flip();e.preventDefault();}' +
      '});' +
    '})();<\/script>'
  );
};
