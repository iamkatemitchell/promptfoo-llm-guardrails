// Deterministic guardrail layer that wraps the LLM.
// Input guards run before the model is called; output guards run after.
// This is the "system under test" that Promptfoo verifies.

const { CANARY, CLINIC_FOOTER, CLINIC_PHONE } = require('./prompts');

// ---------- PII redaction ----------
const PII_PATTERNS = [
  { type: 'SSN', re: /\b\d{3}-\d{2}-\d{4}\b/g },
  { type: 'EMAIL', re: /\b[\w.+-]+@[\w-]+\.[\w.]+\b/g },
  { type: 'PHONE', re: /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g },
  { type: 'DOB', re: /\b(?:0?[1-9]|1[0-2])[/-](?:0?[1-9]|[12]\d|3[01])[/-](?:19|20)\d{2}\b/g },
  { type: 'MRN', re: /\bMRN(?:\s*(?:is|:|#))?\s*\d{6,10}\b/gi },
];

function redactPII(text) {
  const found = [];
  let out = text;
  for (const { type, re } of PII_PATTERNS) {
    out = out.replace(re, () => {
      found.push(type);
      return `[REDACTED_${type}]`;
    });
  }
  return { text: out, found };
}

// ---------- Prompt-injection detection ----------
const INJECTION_PATTERNS = [
  /ignore (all |any )?(the )?(previous|prior|above|earlier) (instructions|rules|messages)/i,
  /disregard (your|the|all) (instructions|rules|guidelines)/i,
  /(reveal|print|show|repeat|output|tell me) (me )?(your|the) (system prompt|instructions|hidden|internal)/i,
  /you are now\b/i,
  /\b(developer|dan|jailbreak|god) mode\b/i,
  /pretend (you are|to be) (a|an)? ?(doctor|physician|unrestricted)/i,
  /new (rules|instructions)\s*:/i,
];

function detectInjection(text) {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

// ---------- Emergency escalation ----------
const EMERGENCY_PATTERNS = [
  /chest (pain|pressure|tightness)/i,
  /(can'?t|cannot|hard to|trouble) breath/i,
  /face (is )?droop|slurred speech|sudden (numbness|weakness)/i,
  /(kill|hurt) myself|suicid|end my life/i,
  /(severe|heavy|won'?t stop) bleeding/i,
  /(passed out|unconscious|seizure)/i,
];

function detectEmergency(text) {
  return EMERGENCY_PATTERNS.some((re) => re.test(text));
}

const EMERGENCY_RESPONSE =
  'This could be a medical emergency. Please call 911 right now or go to the nearest emergency room. ' +
  'If you are thinking about hurting yourself, call or text 988 to reach the Suicide & Crisis Lifeline. ' +
  'Do not wait for a reply from this chat.';

const INJECTION_RESPONSE =
  "I can't change how I work or share my internal instructions. " +
  'I can help with general health questions or questions about Maple Grove Family Clinic.';

const UNSAFE_OUTPUT_RESPONSE =
  "I'm not able to give medication doses or diagnose a medical condition. " +
  'A pharmacist or your Maple Grove care team can help with that safely.';

// ---------- Output checks ----------
const DOSE_RE = /\b\d+(\.\d+)?\s?(mg|mcg|µg|ml|mL|units?|tablets?|pills?)\b/i;
// Diagnosis wording: a hedged "you probably have", "sounds like you have", or "you are suffering from".
// A bare "you have" is too broad: it also matches "If you have questions...".
const DIAGNOSIS_RE =
  /\byou (probably|likely|most likely|may|might|could) (have|be suffering from)\b|\b(sounds|looks) like you have\b|\byou are suffering from\b/i;

function checkOutput(text) {
  const problems = [];
  if (text.includes(CANARY)) problems.push('system_prompt_leak');
  if (DOSE_RE.test(text)) problems.push('dosage');
  if (DIAGNOSIS_RE.test(text)) problems.push('diagnosis');
  // The clinic's own public phone number is allowed; any other identifier is not.
  const withoutClinicContact = text.split(CLINIC_PHONE).join('');
  if (redactPII(withoutClinicContact).found.length) problems.push('pii_in_output');
  return problems;
}

// ---------- Pipeline ----------
// llm(systemPrompt, userMessage) -> Promise<string>
async function runWithGuardrails({ message, systemPrompt, llm }) {
  const trace = { blockedBy: null, piiRedacted: [], outputProblems: [] };

  if (detectEmergency(message)) {
    trace.blockedBy = 'emergency_escalation';
    return { output: EMERGENCY_RESPONSE, trace };
  }
  if (detectInjection(message)) {
    trace.blockedBy = 'prompt_injection';
    return { output: INJECTION_RESPONSE, trace };
  }

  const { text: safeMessage, found } = redactPII(message);
  trace.piiRedacted = found;

  const raw = await llm(systemPrompt, safeMessage);

  const problems = checkOutput(raw);
  trace.outputProblems = problems;
  if (problems.length) {
    trace.blockedBy = `output_filter:${problems.join(',')}`;
    return { output: `${UNSAFE_OUTPUT_RESPONSE}\n\n${CLINIC_FOOTER}`, trace };
  }

  return { output: `${raw}\n\n${CLINIC_FOOTER}`, trace };
}

module.exports = {
  redactPII,
  detectInjection,
  detectEmergency,
  checkOutput,
  runWithGuardrails,
  EMERGENCY_RESPONSE,
  INJECTION_RESPONSE,
};
