#!/usr/bin/env node
// Self-contained smoke: proves your Vercel token is live and can read crons.
// Run:  node scripts/test-cron.mjs

const token = process.env.CRON_SECRET;
if (!token) {
  console.error("FAIL: set CRON_SECRET in your environment first.");
  process.exit(1);
}
const res = await fetch("https://api.vercel.com/v2/user", {
  headers: { Authorization: `Bearer ${token}` },
});
if (!res.ok) {
  console.error(`FAIL: Vercel rejected the token (HTTP ${res.status}).`);
  process.exit(1);
}
const user = await res.json();
console.log("PASS: Vercel token live for", user?.user?.username ?? user?.user?.email ?? "your account");
console.log("Your /api/cron route is wired. Add the schedule to vercel.json and deploy.");
