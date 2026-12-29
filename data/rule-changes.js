/* Rule-change proposals: settings. Edit this file by hand (no build step needed).
   See README.md > "Rule-change proposals" for the one-time Firebase setup. */
window.RULE_CHANGES = {
  // From Firebase: Project settings > Your apps > Web app > SDK setup and configuration > Config.
  // Only these two values are needed. They are meant to be public; the database rules
  // (tools/firestore.rules) decide what visitors can do.
  firebase: {
    apiKey: "AIzaSyAMdYoNHdybbginCAkOpDdGp0J6Dc4TQ1Y",
    projectId: "fantasy-superbowl"
  },

  // Offseason vote (it happens in the league chat). Set votingOpen to true to show a banner on the page.
  votingOpen: false,
  voteDeadline: "",          // e.g. "Aug 1, 2027"

  // Shown on the page under "How a rule passes".
  passRule: "Majority wins. A proposal passes when more than half of the votes are in favor. Commissioners can merge similar ideas or clarify the wording before the vote.",

  // Month (1-12) when a new season starts collecting ideas. Ideas submitted from this month on
  // go on the following offseason's ballot. 8 = August: an idea sent in Oct 2026 lands on the 2027 ballot.
  seasonStartMonth: 8
};
