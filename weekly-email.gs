// Weekly email and backup for the race calendar. Runs in Google Apps Script, in your own Google account.
// 1. Fill in the three lines below.  2. Run sendNow to try it.  3. Run turnOn once to get it every Monday morning.
const SITE = 'https://fleunt.github.io/Race-Calendar/';
const PROJECT = 'race-calendar-f8ead';
const CODE = 'PASTE_WEEKLY_EMAIL_CODE'; // from Admin on the site. Private: treat it like the password

const STORE = 'https://firestore.googleapis.com/v1';

function turnOn() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendNow').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendNow').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).create();
}

function sendNow() {
  const to = Session.getEffectiveUser().getEmail();
  let d;
  try { d = load(); } catch (e) {
    MailApp.sendEmail(to, 'Race calendar: the weekly email could not be made', 'No report or backup was made this week.\n\n' + e.message);
    throw e;
  }
  const r = report(d, new Date());
  MailApp.sendEmail({ to: to, subject: r.subject, body: r.text, htmlBody: r.html, name: 'Race Calendar',
    attachments: [Utilities.newBlob(JSON.stringify(d.backup, null, 1), 'application/json', 'race-calendar-backup-' + r.day + '.json')] });
}

// ---- reading the calendar ----
function value(v) {
  if ('mapValue' in v) return fields(v.mapValue.fields);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(value);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
}
function fields(f) { const o = {}; for (const k of Object.keys(f || {})) o[k] = value(f[k]); return o; }
function get(url) {
  const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true }), c = r.getResponseCode();
  if (c === 403) throw Error('The calendar refused the code. If the cult password has changed, copy the new weekly email code from Admin on the site into this script.');
  if (c !== 200) throw Error('Could not read ' + url.split('?')[0].replace(CODE, '(code)') + ' (error ' + c + ').');
  return r.getContentText();
}
function collection(path) {
  const o = {}; let next = '';
  do {
    const p = JSON.parse(get(STORE + '/projects/' + PROJECT + '/databases/(default)/documents/' + path + '?pageSize=300' + (next ? '&pageToken=' + encodeURIComponent(next) : '')));
    for (const x of p.documents || []) o[x.name.split('/').pop()] = fields(x.fields);
    next = p.nextPageToken || '';
  } while (next);
  return o;
}
function load() {
  const js = get(SITE + 'races.js'), v = 'vault/' + CODE + '/';
  const b = { what: 'race-calendar-backup', v: 1, made: new Date().toISOString(), members: collection(v + 'members'), reports: collection(v + 'reports'), events: collection(v + 'events'), edits: collection('edits') };
  return { races: JSON.parse(js.slice(js.indexOf('['), js.lastIndexOf(']') + 1)), backup: b };
}

// ---- writing the email ----
function report(d, now) {
  const b = d.backup, pad = n => String(n).padStart(2, '0'), key = x => x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], nice = s => { const p = s.split('-').map(Number); return p[2] + ' ' + M[p[1] - 1]; };
  const day = key(now), wd = (now.getDay() + 6) % 7, at = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() - wd - n), from = at(7), to = at(0), last = at(1), ahead = n => key(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
  const all = {};
  for (const r of d.races) all[r.id] = Object.assign({}, r, b.edits[r.id]);
  for (const id of Object.keys(b.events)) all[id] = Object.assign({ todo: 1 }, b.events[id], b.edits[id]);
  for (const id of Object.keys(b.edits)) if (b.edits[id].add) all[id] = b.edits[id];
  const live = Object.keys(all).filter(id => !all[id].del), up = live.filter(id => !all[id].s || (all[id].e || all[id].s) >= day);
  const mem = Object.keys(b.members).filter(m => !b.members[m].gone), name = id => all[id] && !all[id].del ? all[id].n : '', nm = id => (b.members[id] || {}).n || 'A member';
  const best = (m, r) => { const v = Object.values((b.members[m].p || {})[r] || {}); return ['in', 'ballot', 'want', 'spec'].find(s => v.includes(s)); };
  const moves = digest({ members: b.members, events: Object.keys(b.events).map(id => Object.assign({ id: id }, b.events[id])), edits: b.edits, name: name, from: +from, to: +to });
  const count = { in: 0, ballot: 0, want: 0, spec: 0 }, pop = [];
  for (const r of up) { let n = 0; for (const m of mem) { const s = best(m, r); if (!s) continue; n++; if (s !== 'spec') count[s]++; if (Object.values(b.members[m].p[r]).includes('spec')) count.spec++; } if (n) pop.push([r, n]); }
  pop.sort((a, c) => c[1] - a[1]);
  const closing = up.filter(r => all[r].c && all[r].c >= day && all[r].c <= ahead(60)).sort((a, c) => all[a].c.localeCompare(all[c].c)).map(r => name(r) + ': ' + (all[r].b ? 'ballot closes ' : 'entries close ') + nice(all[r].c));
  const issues = Object.values(b.reports).map(q => (name(q.r) || 'Not listed, or whole site') + ', ' + q.k.toLowerCase() + ': ' + q.x + ' (' + nm(q.m) + ')');
  const todo = Object.keys(b.events).filter(id => name(id) && all[id].todo).map(id => { const r = all[id]; return [r.n + ', added by ' + nm(r.by), prompt(r)]; });
  const S = [['What moved', moves.length ? moves : ['No changes last week']], ["Where it's at", [count.in + ' registered', count.ballot + ' in the ballot', count.want + ' interested', count.spec + ' spectating']],
    ['Most popular', pop.slice(0, 6).map(x => name(x[0]) + ': ' + x[1])], ['Closing soon', closing.length ? closing : ['Nothing in the next 60 days']]].concat(issues.length ? [['Reported issues', issues]] : []).filter(s => s[1].length);
  const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), span = nice(key(from)) + ' to ' + nice(key(last)), foot = 'The attached file is a backup of the whole calendar. It holds everyone\'s names, so keep it private. To use it, open Admin on the site and choose Restore from a backup file.';
  const h = t => '<h2 style="font-size:18px;margin:24px 0 8px;color:#2450a8">' + esc(t) + '</h2>';
  return { day: day, subject: 'Race calendar: ' + span,
    text: ['Last Week: ' + span].concat(S.map(s => s[0].toUpperCase() + '\n' + s[1].map(x => '- ' + x).join('\n')), todo.length ? ['TO DO: FILL IN DETAILS\n' + todo.map(t => t[0] + '\n\nPrompt for Claude:\n' + t[1]).join('\n\n')] : [], [SITE, foot]).join('\n\n'),
    html: '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#10131c;max-width:600px"><h1 style="font-size:24px;margin:0;padding:16px;background:#2450a8;color:#fff">Last Week<br><span style="font-size:15px;font-weight:normal">' + span + '</span></h1>'
      + S.map(s => h(s[0]) + '<ul style="margin:0;padding-left:20px">' + s[1].map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>').join('')
      + (todo.length ? h('To do: fill in details') + todo.map(t => '<p style="margin:8px 0"><b>' + esc(t[0]) + '</b><br>Copy this prompt into Claude:</p><pre style="white-space:pre-wrap;background:#eff2f7;padding:12px;font-size:13px">' + esc(t[1]) + '</pre>').join('') : '')
      + '<p style="margin-top:24px"><a href="' + SITE + '">Open the race calendar</a></p><p style="font-size:13px;color:#555c6b">' + esc(foot) + '</p></div>' };
}
function prompt(r) {
  return ['Please research this running event and draft its calendar entry.', '', 'Event: ' + r.n, 'Date: ' + (r.s ? r.e ? r.s + ' to ' + r.e : r.s : 'not known'), r.p || r.st ? 'Place: ' + [r.p, r.st].filter(Boolean).join(', ') : null, r.d ? 'Distances: ' + r.d : null, r.l ? 'Website: ' + r.l : null, r.no ? 'Notes: ' + r.no : null, '', "Check the organiser's own website. Give me the official name, date, place, distances (and the day for each one if it runs over several days), entry or ballot details with closing dates, and the website link. Say what you could not confirm instead of guessing."].filter(x => x !== null).join('\n');
}

// what happened in a week, from the members' own history. The same function runs on the site and in the weekly email
function digest(x) {
  // x: members {id: doc}, events [{id, n, by, at}], edits {id: doc}, name(raceId), from and to in milliseconds
  const say = { want: 'interested', ballot: 'in the ballot', in: 'registered', spec: 'spectating' }, out = [];
  const inside = t => t >= x.from && t < x.to, who = id => (x.members[id] || {}).n || 'A member';
  for (const id of Object.keys(x.members)) {
    const m = x.members[id];
    if (m.gone) continue;
    if (inside(m.at)) out.push(m.n + ' joined');
    const g = {};
    for (const h of (m.h || []).filter(h => inside(h.t)).sort((a, b) => a.t - b.t)) (g[h.r] = g[h.r] || { f: h.f }).last = h;
    for (const r of Object.keys(g)) {
      const f = g[r].f, l = g[r].last, race = x.name(r);
      if (!race || f === l.o && !l.d) continue;
      const d = l.d ? ' (' + l.d + ')' : '';
      if (!l.o) out.push(m.n + ' dropped out of ' + race);
      else if (f && f !== l.o) out.push(m.n + ' went from ' + say[f] + ' to ' + say[l.o] + ' for ' + race + d);
      else out.push(m.n + (f ? ' changed distance for ' + race + d : ' is ' + say[l.o] + (l.o === 'want' ? ' in ' : l.o === 'spec' ? ' at ' : ' for ') + race + d));
    }
  }
  for (const e of x.events) if (inside(e.at)) out.push(who(e.by) + ' added a new event: ' + (x.name(e.id) || e.n));
  for (const id of Object.keys(x.edits)) {
    const e = x.edits[id], race = x.name(id);
    if (!race || e.del) continue;
    if (e.add && inside(e.at)) out.push('New race on the calendar: ' + race);
    else if (e.dc && inside(e.dc.t)) out.push('New date for ' + race);
  }
  return out;
}
