# Keeping GHE Academy up to date

GitHub ships changes every week. This playbook is what the **weekly refresh
automation** follows (and what a person follows when doing it by hand). The
goal: every fact a learner reads is still true, and every change is reviewed in
a pull request before it reaches anyone.

## How updates flow

```
Weekly automation ──► pull request ──► you review & merge ──► Release workflow
                                                              ├─► GitHub release + zip
                                                              ├─► Web edition (Pages)
                                                              └─► installed copies update themselves (≤ 6 h)
```

- **Changelog feed** (`ui/data/feed.json`) refreshes on its own: the web edition
  rebuilds every 6 hours and installed copies fetch the live RSS feed. It does
  not need a pull request.
- **Lesson facts** (`ui/content/*.mjs`, `ui/diagrams.js`) change only through
  reviewed pull requests.

## The weekly refresh (step by step)

1. **Find what changed.** Read `factsChecked` in `manifest.json`. Run
   `node scripts/fetch-feed.mjs`, then review every GitHub Changelog entry
   published since that date (`ui/data/feed.json`, or
   https://github.blog/changelog/). Look for: price changes, plan or SKU
   changes, features going GA / public preview / retired, renamed products or
   settings, new GitHub Enterprise Server releases, and new enterprise policies.
2. **Check the watchlist** below against the official sources. Prefer
   docs.github.com, github.com/pricing and the GHES release notes over blog posts.
3. **Edit the lessons.** Change only what is now wrong or missing. Keep the
   friendly, plain-language style: short sentences, explain jargon, no hype.
   Use the `fresh(title, text)` callout for notable new things.
4. **Validate.** `node scripts/validate.mjs` must pass.
5. **Version it.**
   `node scripts/build-manifest.mjs --bump patch --facts YYYY-MM-DD --notes "Plain-English note" --notes "Another note"`
   Use `--bump minor` when adding a lesson or diagram. Set `--facts` to today.
   Then run `node scripts/build-manifest.mjs --check`.
6. **Log it.** Add an entry at the top of `CHANGELOG.md`.
7. **Open one pull request** titled `Weekly refresh: YYYY-MM-DD`. In the body,
   list every fact you changed with *old → new* and a source link for each.

**If nothing in the lessons needs to change, do not open a pull request.**
Don't bump the version just because the changelog snapshot moved.

### Rules for the automation

- Only edit `ui/content/`, `ui/diagrams.js`, `ui/data/feed.json`,
  `manifest.json` and `CHANGELOG.md`. Never edit the root `*.mjs` engine files,
  `scripts/` or `.github/`. Those changes need a human author.
- Don't add screenshots you can't attribute to GitHub Docs (CC BY 4.0).
- Never guess. If a source is unclear, leave the lesson alone and mention it in
  the pull request under **Needs a human look**.
- Never commit secrets, customer names or internal-only information.

## Facts watchlist

| Fact | Current value | Where it lives | Source |
|---|---|---|---|
| GitHub Enterprise list price | $21 / user / month | `content/m-foundations.mjs`, `content/index.mjs`, `diagrams.js` (license estimator) | https://github.com/pricing |
| GitHub Secret Protection | $19 / active committer / month | `content/m-foundations.mjs`, `content/m-platform.mjs`, `diagrams.js` | https://github.com/security/plans |
| GitHub Code Security | $30 / active committer / month | `content/m-foundations.mjs`, `content/m-platform.mjs`, `diagrams.js` | https://github.com/security/plans |
| Copilot Business / Enterprise | $19 / $39 per user / month | `content/m-foundations.mjs`, `content/m-ops.mjs`, `diagrams.js` (`PLANS`) | https://github.com/features/copilot/plans |
| Copilot AI credits / premium requests | allowances and overage price | `content/m-ops.mjs`, `content/m-foundations.mjs` | https://docs.github.com/en/copilot/concepts/billing |
| Latest GitHub Enterprise Server | 3.22.x | `content/m-ops.mjs`, `content/index.mjs` | https://docs.github.com/en/enterprise-server@latest/admin/release-notes |
| Actions runner types & pricing | larger runners, minutes | `content/m-platform.mjs` | https://docs.github.com/en/billing/concepts/product-billing/github-actions |
| Budgets & cost centers | features and limits | `content/m-foundations.mjs` | https://docs.github.com/en/billing |
| EMU / IdP support matrix | partner IdPs | `content/m-foundations.mjs` | https://docs.github.com/en/enterprise-cloud@latest/admin/managing-iam |
| Data residency regions | GHE.com regions | `content/m-foundations.mjs` | https://docs.github.com/en/enterprise-cloud@latest/admin/data-residency |

## Releasing by hand

```bash
node scripts/validate.mjs
node scripts/build-manifest.mjs --bump patch --facts 2026-12-10 --notes "What changed"
git commit -am "Release v1.0.1" && git push
```

Pushing a new `manifest.json` version to `main` triggers the **Release**
workflow (zip + GitHub release) and the **Web edition** workflow.
