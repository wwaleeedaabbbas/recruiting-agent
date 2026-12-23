# Recruiting agent demo

Interactive workflow demo for the **Recruiting Agent** service by [Pixel AI Solutions](https://pixelaisolutions.com).
It is linked from the Services page next to the overview video.

## What it shows

A hiring process for a fictional employer, **Harrow Logistics**, hiring a Warehouse Operations Supervisor. Four people: two candidates, a recruiter and a hiring manager.
The sample date is fixed at 1 Dec 2026.

- **Apply from a phone-sized form** with checks on every field, the CV file (pdf or docx, up to 5 MB), the CV summary and consent
- **Explicit requirements**: three must-haves and three nice-to-haves. The agent checks each one and shows the **evidence** it used (an answer, or a phrase found in the CV)
- **Flags for a human look**: for example, 4 years of supervising stated but never mentioned in the CV
- **The agent never decides**: it recommends. Only the recruiter shortlists, rejects, offers or erases. Shortlisting against the recommendation needs a written override, which is recorded
- **Rejections** need a reason, and the candidate is told which one
- **Interview slots** offered from the recruiter's calendar (1 to 3), booked by the candidate, with no double-booking, a reminder, and rescheduling that frees the slot
- **Hiring manager role**: sees shortlisted candidates and later, without email addresses, gives interview feedback, and cannot decide. An offer needs that feedback first
- **Approved role information** only: pay, shifts, location and process questions are answered from fixed text, and anything else goes to a recruiter
- **Privacy**: candidates can withdraw at any time (their slot is released), and the recruiter can erase a candidate's details after typing `ERASE`; only a record of the erasure remains
- **Record of everything**, and a candidate timeline showing only what they should see
- **Brand colour** switcher

Five guided walk-throughs play real actions through the same rules as a click.

## What it is not

Fixed rules on invented data. The checks use simple word matching, not a language model. No email, calendar or CV file is real, nothing is stored, and there is no server. Nothing leaves the browser.
A live recruiting agent uses your roles, requirements, calendar, interview process and employer brand, and can use a language model to extract CV details with the same review steps.

## Run it

```sh
npm test        # engine tests (Node 20+)
npm start       # http://127.0.0.1:5180  (set PORT to change)
```

No dependencies and no build step. The site is the `public/` folder; `vercel.json` tells Vercel to serve it as plain static files.

## Files

| File | Purpose |
| --- | --- |
| `public/engine.js` | Application checks, screening with evidence, stages, overrides, slots, feedback, privacy, record, walk-throughs |
| `public/app.js` | Builds the page with safe DOM calls (typed text is never inserted as HTML) |
| `public/index.html`, `public/styles.css` | The page, in the Pixel AI Solutions style |
| `tests/engine.test.mjs` | Checks screening, validation, overrides, role limits, booking, double-booking, rescheduling, feedback, privacy and every walk-through |
| `scripts/dev-server.mjs` | Local preview server only |

## AI setup

Providers are tried in this order: Claude on AWS Bedrock, then OpenRouter, then Google Gemini. With none configured, the demo runs on its built-in rules.

Set these in Vercel (Project, Settings, Environment Variables), or in a git-ignored `.env.local` for `node scripts/dev-server.mjs` (run `npm install` first):

- `AWS_BEARER_TOKEN_BEDROCK` (a Bedrock API key), or `BEDROCK_AWS_ACCESS_KEY_ID` and `BEDROCK_AWS_SECRET_ACCESS_KEY` (Vercel reserves the plain `AWS_` names)
- optional: `BEDROCK_REGION` (default `us-east-1`), `BEDROCK_MODEL_ID` (default `global.anthropic.claude-opus-5-6`), `BEDROCK_EFFORT` (default `low`)
- `OPENROUTER_API_KEY` (optional `OPENROUTER_MODEL`)
- `GEMINI_API_KEY` (optional `GEMINI_MODEL`)

In the AWS console, enable access to the model. Claude Opus 5.6 also needs Bedrock data retention turned on (30 days); if you need zero retention, set `BEDROCK_MODEL_ID=global.anthropic.claude-opus-5-5`.

`AI_MOCK=1` runs with canned AI answers for testing. Redeploy after changing variables.

