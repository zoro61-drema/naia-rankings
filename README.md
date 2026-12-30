# NAIA Rankings Helper

Paste the NAIA wrestling rankings board and get each wrestler's resume broken out: nationals history, ranked wins, common-opponent wins and losses, plus flags where the board conflicts with head-to-head results.

Unofficial; not affiliated with or endorsed by the NAIA.

## How to use

1. On the rankings page, select the table from the **Order** header to the last **Points:** line and copy it.
2. Open the app, pick the weight class, paste, and click **Parse board**.
3. Check the tabs:
   - **Board (our ranking)**: the order the criteria point to. Every wrestler gets a resume score built from rater comments and captured FloWrestling results using Coach's points (best nationals finish, best win over a ranked wrestler, best common-opponent win and this season's winning percentage, each worth up to 20, plus a little for tournament finishes; older results count less, and on equal points more wins goes higher). Head-to-head comes first; otherwise a wrestler moves only on a clear resume gap. Each wrestler has a plain-English explanation of where we have him and why, with the evidence behind it. "How much each criterion counts" adjusts the weights. Use ▲▼ to adjust by hand (Reset to suggested undoes it), ✎ to fix anything that was read wrong, and Copy as ballot for submission.
   - **Evidence**: every place the board doesn't line up with results, resumes or the raters' own comments, written as questions for the ratings vote, with the facts and their sources. Copy the checked items as text for an email, or into a Google Sheet.
   - **Pair check**: each wrestler against the one directly below him.
   - **Compare two**: any two wrestlers side by side.
   - **Deep dive**: drag the "Send to Rankings Helper" button to your bookmarks bar once, then click it on any wrestler's FloWrestling profile to capture his results in one click (a checklist shows who's still missing for the current board). You can also paste a wrestler's FloWrestling results to get his full record, bonus-point rate, event finishes and results against everyone on the board, and to check the rater's comment against actual matches. Attached results also feed head-to-head flags and add common opponents to **Compare two**.
   - **Ballots**: paste the sheet with every conference rater's ranking of every wrestler. See how far each rater sits from the others, how each treats your conference's wrestlers, who votes like whom, a color-coded grid of every ballot per weight, and outlier votes. Each outlier vote and out-of-step move is answered (supported, not supported, partly supported, or can't tell yet) by checking the wrestler against the ones that rater moved him past or below: head-to-head first, then significant wins, prior nationals and common opponents. Outliers and raters applying their logic unevenly also appear in Evidence. Each sheet you load is saved as a rating (e.g. "Rating 4"), so you also get a season trend per rater and a list of wrestlers a rater moved out of step with the rest of the room since the previous rating.
   - **Changes**: what moved since a saved snapshot.
   - **Sheets & backup**: copy the board or the attached FloWrestling results into a Google Sheet (or download a CSV), edit there, and load it back by pasting from the sheet or uploading the CSV. Changing the Rank column in the sheet reorders the board when it comes back in.
4. Click **Save snapshot** after each rating so next week's paste can be compared against it.

## Ranking criteria (in priority order)

1. Head-to-head result
2. Primary: past nationals (champion > placement > blood round > qualifier), wins over ranked NAIA wrestlers, common-opponent wins over ranked wrestlers
3. Secondary: quality tournament finishes, losses
4. If resumes are still similar, the past qualifier or placer goes over

The tool suggests and flags. The rater makes the call.

## Sharing with other coaches

The app can use one shared workspace for Coach and the assistants: everyone signs in with Google and sees the same boards, FloWrestling captures, ballots, snapshots and settings, live. Only people on the workspace's members list can get in. See [SETUP-SHARING.md](SETUP-SHARING.md) for the one-time setup. Until it's set up, everything stays in each person's browser.

## Privacy

Everything runs in the browser. Without the shared workspace, pasted boards and snapshots are stored only in that browser's local storage and are never sent anywhere. With it, they're stored in your own Firebase project, readable only by the members list. Use **Export backup** occasionally, since browsers can clear storage.

Don't commit real pasted boards to this repo; the sample data in the app uses made-up names.

## Project layout

No build step: the browser loads the JavaScript modules directly.

```
index.html          page markup
styles.css          all styles
src/app.js          wires up buttons and starts the app
src/core/           the logic, with no page code (parsers, scoring, ranking, ballots, evidence, sheets)
src/sync/           the shared workspace: Firebase sign-in and keeping everyone's copy in step
src/ui/             one file per tab, plus shared state and page helpers
tests/              automated tests and made-up sample data
firestore.rules     who can read and write the shared workspace
```

## Running it locally

Modules don't load from a file opened directly (file://), so serve the folder:

```
npm start          # or: python -m http.server 8000
```

Then open http://localhost:8000. The VS Code "Live Server" extension works too.

## Tests

```
npm test
```

Uses Node's built-in test runner (Node 20 or newer); there's nothing to install. The sample data in `tests/fixtures` is made up. Don't add real pasted boards, ballots or FloWrestling pages to this repo.

## Deploying

GitHub Pages serves the repo as-is: Settings → Pages → deploy from the `main` branch, root folder.
