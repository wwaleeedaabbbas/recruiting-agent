import { FIRM, TODAY, JOB, FAQ, USERS, STAGES, SHIFTS, SCENARIOS, REJECT_REASONS, SAMPLE_APPLICATION, MAX_CV_MB, ALLOWED_CV, newState, act, view, counts, mineOf, auditFor, slotLabel, slotFree, fmtDate, resolveId, runStep } from './engine.js';
import { aiStatus, aiCall } from './ai-client.js';
import { cvReading, faqPick } from './ai-rules.js';
import { readFileText } from './read-file.js';

const $ = (id) => document.getElementById(id);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));

// tiny DOM builder: text always goes in as text, never as HTML
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids.flat(Infinity)) { if (k == null || k === false) continue; e.append(k.nodeType ? k : document.createTextNode(String(k))); }
  return e;
};

const COLOURS = [['#1f5fbf', '#e8f0fc', 'Blue'], ['#0f766e', '#e2f4f1', 'Teal'], ['#6d4bc3', '#efeafa', 'Violet']];
let S = newState(), who = 'nadia', tab = 'mine', toast = null, accent = 0, stage = 'all', sel = null, drafts = {}, answer = null, token = 0, focusKey = null;
const user = () => USERS[who];
let AI = { live: false }, readings = {};
const aiBadge = () => h('span', { class: 'ra-chip ' + (AI.live ? 'ok' : 'plain') }, AI.live ? `AI on · ${AI.label}` : 'AI off · built-in rules');
async function readCv(a) {
  const key = a.id + a.form.cvText; if (readings[key]?.busy) return; readings[key] = { busy: true }; render();
  const reqs = [...JOB.must, ...JOB.nice];
  try { const r = await aiCall({ task: 'cv', cv: a.form.cvText, requirements: reqs }); readings[key] = { ...cvReading(r.result, a.form.cvText, reqs.map((x) => x.id)), by: r.provider }; }
  catch { readings[key] = { error: 'The AI could not read this CV just now. The checks above still apply.' }; }
  render();
}
function readingCard(a) {
  if (!AI.live || !a.form.cvText) return null; const x = readings[a.id + a.form.cvText];
  if (!x || x.error) return h('div', { class: 'ra-actions' }, h('button', { type: 'button', class: 'ra-btn small', onclick: () => readCv(a) }, 'Read the CV with AI'), x ? h('small', { class: 'ra-sub', style: 'margin:0' }, x.error) : null);
  if (x.busy) return h('p', { class: 'ra-sub', role: 'status' }, 'Reading the CV…');
  return h('div', { class: 'ra-card', style: 'margin:12px 0' }, h('h3', null, `AI reading · ${x.by}`), h('p', { class: 'ra-sub' }, x.summary),
    h('ul', null, x.evidence.map((e) => h('li', null, h('strong', null, REQ[e.id] + ': '), `“${e.quote}”`))),
    x.questions.length ? [h('p', { class: 'ra-sub' }, 'Suggested interview questions'), h('ul', null, x.questions.map((q) => h('li', null, q)))] : null,
    h('p', { class: 'ra-hint' }, 'Quotes are checked against the CV. The reading does not change the result or decide anything.'));
}
async function askRole() {
  const q = String(drafts.q ?? '').trim(); if (!q) { run('ask', { q }); return; }
  let hit = null;
  if (AI.live) { try { answer = { q, a: 'Checking the approved role information…', src: 'One moment' }; render(); hit = faqPick((await aiCall({ task: 'ask', q, faq: FAQ })).result, FAQ); } catch { /* fall back to keywords */ } }
  if (hit) answer = { q, a: hit.a, src: 'Approved role information' };
  else { const r = act(S, who, 'ask', { q }); if (!r.ok) { toast = { ok: false, text: r.reason }; answer = null; return render(); } answer = { q, a: r.answer, src: r.source }; }
  drafts.q = ''; toast = null; render();
}
async function addCv(file) {
  if (!file) return;
  try { const text = (await readFileText(file)).replace(/\s+/g, ' ').trim().slice(0, 1500); if (text.length < 20) throw new Error('No readable text in that file.');
    Object.assign(drafts, { 'a:cv': file.name.slice(0, 60), 'a:size': (file.size / 1048576).toFixed(2), 'a:text': text }); toast = { ok: true, text: 'CV read in your browser. Check the summary below.' };
  } catch (e) { toast = { ok: false, text: e.message || 'That file could not be read.' }; }
  render();
}
const staff = () => user().type === 'recruiter' || user().type === 'manager';

function renderControls() {
  $('roles').replaceChildren(...Object.values(USERS).map((u) => h('button', { type: 'button', class: 'pxd-role', 'aria-pressed': String(who === u.id), onclick: () => { stopWalk(); who = u.id; tab = u.type === 'candidate' ? 'mine' : 'pipeline'; toast = null; answer = null; render(); } },
    h('strong', null, `${u.short} · ${u.title}`), h('span', null, { candidate: 'Applies, books, withdraws', recruiter: 'Reviews evidence and decides', manager: 'Interviews and gives feedback' }[u.type]))));
  $('role-note').textContent = { candidate: 'A candidate sees only their own application and what has happened to it.', recruiter: 'The recruiter sees every application and the agent’s evidence, and is the only one who shortlists, rejects, offers or erases.', manager: 'The hiring manager sees shortlisted candidates and later, without email addresses, and gives interview feedback. They cannot decide.' }[user().type];
  $('swatches').replaceChildren(...COLOURS.map(([c, , name], i) => h('button', { type: 'button', class: 'pxd-sw', style: `background:${c}`, 'aria-label': name + ' brand colour', 'aria-pressed': String(accent === i), onclick: () => { accent = i; render(); } })));
  $('scenarios').replaceChildren(...SCENARIOS.map((sc) => h('button', { type: 'button', class: 'pxd-record', onclick: () => walk(sc) }, h('strong', null, sc.title), h('span', null, sc.blurb))));
}

function field(key, props, tag = 'input', kids = []) {
  const el = h(tag, { ...props, 'data-key': key, oninput: (e) => { drafts[key] = e.target.value; focusKey = key; }, onfocus: () => { focusKey = key; }, onblur: () => { if (focusKey === key) focusKey = null; } }, kids);
  el.value = drafts[key] ?? props.default ?? ''; return el;
}
const chip = (cls, text) => h('span', { class: 'ra-chip ' + cls }, text);
const run = (action, payload, after) => { const r = act(S, who, action, payload); toast = { ok: r.ok, text: r.ok ? r.message : r.reason }; if (r.ok) after?.(r); render(); return r; };
const stageChip = (s) => chip({ applied: 'plain', shortlisted: 'info', invited: 'warn', booked: 'info', interviewed: 'info', offer: 'ok', rejected: 'bad', withdrawn: 'plain' }[s], STAGES[s]);

function render() {
  const u = user(); const tabs = u.type === 'candidate' ? [['mine', 'My application'], ['role', 'The role']] : [['pipeline', 'Pipeline'], ['role', 'The role'], ['activity', 'Activity']];
  if (!tabs.some(([k]) => k === tab)) tab = tabs[0][0];
  const portal = $('portal'); portal.style.setProperty('--accent', COLOURS[accent][0]); portal.style.setProperty('--accent-soft', COLOURS[accent][1]);
  portal.replaceChildren(...[
    h('div', { class: 'ra-top' }, h('div', { class: 'ra-logo', 'aria-hidden': 'true' }, 'H'), h('div', { class: 'ra-brand' }, h('strong', null, FIRM), h('span', null, 'Careers and recruiting')), aiBadge(), h('div', { class: 'ra-user' }, `${u.name} · ${u.title}`, h('br'), `Sample date ${fmtDate(TODAY)}`)),
    h('div', { class: 'ra-tabs', role: 'tablist' }, tabs.map(([k, label]) => h('button', { type: 'button', class: 'ra-tab', role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; toast = null; render(); } }, label))),
    toast ? h('div', { class: 'ra-toast ' + (toast.ok ? 'ok' : 'bad'), role: 'status' }, toast.text) : null,
    h('div', { class: 'ra-body', role: 'tabpanel' }, tab === 'mine' ? minePanel() : tab === 'role' ? rolePanel() : tab === 'pipeline' ? pipelinePanel() : activityPanel()),
  ].filter(Boolean));
  renderControls();
  if (focusKey) { const el = document.querySelector(`[data-key="${CSS.escape(focusKey)}"]`); if (el) { el.focus(); const n = el.value?.length; if (el.setSelectionRange && el.type === 'text') try { el.setSelectionRange(n, n); } catch { /* not a text field */ } } }
}

// ---- candidate
const D = (k, d = '') => drafts[k] ?? d;
function applyForm() {
  const shifts = drafts.shifts || []; const lab = (t, input, id) => h('div', { class: 'ra-field' }, h('label', { for: id }, t), input);
  const yn = (key) => field(key, { id: key, class: 'ra-select', 'aria-label': key }, 'select', [h('option', { value: '' }, 'Choose'), h('option', { value: 'yes' }, 'Yes'), h('option', { value: 'no' }, 'No')]);
  return h('div', { class: 'ra-ph' }, h('h3', { style: 'margin:4px 0 2px' }, JOB.title), h('p', { class: 'ra-sub' }, `${JOB.where} · ${JOB.pay}`),
    lab('Upload your CV (PDF or Word) to fill in the summary', h('input', { type: 'file', id: 'a:file', class: 'ra-input', accept: '.pdf,.docx', onchange: (e) => addCv(e.target.files[0]) }), 'a:file'),
    lab('Full name', field('a:name', { id: 'a:name', class: 'ra-input', maxlength: 60, autocomplete: 'off' }), 'a:name'),
    lab('Email', field('a:email', { id: 'a:email', class: 'ra-input', maxlength: 80, autocomplete: 'off' }), 'a:email'),
    lab('Years supervising a team', field('a:years', { id: 'a:years', class: 'ra-input', type: 'number', min: 0, max: 40 }), 'a:years'),
    lab('Right to work in the UK', yn('a:rtw'), 'a:rtw'), lab('Forklift licence', yn('a:forklift'), 'a:forklift'),
    h('div', { class: 'ra-field' }, h('label', null, 'Shifts you can work'), h('div', { class: 'ra-pills' }, SHIFTS.map((s) => h('label', { class: 'ra-pill' }, h('input', { type: 'checkbox', checked: shifts.includes(s), onchange: (e) => { drafts.shifts = e.target.checked ? [...shifts, s] : shifts.filter((x) => x !== s); } }), s)))),
    lab(`CV file (${ALLOWED_CV.join(' or ')}, up to ${MAX_CV_MB} MB)`, h('div', { class: 'ra-actions', style: 'margin:0' }, field('a:cv', { id: 'a:cv', class: 'ra-input grow', placeholder: 'e.g. My-CV.pdf', maxlength: 60 }), field('a:size', { class: 'ra-input', style: 'width:80px', placeholder: 'MB', inputmode: 'decimal', 'aria-label': 'CV size in MB' })), 'a:cv'),
    lab('Short CV summary', field('a:text', { id: 'a:text', maxlength: 1500, placeholder: 'Your recent roles and what you did' }, 'textarea'), 'a:text'),
    h('label', { class: 'ra-pill', style: 'border-radius:8px;margin-bottom:12px' }, h('input', { type: 'checkbox', checked: !!drafts.consent, onchange: (e) => { drafts.consent = e.target.checked; } }), 'I agree to my details being used for this application.'),
    h('div', { class: 'ra-actions' }, h('button', { type: 'button', class: 'ra-btn', onclick: () => run('apply', { name: D('a:name'), email: D('a:email'), years: D('a:years'), rtw: D('a:rtw'), forklift: D('a:forklift'), shifts, cvName: D('a:cv'), cvSizeMb: D('a:size', '0'), cvText: D('a:text'), consent: !!drafts.consent }) }, 'Apply'),
      h('button', { type: 'button', class: 'ra-btn ghost', onclick: () => { const s = SAMPLE_APPLICATION; Object.assign(drafts, { 'a:name': s.name, 'a:email': s.email, 'a:years': String(s.years), 'a:rtw': s.rtw, 'a:forklift': s.forklift, shifts: [...s.shifts], 'a:cv': s.cvName, 'a:size': String(s.cvSizeMb), 'a:text': s.cvText, consent: true }); render(); } }, 'Use sample answers')),
    h('p', { class: 'ra-hint' }, 'Sample application: no file is sent. Try a CV called "cv.exe" or leave consent unticked to see the checks.'));
}
function askBox() {
  return h('div', { class: 'ra-card', style: 'margin-top:14px' }, h('h3', null, 'Ask about the role'), h('p', { class: 'ra-sub' }, 'Answers come only from approved role information.'),
    h('div', { class: 'ra-actions', style: 'margin:0' }, field('q', { type: 'text', class: 'ra-input grow', placeholder: 'e.g. What is the pay?', maxlength: 120, 'aria-label': 'Question about the role' }),
      h('button', { type: 'button', class: 'ra-btn small', onclick: askRole }, 'Ask')),
    answer ? h('div', { class: 'ra-next', style: 'margin-bottom:0' }, h('small', null, answer.src || 'Passed to a recruiter'), answer.a) : null);
}
function minePanel() {
  const a = mineOf(S, who);
  if (!a) return [applyForm(), h('div', { class: 'ra-apply' }, askBox())];
  return [h('div', { class: 'ra-apply' },
    h('div', { class: 'ra-card' }, h('h3', null, `${JOB.title}`), h('div', { class: 'ra-actions', style: 'margin:0 0 8px' }, stageChip(a.stage), h('small', { class: 'ra-sub', style: 'margin:0' }, `Application ${a.id}`)),
      a.stage === 'invited' ? [h('p', { class: 'ra-sub' }, 'Choose an interview time:'), a.offered.map((id) => { const s = S.slots.find((x) => x.id === id); return h('button', { type: 'button', class: 'ra-slot', disabled: !slotFree(s), onclick: () => run('book', { slotId: id }) }, s.label, slotFree(s) ? chip('info', 'Book') : chip('bad', 'Taken')); })] : null,
      a.stage === 'booked' ? [h('div', { class: 'ra-next' }, h('small', null, 'Your interview'), slotLabel(S, a.slotId), ' with the hiring manager (45 minutes)'), h('div', { class: 'ra-actions' }, h('button', { type: 'button', class: 'ra-btn ghost', onclick: () => run('reschedule', {}) }, 'Cancel and choose another time'))] : null,
      h('p', { class: 'ra-sub', style: 'margin:12px 0 0' }, 'What has happened'), h('ul', { class: 'ra-tl' }, [...a.timeline].reverse().map((e) => h('li', null, h('time', null, e.t), h('span', null, e.text)))),
      !['rejected', 'withdrawn', 'offer'].includes(a.stage) ? h('div', { class: 'ra-actions' }, h('button', { type: 'button', class: 'ra-btn ghost small', onclick: () => run('withdraw', {}) }, 'Withdraw my application')) : null),
    askBox())];
}

function rolePanel() {
  return h('div', { class: 'ra-split', style: 'grid-template-columns:1fr 1fr' },
    h('div', { class: 'ra-card' }, h('h3', null, JOB.title), h('p', { class: 'ra-sub' }, `${JOB.where} · ${JOB.pay}`), h('h4', { style: 'margin:10px 0 4px;font-size:13px' }, 'Must have'), h('ul', null, JOB.must.map((m) => h('li', null, m.label))), h('h4', { style: 'margin:10px 0 4px;font-size:13px' }, 'Nice to have'), h('ul', null, JOB.nice.map((m) => h('li', null, m.label))),
      h('p', { class: 'ra-hint' }, 'These are the explicit requirements the agent checks. It does not infer anything else, and it never scores age, gender, name or photo.')),
    h('div', { class: 'ra-card' }, h('h3', null, 'Approved role information'), h('p', { class: 'ra-sub' }, 'The only things the agent will say about the role.'), FAQ.map((f) => h('div', { class: 'ra-row' }, h('div', { class: 'grow' }, h('small', null, f.keys[0]), h('span', null, f.a))))));
}

// ---- staff
const REQ = Object.fromEntries([...JOB.must, ...JOB.nice].map((r) => [r.id, r.label]));
function pipelinePanel() {
  const u = user(); const list = view(S, u); const c = counts(S, u);
  const filters = [['all', 'All', list.length], ...Object.entries(STAGES).filter(([k]) => c[k]).map(([k, l]) => [k, l, c[k]])];
  const shown = list.filter((a) => stage === 'all' || a.stage === stage);
  const id = resolveId(S, sel) || sel; let a = list.find((x) => x.id === id); if (!a || !shown.includes(a)) a = shown[0]; if (a) sel = a.id;
  return [h('div', { class: 'ra-lanes', role: 'group', 'aria-label': 'Stage' }, filters.map(([k, l, n]) => h('button', { type: 'button', class: 'ra-lane', 'aria-pressed': String(stage === k), onclick: () => { stage = k; render(); } }, l, h('b', null, n)))),
    h('div', { class: 'ra-split' },
      h('div', { class: 'ra-list', role: 'list' }, shown.length ? shown.map((x) => h('button', { type: 'button', class: 'ra-it', role: 'listitem', 'aria-pressed': String(a && a.id === x.id), onclick: () => { sel = x.id; toast = null; render(); } },
        h('strong', null, `${x.id} · ${x.name}`), h('small', null, x.erased ? 'Details erased' : `${x.form.years} year${Number(x.form.years) === 1 ? '' : 's'} supervising`), h('div', { class: 'tags' }, stageChip(x.stage), x.screening.verdict !== 'erased' ? chip({ meets: 'ok', review: 'warn', below: 'bad' }[x.screening.verdict], { meets: 'Meets must-haves', review: 'Needs a look', below: 'Below a must-have' }[x.screening.verdict]) : null))) : h('p', { class: 'ra-empty' }, 'No applications here.')),
      a ? detail(a, u) : h('p', { class: 'ra-empty' }, 'Choose an application.')),
    h('p', { class: 'ra-hint' }, 'The agent checks and recommends. It never rejects or shortlists anyone: every decision is a person’s, and is recorded.')];
}
function detail(a, u) {
  const rec = u.type === 'recruiter'; const s = a.screening; const f = a.form;
  const slotsFree = S.slots.filter(slotFree);
  const offerPick = drafts['slots:' + a.id] || [];
  return h('div', { class: 'ra-detail' }, h('h2', null, `${a.id} · ${a.name}`),
    h('div', { class: 'ra-actions', style: 'margin:8px 0 0' }, stageChip(a.stage), a.slotId ? chip('info', slotLabel(S, a.slotId)) : null),
    h('div', { class: 'meta' }, h('div', null, h('small', null, 'Email'), a.erased ? '—' : a.email === null ? 'Hidden from your role' : a.email), h('div', null, h('small', null, 'Years supervising'), a.erased ? '—' : f.years), h('div', null, h('small', null, 'Shifts'), f.shifts.join(', ') || '—'), h('div', null, h('small', null, 'CV'), f.cvName || '—')),
    f.cvText ? h('p', { class: 'ra-sub', style: 'font-style:italic' }, `“${f.cvText}”`) : null,
    s.verdict !== 'erased' ? [h('div', { class: 'ra-rec ' + s.verdict }, h('small', null, 'Agent recommendation (not a decision)'), s.recommendation),
      h('div', { class: 'ra-wrap' }, h('table', { class: 'ra-table ra-check' }, h('thead', null, h('tr', null, ['Requirement', 'Result', 'Evidence'].map((x) => h('th', null, x)))), h('tbody', null, s.checks.map((c) => h('tr', null, h('td', null, REQ[c.id], c.must ? '' : ' (nice to have)'), h('td', null, chip(c.status === 'met' ? 'ok' : c.status === 'unclear' ? 'warn' : c.must ? 'bad' : 'plain', c.status === 'met' ? 'Met' : c.status === 'unclear' ? 'Unclear' : 'Not met')), h('td', null, c.evidence))))))] : h('div', { class: 'ra-rec erased' }, 'Details erased on request. Only a record that this happened remains.'),
    rec && !a.erased ? readingCard(a) : null,
    a.override ? h('div', { class: 'ra-reject', style: 'background:#fdf3e0;color:#7a4b00' }, a.override) : null,
    a.feedback ? h('div', { class: 'ra-next' }, h('small', null, `Interview feedback · ${a.feedback.by}`), `${a.feedback.score} out of 5: ${a.feedback.note}`) : null,
    rec && !a.erased ? actions(a, slotsFree, offerPick) : null,
    u.type === 'manager' && a.stage === 'interviewed' && !a.feedback ? h('div', { class: 'ra-card', style: 'margin-top:12px' }, h('h3', null, 'Interview feedback'), h('div', { class: 'ra-actions', style: 'margin:0' },
      field('fb:score', { class: 'ra-select', default: '4', 'aria-label': 'Score' }, 'select', [1, 2, 3, 4, 5].map((n) => h('option', { value: n }, `${n} out of 5`))), field('fb:note', { type: 'text', class: 'ra-input grow', placeholder: 'What stood out?', maxlength: 200, 'aria-label': 'Feedback note' }),
      h('button', { type: 'button', class: 'ra-btn small', onclick: () => run('feedback', { id: a.id, score: D('fb:score', '4'), note: D('fb:note') }, () => { delete drafts['fb:note']; }) }, 'Save feedback'))) : null,
    u.type === 'manager' ? h('div', { class: 'ra-actions' }, h('button', { type: 'button', class: 'ra-btn ghost small', onclick: () => run('shortlist', { id: a.id }) }, 'Shortlist'), h('small', { class: 'ra-sub', style: 'margin:0' }, 'Try it: only the recruiter decides.')) : null,
    h('p', { class: 'ra-sub', style: 'margin:14px 0 0' }, 'What the candidate sees'), h('ul', { class: 'ra-tl' }, [...a.timeline].reverse().map((e) => h('li', null, h('time', null, e.t), h('span', null, e.text)))));
}
function actions(a, slotsFree, offerPick) {
  const st = a.stage; const need = a.screening.verdict !== 'meets' && st === 'applied';
  return h('div', null,
    st === 'applied' ? h('div', { class: 'ra-actions' }, need ? field('ov:' + a.id, { type: 'text', class: 'ra-input grow', placeholder: 'Reason for overriding the agent (10+ characters)', maxlength: 160, 'aria-label': 'Override note' }) : null,
      h('button', { type: 'button', class: 'ra-btn', onclick: () => run('shortlist', { id: a.id, note: D('ov:' + a.id) }, () => { delete drafts['ov:' + a.id]; }) }, 'Shortlist')) : null,
    ['shortlisted', 'invited'].includes(st) ? h('div', { class: 'ra-card', style: 'margin:10px 0' }, h('h3', null, st === 'invited' ? 'Offer different slots' : 'Offer interview slots'), h('p', { class: 'ra-sub' }, 'Pick 1 to 3 free times from your calendar.'),
      h('div', { class: 'ra-pills' }, slotsFree.map((s) => h('label', { class: 'ra-pill' }, h('input', { type: 'checkbox', checked: offerPick.includes(s.id), onchange: (e) => { drafts['slots:' + a.id] = e.target.checked ? [...offerPick, s.id] : offerPick.filter((x) => x !== s.id); render(); } }), s.label))),
      h('div', { class: 'ra-actions' }, h('button', { type: 'button', class: 'ra-btn', onclick: () => run('offerSlots', { id: a.id, slotIds: offerPick }, () => { delete drafts['slots:' + a.id]; }) }, 'Offer slots'))) : null,
    h('div', { class: 'ra-actions' },
      ['invited', 'booked'].includes(st) ? h('button', { type: 'button', class: 'ra-btn ghost small', onclick: () => run('remind', { id: a.id }) }, 'Send reminder') : null,
      st === 'booked' ? h('button', { type: 'button', class: 'ra-btn ghost small', onclick: () => run('interviewed', { id: a.id }) }, 'Mark interview done') : null,
      st === 'interviewed' ? h('button', { type: 'button', class: 'ra-btn small', onclick: () => run('offer', { id: a.id }) }, 'Make an offer') : null),
    !['rejected', 'withdrawn', 'offer'].includes(st) ? h('div', { class: 'ra-actions' }, field('rj:' + a.id, { class: 'ra-select', default: 'filled', 'aria-label': 'Reason' }, 'select', Object.entries(REJECT_REASONS).map(([k, v]) => h('option', { value: k }, v))),
      h('button', { type: 'button', class: 'ra-btn ghost small', onclick: () => run('reject', { id: a.id, reason: D('rj:' + a.id, 'filled') }) }, 'Not progressing')) : null,
    h('div', { class: 'ra-actions' }, field('er:' + a.id, { type: 'text', class: 'ra-input grow', placeholder: 'Type ERASE to remove this candidate’s details', maxlength: 10, 'aria-label': 'Type ERASE' }), h('button', { type: 'button', class: 'ra-btn ghost small', onclick: () => run('erase', { id: a.id, confirm: D('er:' + a.id) }, () => { delete drafts['er:' + a.id]; }) }, 'Erase details')));
}

function activityPanel() {
  const list = auditFor(S, user());
  return [list.length ? h('ul', { class: 'ra-log' }, list.map((e) => h('li', null, h('time', null, e.t), h('span', { class: e.kind }, h('strong', null, e.who + ': '), e.text)))) : h('p', { class: 'ra-empty' }, 'Nothing here yet.'),
    h('p', { class: 'ra-hint' }, user().type === 'recruiter' ? 'Every application, decision, override, booking, blocked attempt and erasure is recorded.' : 'You see your own actions here.')];
}

// ---- guided walk-throughs
function stopWalk() { token++; $('caption').hidden = true; }
async function walk(sc) {
  token++; const my = token; S = newState(); drafts = {}; toast = null; answer = null; stage = 'all'; sel = null;
  for (let i = 0; i < sc.steps.length; i++) {
    const st = sc.steps[i]; who = st.as; tab = st.tab || tab; if (st.select) sel = st.select; toast = null;
    if (st.action === 'apply') { const p = st.payload; Object.assign(drafts, { 'a:name': p.name, 'a:email': p.email, 'a:years': String(p.years), 'a:rtw': p.rtw, 'a:forklift': p.forklift, shifts: [...p.shifts], 'a:cv': p.cvName, 'a:size': String(p.cvSizeMb), 'a:text': p.cvText, consent: !!p.consent }); }
    const cap = $('caption'); cap.hidden = false; cap.replaceChildren(h('small', null, `${sc.title} · step ${i + 1} of ${sc.steps.length}`), st.caption);
    render(); await PXT.lead(st); if (my !== token) return;
    const res = runStep(S, st); if (st.action) toast = { ok: res.ok, text: res.ok ? res.message : res.reason };
    if (res.ok && st.action === 'apply') drafts = {};
    render(); await PXT.hold(); if (my !== token) return;
  }
  const cap = $('caption'); cap.replaceChildren(h('small', null, 'Walk-through finished'), 'Now try it yourself: apply as Nadia, then switch to the recruiter or hiring manager.'); render();
}

$('reset').addEventListener('click', () => { stopWalk(); S = newState(); who = 'nadia'; tab = 'mine'; toast = null; drafts = {}; answer = null; stage = 'all'; sel = null; render(); });
render();
aiStatus().then((s) => { AI = s; render(); });
addEventListener('pxt:stop', stopWalk);
