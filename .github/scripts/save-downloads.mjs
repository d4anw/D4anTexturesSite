// Adds the current download total to the encrypted history when it has changed.
import { readFileSync, writeFileSync } from 'node:fs';
import { count, lock, openHistory, openKey } from '../../stats/vault.mjs';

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
let samePassword = false;
if (saved?.points) {
	history = saved; // from before there was a password
} else if (saved) {
	history = await openHistory(saved, STATS_KEY);
	samePassword = await openKey(saved, STATS_PASSWORD).then(() => true, () => false);
}

const changed = history.points.at(-1)?.total !== total;
if (changed) history.points.push({ time: new Date().toISOString(), total });
const newVersions = JSON.stringify(history.versions) !== JSON.stringify(versions);
history.versions = versions;
if (changed || newVersions || !samePassword) {
	writeFileSync(file, JSON.stringify(await lock(history, STATS_KEY, STATS_PASSWORD)));
	console.log('Saved');
} else {
	console.log('Nothing new');
}
