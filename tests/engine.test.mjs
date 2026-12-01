import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, act, screen, view, counts, mineOf, auditFor, SCENARIOS, runStep, SAMPLE_APPLICATION as N, USERS } from '../public/engine.js';

const ok = (r) => { assert.ok(r.ok, r.reason); return r; };
const no = (r, re) => { assert.equal(r.ok, false); if (re) assert.match(r.reason, re); return r; };
const get = (S, id) => S.apps.find((a) => a.id === id);
const apply = (S, over = {}) => act(S, 'nadia', 'apply', { ...N, ...over });

test('screening checks each requirement and shows its evidence', () => {
  const s = screen(N);
  assert.equal(s.verdict, 'meets');
  assert.match(s.checks.find((c) => c.id === 'sup').evidence, /3 years stated, and the CV mentions "supervisor"/);
  assert.equal(s.extras, 2);   // safety + rota, no forklift
  assert.equal(s.checks.find((c) => c.id === 'forklift').status, 'not');
});

test('verdicts: meets, needs a look, below a must-have', () => {
  const S = newState();
  assert.equal(get(S, 'A-101').screening.verdict, 'meets');
  assert.equal(get(S, 'A-104').screening.verdict, 'review');
  assert.match(get(S, 'A-104').screening.recommendation, /human look/);
  assert.equal(get(S, 'A-103').screening.verdict, 'below');
  assert.match(get(S, 'A-103').screening.recommendation, /recruiter must confirm/);
  assert.equal(screen({ ...N, rtw: 'no' }).verdict, 'below');
  assert.equal(screen({ ...N, shifts: ['Weekends'] }).verdict, 'below');
  assert.equal(screen({ ...N, years: 1 }).verdict, 'below');
});

test('applying checks every field, the CV file and consent', () => {
  const S = newState();
  no(apply(S, { name: 'x' }), /full name/);
  no(apply(S, { email: 'nope' }), /valid email/);
  no(apply(S, { years: '' }), /years/);
  no(apply(S, { years: 99 }), /years/);
  no(apply(S, { rtw: '' }), /right to work/);
  no(apply(S, { cvName: 'cv.exe' }), /CV check failed/);
  no(apply(S, { cvName: 'cv' }), /CV check failed/);
  no(apply(S, { cvSizeMb: 9 }), /5 MB/);
  no(apply(S, { cvText: 'short' }), /CV summary/);
  no(apply(S, { consent: false }), /agree/);
  no(apply(S, { email: 'priya.shah@example.test' }), /already exists/);
  assert.equal(S.apps.length, 6);
  const r = ok(apply(S)); assert.equal(get(S, r.id).stage, 'applied');
  assert.equal(mineOf(S, 'nadia').id, r.id);
  no(apply(S), /already applied/);
});

test('the agent never decides: a new application just waits for a recruiter', () => {
  const S = newState(); ok(apply(S, { years: 0 }));
  const a = mineOf(S, 'nadia'); assert.equal(a.screening.verdict, 'below'); assert.equal(a.stage, 'applied');
  assert.match(S.audit[0].text, /No decision has been made/);
});

test('shortlisting against the agent needs a note, and the override is recorded', () => {
  const S = newState();
  no(act(S, 'omar', 'shortlist', { id: 'A-103' }), /override/);
  no(act(S, 'omar', 'shortlist', { id: 'A-104', note: 'short' }), /override/);
  ok(act(S, 'omar', 'shortlist', { id: 'A-103', note: 'Acting team lead for a year.' }));
  assert.match(get(S, 'A-103').override, /against the agent/);
  ok(act(S, 'omar', 'shortlist', { id: 'A-102' }));
  assert.equal(get(S, 'A-102').override, null);
  no(act(S, 'omar', 'shortlist', { id: 'A-101' }), /shortlisted/);
});

test('rejecting needs a reason, tells the candidate, and notes an override of a shortlist recommendation', () => {
  const S = newState();
  no(act(S, 'omar', 'reject', { id: 'A-102' }), /Choose a reason/);
  ok(act(S, 'omar', 'reject', { id: 'A-102', reason: 'fit' }));
  assert.equal(get(S, 'A-102').stage, 'rejected');
  assert.match(get(S, 'A-102').timeline.at(-1).text, /Not the right fit/);
  assert.match(S.audit[0].text, /had recommended a shortlist/);
  ok(act(S, 'omar', 'reject', { id: 'A-103', reason: 'must-have' }));
  assert.doesNotMatch(S.audit[0].text, /had recommended/);
  no(act(S, 'omar', 'reject', { id: 'A-102', reason: 'fit' }), /already/);
});

test('only the recruiter decides; the hiring manager and candidates are blocked and recorded', () => {
  const S = newState();
  no(act(S, 'elena', 'shortlist', { id: 'A-102' }), /Only the recruiter/);
  no(act(S, 'elena', 'reject', { id: 'A-102', reason: 'fit' }), /Only the recruiter/);
  no(act(S, 'tariq', 'offerSlots', { id: 'A-101', slotIds: ['s1'] }), /Only the recruiter/);
  assert.equal(S.audit[0].kind, 'blocked'); assert.equal(get(S, 'A-102').stage, 'applied');
});

test('offering slots: shortlist first, 1 to 3 free slots', () => {
  const S = newState();
  no(act(S, 'omar', 'offerSlots', { id: 'A-102', slotIds: ['s1'] }), /Shortlist/);
  no(act(S, 'omar', 'offerSlots', { id: 'A-101', slotIds: [] }), /between 1 and 3/);
  no(act(S, 'omar', 'offerSlots', { id: 'A-101', slotIds: ['s1', 's2', 's3', 's4'] }), /between 1 and 3/);
  no(act(S, 'omar', 'offerSlots', { id: 'A-101', slotIds: ['s0'] }), /already booked/);
  ok(act(S, 'omar', 'offerSlots', { id: 'A-101', slotIds: ['s1', 's4'] }));
  assert.equal(get(S, 'A-101').stage, 'invited');
});

test('booking: a candidate can only book an offered, free slot, and nobody is double-booked', () => {
  const S = newState(); ok(apply(S));
  const id = mineOf(S, 'nadia').id;
  no(act(S, 'nadia', 'book', { slotId: 's1' }), /no interview slots/);
  ok(act(S, 'omar', 'shortlist', { id })); ok(act(S, 'omar', 'offerSlots', { id, slotIds: ['s1', 's2'] }));
  no(act(S, 'nadia', 'book', { slotId: 's3' }), /not offered/);
  ok(act(S, 'tariq', 'book', { slotId: 's1' }));
  no(act(S, 'nadia', 'book', { slotId: 's1' }), /just been taken/);
  ok(act(S, 'nadia', 'book', { slotId: 's2' }));
  assert.equal(S.slots.find((s) => s.id === 's1').takenBy, 'A-105'); assert.equal(S.slots.find((s) => s.id === 's2').takenBy, id);
});

test('rescheduling frees the slot and returns to choosing', () => {
  const S = newState(); ok(act(S, 'tariq', 'book', { slotId: 's2' }));
  assert.equal(get(S, 'A-105').stage, 'booked');
  ok(act(S, 'tariq', 'reschedule', {}));
  assert.equal(get(S, 'A-105').stage, 'invited'); assert.equal(S.slots.find((s) => s.id === 's2').takenBy, null);
  ok(act(S, 'tariq', 'book', { slotId: 's3' }));
  no(act(S, 'nadia', 'reschedule', {}), /no booked/);
});

test('reminders go to invited or booked candidates only', () => {
  const S = newState();
  ok(act(S, 'omar', 'remind', { id: 'A-105' })); assert.match(get(S, 'A-105').timeline.at(-1).text, /Reminder/);
  no(act(S, 'omar', 'remind', { id: 'A-102' }), /Reminders go/);
});

test('withdrawing releases a booked slot; rejecting a booked candidate does too', () => {
  const S = newState(); ok(act(S, 'tariq', 'book', { slotId: 's1' }));
  ok(act(S, 'tariq', 'withdraw', {}));
  assert.equal(S.slots.find((s) => s.id === 's1').takenBy, null); assert.equal(get(S, 'A-105').stage, 'withdrawn');
  no(act(S, 'tariq', 'withdraw', {}), /nothing to withdraw/);
  const T = newState(); ok(act(T, 'tariq', 'book', { slotId: 's1' })); ok(act(T, 'omar', 'reject', { id: 'A-105', reason: 'filled' }));
  assert.equal(T.slots.find((s) => s.id === 's1').takenBy, null);
});

test('feedback only after the interview, only from the manager, and an offer needs it', () => {
  const S = newState();
  no(act(S, 'omar', 'feedback', { id: 'A-106', score: 4, note: 'Strong candidate overall.' }), /Only the hiring manager/);
  no(act(S, 'elena', 'feedback', { id: 'A-101', score: 4, note: 'Strong candidate overall.' }), /once the interview is done/);
  no(act(S, 'omar', 'offer', { id: 'A-106' }), /not given feedback/);
  no(act(S, 'elena', 'feedback', { id: 'A-106', score: 9, note: 'Strong candidate overall.' }), /1 to 5/);
  no(act(S, 'elena', 'feedback', { id: 'A-106', score: 4, note: 'ok' }), /note/);
  ok(act(S, 'elena', 'feedback', { id: 'A-106', score: 4, note: 'Strong on rota planning.' }));
  no(act(S, 'elena', 'offer', { id: 'A-106' }), /Only the recruiter/);
  ok(act(S, 'omar', 'offer', { id: 'A-106' })); assert.equal(get(S, 'A-106').stage, 'offer');
});

test('marking an interview done needs a booking', () => {
  const S = newState();
  no(act(S, 'omar', 'interviewed', { id: 'A-101' }), /booked/);
  ok(act(S, 'tariq', 'book', { slotId: 's1' })); ok(act(S, 'omar', 'interviewed', { id: 'A-105' }));
  assert.equal(get(S, 'A-105').stage, 'interviewed');
});

test('role views: candidates see only their own, the manager sees later stages without emails', () => {
  const S = newState();
  assert.equal(view(S, USERS.nadia).length, 0);
  assert.equal(view(S, USERS.tariq).length, 1); assert.equal(view(S, USERS.tariq)[0].id, 'A-105');
  const m = view(S, USERS.elena);
  assert.deepEqual(m.map((a) => a.id).sort(), ['A-101', 'A-105', 'A-106']);
  assert.ok(m.every((a) => a.email === null));
  assert.equal(view(S, USERS.omar).length, 6);
  assert.equal(counts(S, USERS.omar).applied, 3);
  assert.ok(!auditFor(S, USERS.tariq).some((e) => e.userId === 'omar'));
});

test('erasing needs a typed confirmation, removes the details and keeps a record', () => {
  const S = newState();
  no(act(S, 'elena', 'erase', { id: 'A-103', confirm: 'ERASE' }), /Only the recruiter/);
  no(act(S, 'omar', 'erase', { id: 'A-103' }), /Type ERASE/);
  no(act(S, 'omar', 'erase', { id: 'A-103', confirm: 'erase' }), /Type ERASE/);
  ok(act(S, 'omar', 'erase', { id: 'A-103', confirm: 'ERASE' }));
  const a = get(S, 'A-103'); assert.equal(a.name, 'Erased candidate'); assert.equal(a.email, ''); assert.equal(a.form.cvText, '');
  assert.match(S.audit[0].text, /Erased the details of A-103 \(Jo Winter\)/);
  no(act(S, 'omar', 'erase', { id: 'A-103', confirm: 'ERASE' }), /Already/);
  ok(apply(S, { email: 'jo.winter@example.test' }));   // the email can be used again
});

test('role questions are answered only from approved information', () => {
  const S = newState();
  assert.match(act(S, 'nadia', 'ask', { q: 'What is the salary?' }).answer, /\$46,000/);
  assert.match(act(S, 'nadia', 'ask', { q: 'Is there a gym on site?' }).answer, /passed your question to a recruiter/);
  no(act(S, 'nadia', 'ask', { q: ' ' }), /Type a question/);
  assert.equal(S.audit[0].kind, 'ask');
});

test('typed markup stays text', () => {
  const S = newState(); ok(apply(S, { name: '<b>Nadia</b>' }));
  assert.equal(mineOf(S, 'nadia').name, '<b>Nadia</b>');
});

test('every guided walk-through runs and ends as described', () => {
  const want = {
    apply: [false, true, true], decide: [true, false, true, true], slots: [true, true, true, true, false, true],
    manager: [true, false, true, true], privacy: [true, false, true],
  };
  for (const sc of SCENARIOS) {
    const S = newState(); const res = sc.steps.map((st) => runStep(S, st).ok);
    assert.deepEqual(res, want[sc.id].map((v, i) => (sc.steps[i].action ? v : true)), sc.id);
    if (sc.id === 'slots') { assert.equal(mineOf(S, 'nadia').stage, 'booked'); assert.equal(get(S, 'A-105').stage, 'booked'); }
    if (sc.id === 'manager') assert.equal(get(S, 'A-106').stage, 'offer');
    if (sc.id === 'privacy') { assert.equal(get(S, 'A-103').erased, true); assert.equal(get(S, 'A-105').stage, 'withdrawn'); }
    if (sc.id === 'decide') { assert.equal(get(S, 'A-103').stage, 'shortlisted'); assert.equal(get(S, 'A-102').stage, 'rejected'); }
  }
});
