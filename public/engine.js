// Recruiting agent demo: pure logic, no DOM, no network.
// The agent checks applications against explicit requirements and shows its evidence. It never rejects anyone: recruiters decide.

export const FIRM = 'Harrow Logistics';
export const TODAY = '2026-12-01';
export const ALLOWED_CV = ['pdf', 'docx'];
export const MAX_CV_MB = 5;
export const SHIFTS = ['Days', 'Evenings', 'Nights', 'Weekends'];

export const JOB = {
  title: 'Warehouse Operations Supervisor',
  where: 'Harrow depot, North West',
  pay: '$46,000 to $52,000 a year',
  must: [
    { id: 'rtw', label: 'Right to work in the UK' },
    { id: 'sup', label: 'At least 2 years supervising a team' },
    { id: 'shift', label: 'Available for at least one weekday shift (days, evenings or nights)' },
  ],
  nice: [
    { id: 'forklift', label: 'Forklift licence' },
    { id: 'safety', label: 'Health and safety experience' },
    { id: 'rota', label: 'Rota or scheduling experience' },
  ],
};
export const FAQ = [
  { id: 'pay', keys: ['pay', 'salary', 'wage', 'paid', 'money'], a: 'The role pays $46,000 to $52,000 a year, plus overtime.' },
  { id: 'shift', keys: ['shift', 'hours', 'nights', 'rota', 'weekend'], a: 'The depot runs days, evenings and nights on a rolling rota. Weekends are paid at a higher rate.' },
  { id: 'where', keys: ['where', 'location', 'depot', 'address', 'travel', 'remote'], a: 'The role is based at the Harrow depot in the North West. It is not remote.' },
  { id: 'start', keys: ['start', 'notice', 'when', 'begin'], a: 'The start date is flexible, usually within 4 weeks of an offer.' },
  { id: 'process', keys: ['process', 'interview', 'steps', 'stages', 'long'], a: 'Apply, a recruiter reviews your application, then a 45-minute interview with the hiring manager.' },
];
export const REJECT_REASONS = { 'must-have': 'Does not meet a must-have requirement', filled: 'The position has been filled', fit: 'Not the right fit for this role' };

export const USERS = {
  nadia: { id: 'nadia', name: 'Nadia Rahman', short: 'Nadia', title: 'Candidate (new applicant)', type: 'candidate' },
  tariq: { id: 'tariq', name: 'Tariq Hassan', short: 'Tariq', title: 'Candidate (invited to interview)', type: 'candidate' },
  omar: { id: 'omar', name: 'Omar Siddiqui', short: 'Omar', title: 'Recruiter', type: 'recruiter' },
  elena: { id: 'elena', name: 'Elena Costa', short: 'Elena', title: 'Hiring manager', type: 'manager' },
};
export const STAGES = { applied: 'Applied', shortlisted: 'Shortlisted', invited: 'Slots offered', booked: 'Interview booked', interviewed: 'Interviewed', offer: 'Offer', rejected: 'Not progressing', withdrawn: 'Withdrawn' };
const MANAGER_SEES = new Set(['shortlisted', 'invited', 'booked', 'interviewed', 'offer']);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

// ---- screening: explicit requirements, with the evidence for each answer
const RE = { sup: /\w*supervis\w*|team lead|managed a team|foreman|line manager/i, safety: /health and safety|nebosh|iosh|risk assessment/i, rota: /rota|schedul|shift plan/i };
export function screen(f) {
  const years = Number(f.years); const cv = String(f.cvText || ''); const checks = [];
  checks.push(f.rtw === 'yes' ? { id: 'rtw', must: true, status: 'met', evidence: 'The candidate answered yes.' } : { id: 'rtw', must: true, status: 'not', evidence: 'The candidate answered no.' });
  const sup = cv.match(RE.sup);
  if (years < 2) checks.push({ id: 'sup', must: true, status: 'not', evidence: `${years} year${years === 1 ? '' : 's'} supervising stated; 2 are needed.` });
  else if (sup) checks.push({ id: 'sup', must: true, status: 'met', evidence: `${years} years stated, and the CV mentions "${sup[0].toLowerCase()}".` });
  else checks.push({ id: 'sup', must: true, status: 'unclear', evidence: `${years} years stated, but the CV summary does not mention supervising. A recruiter will check.` });
  const wk = (f.shifts || []).filter((s) => ['Days', 'Evenings', 'Nights'].includes(s));
  checks.push(wk.length ? { id: 'shift', must: true, status: 'met', evidence: `Available: ${wk.join(', ')}.` } : { id: 'shift', must: true, status: 'not', evidence: 'No weekday shift selected.' });
  const fk = f.forklift === 'yes'; const sf = cv.match(RE.safety); const rt = cv.match(RE.rota);
  checks.push({ id: 'forklift', must: false, status: fk ? 'met' : 'not', evidence: fk ? 'The candidate answered yes.' : 'The candidate answered no.' });
  checks.push({ id: 'safety', must: false, status: sf ? 'met' : 'not', evidence: sf ? `The CV mentions "${sf[0].toLowerCase()}".` : 'Not mentioned in the CV.' });
  checks.push({ id: 'rota', must: false, status: rt ? 'met' : 'not', evidence: rt ? `The CV mentions "${rt[0].toLowerCase()}".` : 'Not mentioned in the CV.' });
  const must = checks.filter((c) => c.must); const verdict = must.some((c) => c.status === 'not') ? 'below' : must.some((c) => c.status === 'unclear') ? 'review' : 'meets';
  const extras = checks.filter((c) => !c.must && c.status === 'met').length;
  const label = (id) => JOB.must.find((m) => m.id === id).label;
  const recommendation = verdict === 'meets' ? 'Meets every must-have. Suggest a shortlist.' : verdict === 'review' ? `Needs a human look: ${must.filter((c) => c.status === 'unclear').map((c) => label(c.id).toLowerCase()).join('; ')}.` : `Does not meet: ${must.filter((c) => c.status === 'not').map((c) => label(c.id).toLowerCase()).join('; ')}. A recruiter must confirm before anyone is told no.`;
  return { checks, extras, verdict, recommendation };
}

// ---- state
const app = (id, name, email, f, stage, extra = {}) => ({ id, userId: null, name, email, form: f, screening: screen(f), stage, offered: [], slotId: null, feedback: null, rejectReason: null, override: null, erased: false, timeline: [], ...extra });
const form = (years, rtw, shifts, forklift, cvText) => ({ years, rtw, shifts, forklift, cvName: 'CV.pdf', cvSizeMb: 0.4, cvText });
function seedApps() {
  const a = [
    app('A-101', 'Priya Shah', 'priya.shah@example.test', form(5, 'yes', ['Days', 'Evenings'], 'yes', 'Shift supervisor for five years, leading a team of 14. Health and safety lead for the site. Built the weekly rota.'), 'shortlisted'),
    app('A-102', 'Marcus Bell', 'marcus.bell@example.test', form(3, 'yes', ['Nights'], 'no', 'Team lead on night shifts for three years. Planned the rota for 9 people.'), 'applied'),
    app('A-103', 'Jo Winter', 'jo.winter@example.test', form(1, 'yes', ['Days'], 'yes', 'Picker packer for four years, then one year as acting team lead. Forklift trained.'), 'applied'),
    app('A-104', 'Aiden Cole', 'aiden.cole@example.test', form(4, 'yes', ['Days', 'Weekends'], 'no', 'Four years in warehouse operations covering dispatch, returns and inventory counts.'), 'applied'),
    app('A-105', 'Tariq Hassan', 'tariq.hassan@example.test', form(6, 'yes', ['Evenings'], 'yes', 'Operations supervisor for six years, managing 20 staff. NEBOSH general certificate. Ran the weekly shift planning.'), 'invited', { userId: 'tariq', offered: ['s1', 's2', 's3'] }),
    app('A-106', 'Lena Fox', 'lena.fox@example.test', form(7, 'yes', ['Days'], 'no', 'Warehouse manager for seven years. Supervised up to 30 people and wrote the rota.'), 'interviewed', { slotId: 's0' }),
  ];
  for (const x of a) x.timeline.push({ t: x.stage === 'applied' ? 'This week' : 'Last week', text: 'Application received and checked.' });
  return a;
}
const slot = (id, label, takenBy = null) => ({ id, label, takenBy });
export function newState() {
  const S = { job: JOB, apps: seedApps(), slots: [slot('s0', 'Mon 30 Nov, 15:00', 'A-106'), slot('s1', 'Tue 8 Dec, 10:00'), slot('s2', 'Tue 8 Dec, 11:00'), slot('s3', 'Tue 8 Dec, 14:00'), slot('s4', 'Wed 9 Dec, 10:00'), slot('s5', 'Wed 9 Dec, 15:00')], audit: [], seq: 106, clock: 9 * 60 + 5, questions: [] };
  S.apps.find((x) => x.id === 'A-106').feedback = null;
  S.audit.push({ t: 'Yesterday 16:30', userId: 'omar', who: 'Omar Siddiqui', kind: 'decision', text: 'Marked A-106 as interviewed.' });
  return S;
}
const stamp = (S) => { S.clock += 2; return `Today ${String(Math.floor(S.clock / 60)).padStart(2, '0')}:${String(S.clock % 60).padStart(2, '0')}`; };
const log = (S, u, kind, text, ref) => S.audit.unshift({ t: stamp(S), userId: u.id, who: u.name, kind, text, ref });
const note = (S, a, text) => a.timeline.push({ t: stamp(S), text });
const blocked = (S, u, text) => { log(S, u, 'blocked', text); return { ok: false, reason: text }; };
export const mineOf = (S, userId) => S.apps.find((a) => a.userId === userId) || null;
const find = (S, id) => S.apps.find((a) => a.id === id);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const slotFree = (s) => !s.takenBy;

// ---- views by role
export function view(S, user) {
  if (user.type === 'candidate') return mineOf(S, user.id) ? [mineOf(S, user.id)] : [];
  const list = user.type === 'manager' ? S.apps.filter((a) => MANAGER_SEES.has(a.stage)) : S.apps;
  return list.map((a) => user.type === 'manager' ? { ...a, email: null } : a);
}
export function counts(S, user) { const c = {}; for (const a of view(S, user)) c[a.stage] = (c[a.stage] || 0) + 1; return c; }
export const slotLabel = (S, id) => S.slots.find((s) => s.id === id)?.label || id;
export const auditFor = (S, user) => (user.type === 'recruiter' ? S.audit : S.audit.filter((e) => e.userId === user.id));

// ---- actions
export function act(S, userId, action, p = {}) {
  const user = typeof userId === 'string' ? USERS[userId] : userId;
  const a = p.id ? find(S, p.id) : null;
  const staffOnly = (what) => (user.type !== 'recruiter' ? blocked(S, user, `${user.short} tried to ${what}. Only the recruiter can.`) : null);
  if (['shortlist', 'reject', 'offerSlots', 'interviewed', 'offer', 'erase', 'remind'].includes(action) && !a) return { ok: false, reason: 'That application does not exist.' };
  switch (action) {
    case 'apply': {
      if (user.type !== 'candidate') return { ok: false, reason: 'Only candidates apply.' };
      if (mineOf(S, user.id)) return { ok: false, reason: 'You have already applied.' };
      const name = String(p.name ?? '').trim(), email = String(p.email ?? '').trim(), years = Number(p.years);
      if (name.length < 2 || name.length > 60) return { ok: false, reason: 'Enter your full name.' };
      if (!EMAIL.test(email)) return { ok: false, reason: 'Enter a valid email address.' };
      if (p.years === '' || p.years == null || !Number.isFinite(years) || years < 0 || years > 40) return { ok: false, reason: 'Enter your years supervising a team (0 to 40).' };
      if (!['yes', 'no'].includes(p.rtw)) return { ok: false, reason: 'Say whether you have the right to work in the UK.' };
      if (!['yes', 'no'].includes(p.forklift)) return { ok: false, reason: 'Say whether you hold a forklift licence.' };
      const ext = String(p.cvName ?? '').split('.').at(-1).toLowerCase(); if (!String(p.cvName ?? '').includes('.') || !ALLOWED_CV.includes(ext)) return { ok: false, reason: `CV check failed: use a ${ALLOWED_CV.join(' or ')} file.` };
      if (!(Number(p.cvSizeMb) > 0) || Number(p.cvSizeMb) > MAX_CV_MB) return { ok: false, reason: `CV check failed: files must be ${MAX_CV_MB} MB or less.` };
      const cvText = String(p.cvText ?? '').trim(); if (cvText.length < 20 || cvText.length > 1500) return { ok: false, reason: 'Add a short CV summary (20 to 1,500 characters).' };
      if (!p.consent) return { ok: false, reason: 'Please agree to how your data is used before applying.' };
      if (S.apps.some((x) => !x.erased && x.email.toLowerCase() === email.toLowerCase())) return { ok: false, reason: 'An application with this email already exists.' };
      const f = { years, rtw: p.rtw, shifts: (p.shifts || []).filter((s) => SHIFTS.includes(s)), forklift: p.forklift, cvName: p.cvName, cvSizeMb: Number(p.cvSizeMb), cvText };
      const x = app(`A-${++S.seq}`, name, email, f, 'applied', { userId: user.id }); note(S, x, 'Application received and checked against the role requirements.'); S.apps.push(x);
      log(S, user, 'apply', `Applied (${x.id}). Agent check: ${x.screening.verdict === 'meets' ? 'meets every must-have' : x.screening.verdict === 'review' ? 'needs a human look' : 'below a must-have'}. No decision has been made.`, x.id);
      return { ok: true, message: 'Application received. A recruiter will review it; nothing is decided automatically.', id: x.id };
    }
    case 'ask': {
      const q = String(p.q ?? '').trim().toLowerCase(); if (!q) return { ok: false, reason: 'Type a question first.' };
      const hit = FAQ.find((f) => f.keys.some((k) => q.includes(k)));
      if (hit) { S.questions.push({ q: p.q, a: hit.a, by: user.id }); return { ok: true, answer: hit.a, source: 'Approved role information' }; }
      S.questions.push({ q: p.q, a: null, by: user.id }); log(S, user, 'ask', `Asked about the role: "${String(p.q).trim().slice(0, 100)}". No approved answer; passed to a recruiter.`);
      return { ok: true, answer: 'I only share approved role information, and I do not have an answer to that. I have passed your question to a recruiter.', source: null };
    }
    case 'shortlist': {
      const b = staffOnly('shortlist a candidate'); if (b) return b;
      if (a.stage !== 'applied') return { ok: false, reason: `${a.id} is ${STAGES[a.stage].toLowerCase()}, so it cannot be shortlisted.` };
      const over = a.screening.verdict !== 'meets'; const why = String(p.note ?? '').trim();
      if (over && why.length < 10) return { ok: false, reason: 'The agent did not recommend this. Add a note (at least 10 characters) to override its recommendation.' };
      a.stage = 'shortlisted'; if (over) a.override = `Shortlisted against the agent's recommendation: ${why}`; note(S, a, 'Your application has been shortlisted.');
      log(S, user, 'decision', `Shortlisted ${a.id} (${a.name}).${over ? ` Overrode the agent: ${why}` : ''}`, a.id);
      return { ok: true, message: `${a.name} shortlisted.${over ? ' Your override is recorded.' : ''}` };
    }
    case 'reject': {
      const b = staffOnly('reject a candidate'); if (b) return b;
      if (!REJECT_REASONS[p.reason]) return { ok: false, reason: 'Choose a reason. The candidate is told which one.' };
      if (['rejected', 'withdrawn', 'offer'].includes(a.stage) || a.erased) return { ok: false, reason: `${a.id} is already ${STAGES[a.stage].toLowerCase()}.` };
      const over = a.screening.verdict === 'meets' && p.reason === 'must-have'; const was = a.stage;
      for (const s of S.slots) if (s.takenBy === a.id && was === 'booked') s.takenBy = null;
      a.stage = 'rejected'; a.rejectReason = p.reason; a.slotId = was === 'booked' ? null : a.slotId; a.offered = [];
      note(S, a, `Update on your application: ${REJECT_REASONS[p.reason]}. Thank you for applying.`);
      const overrode = a.screening.verdict === 'meets' && p.reason !== 'filled';
      log(S, user, 'decision', `Rejected ${a.id} (${a.name}): ${REJECT_REASONS[p.reason]}.${overrode ? ' The agent had recommended a shortlist; the recruiter decided otherwise.' : ''}${over ? '' : ''}`, a.id);
      return { ok: true, message: `${a.name} told: ${REJECT_REASONS[p.reason].toLowerCase()}.` };
    }
    case 'offerSlots': {
      const b = staffOnly('offer interview slots'); if (b) return b;
      if (a.stage !== 'shortlisted' && a.stage !== 'invited') return { ok: false, reason: 'Shortlist the candidate before offering interview slots.' };
      const ids = (p.slotIds || []).filter((id) => S.slots.some((s) => s.id === id)); if (!ids.length || ids.length > 3) return { ok: false, reason: 'Offer between 1 and 3 slots.' };
      if (ids.some((id) => !slotFree(S.slots.find((s) => s.id === id)))) return { ok: false, reason: 'One of those slots is already booked.' };
      a.offered = ids; a.stage = 'invited'; note(S, a, `Choose an interview time: ${ids.map((i) => slotLabel(S, i)).join(', ')}.`);
      log(S, user, 'decision', `Offered ${a.name} ${ids.length} interview slot${ids.length === 1 ? '' : 's'}: ${ids.map((i) => slotLabel(S, i)).join(', ')}.`, a.id);
      return { ok: true, message: `Slots offered to ${a.name}.` };
    }
    case 'remind': {
      const b = staffOnly('send a reminder'); if (b) return b;
      if (a.stage !== 'invited' && a.stage !== 'booked') return { ok: false, reason: 'Reminders go to candidates with offered slots or a booked interview.' };
      note(S, a, a.stage === 'invited' ? 'Reminder: please choose an interview time.' : `Reminder: your interview is ${slotLabel(S, a.slotId)}.`);
      log(S, user, 'decision', `Sent a reminder to ${a.name}.`, a.id); return { ok: true, message: `Reminder sent to ${a.name}.` };
    }
    case 'book': {
      const mine = mineOf(S, user.id); if (user.type !== 'candidate' || !mine) return { ok: false, reason: 'You have no application.' };
      if (mine.stage !== 'invited') return { ok: false, reason: 'You have no interview slots to choose from.' };
      const s = S.slots.find((x) => x.id === p.slotId); if (!s || !mine.offered.includes(s.id)) return { ok: false, reason: 'That slot was not offered to you.' };
      if (!slotFree(s)) return { ok: false, reason: `Sorry, ${s.label} has just been taken. Please pick another time.` };
      s.takenBy = mine.id; mine.slotId = s.id; mine.stage = 'booked'; note(S, mine, `Interview booked: ${s.label}.`);
      log(S, user, 'book', `Booked the interview for ${s.label} (${mine.id}).`, mine.id);
      return { ok: true, message: `Interview booked for ${s.label}.` };
    }
    case 'reschedule': {
      const mine = mineOf(S, user.id); if (!mine || mine.stage !== 'booked') return { ok: false, reason: 'You have no booked interview to change.' };
      const was = slotLabel(S, mine.slotId); for (const s of S.slots) if (s.takenBy === mine.id) s.takenBy = null;
      mine.slotId = null; mine.stage = 'invited'; note(S, mine, `You cancelled ${was}. Choose another time.`);
      log(S, user, 'book', `Cancelled the booking for ${was} to reschedule (${mine.id}). The slot is free again.`, mine.id);
      return { ok: true, message: `${was} is free again. Choose another time.` };
    }
    case 'withdraw': {
      const mine = mineOf(S, user.id); if (!mine || ['rejected', 'withdrawn', 'offer'].includes(mine.stage)) return { ok: false, reason: 'There is nothing to withdraw.' };
      for (const s of S.slots) if (s.takenBy === mine.id) s.takenBy = null;
      mine.stage = 'withdrawn'; mine.offered = []; mine.slotId = null; note(S, mine, 'You withdrew your application.'); log(S, user, 'apply', `Withdrew the application (${mine.id}). Any booked slot was released.`, mine.id);
      return { ok: true, message: 'Application withdrawn. Any interview slot has been released.' };
    }
    case 'interviewed': {
      const b = staffOnly('mark an interview as done'); if (b) return b;
      if (a.stage !== 'booked') return { ok: false, reason: 'Only a booked interview can be marked as done.' };
      a.stage = 'interviewed'; log(S, user, 'decision', `Marked ${a.id} (${a.name}) as interviewed.`, a.id); return { ok: true, message: 'Marked as interviewed. The hiring manager can now give feedback.' };
    }
    case 'feedback': {
      if (user.type !== 'manager') return blocked(S, user, `${user.short} tried to give interview feedback. Only the hiring manager can.`);
      if (!a || a.stage !== 'interviewed') return { ok: false, reason: 'Feedback can be given once the interview is done.' };
      const score = Number(p.score), text = String(p.note ?? '').trim();
      if (!(score >= 1 && score <= 5) || !Number.isInteger(score)) return { ok: false, reason: 'Give a score from 1 to 5.' };
      if (text.length < 10) return { ok: false, reason: 'Add a note (at least 10 characters).' };
      a.feedback = { score, note: text, by: user.name }; log(S, user, 'feedback', `Gave ${a.id} (${a.name}) ${score} out of 5: ${text}`, a.id); return { ok: true, message: 'Feedback saved. The recruiter decides next.' };
    }
    case 'offer': {
      const b = staffOnly('make an offer'); if (b) return b;
      if (a.stage !== 'interviewed') return { ok: false, reason: 'Only an interviewed candidate can receive an offer.' };
      if (!a.feedback) return { ok: false, reason: 'The hiring manager has not given feedback yet.' };
      a.stage = 'offer'; note(S, a, 'Good news: we would like to offer you the role. We will be in touch.'); log(S, user, 'decision', `Made an offer to ${a.name} (${a.id}) after feedback of ${a.feedback.score} out of 5.`, a.id);
      return { ok: true, message: `Offer made to ${a.name}.` };
    }
    case 'erase': {
      const b = staffOnly('erase a candidate'); if (b) return b;
      if (a.erased) return { ok: false, reason: 'Already erased.' };
      if (String(p.confirm ?? '').trim() !== 'ERASE') return { ok: false, reason: 'Type ERASE to confirm. Erasing removes the candidate’s details and cannot be undone.' };
      const nm = a.name; for (const s of S.slots) if (s.takenBy === a.id) s.takenBy = null;
      Object.assign(a, { name: 'Erased candidate', email: '', form: { years: 0, rtw: '', shifts: [], forklift: '', cvName: '', cvSizeMb: 0, cvText: '' }, offered: [], slotId: null, erased: true, stage: a.stage === 'offer' ? 'offer' : 'withdrawn', timeline: [{ t: stamp(S), text: 'Details erased on request.' }], feedback: null, override: null });
      a.screening = { checks: [], extras: 0, verdict: 'erased', recommendation: 'Details erased.' };
      log(S, user, 'privacy', `Erased the details of ${a.id} (${nm}). Only this record remains.`, a.id); return { ok: true, message: `${a.id} erased.` };
    }
    default: return { ok: false, reason: 'Unknown action.' };
  }
}

// ---- guided walk-throughs
const NADIA = { name: 'Nadia Rahman', email: 'nadia.rahman@example.test', years: 3, rtw: 'yes', shifts: ['Days', 'Evenings'], forklift: 'no', cvName: 'Nadia-Rahman-CV.pdf', cvSizeMb: 0.6, cvText: 'Shift supervisor for three years, leading a team of 8. Wrote the weekly rota and ran health and safety briefings.', consent: true };
export const SAMPLE_APPLICATION = NADIA;
export const SCENARIOS = [
  { id: 'apply', title: 'Apply from your phone', blurb: 'Clear checks, then a recruiter reviews.', steps: [
    { as: 'nadia', tab: 'mine', action: 'apply', payload: { ...NADIA, consent: false }, caption: 'Nadia applies from her phone. She has not agreed to how her data is used, so it will not go through.' },
    { as: 'nadia', tab: 'mine', action: 'apply', payload: NADIA, caption: 'With consent given and a valid CV, it is received. Nothing is decided automatically.' },
    { as: 'omar', tab: 'pipeline', select: '@nadia', caption: 'Omar, the recruiter, sees the agent’s check against each requirement, with the evidence it used.' },
  ] },
  { id: 'decide', title: 'Recruiters decide', blurb: 'The agent recommends. People decide, on record.', steps: [
    { as: 'omar', tab: 'pipeline', select: 'A-104', caption: 'Aiden says he has four years supervising, but his CV never mentions it. The agent flags it for a human look instead of guessing.' },
    { as: 'omar', tab: 'pipeline', select: 'A-103', action: 'shortlist', payload: { id: 'A-103' }, caption: 'Omar tries to shortlist Jo, who has one year supervising. Below a must-have, so he is asked for a reason.' },
    { as: 'omar', tab: 'pipeline', select: 'A-103', action: 'shortlist', payload: { id: 'A-103', note: 'Acting team lead for a year, strong references.' }, caption: 'With a note, he can override the agent. The override is recorded.' },
    { as: 'omar', tab: 'pipeline', select: 'A-102', action: 'reject', payload: { id: 'A-102', reason: 'filled' }, caption: 'He closes Marcus’s application because the position is filled. The candidate is told the reason.' },
  ] },
  { id: 'slots', title: 'Interview slots', blurb: 'Offer times, book without double-booking.', steps: [
    { as: 'nadia', tab: 'mine', action: 'apply', payload: NADIA, caption: 'Nadia applies and meets every must-have.' },
    { as: 'omar', tab: 'pipeline', select: '@nadia', action: 'shortlist', payload: { id: '@nadia' }, caption: 'Omar shortlists her.' },
    { as: 'omar', tab: 'pipeline', select: '@nadia', action: 'offerSlots', payload: { id: '@nadia', slotIds: ['s1', 's2'] }, caption: 'He offers two slots from his calendar. Tariq was also offered the 10:00 slot.' },
    { as: 'tariq', tab: 'mine', action: 'book', payload: { slotId: 's1' }, caption: 'Tariq books the 10:00 slot first.' },
    { as: 'nadia', tab: 'mine', action: 'book', payload: { slotId: 's1' }, caption: 'Nadia tries the same slot. It is taken, so she is asked to pick another.' },
    { as: 'nadia', tab: 'mine', action: 'book', payload: { slotId: 's2' }, caption: 'She books 11:00 instead. Nobody is double-booked.' },
  ] },
  { id: 'manager', title: 'Hiring manager view', blurb: 'Feedback in, offer decided by the recruiter.', steps: [
    { as: 'elena', tab: 'pipeline', select: 'A-106', caption: 'Elena sees only shortlisted candidates and beyond, without their email addresses.' },
    { as: 'elena', tab: 'pipeline', select: 'A-104', action: 'shortlist', payload: { id: 'A-104' }, caption: 'She tries to shortlist a candidate herself. That is the recruiter’s decision.' },
    { as: 'elena', tab: 'pipeline', select: 'A-106', action: 'feedback', payload: { id: 'A-106', score: 4, note: 'Strong on rota planning and calm under pressure.' }, caption: 'She gives interview feedback on Lena.' },
    { as: 'omar', tab: 'pipeline', select: 'A-106', action: 'offer', payload: { id: 'A-106' }, caption: 'Omar can now make the offer, with the feedback on record.' },
  ] },
  { id: 'privacy', title: 'Privacy and control', blurb: 'Withdraw any time. Erase on request.', steps: [
    { as: 'tariq', tab: 'mine', action: 'withdraw', payload: {}, caption: 'Tariq withdraws his application. His interview slots are released.' },
    { as: 'omar', tab: 'pipeline', select: 'A-103', action: 'erase', payload: { id: 'A-103' }, caption: 'Omar is asked to erase Jo’s details. The system asks him to type ERASE first.' },
    { as: 'omar', tab: 'pipeline', select: 'A-103', action: 'erase', payload: { id: 'A-103', confirm: 'ERASE' }, caption: 'Once confirmed, the name, email and CV are removed. Only a record that it happened remains.' },
  ] },
];
export function resolveId(S, id) { return typeof id === 'string' && id.startsWith('@') ? mineOf(S, id.slice(1))?.id : id; }
export function runStep(S, st) {
  if (!st.action) return { ok: true };
  const p = { ...(st.payload || {}) }; if (p.id) p.id = resolveId(S, p.id);
  return act(S, st.as, st.action, p);
}
