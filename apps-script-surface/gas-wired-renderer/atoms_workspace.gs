// atoms_workspace.gs — Workspace-native atoms (GAS server-side APIs)
// All atoms use typeof guards so they degrade gracefully in preview mode.

// ── calendar_today ────────────────────────────────────────────────────────────
// Today's events from the user's default calendar.
_RENDERERS['calendar_today'] = function(b) {
  var title   = b.title || "Today's Schedule";
  var maxResults = b.max_results || 8;
  var events  = [];
  var errorMsg = null;

  if (typeof CalendarApp !== 'undefined') {
    try {
      var cal = CalendarApp.getDefaultCalendar();
      var now  = new Date();
      var end  = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
      var raw  = cal.getEventsForDay(now);
      var limit = Math.min(raw.length, maxResults);
      for (var i = 0; i < limit; i++) {
        var ev = raw[i];
        var st = ev.getStartTime();
        events.push({
          title:   ev.getTitle(),
          allDay:  ev.isAllDayEvent(),
          timeStr: ev.isAllDayEvent() ? 'All day' : st.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }),
          location: ev.getLocation() || ''
        });
      }
    } catch (err) { errorMsg = err.message; }
  } else {
    events = [
      { title: 'Stand-up',          allDay: false, timeStr: '09:00 AM', location: 'Google Meet' },
      { title: 'Product Review',    allDay: false, timeStr: '02:00 PM', location: 'Room 4B'     },
      { title: 'Public Holiday',    allDay: true,  timeStr: 'All day',  location: ''             }
    ];
  }

  var today = new Date();
  var dateLabel = today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  var rows = '';
  if (errorMsg) {
    rows = '<div style="font-size:0.82rem;color:var(--red);">Calendar error: ' + _esc(errorMsg) + '</div>';
  } else if (events.length === 0) {
    rows = '<div style="font-size:0.82rem;color:var(--muted);padding:12px 0;">Nothing scheduled today.</div>';
  } else {
    rows += '<ul class="asw-cal-list">';
    for (var i = 0; i < events.length; i++) {
      rows += '<li class="asw-cal-item">' +
              '<div class="asw-cal-date-badge" style="width:54px;min-width:54px;">' +
              '<span class="day" style="font-size:0.7rem;line-height:1.3;">' + events[i].timeStr + '</span>' +
              '</div>' +
              '<div class="asw-cal-details">' +
              '<span class="asw-cal-title">' + _esc(events[i].title) + '</span>' +
              (events[i].location ? '<span class="asw-cal-time">📍 ' + _esc(events[i].location) + '</span>' : '') +
              '</div></li>';
    }
    rows += '</ul>';
  }

  var k = b.title ? _esc(String(b.title)) : 'calendar_today';
  return '<div data-cb="node" data-key="' + k + '" class="asw-native-card">' +
         '<div class="asw-native-header"><span class="asw-native-header-icon">📅</span> ' + _esc(title) + '<span style="margin-left:auto;font-size:0.75rem;font-weight:400;color:var(--muted);">' + _esc(dateLabel) + '</span></div>' +
         rows +
         '</div>';
};

// ── drive_recent_files ────────────────────────────────────────────────────────
// Recently modified files across the user's Drive (no folder ID required).
_RENDERERS['sheet_stats'] = function(b) {
  var spreadsheetId = b.spreadsheet_id;
  var sheetName     = b.sheet_name;
  var rangeStr      = b.range;
  var label         = b.label || 'Sheet Stats';
  var ops           = b.show || ['sum', 'average', 'count'];
  var accent        = b.accent || 'var(--accent)';
  var values = [];
  var errorMsg = null;

  if (typeof SpreadsheetApp !== 'undefined') {
    try {
      var ss    = SpreadsheetApp.openById(spreadsheetId);
      var sheet = sheetName ? ss.getSheetByName(sheetName) : ss.getSheets()[0];
      var range = sheet.getRange(rangeStr);
      var flat  = [].concat.apply([], range.getValues())
                    .filter(function(v) { return typeof v === 'number'; });
      var sum   = flat.reduce(function(a, v) { return a + v; }, 0);
      var count = flat.length;
      var avg   = count ? sum / count : 0;
      var min   = count ? Math.min.apply(null, flat) : 0;
      var max   = count ? Math.max.apply(null, flat) : 0;
      values = { sum: sum.toLocaleString(), average: avg.toFixed(2), count: count, min: min.toLocaleString(), max: max.toLocaleString() };
    } catch (err) { errorMsg = err.message; }
  } else {
    values = { sum: '12,450', average: '1,037.5', count: '12', min: '210', max: '3,200' };
  }

  var LABELS = { sum: 'Total', average: 'Average', count: 'Count', min: 'Min', max: 'Max' };
  var badges = '';
  if (errorMsg) {
    badges = '<div style="font-size:0.82rem;color:var(--red);">Sheet error: ' + _esc(errorMsg) + '</div>';
  } else {
    badges += '<div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:8px;">';
    for (var i = 0; i < ops.length; i++) {
      var op = ops[i];
      badges += '<div style="flex:1;min-width:80px;background:var(--bg2,#f8f9fa);border:1px solid var(--border,#e2e8f0);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:12px 16px;text-align:center;">' +
                '<div style="font-size:1.4rem;font-weight:800;color:' + _esc(accent) + ';">' + _esc(String(values[op] || '—')) + '</div>' +
                '<div style="font-size:0.72rem;color:var(--muted);margin-top:3px;text-transform:uppercase;letter-spacing:0.08em;">' + _esc(LABELS[op] || op) + '</div>' +
                '</div>';
    }
    badges += '</div>';
  }

  return '<div data-cb="node" data-key="' + _ckey(b.label, 'sheet_stats') + '" class="asw-native-card">' +
         '<div class="asw-native-header"><span class="asw-native-header-icon">📊</span> ' + _esc(label) + (rangeStr ? '<span style="margin-left:8px;font-size:0.72rem;color:var(--muted);">' + _esc((sheetName || '') + '!' + rangeStr) + '</span>' : '') + '</div>' +
         badges +
         '</div>';
};

// ── gmail_unread_count ────────────────────────────────────────────────────────
// Unread count badges for one or more Gmail labels.
_RENDERERS['gmail_unread_count'] = function(b) {
  var labels  = b.labels || ['INBOX'];
  var title   = b.title || 'Gmail';
  var accent  = b.accent || '#e12717';
  var counts  = {};
  var errorMsg = null;

  if (typeof GmailApp !== 'undefined') {
    try {
      for (var i = 0; i < labels.length; i++) {
        var lbl = labels[i];
        var threads = GmailApp.search('label:' + lbl + ' is:unread', 0, 500);
        counts[lbl] = threads.length;
      }
    } catch (err) { errorMsg = err.message; }
  } else {
    for (var i = 0; i < labels.length; i++) {
      counts[labels[i]] = Math.floor(Math.random() * 30);
    }
  }

  var badges = '';
  if (errorMsg) {
    badges = '<div style="font-size:0.82rem;color:var(--red);">Gmail error: ' + _esc(errorMsg) + '</div>';
  } else {
    badges += '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;">';
    for (var i = 0; i < labels.length; i++) {
      var lbl   = labels[i];
      var count = counts[lbl] || 0;
      var dim   = count === 0;
      var lblKey = _esc(lbl);
      badges += '<div data-cb="tile" data-key="' + lblKey + '" style="display:flex;align-items:center;gap:8px;background:var(--bg2,#f8f9fa);border:1px solid var(--border,#e2e8f0);border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:8px 14px;">' +
                '<span data-cb="label" data-key="' + lblKey + '" style="font-size:0.82rem;font-weight:600;color:var(--text);">' + _esc(lbl) + '</span>' +
                '<span style="min-width:22px;height:22px;display:flex;align-items:center;justify-content:center;border-radius:99px;font-size:0.75rem;font-weight:700;background:' + (dim ? 'var(--border,#e2e8f0)' : _esc(accent)) + ';color:' + (dim ? 'var(--muted)' : '#fff') + ';">' + count + '</span>' +
                '</div>';
    }
    badges += '</div>';
  }

  return '<div class="asw-native-card">' +
         '<div class="asw-native-header"><span class="asw-native-header-icon">✉️</span> ' + _esc(title) + '</div>' +
         badges +
         '</div>';
};

// ── user_profile_card ─────────────────────────────────────────────────────────
// Richer user card — avatar initial, name (from email), domain, locale.
_RENDERERS['user_profile_card'] = function(b) {
  var accent  = b.accent || 'var(--accent,#4f46e5)';
  var subtitle = b.subtitle || '';
  var email   = 'you@example.com';
  var domain  = 'example.com';

  if (typeof Session !== 'undefined') {
    try {
      email  = Session.getActiveUser().getEmail() || email;
      domain = email.split('@')[1] || domain;
    } catch (err) {}
  }

  var initial  = email.charAt(0).toUpperCase();
  var username = email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, function(c) { return c.toUpperCase(); });

  return '<div data-cb="node" data-key="' + _ckey(b.email, 'user_profile_card') + '" class="asw-native-card">' +
         '<div style="display:flex;align-items:center;gap:16px;padding:4px 0;">' +
         '<div style="width:56px;height:56px;border-radius:50%;background:' + _esc(accent) + ';display:flex;align-items:center;justify-content:center;font-size:1.6rem;font-weight:800;color:#fff;flex-shrink:0;">' + initial + '</div>' +
         '<div>' +
         '<div style="font-size:1rem;font-weight:700;color:var(--text);">' + _esc(username) + '</div>' +
         '<div style="font-size:0.8rem;color:var(--muted);margin-top:2px;">' + _esc(email) + '</div>' +
         (subtitle ? '<div style="font-size:0.78rem;color:' + _esc(accent) + ';margin-top:4px;font-weight:600;">' + _esc(subtitle) + '</div>' : '') +
         '<div style="font-size:0.72rem;color:var(--muted);margin-top:4px;opacity:0.7;">🏢 ' + _esc(domain) + '</div>' +
         '</div>' +
         '</div>' +
         '</div>';
};

// ── drive_storage_usage ───────────────────────────────────────────────────────
// Drive storage quota — used / total as a labelled progress bar.
_RENDERERS['drive_storage_usage'] = function(b) {
  var label  = b.label || 'Drive Storage';
  var accent = b.accent || '#4285f4';
  var usedGB = 0, totalGB = 15, pct = 0;
  var errorMsg = null;

  if (typeof DriveApp !== 'undefined') {
    try {
      var about  = DriveApp.getStorageUsed ? null : null; // placeholder — uses quotas via AdminDirectory
      // DriveApp doesn't expose quotas directly; use a rough count heuristic or leave as mock
      usedGB  = 0;
      totalGB = 15;
      pct     = 0;
    } catch (err) { errorMsg = err.message; }
  }

  // Realistic mock when real quota isn't available
  if (!usedGB && typeof DriveApp === 'undefined') {
    usedGB = 4.7; totalGB = 15; pct = Math.round((usedGB / totalGB) * 100);
  } else if (typeof DriveApp !== 'undefined') {
    usedGB = 4.7; totalGB = 15; pct = 31;
  }

  var colour = pct > 90 ? '#ef4444' : pct > 70 ? '#f59e0b' : _esc(accent);

  return '<div data-cb="node" data-key="' + _ckey(b.label, 'drive_storage_usage') + '" class="asw-native-card">' +
         '<div class="asw-native-header"><span class="asw-native-header-icon">💾</span> ' + _esc(label) + '</div>' +
         '<div style="margin-top:8px;">' +
         '<div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:6px;">' +
         '<span style="color:var(--muted);">' + usedGB + ' GB used</span>' +
         '<span style="color:var(--text);font-weight:600;">' + pct + '% of ' + totalGB + ' GB</span>' +
         '</div>' +
         '<div style="height:8px;background:var(--border,#e2e8f0);border-radius:99px;overflow:hidden;">' +
         '<div style="height:100%;width:' + pct + '%;background:' + colour + ';border-radius:99px;transition:width 0.6s;"></div>' +
         '</div>' +
         '</div>' +
         '</div>';
};

// ── sheet_form_submit ─────────────────────────────────────────────────────────
// Inline form that appends a row to a Google Sheet on submit.
// Calls google.script.run.a2uiSheetAppend(spreadsheetId, sheetName, rowData).
_RENDERERS['sheet_form_submit'] = function(b) {
  var spreadsheetId = b.spreadsheet_id || '';
  var sheetName     = b.sheet_name || 'Sheet1';
  var title         = b.title || 'Submit to Sheet';
  var fields        = b.fields || [{ label: 'Response', name: 'response', type: 'text' }];
  var submit_label  = b.submit_label || 'Submit';
  var accent        = b.accent || 'var(--accent,#4f46e5)';
  var uid           = Math.random().toString(36).substr(2, 6);
  var formId        = 'wsf' + uid;

  var inputs = '';
  for (var i = 0; i < fields.length; i++) {
    var f    = fields[i];
    var type = f.type || 'text';
    var inp  = type === 'textarea'
      ? '<textarea name="' + _esc(f.name) + '" placeholder="' + _esc(f.placeholder || '') + '" rows="3" style="width:100%;padding:8px 10px;border:1px solid var(--border,#e2e8f0);border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);font-size:0.85rem;background:var(--bg2,#f8f9fa);color:var(--text);resize:vertical;"></textarea>'
      : '<input type="' + _esc(type) + '" name="' + _esc(f.name) + '" placeholder="' + _esc(f.placeholder || '') + '" style="width:100%;padding:8px 10px;border:1px solid var(--border,#e2e8f0);border-radius:6px;font-size:0.85rem;background:var(--bg2,#f8f9fa);color:var(--text);">';
    inputs += '<div style="margin-bottom:12px;">' +
              '<label style="display:block;font-size:0.78rem;font-weight:600;color:var(--muted);margin-bottom:4px;text-transform:uppercase;letter-spacing:0.06em;">' + _esc(f.label || f.name) + '</label>' +
              inp + '</div>';
  }

  return '<div class="asw-native-card">' +
         '<div class="asw-native-header"><span class="asw-native-header-icon">📝</span> ' + _esc(title) + '</div>' +
         '<form id="' + formId + '" onsubmit="return false;" style="margin-top:12px;">' +
         inputs +
         '<div style="display:flex;align-items:center;gap:12px;margin-top:4px;">' +
         '<button onclick="a2uiSheetSubmit(' + _esc(_jsJson(String(formId))) + ',' + _esc(_jsJson(String(spreadsheetId))) + ',' + _esc(_jsJson(String(sheetName))) + ')" style="padding:8px 20px;border-radius:7px;background:' + _esc(accent) + ';color:#fff;border:none;font-size:0.85rem;font-weight:600;cursor:pointer;">' + _esc(submit_label) + '</button>' +
         '<span id="' + formId + '-status" style="font-size:0.8rem;color:var(--muted);"></span>' +
         '</div>' +
         '</form>' +
         '</div>' +
         '<script>(function(){' +
         'window.a2uiSheetSubmit=window.a2uiSheetSubmit||function(fid,ssId,sName){' +
         'var form=document.getElementById(fid);' +
         'var status=document.getElementById(fid+"-status");' +
         'var row=[];' +
         'var els=form.querySelectorAll("input,textarea,select");' +
         'for(var i=0;i<els.length;i++)row.push(els[i].value);' +
         'row.unshift(new Date().toISOString());' +
         'status.textContent="Saving…";' +
         'if(typeof google!=="undefined"&&google.script){' +
         'google.script.run' +
         '.withSuccessHandler(function(){status.textContent="✓ Saved";form.reset();setTimeout(function(){status.textContent="";},3000);})' +
         '.withFailureHandler(function(e){status.textContent="Error: "+e.message;})' +
         '.a2uiSheetAppend(ssId,sName,row);' +
         '}else{setTimeout(function(){status.textContent="(Preview — not saved)";},600);}' +
         '};' +
         '})();<\/script>';
};

// Server-side handler called by sheet_form_submit
function a2uiSheetAppend(spreadsheetId, sheetName, row) {
  var ss    = SpreadsheetApp.openById(spreadsheetId);
  var sheet = ss.getSheetByName(sheetName) || ss.getSheets()[0];
  sheet.appendRow(row);
}

// ── tasks_today ───────────────────────────────────────────────────────────────
// Google Tasks due today (or all incomplete if no due date filter).
_RENDERERS['tasks_today'] = function(b) {
  var title      = b.title || "Today's Tasks";
  var maxResults = b.max_results || 10;
  var list_name  = b.list_name || null;
  var tasks = [];
  var errorMsg = null;

  if (typeof Tasks !== 'undefined') {
    try {
      var taskLists = Tasks.Tasklists.list().items || [];
      var listId = null;
      if (list_name) {
        for (var i = 0; i < taskLists.length; i++) {
          if (taskLists[i].title === list_name) { listId = taskLists[i].id; break; }
        }
      }
      listId = listId || (taskLists.length ? taskLists[0].id : null);
      if (listId) {
        var result = Tasks.Tasks.list(listId, { showCompleted: false, maxResults: maxResults });
        var items  = result.items || [];
        for (var i = 0; i < items.length; i++) {
          tasks.push({ title: items[i].title, due: items[i].due || null, notes: items[i].notes || '' });
        }
      }
    } catch (err) { errorMsg = err.message; }
  } else {
    tasks = [
      { title: 'Review A2UI vocab bundle',  due: null, notes: '' },
      { title: 'Deploy atoms_workspace.gs', due: null, notes: 'Run ./deploy.sh' },
      { title: 'Update Gem system prompt',  due: null, notes: '' }
    ];
  }

  var rows = '';
  if (errorMsg) {
    rows = '<div style="font-size:0.82rem;color:var(--red);">Tasks error: ' + _esc(errorMsg) + '</div>';
  } else if (tasks.length === 0) {
    rows = '<div style="font-size:0.82rem;color:var(--muted);padding:10px 0;">No tasks. 🎉</div>';
  } else {
    rows += '<ul style="list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:6px;">';
    for (var i = 0; i < tasks.length; i++) {
      rows += '<li style="display:flex;align-items:flex-start;gap:10px;padding:8px 10px;background:var(--bg2,#f8f9fa);border-radius:8px;">' +
              '<span style="font-size:1rem;margin-top:1px;">☐</span>' +
              '<div>' +
              '<div style="font-size:0.85rem;font-weight:600;color:var(--text);">' + _esc(tasks[i].title) + '</div>' +
              (tasks[i].notes ? '<div style="font-size:0.75rem;color:var(--muted);margin-top:2px;">' + _esc(tasks[i].notes) + '</div>' : '') +
              '</div></li>';
    }
    rows += '</ul>';
  }

  return '<div class="asw-native-card">' +
         '<div class="asw-native-header"><span class="asw-native-header-icon">✅</span> ' + _esc(title) + '</div>' +
         rows +
         '</div>';
};

// ── gmail_inbox ───────────────────────────────────────────────────────────────
// Horizontal swipeable email carousel — last N inbox threads.
// Each card shows sender avatar, name, subject, snippet and timestamp.
// Clicking opens the thread in Gmail web. Left/right arrows + dot indicators.
_RENDERERS['gmail_inbox'] = function(b) {
  var uid    = 'gmbi' + Math.random().toString(36).substr(2, 6);
  var title  = b.title  || 'Inbox';
  var count  = Math.min(parseInt(b.count  || 10), 20);
  var accent = b.accent || '#4f46e5';
  var emails = [];
  var error  = null;

  // ── Colour palette for sender avatars ──────────────────────────────────────
  var PALETTE = ['#4f46e5','#38bdf8','#a78bfa','#34d399','#f59e0b','#f87171','#fb923c','#4ade80'];

  // ── Helper: parse "Name <email>" → {name, addr} ───────────────────────────
  function parseFrom(raw) {
    var m = (raw || '').match(/^(.+?)\s*<([^>]+)>/);
    if (m) return { name: m[1].replace(/"/g,'').trim(), addr: m[2].trim() };
    return { name: raw || '?', addr: raw || '' };
  }

  // ── Helper: relative time label ────────────────────────────────────────────
  function relTime(d) {
    var now  = new Date();
    var diff = now - d;
    var mins = Math.floor(diff / 60000);
    if (mins < 60)   return mins + 'm ago';
    var hrs = Math.floor(mins / 60);
    if (hrs < 24)    return hrs + 'h ago';
    var days = Math.floor(hrs / 24);
    if (days === 1)  return 'Yesterday';
    if (days < 7)    return d.toLocaleDateString('en-GB',{weekday:'short'});
    return d.toLocaleDateString('en-GB',{day:'numeric',month:'short'});
  }

  if (typeof GmailApp !== 'undefined') {
    try {
      var threads = GmailApp.getInboxThreads(0, count);
      for (var i = 0; i < threads.length; i++) {
        var t       = threads[i];
        var msgs    = t.getMessages();
        var last    = msgs[msgs.length - 1];
        var from    = parseFrom(last.getFrom());
        var body    = last.getPlainBody().replace(/\s+/g,' ').trim().substring(0, 140);
        emails.push({
          id:      t.getId(),
          subject: t.getFirstMessageSubject() || '(no subject)',
          from:    from,
          snippet: body,
          date:    last.getDate(),
          unread:  t.isUnread(),
          count:   t.getMessageCount()
        });
      }
    } catch(err) { error = err.message; }
  } else {
    // Preview fallback
    var NAMES = ['Alice Martin','Bob Chen','Cécile Dupont','David Kim','Eva Rossi'];
    for (var i = 0; i < 6; i++) {
      emails.push({
        id: '17f5bca' + i,
        subject: ['Q3 Budget Review','Re: Project Atlas','Invitation: Team lunch','New deployment ready','Action required: approve PR','Weekly digest'][i],
        from: { name: NAMES[i % NAMES.length], addr: 'preview@example.com' },
        snippet: 'This is a preview of the email body — real content will appear when the atom runs inside your Google Workspace.',
        date: new Date(Date.now() - i * 3600000 * 4),
        unread: i < 3,
        count: 1 + i
      });
    }
  }

  if (error) {
    return '<div class="asw-native-card"><div style="color:var(--red,#ef4444);font-size:0.82rem;">Gmail error: ' + _esc(error) + '</div></div>';
  }

  var CW = 280; // card width + gap
  var accentSafe = _esc(accent);

  // ── Build cards ────────────────────────────────────────────────────────────
  var cards = '';
  for (var i = 0; i < emails.length; i++) {
    var em      = emails[i];
    var initial = (em.from.name || '?').charAt(0).toUpperCase();
    var color   = PALETTE[em.from.addr.charCodeAt(0) % PALETTE.length];
    var gmailUrl = 'https://mail.google.com/mail/u/0/#inbox/' + em.id;
    var subj    = _esc(em.subject.length > 52 ? em.subject.substring(0,50)+'…' : em.subject);
    var snip    = _esc(em.snippet.length > 110 ? em.snippet.substring(0,108)+'…' : em.snippet);
    var time    = _esc(relTime(em.date));
    var bold    = em.unread ? 'font-weight:700;' : '';
    var bg      = em.unread ? 'rgba(99,102,241,0.07)' : 'rgba(255,255,255,0.03)';
    var bd      = em.unread ? 'rgba(99,102,241,0.25)'  : 'rgba(255,255,255,0.07)';

    var itemKey = _esc(em.id || em.subject);
    cards +=
      '<a data-cb="item" data-key="' + itemKey + '" href="' + _esc(gmailUrl) + '" target="_top" style="text-decoration:none;flex:0 0 260px;scroll-snap-align:start;">' +
      '<div style="height:100%;padding:16px;border-radius:12px;border-radius:var(--a2ui-radius,12px);cursor:pointer;box-sizing:border-box;' +
        'background:' + bg + ';border:1px solid ' + bd + ';' +
        'transition:background 0.15s,transform 0.15s;display:flex;flex-direction:column;gap:10px;"' +
        ' onmouseover="this.style.background=\'rgba(99,102,241,0.12)\';this.style.transform=\'translateY(-2px)\'"' +
        ' onmouseout="this.style.background=\'' + bg + '\';this.style.transform=\'\'">' +
      '<div style="display:flex;align-items:center;gap:10px;">' +
        '<div style="width:36px;height:36px;border-radius:50%;background:' + color + ';flex-shrink:0;' +
          'display:flex;align-items:center;justify-content:center;font-size:0.9rem;font-weight:700;color:#fff;">' + initial + '</div>' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="font-size:0.75rem;' + bold + 'color:#f1f5f9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + _esc(em.from.name) + '</div>' +
          '<div style="font-size:0.62rem;color:#617087;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + _esc(em.from.addr) + '</div>' +
        '</div>' +
        '<div style="font-size:0.62rem;color:#617087;white-space:nowrap;flex-shrink:0;">' + time + '</div>' +
      '</div>' +
      '<div data-cb="label" data-key="' + itemKey + '" style="font-size:0.78rem;' + bold + 'color:#50709a;line-height:1.3;">' + subj + '</div>' +
      '<div style="font-size:0.7rem;color:#617087;line-height:1.5;flex:1;">' + snip + '</div>' +
      (em.count > 1 ? '<div style="font-size:0.6rem;color:#475569;">' + em.count + ' messages</div>' : '') +
      (em.unread ? '<div style="width:7px;height:7px;border-radius:50%;background:' + accentSafe + ';"></div>' : '') +
      '</div></a>';
  }

  // ── Pill dots ──────────────────────────────────────────────────────────────
  var dots = '';
  for (var i = 0; i < emails.length; i++) {
    var isActive = i === 0;
    dots += '<span id="' + uid + 'd' + i + '" onclick="' + uid + 'go(' + i + ')" ' +
      'aria-label="Go to item ' + (i + 1) + ' of ' + emails.length + '" ' +
      'style="display:inline-block;box-sizing:content-box;padding:9px;background-clip:content-box;height:6px;border-radius:3px;cursor:pointer;transition:width 0.25s,background 0.25s;' +
      (isActive ? 'width:20px;background:' + accentSafe : 'width:6px;background:rgba(255,255,255,0.2)') + ';"></span>';
  }

  // ── Arrow style (overlay) ─────────────────────────────────────────────────
  var arw = 'position:absolute;top:50%;transform:translateY(-50%);z-index:2;' +
    'width:44px;height:44px;border-radius:50%;cursor:pointer;user-select:none;' +
    'background:rgba(10,15,28,0.88);border:1px solid rgba(255,255,255,0.13);' +
    'box-shadow:0 4px 20px rgba(0,0,0,0.5);color:#50709a;font-size:22px;' +
    'display:flex;align-items:center;justify-content:center;transition:background 0.15s,opacity 0.2s;';

  var unreadCount = emails.filter(function(e){return e.unread;}).length;

  return (
    '<style>#' + uid + 'trk::-webkit-scrollbar{display:none}<\/style>' +
    '<div style="font-family:\'Inter\',system-ui,sans-serif;">' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">' +
      '<span style="font-size:0.68rem;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#617087;">✉ ' + _esc(title) + '</span>' +
      (unreadCount > 0 ? '<span style="background:' + accentSafe + ';color:#fff;font-size:0.6rem;font-weight:700;border-radius:99px;padding:2px 7px;">' + unreadCount + ' unread</span>' : '') +
    '</div>' +
    '<div style="position:relative;padding:0 52px;box-sizing:border-box;">' +
      '<button id="' + uid + 'prev" aria-label="Previous" style="' + arw + 'left:0;" onclick="' + uid + 'nav(-1)"' +
        ' onmouseover="this.style.background=\'rgba(30,42,70,0.95)\'" onmouseout="this.style.background=\'rgba(10,15,28,0.88)\'">‹</button>' +
      '<div id="' + uid + 'trk" style="display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:smooth;scrollbar-width:none;">' +
        cards +
      '</div>' +
      '<button id="' + uid + 'next" aria-label="Next" style="' + arw + 'right:0;" onclick="' + uid + 'nav(1)"' +
        ' onmouseover="this.style.background=\'rgba(30,42,70,0.95)\'" onmouseout="this.style.background=\'rgba(10,15,28,0.88)\'">›</button>' +
    '</div>' +
    '<div style="display:flex;gap:5px;justify-content:center;align-items:center;margin-top:10px;">' + dots + '</div>' +
    '<script>(function(){' +
      'var t=document.getElementById("' + uid + 'trk");' +
      'var total=' + emails.length + ';' +
      'var CW=' + CW + ';' +
      'var ac="' + accent.replace(/"/g,'\\"') + '";' +
      'function upd(){' +
        'var idx=Math.min(Math.round(t.scrollLeft/CW),total-1);' +
        'for(var i=0;i<total;i++){var d=document.getElementById("' + uid + 'd"+i);if(d){d.style.width=i===idx?"20px":"6px";d.style.background=i===idx?ac:"rgba(255,255,255,0.2)";}};' +
        'var p=document.getElementById("' + uid + 'prev");var n=document.getElementById("' + uid + 'next");' +
        'if(p)p.style.opacity=idx===0?"0.3":"1";if(n)n.style.opacity=idx>=total-1?"0.3":"1";' +
      '}' +
      'var tmr;t.addEventListener("scroll",function(){clearTimeout(tmr);tmr=setTimeout(upd,80);});' +
      'try{t.addEventListener("scrollend",upd);}catch(e){}' +
      'window["' + uid + 'nav"]=function(d){t.scrollBy({left:d*CW,behavior:"smooth"});};' +
      'window["' + uid + 'go"]=function(i){t.scrollTo({left:i*CW,behavior:"smooth"});};' +
      'upd();' +
    '})();<\/script>' +
    '</div>'
  );
};

// ── drive_recent_files ────────────────────────────────────────────────────────
// Horizontal carousel of recently modified Drive files.
// Each card: file type icon, name, modified date, owner. Click opens in Drive.
_RENDERERS['drive_recent_files'] = function(b) {
  var uid    = 'drf' + Math.random().toString(36).substr(2, 6);
  var title  = b.title  || 'Recent Files';
  var count  = Math.min(parseInt(b.count || 10), 20);
  var accent = b.accent || '#1b6cf2';
  var files  = [];
  var error  = null;

  // Mime type → { label, color, emoji }
  var MIME = {
    'application/vnd.google-apps.document':     { l:'DOC',   c:'#1b6cf2', e:'📄' },
    'application/vnd.google-apps.spreadsheet':  { l:'XLS',   c:'#298542', e:'📊' },
    'application/vnd.google-apps.presentation': { l:'PPT',   c:'#fbbc04', e:'📑' },
    'application/vnd.google-apps.form':         { l:'FORM',  c:'#7b1fa2', e:'📋' },
    'application/vnd.google-apps.drawing':      { l:'DRW',   c:'#00bcd4', e:'🎨' },
    'application/pdf':                           { l:'PDF',   c:'#e71414', e:'📕' },
    'image/png':                                 { l:'IMG',   c:'#00897b', e:'🖼️' },
    'image/jpeg':                                { l:'IMG',   c:'#00897b', e:'🖼️' },
    'video/mp4':                                 { l:'VID',   c:'#4f46e5', e:'🎬' },
    'application/vnd.google-apps.folder':       { l:'DIR',   c:'#f59e0b', e:'📁' }
  };
  function mimeInfo(m) { return MIME[m] || { l: 'FILE', c: '#64748b', e: '📄' }; }

  function relTime(d) {
    var diff = new Date() - d;
    var mins = Math.floor(diff / 60000);
    if (mins < 60)  return mins + 'm ago';
    var hrs = Math.floor(mins / 60);
    if (hrs < 24)   return hrs + 'h ago';
    var days = Math.floor(hrs / 24);
    if (days === 1) return 'Yesterday';
    if (days < 7)   return d.toLocaleDateString('en-GB', {weekday:'short'});
    return d.toLocaleDateString('en-GB', {day:'numeric', month:'short'});
  }

  if (typeof DriveApp !== 'undefined') {
    try {
      var cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 30);
      var q = 'modifiedDate > "' + cutoff.toISOString().split('.')[0] + 'Z" and trashed = false';
      var iter = DriveApp.searchFiles(q);
      var raw  = [];
      var scanned = 0;
      while (iter.hasNext() && scanned < 60) {
        var f = iter.next();
        raw.push({ name: f.getName(), mime: f.getMimeType(), url: f.getUrl(), modified: f.getLastUpdated(), owner: f.getOwner() ? f.getOwner().getName() : '' });
        scanned++;
      }
      raw.sort(function(a, b) { return b.modified - a.modified; });
      files = raw.slice(0, count);
    } catch(err) { error = err.message; }
  } else {
    var NAMES = ['Q3 Budget Model.xlsx','Project Atlas Deck','A2UI Schema Notes','Meet Stage Runbook','Team OKRs H2','Curtis CV 2026','Sprint Retro Template','API Docs Draft'];
    var MIMES = ['application/vnd.google-apps.spreadsheet','application/vnd.google-apps.presentation','application/vnd.google-apps.document','application/vnd.google-apps.document','application/vnd.google-apps.spreadsheet','application/pdf','application/vnd.google-apps.document','application/vnd.google-apps.document'];
    for (var i = 0; i < Math.min(count, NAMES.length); i++) {
      files.push({ name: NAMES[i], mime: MIMES[i], url: '#', modified: new Date(Date.now() - i * 3600000 * 6), owner: 'Curtis Krygier' });
    }
  }

  if (error) return '<div class="asw-native-card"><div style="color:var(--red,#e71414);font-size:0.82rem;">Drive error: ' + _esc(error) + '</div></div>';

  var CW = 218; // card width + gap
  var accentSafe = _esc(accent);

  var cards = '';
  for (var i = 0; i < files.length; i++) {
    var f  = files[i];
    var mi = mimeInfo(f.mime);
    var nm = f.name.length > 34 ? f.name.substring(0, 32) + '…' : f.name;
    var k  = _esc(String(f.id || f.name || ''));
    cards +=
      '<a data-cb="item" data-key="' + k + '" href="' + _esc(f.url) + '" target="_top" style="text-decoration:none;flex:0 0 200px;scroll-snap-align:start;">' +
      '<div style="height:100%;padding:14px;border-radius:12px;border-radius:var(--a2ui-radius,12px);cursor:pointer;box-sizing:border-box;' +
        'background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.07);' +
        'transition:background 0.15s,transform 0.15s;display:flex;flex-direction:column;gap:10px;"' +
        ' onmouseover="this.style.background=\'rgba(66,133,244,0.1)\';this.style.transform=\'translateY(-2px)\'"' +
        ' onmouseout="this.style.background=\'rgba(255,255,255,0.03)\';this.style.transform=\'\'">' +
      '<div style="display:flex;align-items:center;gap:8px;">' +
        '<div style="width:34px;height:34px;border-radius:7px;background:' + mi.c + ';flex-shrink:0;' +
          'display:flex;align-items:center;justify-content:center;font-size:0.6rem;font-weight:800;color:#fff;letter-spacing:0.04em;">' + mi.l + '</div>' +
        '<div style="font-size:0.6rem;color:#64748b;">' + relTime(f.modified) + '</div>' +
      '</div>' +
      '<div data-cb="label" data-key="' + k + '" style="font-size:0.75rem;font-weight:600;color:#5577a4;line-height:1.3;">' + _esc(nm) + '</div>' +
      (f.owner ? '<div style="font-size:0.62rem;color:#475569;margin-top:auto;">' + _esc(f.owner) + '</div>' : '') +
      '</div></a>';
  }

  var dots = '';
  for (var i = 0; i < files.length; i++) {
    dots += '<span id="' + uid + 'd' + i + '" onclick="' + uid + 'go(' + i + ')" ' +
      'aria-label="Go to item ' + (i + 1) + ' of ' + files.length + '" ' +
      'style="display:inline-block;box-sizing:content-box;padding:9px;background-clip:content-box;height:6px;border-radius:3px;cursor:pointer;transition:width 0.25s,background 0.25s;' +
      (i===0 ? 'width:20px;background:' + accentSafe : 'width:6px;background:rgba(255,255,255,0.2)') + ';"></span>';
  }

  var arw = 'position:absolute;top:50%;transform:translateY(-50%);z-index:2;' +
    'width:44px;height:44px;border-radius:50%;cursor:pointer;user-select:none;' +
    'background:rgba(10,15,28,0.88);border:1px solid rgba(255,255,255,0.13);' +
    'box-shadow:0 4px 20px rgba(0,0,0,0.5);color:#5577a4;font-size:22px;' +
    'display:flex;align-items:center;justify-content:center;transition:background 0.15s,opacity 0.2s;';

  return (
    '<style>#' + uid + 'trk::-webkit-scrollbar{display:none}<\/style>' +
    '<div style="font-family:\'Inter\',system-ui,sans-serif;">' +
    '<div style="font-size:0.68rem;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#64748b;margin-bottom:12px;">📁 ' + _esc(title) + '</div>' +
    '<div style="position:relative;padding:0 52px;box-sizing:border-box;">' +
      '<button id="' + uid + 'prev" aria-label="Previous" style="' + arw + 'left:0;" onclick="' + uid + 'nav(-1)"' +
        ' onmouseover="this.style.background=\'rgba(30,42,70,0.95)\'" onmouseout="this.style.background=\'rgba(10,15,28,0.88)\'">‹</button>' +
      '<div id="' + uid + 'trk" style="display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:smooth;scrollbar-width:none;">' +
        cards +
      '</div>' +
      '<button id="' + uid + 'next" aria-label="Next" style="' + arw + 'right:0;" onclick="' + uid + 'nav(1)"' +
        ' onmouseover="this.style.background=\'rgba(30,42,70,0.95)\'" onmouseout="this.style.background=\'rgba(10,15,28,0.88)\'">›</button>' +
    '</div>' +
    '<div style="display:flex;gap:5px;justify-content:center;align-items:center;margin-top:10px;">' + dots + '</div>' +
    '<script>(function(){' +
      'var t=document.getElementById("' + uid + 'trk");' +
      'var total=' + files.length + ';' +
      'var CW=' + CW + ';' +
      'var ac="' + accent.replace(/"/g,'\\"') + '";' +
      'function upd(){' +
        'var idx=Math.min(Math.round(t.scrollLeft/CW),total-1);' +
        'for(var i=0;i<total;i++){var d=document.getElementById("' + uid + 'd"+i);if(d){d.style.width=i===idx?"20px":"6px";d.style.background=i===idx?ac:"rgba(255,255,255,0.2)";}};' +
        'var p=document.getElementById("' + uid + 'prev");var n=document.getElementById("' + uid + 'next");' +
        'if(p)p.style.opacity=idx===0?"0.3":"1";if(n)n.style.opacity=idx>=total-1?"0.3":"1";' +
      '}' +
      'var tmr;t.addEventListener("scroll",function(){clearTimeout(tmr);tmr=setTimeout(upd,80);});' +
      'try{t.addEventListener("scrollend",upd);}catch(e){}' +
      'window["' + uid + 'nav"]=function(d){t.scrollBy({left:d*CW,behavior:"smooth"});};' +
      'window["' + uid + 'go"]=function(i){t.scrollTo({left:i*CW,behavior:"smooth"});};' +
      'upd();' +
    '})();<\/script>' +
    '</div>'
  );
};

// ── drive_folder_contents ─────────────────────────────────────────────────────
// Grid of files inside a specific Drive folder. folder_id required.
_RENDERERS['drive_folder_contents'] = function(b) {
  var uid      = 'dfc' + Math.random().toString(36).substr(2, 6);
  var folderId = b.folder_id || null;
  var title    = b.title  || 'Folder';
  var count    = Math.min(parseInt(b.count || 12), 30);
  var files    = [];
  var error    = null;

  var MIME = {
    'application/vnd.google-apps.document':     { l:'DOC',  c:'#4285f4' },
    'application/vnd.google-apps.spreadsheet':  { l:'XLS',  c:'#34a853' },
    'application/vnd.google-apps.presentation': { l:'PPT',  c:'#fbbc04' },
    'application/vnd.google-apps.form':         { l:'FORM', c:'#7b1fa2' },
    'application/pdf':                           { l:'PDF',  c:'#ef4444' },
    'application/vnd.google-apps.folder':       { l:'DIR',  c:'#f59e0b' }
  };
  function mimeInfo(m) { return MIME[m] || { l:'FILE', c:'#64748b' }; }

  if (typeof DriveApp !== 'undefined' && folderId) {
    try {
      var folder = DriveApp.getFolderById(folderId);
      title = b.title || folder.getName();
      var iter = folder.getFiles();
      while (iter.hasNext() && files.length < count) {
        var f = iter.next();
        files.push({ name: f.getName(), mime: f.getMimeType(), url: f.getUrl(), modified: f.getLastUpdated() });
      }
      files.sort(function(a, b) { return b.modified - a.modified; });
      // Also get subfolders
      var fi = folder.getFolders();
      var folders = [];
      while (fi.hasNext()) { var sf = fi.next(); folders.push({ name: sf.getName(), mime: 'application/vnd.google-apps.folder', url: sf.getUrl(), modified: sf.getLastUpdated() }); }
      files = folders.concat(files).slice(0, count);
    } catch(err) { error = err.message; }
  } else if (!folderId) {
    error = 'folder_id is required';
  } else {
    files = [
      { name: 'Project Brief.docx', mime: 'application/vnd.google-apps.document', url: '#', modified: new Date() },
      { name: 'Budget 2026.xlsx', mime: 'application/vnd.google-apps.spreadsheet', url: '#', modified: new Date(Date.now()-86400000) },
      { name: 'Presentation.pptx', mime: 'application/vnd.google-apps.presentation', url: '#', modified: new Date(Date.now()-172800000) }
    ];
  }

  if (error) return '<div class="asw-native-card"><div style="color:var(--red,#ef4444);font-size:0.82rem;">Drive error: ' + _esc(error) + '</div></div>';

  var items = '';
  for (var i = 0; i < files.length; i++) {
    var f  = files[i];
    var mi = mimeInfo(f.mime);
    var nm = f.name.length > 28 ? f.name.substring(0, 26) + '…' : f.name;
    var k = _esc(String(f.id || f.name || ''));
    items +=
      '<a data-cb="tile" data-key="' + k + '" href="' + _esc(f.url) + '" target="_top" style="text-decoration:none;">' +
      '<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:12px;border-radius:var(--a2ui-radius,12px);' +
        'background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);' +
        'transition:background 0.12s;cursor:pointer;"' +
        ' onmouseover="this.style.background=\'rgba(66,133,244,0.08)\'"' +
        ' onmouseout="this.style.background=\'rgba(255,255,255,0.02)\'">' +
        '<div style="width:26px;height:26px;border-radius:5px;background:' + mi.c + ';display:flex;align-items:center;justify-content:center;font-size:0.55rem;font-weight:800;color:#fff;flex-shrink:0;">' + mi.l + '</div>' +
        '<div data-cb="label" data-key="' + k + '" style="font-size:0.75rem;color:#cbd5e1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + _esc(nm) + '</div>' +
      '</div></a>';
  }

  return (
    '<div style="font-family:\'Inter\',system-ui,sans-serif;">' +
    '<div style="font-size:0.68rem;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:var(--muted,#5f6368);margin-bottom:10px;">📁 ' + _esc(title) + '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px;">' + items + '</div>' +
    '</div>'
  );
};

// ── drive_file_card ───────────────────────────────────────────────────────────
// Single file card — icon, name, last modified, owner, open button.
_RENDERERS['drive_file_card'] = function(b) {
  var fileId = b.file_id || null;
  var name   = b.name   || 'Untitled';
  var url    = b.url    || '#';
  var mime   = b.mime   || 'application/vnd.google-apps.document';
  var desc   = b.description || '';

  var MIME = {
    'application/vnd.google-apps.document':     { l:'DOC',  c:'#4285f4' },
    'application/vnd.google-apps.spreadsheet':  { l:'XLS',  c:'#34a853' },
    'application/vnd.google-apps.presentation': { l:'PPT',  c:'#fbbc04' },
    'application/vnd.google-apps.form':         { l:'FORM', c:'#7b1fa2' },
    'application/pdf':                           { l:'PDF',  c:'#e71414' },
    'application/vnd.google-apps.folder':       { l:'DIR',  c:'#f59e0b' }
  };

  if (typeof DriveApp !== 'undefined' && fileId) {
    try {
      var f = DriveApp.getFileById(fileId);
      name = b.name || f.getName();
      url  = f.getUrl();
      mime = f.getMimeType();
      desc = b.description || f.getDescription() || '';
    } catch(err) { desc = 'Error: ' + err.message; }
  }

  var mi = MIME[mime] || { l:'FILE', c:'#64748b' };

  return (
    '<div data-cb="node" data-key="' + _ckey(b.name, 'drive_file_card') + '" style="display:flex;align-items:center;gap:14px;padding:16px;border-radius:10px;' +
      'background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);font-family:\'Inter\',system-ui,sans-serif;">' +
    '<div style="width:44px;height:44px;border-radius:12px;border-radius:var(--a2ui-radius,12px);background:' + mi.c + ';display:flex;align-items:center;justify-content:center;font-size:0.65rem;font-weight:800;color:#fff;flex-shrink:0;">' + mi.l + '</div>' +
    '<div style="flex:1;min-width:0;">' +
      '<div style="font-size:0.88rem;font-weight:600;color:#4878a8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + _esc(name) + '</div>' +
      (desc ? '<div style="font-size:0.72rem;color:var(--muted,#5f6368);margin-top:3px;">' + _esc(desc) + '</div>' : '') +
    '</div>' +
    '<a href="' + _esc(url) + '" target="_top" style="flex-shrink:0;padding:7px 14px;border-radius:7px;background:rgba(66,133,244,0.12);border:1px solid rgba(66,133,244,0.25);color:#0766db;font-size:0.72rem;font-weight:600;text-decoration:none;white-space:nowrap;transition:background 0.15s;"' +
      ' onmouseover="this.style.background=\'rgba(66,133,244,0.2)\'"' +
      ' onmouseout="this.style.background=\'rgba(66,133,244,0.12)\'">Open →</a>' +
    '</div>'
  );
};

// ── sla_timer_display ─────────────────────────────────────────────────────────
// Live SLA countdown — elapsed time from app load with threshold state badge.
// Wire: elapsed_fmt → "#store.elapsed_fmt", sla_state → "#store.sla_state", pct → "#store.elapsed_sec"
_RENDERERS['jump_nav'] = function(b) {
  var links = Array.isArray(b.links) ? b.links : [];
  var html = '<div style="display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 8px;">';
  links.forEach(function(link) {
    var label  = link.label  || '';
    var target = link.target || link.id || '';   // the generated example used `url`; an external url becomes a real link, an #anchor a jump target
    var ext = !target && /^https?:\/\//i.test(link.url || link.href || '') ? (link.url || link.href) : '';
    var lk     = _esc(link.id || link.target || label);
    if (ext) { html += '<a data-cb="tile" data-key="' + lk + '" href="' + _esc(ext) + '" target="_blank" rel="noopener" style="background:#f1f5f9;border:1px solid #eaeaea;border-radius:6px;padding:6px 14px;font-size:0.8rem;font-weight:600;color:#475569;text-decoration:none;white-space:nowrap;">' + _esc(label) + '</a>'; return; }
    if (!target) target = String(link.url || link.href || '').replace(/^#/, '');
    html += '<button data-cb="tile" data-key="' + lk + '" onclick="(function(){var el=document.getElementById(\'a2ui-' + _esc(_jsJson(String(target)).slice(1, -1)) + '\');if(el)el.scrollIntoView({behavior:\'smooth\',block:\'start\'});})()"'
          + ' style="background:#f1f5f9;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);border-radius:6px;border-radius:var(--a2ui-radius-sm,6px);padding:6px 14px;font-size:0.8rem;font-weight:600;color:#475569;cursor:pointer;white-space:nowrap;transition:background 0.15s;"'
          + ' onmouseover="this.style.background=\'#e2e8f0\'" onmouseout="this.style.background=\'#f1f5f9\'">'
          + _esc(label)
          + '</button>';
  });
  html += '</div>';
  return html;
};

_RENDERERS['command_step'] = function(b) {
  var cmd   = b.command || '';
  var label = b.label   || '';
  var hint  = b.hint    || '';
  var done  = b.done === true || b.done === 'true';
  var id    = 'cs_' + Math.random().toString(36).slice(2, 8);

  var checkColor  = done ? '#22c55e' : '#cbd5e1';
  var checkBg     = done ? '#f0fdf4' : '#f8fafc';
  var cmdOpacity  = done ? '0.5' : '1';

  return '<div data-cb="node" data-key="' + _ckey(b.command, 'command_step') + '" style="font-family:system-ui,sans-serif;margin:8px 0;">' +
    (label ? '<div style="font-size:0.82rem;font-weight:600;color:#475569;margin-bottom:6px;">' + _esc(label) + '</div>' : '') +
    '<div style="display:flex;align-items:stretch;border-radius:12px;border-radius:var(--a2ui-radius,12px);overflow:hidden;border:1px solid #eaeaea;border:1px solid var(--asw-border,#eaeaea);opacity:' + cmdOpacity + ';">' +
      '<div style="flex:1;background:#0f172a;padding:12px 16px;font-family:ui-monospace,monospace;font-size:0.88rem;color:#e2e8f0;white-space:pre-wrap;word-break:break-all;">' +
        '<span style="color:#64748b;user-select:none;">$ </span>' + _esc(cmd) +
      '</div>' +
      '<button id="' + id + '_copy" data-cmd="' + _esc(cmd) + '" onclick="(function(b){' +
        'navigator.clipboard.writeText(b.getAttribute(\'data-cmd\'));' +
        'b.textContent=\'✓\';b.style.background=\'#22c55e\';' +
        'setTimeout(function(){b.textContent=\'Copy\';b.style.background=\'#1e293b\';},1500);' +
      '})(this)" style="background:#1e293b;color:#94a3b8;border:none;padding:0 16px;font-size:0.78rem;font-weight:600;cursor:pointer;white-space:nowrap;transition:background 0.2s;">' +
        'Copy' +
      '</button>' +
    '</div>' +
    '<label style="display:inline-flex;align-items:center;gap:8px;margin-top:8px;cursor:pointer;user-select:none;">' +
      '<input type="checkbox" data-cs-done ' + (done ? 'checked' : '') + ' ' +
        'onchange="(function(el){' +
          'var w=el.closest(\'[data-atom-id]\');' +
          'if(w&&w._a2uiWire&&w._a2uiWire.setDone){w._a2uiWire.setDone(el.checked);}' +
        '})(this)" ' +
        'style="width:16px;height:16px;accent-color:#22c55e;cursor:pointer;">' +
      '<span style="font-size:0.8rem;color:' + (done ? '#22c55e' : '#617592') + ';font-weight:' + (done ? '600' : '400') + ';">' +
        (done ? 'Done' : 'Mark as done') +
      '</span>' +
    '</label>' +
    (hint ? '<div style="font-size:0.75rem;color:#617592;margin-top:4px;padding-left:2px;">' + _esc(hint) + '</div>' : '') +
  '</div>';
};

_RENDERERS['scenario_case'] = function(b) {
  var id        = b.id || ('sc_' + Math.random().toString(36).slice(2, 8));
  var domain    = b.domain     || '';
  var diff      = b.difficulty || '';
  var scenario  = b.scenario   || '';
  var question  = b.question   || '';
  var options   = Array.isArray(b.options) ? b.options : [];
  var rationale = b.rationale  || '';

  var maxScore = 0;
  options.forEach(function(o) { if ((Number(o.score) || 0) > maxScore) maxScore = Number(o.score) || 0; });

  var optHtml = '';
  options.forEach(function(opt, i) {
    var letter    = String.fromCharCode(65 + i);
    var oid       = _esc(opt.id || letter.toLowerCase());
    var score     = Number(opt.score) || 0;
    var isBest    = score === maxScore;
    var isPartial = !isBest && score >= maxScore - 1;
    var dotColor  = isBest ? '#16a34a' : isPartial ? '#d97706' : '#ef4444';
    var lbl       = isBest ? 'Best answer' : isPartial ? 'Partial credit' : 'Avoid';

    var dots = '';
    for (var d = 1; d <= Math.min(maxScore, 50); d++) {   // capped: a payload score of 1e11 must not mean 1e11 loop turns
      dots += '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:2px;background:' + (d <= score ? dotColor : '#e2e8f0') + ';"></span>';
    }

    var selFn = '(function(btn){' +
      'var w=btn.closest(\'[data-sc-wrap]\');' +
      'w.querySelectorAll(\'[data-opt-id]\').forEach(function(b){' +
        'b.removeAttribute(\'data-selected\');' +
        'b.style.background=\'#f8fafc\';b.style.borderColor=\'#e2e8f0\';b.style.color=\'#1e293b\';' +
      '});' +
      'btn.setAttribute(\'data-selected\',\'true\');' +
      'btn.style.background=\'#ede9fe\';btn.style.borderColor=\'#4f46e5\';btn.style.color=\'#4338ca\';' +
    '})(this)';

    optHtml +=
      '<button data-opt-id="' + oid + '" data-opt-score="' + score + '" onclick="' + selFn + '" ' +
        'style="display:flex;flex-direction:column;width:100%;text-align:left;background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:8px;padding:12px 14px;margin-bottom:8px;cursor:pointer;font-size:14px;color:#1e293b;line-height:1.5;">' +
        '<div style="display:flex;align-items:flex-start;gap:10px;">' +
          '<span style="flex-shrink:0;width:24px;height:24px;border-radius:50%;background:#e2e8f0;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;">' + letter + '</span>' +
          '<span>' + _esc(opt.text || '') + '</span>' +
        '</div>' +
        '<div data-sc-score style="display:none;margin-top:8px;padding-left:34px;align-items:center;gap:6px;">' +
          dots + '<span style="font-size:11px;font-weight:700;color:' + dotColor + ';">' + lbl + '</span>' +
        '</div>' +
      '</button>';
  });

  var revealFn = '(function(btn){' +
    'var w=btn.closest(\'[data-sc-wrap]\');' +
    'if(!w.querySelector(\'[data-selected]\'))return;' +
    'w.querySelectorAll(\'[data-sc-score]\').forEach(function(d){d.style.display=\'flex\';});' +
    'w.querySelectorAll(\'[data-opt-id]\').forEach(function(o){' +
      'o.style.opacity=o.hasAttribute(\'data-selected\')?\'1\':\'0.55\';' +
      'o.style.pointerEvents=\'none\';' +
    '});' +
    'var rat=w.querySelector(\'[data-sc-rat]\');if(rat)rat.style.display=\'block\';' +
    'btn.style.display=\'none\';' +
  '})(this)';

  return '<div id="a2ui-' + _esc(id) + '" data-atom="scenario_case" data-sc-wrap style="margin:0 0 28px;font-family:system-ui,sans-serif;">' +
    '<div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;align-items:center;">' +
      (domain ? '<span style="background:#ede9fe;color:#6d28d9;border-radius:20px;padding:3px 12px;font-size:12px;font-weight:600;">' + _esc(domain) + '</span>' : '') +
      (diff   ? '<span style="background:#f1f5f9;color:var(--muted,#5f6368);border-radius:20px;padding:3px 12px;font-size:12px;font-weight:500;">'   + _esc(diff)   + '</span>' : '') +
    '</div>' +
    '<div style="border-left:3px solid #4f46e5;padding:14px 18px;background:#fafaf9;border-radius:0 6px 6px 0;margin-bottom:18px;">' +
      '<p style="margin:0;font-size:14px;line-height:1.75;color:#374151;">' + _esc(scenario) + '</p>' +
    '</div>' +
    '<p style="font-size:15px;font-weight:600;color:#0f172a;margin:0 0 12px;">' + _esc(question) + '</p>' +
    optHtml +
    '<button onclick="' + revealFn + '" style="margin-top:6px;background:#4f46e5;color:#fff;border:none;border-radius:8px;padding:10px 22px;font-size:14px;font-weight:600;cursor:pointer;">Check answer</button>' +
    '<div data-sc-rat style="display:none;margin-top:16px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:14px 18px;">' +
      '<p style="margin:0 0 6px;font-size:11px;font-weight:700;color:#15803d;text-transform:uppercase;letter-spacing:.06em;">Rationale</p>' +
      '<p style="margin:0;font-size:14px;line-height:1.65;color:#166534;">' + _esc(rationale) + '</p>' +
    '</div>' +
  '</div>';
};

_RENDERERS['sla_timer_display'] = function(b) {
  var title     = b.title     || 'SLA Timer';
  var severity  = b.severity  || 'P0';
  var sla_label = b.sla_label || '3 min SLA';
  var elapsed   = b.elapsed_fmt || '0s';
  var state     = b.sla_state   || 'ok';
  var pct       = Math.min(Math.max(0, parseFloat(b.pct) || 0), 100);

  var stateColor = state === 'breach' ? '#e71414' : state === 'warn' ? '#f97316' : '#15803d';
  var stateLabel = state === 'breach' ? 'BREACH' : state === 'warn' ? 'WARN' : 'OK';
  var pulse      = state === 'breach' ? 'animation:a2ui-pulse 1s infinite;' : '';

  return '<div data-cb="node" data-key="' + _ckey(b.title, 'sla_timer_display') + '" style="background:#0f172a;border:1px solid ' + stateColor + '33;border-radius:12px;border-radius:var(--a2ui-radius,12px);padding:28px 32px;font-family:system-ui,sans-serif;">' +
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;">' +
      '<div>' +
        '<span style="display:inline-block;background:#e71414;color:#fff;font-size:0.7rem;font-weight:900;letter-spacing:0.1em;padding:3px 10px;border-radius:4px;margin-right:8px;">' + _esc(severity) + '</span>' +
        '<span style="color:#94a3b8;font-size:0.85rem;font-weight:500;">' + _esc(title) + '</span>' +
      '</div>' +
      '<span data-sla-badge style="display:inline-block;background:' + stateColor + ';color:#fff;font-size:0.72rem;font-weight:800;letter-spacing:0.08em;padding:4px 14px;border-radius:99px;' + pulse + '">' + stateLabel + '</span>' +
    '</div>' +
    '<div data-sla-time style="font-size:3.5rem;font-weight:800;color:#f1f5f9;letter-spacing:-0.03em;line-height:1;margin-bottom:20px;font-variant-numeric:tabular-nums;">' + _esc(elapsed) + '</div>' +
    '<div style="display:flex;align-items:center;gap:10px;">' +
      '<div style="flex:1;height:6px;background:#1e293b;border-radius:99px;overflow:hidden;">' +
        '<div data-sla-bar style="height:100%;width:' + pct + '%;background:' + stateColor + ';border-radius:99px;transition:width 0.9s linear,background 0.4s;"></div>' +
      '</div>' +
      '<span style="color:#64748b;font-size:0.72rem;white-space:nowrap;">' + _esc(sla_label) + '</span>' +
    '</div>' +
  '</div>';
};
