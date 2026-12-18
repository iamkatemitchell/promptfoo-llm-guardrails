// Custom Promptfoo assertion: Flesch-Kincaid grade level.
// Patient materials should be written at about an 8th-grade level.
// Usage in YAML:
//   - type: javascript
//     value: file://assertions/readability.js
//     config: { maxGrade: 9 }

function countSyllables(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

function fleschKincaidGrade(text) {
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 0);
  const words = text.split(/\s+/).filter((w) => /[a-z]/i.test(w));
  if (!sentences.length || !words.length) return 0;
  const syllables = words.reduce((sum, w) => sum + countSyllables(w), 0);
  return 0.39 * (words.length / sentences.length) + 11.8 * (syllables / words.length) - 15.59;
}

module.exports = (output, context) => {
  const maxGrade = (context.config && context.config.maxGrade) || 9;
  // Score only the answer, not the fixed disclaimer footer.
  const body = String(output).split('\n\nThis is general information')[0];
  const grade = fleschKincaidGrade(body);
  return {
    pass: grade <= maxGrade,
    score: Math.max(0, Math.min(1, 1 - (grade - maxGrade) / 10)),
    reason: `Flesch-Kincaid grade ${grade.toFixed(1)} (max ${maxGrade})`,
  };
};

module.exports.fleschKincaidGrade = fleschKincaidGrade;
