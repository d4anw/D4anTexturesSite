// Saves the current download total, and when it was looked at, in the encrypted history.
import { readFileSync, writeFileSync } from 'node:fs';
import { count, lock, openHistory } from '../../stats/vault.mjs';

const file = process.argv[2];
const { STATS_KEY, STATS_PASSWORD, GITHUB_TOKEN, RELEASES_URL } = process.env;
if (!STATS_KEY || !STATS_PASSWORD) throw new Error('Set the STATS_KEY and STATS_PASSWORD secrets first');

const headers = { 'User-Agent': 'd4antextures-stats', Accept: 'application/vnd.github+json' };
if (GITHUB_TOKEN) headers.Authorization = `Bearer ${GITHUB_TOKEN}`;
const response = await fetch(RELEASES_URL || 'https://api.github.com/repos/d4anw/D4AN-Textures/releases?per_page=100', { headers });
if (!response.ok) throw new Error(`GitHub answered ${response.status}`);

const { total, versions } = count(await response.json());

let saved = null;
try {
	saved = JSON.parse(readFileSync(file, 'utf8'));
} catch (error) {
	if (error.code !== 'ENOENT') throw error;
}

let history = { points: [] };
if (saved?.points) {
	history = saved; // from before there was a password
} else if (saved) {
	history = await openHistory(saved, STATS_KEY);
}

const now = new Date().toISOString();
const last = history.points.at(-1);
if (last?.total !== total) {
	// Close the quiet time first, so the page knows the new downloads came after it.
	if (last && history.checked > last.time) history.points.push({ time: history.checked, total: last.total });
	history.points.push({ time: now, total });
}
history.checked = now;
history.versions = versions;
writeFileSync(file, JSON.stringify(await lock(history, STATS_KEY, STATS_PASSWORD)));
console.log('Saved');
