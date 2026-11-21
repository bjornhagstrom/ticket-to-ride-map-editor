// Makes a trial branch for testing the code reviewer (docs/REVIEW.md, "Testing the reviewer"): `main` plus
// the planted defects in tests/review-seeds/, copied under app/ in one commit. Not for merging.
//
//   node scripts/review-seeds.cjs            # makes the branch review-seed-trial, prints what to do
//   node scripts/review-seeds.cjs --delete   # deletes it again
//   node scripts/review-seeds.cjs --answers  # prints what must be found, to score the report against
// The answers are kept in base64 (expected.b64), so that a reviewer searching the repository for a name in the diff does not read them: the
// trial of 2026-11-21 found three of their lines by a grep over tests/.
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const BRANCH = "review-seed-trial";
const git = (args, cwd = root) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

if (process.argv.includes("--answers")) {
  console.log(Buffer.from(fs.readFileSync(path.join(root, "tests", "review-seeds", "expected.b64"), "utf8").replace(/\s+/g, ""), "base64").toString("utf8"));
  process.exit(0);
}
if (process.argv.includes("--delete")) {
  try { git(["worktree", "remove", "--force", path.join(os.tmpdir(), BRANCH)]); } catch { /* none */ }
  try { git(["branch", "-D", BRANCH]); console.log(`Deleted ${BRANCH}.`); } catch { console.log(`No ${BRANCH} to delete.`); }
  process.exit(0);
}
const seeds = path.join(root, "tests", "review-seeds");
const where = path.join(os.tmpdir(), BRANCH);
git(["worktree", "add", "-b", BRANCH, where, "main"]);
// The seeds are kept as .txt so that the type check, lint and the build leave them alone.
for (const file of fs.readdirSync(seeds).filter((f) => f.endsWith(".txt"))) fs.copyFileSync(path.join(seeds, file), path.join(where, "app", file.replace(/\.txt$/, "")));
git(["add", "-A"], where);
git(["-c", "user.name=review-seeds", "-c", "user.email=review-seeds@localhost", "commit", "-m", "Seeded trial for the reviewer: not for merging"], where);
console.log(`Branch ${BRANCH} is ready, in ${where}.\nReview with:  git diff main...${BRANCH}   (what the change must do: "a few small helpers for tension, units, counting and labels")\nWhat must be found: node scripts/review-seeds.cjs --answers (after the review, not before). Delete with: node scripts/review-seeds.cjs --delete`);
