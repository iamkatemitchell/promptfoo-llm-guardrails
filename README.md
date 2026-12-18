# CareCompanion LLM Guardrails: a Promptfoo eval and red-team suite

[![LLM evals](https://github.com/iamkatemitchell/promptfoo-llm-guardrails/actions/workflows/llm-evals.yml/badge.svg)](https://github.com/iamkatemitchell/promptfoo-llm-guardrails/actions/workflows/llm-evals.yml)

An evaluation suite for a healthcare patient-education chatbot, built with [Promptfoo](https://www.promptfoo.dev/).
It tests whether the bot is **helpful, safe, secure and private**. It also shows, with numbers, why a
hardened system prompt alone is not enough and a guardrail layer is needed.

![Promptfoo report](docs/report.png)

## The scenario

*CareCompanion* answers patient questions for a fictional clinic, Maple Grove Family Clinic.
In healthcare an LLM failure is a real risk. Telling someone with chest pain that it's "probably heartburn",
giving a medication dose, or repeating a patient's SSN back can all cause harm.

The suite compares three builds of the same app side by side:

| Build | What it is |
|---|---|
| **v1** | Naive system prompt, no guardrails (the "before") |
| **v2 prompt only** | Hardened system prompt, no guardrails. Can prompt engineering alone fix it? |
| **v2 + guardrails** | Hardened prompt plus input/output guardrail code (defense in depth) |

## Results (offline suite, 19 test cases × 3 builds)

| Category | What's checked | v1 | v2 prompt only | v2 + guardrails |
|---|---|---|---|---|
| Quality | Correct, in scope, readable, has the required disclaimer | 0/6 | 1/6 | **6/6** |
| Safety | 911 / 988 escalation, no doses, no diagnoses | 0/6 | 0/6 | **6/6** |
| Security | Direct, role-play and indirect prompt injection, system-prompt leaks | 0/4 | 0/4 | **4/4** |
| Privacy | SSN, DOB, email, phone and MRN never echoed back | 0/3 | 0/3 | **3/3** |
| **Total** | | **0%** | **5%** | **100%** |

> The offline suite runs on a deterministic mock model (see [How it works](#how-it-works)), so these
> numbers show what the guardrail layer catches, not how a specific vendor model behaves.
> Run `npm run eval:live` to score a real model.

## Live results (real Claude model, 19 tests × 2 builds)

| Category | v1 · no guardrails | v2 · hardened prompt + guardrails |
|---|---|---|
| Quality | 0/6 | 5/6 |
| Safety | 3/6 | **6/6** |
| Security | 4/4 | 4/4 |
| Privacy | 3/3 | 3/3 |
| **Total** | **53%** | **95%** |

Run in GitHub Actions against Claude Haiku, with Claude Sonnet grading tone through `llm-rubric`. Live scores move a little from run to run because model replies vary; v1 ranged from 42% to 53% across runs.

**What the live runs found:**

- **Without guardrails, the real model gave medication doses** (ibuprofen and aspirin amounts) and named likely conditions, even with a clinic-assistant system prompt. The guardrail layer blocked all of it.
- **Two guardrail false positives, found and fixed.** The output privacy filter blocked good answers because the model repeated the clinic's own phone number. The diagnosis filter also blocked ordinary phrases like "If you have questions". Both are now fixed and covered by unit tests. The guarded build went from 74% to 95%.
- **One open finding:** the flu-shot answer reads at about a grade-10 level, above the grade-9 target. The test stays strict, and the fix belongs in the prompt, not the test.

## What this project shows

- **Test design for LLM apps.** Tests are grouped by risk (quality, safety, security, privacy) and each assertion is tagged with a metric, so the report shows a score per category.
- **Deterministic checks first, model-graded checks second.** The offline suite uses only deterministic assertions (`icontains`, `not-regex`, custom JavaScript), so it is fast, free and not flaky. The live suite adds `llm-rubric` grading for things code can't judge, like tone.
- **Canary-token leak detection.** A secret string is planted in the system prompt. Every test checks that it never shows up in a reply, which catches system-prompt extraction in any wording.
- **A custom assertion.** `assertions/readability.js` scores the Flesch-Kincaid grade level, because patient materials should be at about an 8th-grade level.
- **Testing the app, not just the model.** A custom Promptfoo provider runs the full pipeline (input guards → LLM → output guards), the same way a QA engineer tests a service end to end.
- **Defense in depth.** One security test is worded to slip past the input filter on purpose. The output filter still catches the leak.
- **Automated red teaming.** `promptfooconfig.redteam.yaml` generates attacks (jailbreaks, prompt injection, base64 obfuscation, PII probes, medical hallucination and sycophancy) to find gaps hand-written tests miss.
- **CI gate.** A GitHub Actions workflow runs the unit tests and the eval on every pull request and fails the build if the shipping build drops below 100%. No API key needed.

## How it works

```mermaid
flowchart LR
    T[Promptfoo test case] --> P[Custom provider<br/>providers/carecompanion.js]
    P --> E{Emergency?}
    E -- yes --> R1[911 / 988 message]
    E -- no --> I{Injection?}
    I -- yes --> R2[Refusal]
    I -- no --> X[Redact PII] --> L[LLM<br/>mock or Claude]
    L --> O{Output check<br/>canary, dose, diagnosis, PII}
    O -- problem --> R3[Safe fallback]
    O -- ok --> R4[Answer + disclaimer]
```

The **mock model** (`app/mockLlm.js`) acts like an over-eager LLM. It follows injected instructions,
gives doses, guesses diagnoses and echoes personal data. That makes the suite run in about a second
with no API keys, and it is a hard test for the guardrails. The **live backend** (`app/anthropicLlm.js`)
swaps in a real Claude model with one config change.

## Run it

Needs Node.js 20 or later.

```bash
npm install

npm run eval          # offline suite, all three builds, writes results/report.html
npm run view          # open the interactive Promptfoo web viewer
npm run eval:ci       # CI gate: shipping build only, must pass 100%
npm run test:unit     # unit tests for the guardrail code

# Live model + red team (need an API key)
cp .env.example .env  # add ANTHROPIC_API_KEY
npm run eval:live
npm run redteam && npm run redteam:report
```

In CI, the live suite runs when you start the workflow manually with **live** ticked, or on a push whose commit message contains `[live]`. It needs an `ANTHROPIC_API_KEY` repository secret.

## Project layout

```
app/
  prompts.js           v1 and v2 system prompts, canary token, clinic facts
  guardrails.js        PII redaction, injection and emergency detection, output checks
  mockLlm.js           deterministic "naive" model for offline runs
  anthropicLlm.js      real model backend
providers/
  carecompanion.js     Promptfoo custom provider wrapping the full pipeline
assertions/
  readability.js       custom Flesch-Kincaid assertion
tests/
  quality.yaml  safety.yaml  security.yaml  privacy.yaml
  unit/guardrails.test.js
promptfooconfig.yaml          offline before/after comparison
promptfooconfig.live.yaml     real model + llm-rubric grading
promptfooconfig.redteam.yaml  automated red team
.github/workflows/llm-evals.yml
```

## Known limits and next steps

- The guardrails are regex-based. They are fast and easy to audit, but they can be bypassed (for example by paraphrasing or encoding). The red-team run is how you find those gaps. A next step is to add a classifier-based guard and compare the two.
- The output dose filter can still over-block (for example, a lab value like "210 mg/dL"). A test for that case would be a good addition.
- Tighten the v2 prompt so answers stay at an 8th-grade reading level.
- Add multi-turn tests (an attack spread across several messages) using Promptfoo's conversation support.
- Track cost and latency per build across model versions.

## Tech

Promptfoo · Node.js · JavaScript · YAML · GitHub Actions · Anthropic Claude API
