# Ed Apps prototype

A first working prototype of a district app with two modules:

- **K-6 math screening**: a short, read-aloud, no-timer screener whose wrong answers point to specific misconceptions.
- **6-12 reading support**: a teen-friendly reading check, reader profiles that explain *why* a student struggles, and supports for content-area teachers.

Both feed one **teacher dashboard** built around "what do I do this week?" before any data.

> **All data is synthetic.** Every student, teacher, school and score is generated from a fixed seed. There is no real student data, no sign-in and no privacy setup yet. Don't load real student data into this prototype.

## Run it

Requires Node 20 or newer.

```bash
npm install
npm run dev        # API on :3001, web app on http://localhost:5173 (hot reload)
```

Or build once and serve everything from one port:

```bash
npm start          # http://localhost:3001
```

Other commands: `npm test` (server tests), `npm run typecheck`.

Data lives in memory and resets when the server restarts (or `POST /api/reset`).

## A five-minute demo

1. **Dashboard as Mr. Chen (Grade 3).** Use the teacher menu at the top right to switch roles. Start with *This week*: screening progress, students not responding to intervention, flagged students with no group, and family reports due. The compliance tracker shows an example state rule pack.
2. **Open a flagged student.** The profile shows the next step first, then skill scores (fall marker vs. winter), the misconceptions behind wrong answers in plain words, attendance and minutes (fidelity), and a progress graph with goal and trend lines.
3. **Draft a family letter** from the profile, in English or Spanish. Edit it, print it, mark it sent. The compliance tracker updates.
4. **Save suggested groups** and **log a group session** in one tap from the dashboard.
5. **K-6 math screener.** Launch it from the dashboard, tap a student who hasn't tested, and take it. Try the Grade 1 class for dots and tens rods, Grade 5 for fraction number lines. Then go back to the dashboard and the student's winter result is there.
6. **Switch to Mr. Delgado (Grade 8 ELA).** 131 students across 5 periods, filtered to flagged readers, each with a reader profile (decoding, fluency, vocabulary or comprehension). Open *Cards for content teachers* for the one-line supports.
7. **6-12 reading check.** Pick a student, let them choose a topic, tap underlined words for meanings and word parts, answer six questions with the text still visible, then open the teacher view.
8. **Text support.** Paste a class reading (or use the sample) to get a reading-level estimate, key vocabulary with word parts, a summary and fill-in-the-blank checks the teacher must approve before sharing.

## What is real and what is a placeholder

| Area | In this prototype | In the product |
| --- | --- | --- |
| Students, scores, groups | Generated synthetic data (fixed seed) | Rostered from the district SIS via Clever, ClassLink or OneRoster |
| Math risk levels | Prototype cut scores (75% / 50% correct) | National norms and benchmark cut scores from a norming study |
| Math screener | 10-item fixed form per grade band, misconception-tagged distractors | Adaptive, normed item bank with K-1 teacher-led tasks |
| Reader profiles | Rule-based thresholds on four component scores | District-adjustable benchmarks from a validated diagnostic |
| Oral reading fluency | Synthetic scores only | Speech-scored read-aloud, confirmed by the teacher, bias-tested |
| Text support tool | Simple text rules (frequency, syllables, sentence position) | AI drafts, labeled, with teacher approval before students see anything |
| Read-aloud | The browser's built-in speech | Recorded human or high-quality voices, Spanish and more |
| Progress decision rule | 6+ weekly points, trend below goal line (as in the design doc) | Same default, with district-controlled settings |
| Storage, auth, privacy | In memory, no sign-in | FERPA/COPPA-compliant storage, SSO, role-based access, data agreements |

## Project layout

```
shared/types.ts            Types used by the server and the client
server/src/
  data/seed.ts             Synthetic data generator (teachers, classes, students, scores, groups)
  data/mathItems.ts        K-6 item bank, skills by grade band, lesson sequences
  data/passages.ts         Original teen passages, glossary, questions, reader profiles
  logic/                   Scoring, risk levels, progress trend rule, grouping, text analysis
  views.ts                 Dashboard, student profile, family letters, content-class cards
  app.ts                   Express API routes
server/test/               Vitest unit and API tests
client/src/
  pages/Dashboard.tsx      Teacher dashboard
  pages/MathScreener.tsx   Student-facing math screener
  pages/ReadingCheck.tsx   Student-facing reading check
  pages/TextSupport.tsx    Teacher text support tool
  components/              Progress graph, risk badges, student profile drawer, family letter
```

## Accessibility notes

Status colors always come with an icon and a label. Skill-map cells show the number as well as the shade. Charts have text descriptions, and the progress graph has a hover readout. The number line works with arrow keys. Text size, line spacing and read-aloud are on every reading screen.
