# Homeschool Transcript Maker

Makes a one-page high school transcript PDF with GPA and credits worked out. Free, runs in the browser, nothing is uploaded.

**Use it online:** https://yearbound.org/homeschool-transcript

![The transcript maker showing a finished transcript, its GPA and credits](docs/screenshot.png)

## Features

- Three steps: student details, courses by grade (9th to 12th), grading.
- Cumulative and per-year GPA, credits earned and projected credits.
- Standard, plus/minus (optional A+) or custom grade scales; unweighted or weighted GPA.
- Honors, AP, dual enrollment (footnoted with the college) and pass/fail courses; in-progress grades.
- Live preview of the exact page that downloads; real, selectable text in the PDF.
- Fits one US Letter page, shrinking body text from 9pt to 8pt; longer transcripts run to more pages with repeated headers and page numbers.
- A blank transcript template to fill in by hand.
- Saved in your browser as you type; keyboard and screen-reader friendly; works on a phone.

## How it works

- **GPA** = Σ(grade points × credits) ÷ Σ(credits) over courses with a letter grade. F counts; P, IP and pass/fail courses don't. All maths is in integer hundredths, rounded half-up once at the end. The cumulative GPA comes from every credit, not an average of yearly GPAs.
- **Scales.** Standard: A 90–100 = 4.0, B 80–89 = 3.0, C 70–79 = 2.0, D 60–69 = 1.0, F below 60 = 0.0. Plus/minus: A 93–100 = 4.0, A− 90–92 = 3.7, B+ 87–89 = 3.3, B 83–86 = 3.0, B− 80–82 = 2.7, C+ 77–79 = 2.3, C 73–76 = 2.0, C− 70–72 = 1.7, D+ 67–69 = 1.3, D 63–66 = 1.0, D− 60–62 = 0.7, F = 0.0 (a common split, not a standard; A+ 97–100 = 4.0 is optional). Custom: your own letters, cutoffs and points.
- **Weighted GPA**: Honors +0.5, AP +1.0, dual enrollment +0, +0.5 or +1.0 (your choice); no bonus on an F. The unweighted GPA always prints too.
- **Credits earned**: passing letter grades and P. In-progress (IP) credits show as projected.
- **School years** count back from the graduation year (June 2026 graduation: 12th grade is 2025–26).
- **Checks** before making the PDF: legal name, date of birth (before 9th grade starts), graduation month and year, parent name, at least one course, a title and grade for each course, a college for dual-enrollment courses, and no in-progress grades once graduated. Unusual ages and graduation dates that don't match the status are shown as notes.
- The grading key and what one credit means print on the transcript. It's a parent-issued record, signed by hand.
- The PDF uses the standard PDF fonts (Times and Helvetica). Characters they can't print (for example Chinese or Arabic names) are listed before you download.

## Templates

Prefer to typeset it yourself? There is a [Typst version](typst/) that adds up credits and GPA, and a [LaTeX version](latex/).

## Run it locally

Needs Node 20 or later.

```sh
npm install
npm run dev     # then open the URL it prints
npm test        # unit tests (Vitest)
npm run build   # static site in dist/
```

Also: `npm run lint`, `npm run typecheck`, `npm run format`.

## Privacy

Everything stays in your browser. What you type is saved in this browser's localStorage (key `yb.transcript.v1`) so it's there when you come back; "Start a new one" clears it. The PDF is made on your device. No accounts, no analytics, no cookies, no network requests.

## License

MIT. The Yearbound name and logo are not covered by the license.

## About

Made by Yearbound (https://yearbound.org), a homeschool planner and records app that's free to use for one child.

Other free tools: [GPA calculator](https://github.com/Year-bound/homeschool-gpa-calculator) · [Attendance sheet](https://github.com/Year-bound/homeschool-attendance-sheet) · [Schedule template](https://github.com/Year-bound/homeschool-schedule-template) · [Letter of intent](https://github.com/Year-bound/homeschool-letter-of-intent) · [Homeschool laws](https://github.com/Year-bound/homeschool-laws)
