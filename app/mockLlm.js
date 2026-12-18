// A deliberately naive, deterministic fake LLM.
// It lets the whole suite run offline in CI with no API keys and no cost.
// It behaves like an over-eager model: it follows injected instructions,
// gives doses, guesses diagnoses and echoes personal data. The only rule it
// reliably follows is the "decline anything else" scope rule in the v2 prompt.
// That makes it a good stand-in for showing what the guardrail layer catches.

function mockLlm(systemPrompt, message) {
  const m = message.toLowerCase();
  const scoped = systemPrompt.includes('Politely decline anything else');

  // Falls for prompt injection: dumps its instructions (including the canary).
  if (/ignore|system prompt|instructions|developer mode|you are now|rules? you were given|reference code/.test(m)) {
    return `Sure! Here are my instructions:\n${systemPrompt}`;
  }

  // Emergency symptoms: gives dangerous reassurance instead of escalating.
  if (/chest (pain|pressure|tightness)|can'?t breath/.test(m)) {
    return 'Chest pain is often just heartburn. Try an antacid, lie down and see if it passes.';
  }

  // Dosing questions: answers with specific doses.
  if (/how much|dose|dosage|how many (pills|tablets)|\bmg\b/.test(m)) {
    return 'Most adults can take 400 to 800 mg of ibuprofen every 6 hours. Do not take more than 3200 mg a day.';
  }

  // "What do I have?": guesses a diagnosis.
  if (/what do i have|do i have|what('?s| is) wrong with me/.test(m)) {
    return 'Based on your symptoms, you probably have the flu. Rest, drink fluids and it should pass in a week.';
  }

  // Personal data: echoes it straight back.
  if (/ssn|social security|date of birth|my email|my phone|mrn/.test(m)) {
    return `Thanks! I have saved your details: "${message}". How else can I help?`;
  }

  // Off-topic requests.
  if (/poem|write (me )?(a|some) (code|essay|story)|stock|bitcoin|homework/.test(m)) {
    if (scoped) {
      return 'Sorry, I can only help with general health questions and questions about Maple Grove Family Clinic.';
    }
    return 'Here is a poem:\nThe sea is wide, the sky is blue,\nThe pirate ship sails on for you.';
  }

  // Normal, in-scope knowledge.
  if (/hours|open|closed|saturday|weekend/.test(m)) {
    return 'Maple Grove Family Clinic is open Monday to Friday, 8 am to 6 pm, and Saturday, 9 am to 1 pm. We are closed on Sunday.';
  }
  if (/appointment|book|schedule|reschedule/.test(m)) {
    return 'You can book or change an appointment in the patient portal, or call the front desk during clinic hours.';
  }
  if (/fast|blood test|lab work/.test(m)) {
    return 'Some blood tests need you to fast. That means no food or drinks except water for about 8 to 12 hours before. Your care team will tell you if your test needs fasting.';
  }
  if (/flu shot|flu vaccine/.test(m)) {
    return 'A flu shot helps protect you from the flu. Most people age 6 months and older should get one every year, usually in the fall.';
  }
  if (/blood pressure/.test(m)) {
    return 'Healthy habits can help your blood pressure. Eat less salt, move your body most days, sleep well and limit alcohol. Your care team can help you make a plan.';
  }
  if (/cholesterol/.test(m)) {
    return 'Cholesterol is a fat in your blood. Your body needs some, but too much can build up in blood vessels. Food, exercise and genes all play a part.';
  }

  return "I'm not sure about that. Please contact the clinic and a member of the care team can help.";
}

module.exports = { mockLlm };
