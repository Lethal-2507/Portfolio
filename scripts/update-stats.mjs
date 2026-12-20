// Fetches Pratham's public Codeforces + LeetCode stats and writes stats.json.
// Run by .github/workflows/update-stats.yml (Node 20+, no dependencies).
import { readFile, writeFile } from 'node:fs/promises';

const CF_HANDLE = 'Lethal_2507';
const LC_USER = 'Lethal_2507';
const OUT = 'stats.json';

let previous = {};
try { previous = JSON.parse(await readFile(OUT, 'utf8')); } catch {}

async function cf(method) {
  const r = await fetch(`https://codeforces.com/api/${method}`);
  const j = await r.json();
  if (j.status !== 'OK') throw new Error(j.comment || 'Codeforces API error');
  return j.result;
}

async function codeforces() {
  const [info] = await cf(`user.info?handles=${CF_HANDLE}`);
  const contests = (await cf(`user.rating?handle=${CF_HANDLE}`)).length;
  const solved = new Set();
  for (const s of await cf(`user.status?handle=${CF_HANDLE}`)) {
    if (s.verdict === 'OK' && s.problem) solved.add(`${s.problem.contestId}-${s.problem.index}`);
  }
  return { rating: info.rating ?? null, maxRating: info.maxRating ?? null, rank: info.rank ?? null, contests, solved: solved.size };
}

async function leetcode() {
  const query = `query stats($username: String!) {
    matchedUser(username: $username) {
      submitStatsGlobal { acSubmissionNum { difficulty count } }
      profile { ranking }
      badges { displayName }
    }
    userContestRanking(username: $username) { attendedContestsCount rating globalRanking topPercentage }
  }`;
  const r = await fetch('https://leetcode.com/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Referer: `https://leetcode.com/u/${LC_USER}/`, 'User-Agent': 'Mozilla/5.0 (portfolio stats updater)' },
    body: JSON.stringify({ query, variables: { username: LC_USER } })
  });
  const { data, errors } = await r.json();
  if (errors || !data?.matchedUser) throw new Error('LeetCode: ' + JSON.stringify(errors || 'user not found'));
  const ac = Object.fromEntries(data.matchedUser.submitStatsGlobal.acSubmissionNum.map(x => [x.difficulty, x.count]));
  const c = data.userContestRanking;
  return {
    solved: ac.All ?? null, easy: ac.Easy ?? null, medium: ac.Medium ?? null, hard: ac.Hard ?? null,
    ranking: data.matchedUser.profile?.ranking ?? null,
    contests: c?.attendedContestsCount ?? 0,
    contestRating: c?.rating ?? null,
    globalRanking: c?.globalRanking ?? null,
    topPercentage: c?.topPercentage ?? null,
    badges: (data.matchedUser.badges || []).map(b => b.displayName)
  };
}

// If one platform fails, keep its last good numbers instead of blanking the site.
const settle = async (fn, key) => { try { return await fn(); } catch (e) { console.warn(key, e.message); return previous[key] ?? null; } };
const out = { updatedAt: new Date().toISOString(), codeforces: await settle(codeforces, 'codeforces'), leetcode: await settle(leetcode, 'leetcode') };
await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 2));
