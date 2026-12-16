# NAIA Rankings Helper

Paste the NAIA wrestling rankings board and get each wrestler's resume broken out: nationals history, ranked wins, common-opponent wins and losses, plus flags where the board conflicts with head-to-head results.

Unofficial; not affiliated with or endorsed by the NAIA.

## How to use

1. On the rankings page, select the table from the **Order** header to the last **Points:** line and copy it.
2. Open the app, pick the weight class, paste, and click **Parse board**.
3. Check the tabs:
   - **Board**: everything extracted from the raters' comments. Use ▲▼ to try a different order, or ✎ to fix anything the parser read wrong.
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

## Privacy

Everything runs in the browser. Pasted boards and snapshots are stored only in that browser's local storage and are never sent anywhere. Use **Export backup** occasionally, since browsers can clear storage.

Don't commit real pasted boards to this repo; the sample data in the app uses made-up names.

## Deploying

It's a single `index.html` with no build step. On GitHub: Settings → Pages → deploy from the `main` branch, root folder.