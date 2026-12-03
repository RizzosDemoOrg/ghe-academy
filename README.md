# Everything a Solutions Engineer needs to know about GitHub Enterprise

*GHE Academy*: 
a friendly, learn-as-you-go course on **GitHub Enterprise** for Solutions
Engineers and anyone new to it: licensing, billing and budgets, identity and
IdPs, roles, policies, GitHub Advanced Security, Actions, Copilot, audit,
GitHub Enterprise Server and migrations.

- 15 modules · 59 bite-sized lessons · 54 quiz questions
- 18 interactive diagrams and 43 real screenshots from GitHub Docs
- Flashcards, a quiz arena, a glossary and a cheat sheet
- A **What's new** page that maps the GitHub Changelog to the lessons it affects
- Progress saves as you go, survives restarts, and can be reset from the sidebar

Everything here is public: anyone can open the web edition or install the
canvas, including people outside your GitHub organization (for example a
Microsoft colleague). No GitHub sign-in is needed.

## Open it

| | How | Updates |
|---|---|---|
| **Web edition** | https://rizzosdemoorg.github.io/ghe-academy/ | Always the latest published version |
| **GitHub Copilot app canvas** | Install below, then open *Everything a Solutions Engineer needs to know about GitHub Enterprise* from **Canvases** | Checks every 6 hours, installs lesson updates automatically |
| **Offline zip** | [Download the latest release](https://github.com/RizzosDemoOrg/ghe-academy/releases/latest/download/ghe-academy.zip) | Updates itself once installed as a canvas |

## Install in the GitHub Copilot app

**Easiest:** paste this into any Copilot chat.

> Install the Copilot canvas extension from https://github.com/RizzosDemoOrg/ghe-academy/tree/main (name it ghe-academy), then open the ghe-academy canvas.

**From the gist:** the canvas code is also in a public gist,
<https://gist.github.com/RizvanRashik/44e93c8f24cf6c9f1a5286aa50b8e14c>. Ask Copilot:

> Install the Copilot canvas extension from the gist https://gist.github.com/RizvanRashik/44e93c8f24cf6c9f1a5286aa50b8e14c (name it ghe-academy), then open the ghe-academy canvas.

Gists hold text only, so a gist install loads screenshots from the web edition
until its first update check (about a minute after it starts) downloads them.

**macOS / Linux**

```bash
mkdir -p ~/.copilot/extensions && curl -fsSL https://github.com/RizzosDemoOrg/ghe-academy/releases/latest/download/ghe-academy.zip -o /tmp/ghe-academy.zip && unzip -oq /tmp/ghe-academy.zip -d ~/.copilot/extensions
```

**Windows (PowerShell)**

```powershell
$d = "$HOME\.copilot\extensions"; New-Item -ItemType Directory -Force $d | Out-Null; Invoke-WebRequest https://github.com/RizzosDemoOrg/ghe-academy/releases/latest/download/ghe-academy.zip -OutFile "$env:TEMP\ghe-academy.zip"; Expand-Archive -Force "$env:TEMP\ghe-academy.zip" $d
```

Then ask Copilot to **reload extensions** and open **Everything a Solutions Engineer needs to know about GitHub Enterprise**
from the Canvases list.

Prefer git? `git clone https://github.com/RizzosDemoOrg/ghe-academy ~/.copilot/extensions/ghe-academy`.
A git checkout never updates itself; run `git pull` to update.

## Progress

- In the Copilot app, progress is saved to
  `~/.copilot/extensions/ghe-academy/artifacts/progress.json`, so it survives
  restarts and updates. The web edition saves progress in that browser.
- **Reset** (under the progress bar in the sidebar) clears lessons, quiz answers
  and known flashcards after you confirm. Your theme is kept. You can also ask
  Copilot to run the canvas's `reset_progress` action.

## How it stays current

```mermaid
flowchart LR
  A[Weekly Copilot automation<br/>reads changelog, docs, pricing] --> B[Pull request<br/>with sources]
  B -->|reviewed & merged| C[main]
  C --> D[Release workflow<br/>GitHub release + zip]
  C --> E[Web edition<br/>GitHub Pages]
  C --> F[Installed canvases<br/>check every 6 h]
  G[GitHub Changelog RSS] -->|every 6 h| E
  G -->|live| F
```

- Lesson content changes only through reviewed pull requests. See
  [MAINTAINING.md](MAINTAINING.md) for the weekly playbook.
- Installed copies compare their `manifest.json` with the one on `main`,
  download changed files, verify each SHA-256, and swap them in.
- Lesson and UI files (`ui/`) install automatically (you can turn this off on
  the What's new page). Engine files (`*.mjs`, which run inside Copilot) wait
  for you to click **Install**, then need an extension reload.

## Security notes

- The canvas runs on a loopback port (`127.0.0.1`) and rejects requests from
  other websites.
- Updates come only from this repository's `main` branch, so trust in an
  installed copy is trust in this repo. Protect `main` with a ruleset that
  requires pull-request review. Auto-installed UI files can ask Copilot
  questions on your behalf, so the engine-update click is a convenience, not a
  hard security boundary.
- Updates are limited to `ui/**` and root `*.mjs` files, at most 500 files
  and 50 MB, and each file is hash-checked before it is installed.

## Develop

```bash
node scripts/validate.mjs          # lessons, quizzes, screenshots, diagrams
node scripts/build-manifest.mjs    # refresh file hashes (add --bump/--notes to release)
node scripts/package.mjs           # dist/ghe-academy.zip
node scripts/fetch-feed.mjs        # refresh ui/data/feed.json
```

Content lives in `ui/content/*.mjs` and interactive diagrams in
`ui/diagrams.js`. The canvas wiring is in `extension.mjs`.

## Credits

- Screenshots from [GitHub Docs](https://docs.github.com), licensed CC BY 4.0.
- Icons: [Primer Octicons](https://primer.style/octicons) (MIT, see `ui/OCTICONS-LICENSE.txt`).
- Typeface: Mona Sans (SIL Open Font License).
- Prices are list prices for learning. Always confirm with current GitHub pricing.
