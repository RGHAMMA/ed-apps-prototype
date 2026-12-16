# Ed Apps

One dashboard for every score a district already has. Ed Apps pulls MAP Growth, Star, i-Ready, mCLASS (DIBELS 8) and Amira results, plus the SIS roster, into one uncluttered view for teachers and admins.

This repo has two parts:

- **The data dashboard** (the product we sell, at `/`): sign-in, roster and assessment imports with student matching, a teacher class view, student score timelines, a school overview, a data status page and an access log.
- **The original prototype** (at `/prototype`): K-6 math screener, 6-12 reading check, text support and an MTSS dashboard, all on synthetic data.

## Run the demo

Requires Node 22.5 or newer.

```bash
npm install
npm run dev        # API on :3001, web app on http://localhost:5173 (hot reload)
# or
npm run demo       # build once and serve everything on http://localhost:3001
```

Both load a **made-up sample district** (Oak Elementary and Ridge Middle, 135 students, fall results from all five programs) and turn on demo sign-in, where you pick a person to sign in as. Try:

1. **Wei Chen (teacher):** goes straight to Grade 3. Every program side by side, with filters for *below benchmark on any test* and *tests disagree*. Click a student for their full timeline.
2. **Marcus Bell (principal):** the school overview, by grade and test.
3. **Dana Ortiz (district admin):** the Data page. Upload the winter files from `sample-data/winter/` to try the import review: each file has a row or two that won't match on its own.

Data is in memory unless `DATA_DIR` is set. Regenerate the sample files with `npm run sample-files`.

**Never use demo sign-in or sample data with real students.** To run a pilot, see [docs/deploy-ubuntu.md](docs/deploy-ubuntu.md) and [docs/privacy-and-security.md](docs/privacy-and-security.md).

## How data gets in

| Source | File | How it's matched |
| --- | --- | --- |
| Roster | OneRoster CSV (orgs, users, classes, enrollments, demographics) from the SIS or ClassLink | Defines students, staff, classes |
| MAP Growth | Comprehensive or Combined Data File from the Data Export Scheduler | State ID, then student ID, then name plus birth date or grade |
| Star | Star data export | Same |
| i-Ready | Diagnostic results export | Same |
| mCLASS | DIBELS 8 benchmark export | Same |
| Amira | Benchmark export | Same |

The program is detected from the column names. Each field can be re-mapped on the review screen, and the mapping is remembered. Rows matched by hand teach the app that program's student ID for next time. Column names for mCLASS and Amira are best guesses until we see a real district export.

Levels (on track, some risk, high risk) use each program's own benchmark label where the file has one (Star benchmark categories, i-Ready relative placement, DIBELS composite levels). Otherwise they use national percentile: below 20th is high risk, below 40th is some risk. Scores are never converted between programs.

## Project layout (data dashboard)

```
shared/connect.ts               Types shared by server and client
server/src/connect/
  db.ts                         SQLite schema (Node's built-in node:sqlite)
  auth.ts                       Google/Microsoft sign-in, sessions, roles
  roster.ts                     OneRoster CSV import
  sources.ts                    Per-program column aliases, detection, level rules
  imports.ts                    Upload, match, review, commit
  views.ts                      Class view, student profile, overview, data status (all scoped by role)
  routes.ts                     /api/v1 routes
  sampleData.ts                 Sample district generator
client/src/connect/             Dashboard pages
deploy/, Dockerfile             Ubuntu server setup
sample-data/                    Sample export files
```

# The original prototype

## A five-minute demo of the prototype

Open `/prototype`.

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
