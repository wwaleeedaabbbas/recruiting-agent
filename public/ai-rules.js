// What the page will accept from the AI. It can point at evidence; it can never change a result or a decision.
const flat = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

export function cvReading(result, cvText, requirementIds) {
  const cv = flat(cvText); const seen = new Set();
  const evidence = (Array.isArray(result?.evidence) ? result.evidence : [])
    .map((e) => ({ id: String(e?.id), quote: String(e?.quote ?? '').trim().slice(0, 200) }))
    .filter((e) => requirementIds.includes(e.id) && e.quote.length >= 4 && cv.includes(flat(e.quote)) && !seen.has(e.id) && seen.add(e.id));
  const questions = (Array.isArray(result?.questions) ? result.questions : []).map((q) => String(q).slice(0, 160)).filter(Boolean).slice(0, 3);
  return { summary: String(result?.summary ?? '').slice(0, 240), evidence, questions };
}

// the model only picks which approved entry answers; the words shown are always the approved ones
export const faqPick = (result, faq) => faq.find((f) => f.id === result?.id) || null;
