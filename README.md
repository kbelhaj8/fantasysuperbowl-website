# Fantasy Superbowl League website

A static site (plain HTML, CSS and JavaScript, with no build step) hosted on GitHub Pages at
https://www.fantasysuperbowl.link/.

## Pages
| Page | What it shows |
|---|---|
| `index.html` | Latest champion, current season standings and playoff bracket (live from Sleeper), recent champions, top power rankings |
| `history.html` | Trophy case, every champion, and a season explorer with full final standings and brackets |
| `rankings.html` | Weighted, all-time, last-10 and last-5 power rankings, viewable as of any past season |
| `managers.html` / `manager.html?id=…` | Every manager, plus a profile: career stats, finish-by-season chart, season log, head-to-head, keepers |
| `records.html` | Single-season, career and weekly records |
| `drafts.html` | Draft boards and keepers (Sleeper era) |
| `rules.html` | Bylaws, dues and payouts, scoring settings |
| `rule-changes.html` | Submit rule-change ideas and track them through the offseason vote |
| `waitlist.html` | Anyone can add themselves to the new-member waitlist; shows name, referred by and date added |

## Where the data lives
- `data/source/league.json`: league settings and the **manager list** (display names, franchise team, Sleeper usernames). Edit this to rename a manager or add a new one.
- `data/source/yahoo_seasons.json`: the Yahoo-era final standings (2008–2021). These don't change.
- `data/league.js` and `data/details.js`: **generated** files. Don't edit them by hand.

Every number on the site (rankings, records, head-to-head) is calculated in the browser from those files.
The home page also pulls the current season live from Sleeper, so standings and bracket stay up to date without a rebuild.

## Updating the site
After each season (or whenever you like), from this folder run:

```
python tools/build_data.py
```

This pulls every Sleeper season (it follows the league's history back from `currentSleeperLeagueId`), regenerates `data/*.js`, then you commit and push.
If it prints `Sleeper users not in league.json managers`, add that person to `managers` in `league.json` and run it again.

**New season on Sleeper:** when the league renews, put the new league ID in `currentSleeperLeagueId` in `data/source/league.json` and run the build.

## Rule-change proposals
Managers submit ideas on `rule-changes.html`. They are saved in a free Firebase Firestore database and show
up on the board right away. Voting and discussion happen in the league chat; the commissioner records the
results on the site. Settings are in `data/rule-changes.js` (edit by hand, no build needed).

**One-time setup (about 15 minutes):**
1. Go to https://console.firebase.google.com, sign in with a Google account, and click **Create a project**
   (any name, e.g. `fantasy-superbowl`). You can turn Google Analytics off.
2. In the left menu: **Build > Firestore Database > Create database**. Pick a US location and **production mode**.
3. Open the **Rules** tab, replace everything with the contents of `tools/firestore.rules`, and click **Publish**.
4. Click the gear icon > **Project settings** > **Your apps** > the web icon (`</>`). Give it any nickname
   (no Hosting needed) and click Register. From the config it shows, copy `apiKey` and `projectId` into
   `firebase` in `data/rule-changes.js`. These values are meant to be public; the rules control access.
5. Commit and push. Open the Rule Changes page and submit a test idea.

**Recording results (commish mode):**
- Open `rule-changes.html?commish=1` once in your browser. It's remembered there (`?commish=0` turns it off).
- Each card gets a small form: status (Proposed, On the ballot, Passed, Failed, Tabled, Withdrawn, Hidden),
  ballot year, votes for and against, and a note. Click Save.
- **Hidden** takes spam or duplicates off the public board. To delete for good, use the Firebase console
  (Firestore Database > Data > `proposals`), where you can also edit anything directly.
- **Ballot year** is filled in automatically from the submission date (ideas from August on go on the next
  year's ballot). Only set it to move an idea to a different year.
- To show a "Voting is open" banner, set `votingOpen: true` (and `voteDeadline`) in `data/rule-changes.js`.
- When a rule passes, update `rules.html` too.

**What visitors can and can't do:** there's no login. Anyone can submit an idea, and anyone who knows about
commish mode could change results; nobody can delete anything from the site. That's fine for a small league.
If it ever becomes a problem, ask for real commissioner login (Firebase Auth) to be added.

Until Firebase is connected, the page shows clearly marked example proposals.

## Waitlist
`waitlist.html` uses the same Firebase project as rule changes (collection `waitlist`, settings in
`data/rule-changes.js`). The rules for both collections are in `tools/firestore.rules`; after changing that file,
paste the whole thing into Firebase console > Firestore Database > Rules and click **Publish**.

- Anyone can add a name and an optional "referred by". The date added is the server's timestamp.
- People on the list are shown in sign-up order, numbered.
- In commish mode (`?commish=1`, same switch as rule changes) each row gets a Status menu:
  **Waiting**, **Joined the league** (moves them to a "Joined" list) or **Removed** (hidden from everyone else;
  use it for spam and duplicates). Nothing can be deleted from the site; use the Firebase console for that.

## Light and dark mode
The site opens in light mode. The ☾ / ☀ button in the header switches to dark mode and remembers the choice
in that browser. Links can force a mode with `?mode=dark` or `?mode=light`. Every color is a CSS variable in
the COLORS section at the top of `assets/css/site.css` (light first, then dark).

## Previewing locally
Just open `index.html` in a browser. Everything works from `file://`.

## Privacy
The source spreadsheet contains members' email addresses. **Never commit it to this repo.** The build only publishes names, teams and results.
