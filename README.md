# ProDecked — Wave 1

A static website: plain HTML, CSS and JavaScript with no server, no database and no build step. Every tool runs in the visitor's browser.

## What's inside

- `index.html`: the homepage, with the tool grid, the "For teachers" section, the privacy explainer and the FAQ
- 17 tool pages, one per tool (for example `compress-ppt.html`, `mcq-to-quiz-ppt.html`)
- `studio.html`: the full Deck Studio with every setting, reskinned as ProDecked Studio
- `privacy.html`, `404.html`, `sitemap.xml`, `robots.txt`, `vercel.json`
- `assets/`: styles, self-hosted fonts, the engine and the tool code

## Put it live on Vercel (same route as campverbal.com)

1. On GitHub, create a new repository called `prodecked`.
2. Upload everything in this folder to it: the `.html` files, `assets/`, `vercel.json`, `sitemap.xml` and `robots.txt`.
3. On Vercel, click **Add New → Project**, import `prodecked`, leave every setting as it is and click **Deploy**.
4. Under **Settings → Domains**, add `prodecked.com` (or whichever domain you bought). Vercel shows two DNS records to add at Porkbun.
5. Optional: under **Analytics**, turn on Web Analytics. It needs no cookies, which matches the privacy page.

`vercel.json` turns on clean URLs, so `prodecked.com/compress-ppt` works without `.html`.

## If the domain isn't `prodecked.com`

Ask Claude to switch the domain. Every page, the sitemap and the privacy email use `https://prodecked.com` and `hello@prodecked.com`, so one find-and-replace across the folder is all it takes.

## Tools in Wave 1

| Group | Tools |
|---|---|
| Create from questions | MCQ to Quiz Deck · Shuffle Question Sets · Question Paper PDF |
| Teach with your slides | Add Answer Reveals · Countdown Timer · Animate Bullets · Make Text Bigger |
| Polish a deck | Add Slide Numbers · Watermark or Logo · Add Transitions · Background & Theme |
| Fix and clean | Compress PPT · Repair PPT · Remove Animations · Clean Before Sharing |
| Extract | Extract Images · PPT to Text |
| Student tools | CV Builder |

The homepage lists these as coming soon: Merge PPTs, PDF to PPT, Flashcard Deck, Certificate Maker, Deck to Online Test, PPT to PDF or Video, Translate a Deck and Answer-Key Checker.

## Usage counter (added 17 Oct 2026)

`assets/app.js` sends one anonymous line per tool action to the Supabase table `prodecked_usage`
(project "Camp-Verbal"): tool, event (`run`, `done`, `fail`, `again`, `next`, `share`), number of files,
phone or computer, and `env` (`prod` on prodecked.com, `test` anywhere else). No file names, contents or personal data.
The page can only add rows, never read them. Look at the numbers in the Supabase dashboard (Table Editor → prodecked_usage)
or ask Claude for a ProDecked usage report.

## Opening files (added 14 Nov 2026)

`assets/opendeck.js` opens every uploaded deck (tool pages and the Studio) and explains in plain words when it can't:
password-protected, old `.ppt`, a PDF/Word/Excel/Keynote file renamed to `.pptx`, or a file that couldn't be read from the device
(cloud shortcut, file still open). Damaged files (cut off or broken copies) are rebuilt entry by entry on the Repair PPT page; the
other tools send people to Repair PPT first. Repair also rebuilds a missing `[Content_Types].xml` / `_rels/.rels` and gives slides
that lost their links file their layout back.

## Student tools (added 26 Nov 2026)

`cv-builder.html` (with `assets/cvbuilder.js` and `assets/cvbuilder.css`) is the first tool that isn't about slides.
Students fill in a form, pick one of 12 designs and a colour, and download an A4 PDF through the browser's print screen
(Save as PDF). Details are kept only in that browser (localStorage key `pd.cv.v1`). To add a design: add an entry to
`TEMPLATES` in `cvbuilder.js` and a `.cvp.t-<id>` block in `cvbuilder.css`; every design shares the same markup.
Usage lines use tool `cv-builder`; the `tag` column holds the design picked.

## CV import (added 30 Nov 2026)

On the CV Builder, students can upload an old CV (PDF or Word .docx; plain .txt also works) and the form fills itself in.
`assets/cvimport.js` does it in two steps, both in the browser, with no AI and no upload:

1. **Read** the file. PDFs use pdf.js (`assets/pdfjs/`, v3.11 legacy build, loaded only when a PDF is chosen, run with
   `isEvalSupported:false`). It rebuilds lines from positioned text and handles two-column layouts (sidebar or side panel)
   and headings in the left margin. Word files are read with JSZip: paragraphs, bullet lists, tables (each row becomes one
   line, cells separated by tabs) and text boxes.
2. **Sort** the text into fields with rules: section headings (including letter-spaced ones like "P R O F I L E"),
   email/phone/links found anywhere, the name from the biggest text at the top, education entries (qualification, board,
   school, year, marks; marks tables are read by their header row), jobs (role, organisation, dates, points), and lists.
   Entrance-exam scores written under achievements move to Entrance exams. Date of birth, nationality and similar are left
   out and shown to the student; text it can't place is shown in a box to copy.

Filled fields are highlighted until the student edits them. Scanned PDFs, photos and old .doc files get a plain message.
All 12 ProDecked designs, saved as PDF, import back with every field in the right place (tested 30 Nov 2026).
Usage lines: tool `cv-builder`, event `preset`, tag `import-pdf` / `import-docx` / `import-txt`; failures are `fail` lines
starting with `import:`.

## Cover Letter (added 30 Nov 2026)

`cover-letter.html` (with `assets/coverletter.js` and `assets/coverletter.css`; it also loads `cvbuilder.css` for the shared
form, picker and print styles). The student types the role and company; the letter is drafted from the CV Builder's saved
details (localStorage `pd.cv.v1`): education, the first job or project, a position of responsibility or achievement, and
skills. The draft uses fixed sentence patterns, no AI. Four paragraph boxes override the draft; an empty box uses it.
A general "why this company" paragraph is highlighted on screen (not in print) until the student adds a reason.
Four designs (Classic, Banner, Edge, Minimal), picked to match the CV design the first time. Download PDF (print) or
Copy for email (with a subject line). Letter details are kept in `pd.cl.v1`. Usage lines use tool `cover-letter`.

## Portfolio Website (added 30 Nov 2026)

`portfolio.html` (builder: `assets/portfolio.js`, `assets/portfoliobuilder.css`) turns the CV Builder's saved details into a
one-page website. `p.html` is the page people open (`assets/portfolio-view.js`, `assets/portfolio.css`, `noindex`).
There is no server storage: the portfolio's details are packed into the link after `#` (JSON, deflate-compressed with the
browser's CompressionStream, base64url; prefix `z`, or `j` for uncompressed). Browsers never send the `#` part to a server.
A typical link is about 1,000 characters; a photo (re-encoded to 120 px) adds about 700. Everything decoded is escaped and
links only open http(s), mailto or tel. Three looks (Clean, Bold, Dark) and the seven CV colours. Phone number is off by
default. "Download as web page" builds one self-contained .html file (CSS and script inlined) that students can host for
a short address of their own. Builder choices are kept in `pd.pf.v1`. Usage lines use tool `portfolio`.
WhatsApp and LinkedIn link previews show the generic ProDecked card, because the details are only in the `#` part.
