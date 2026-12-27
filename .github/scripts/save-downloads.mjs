// Adds the current download total to downloads.json when it has changed.
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2];
const headers = { 'User-Agent': 'd4antextures-stats', Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

const response = await fetch('https://api.github.com/repos/d4anw/D4AN-Textures/releases?per_page=100', { headers });
if (!response.ok) throw new Error(`GitHub answered ${response.status}`);

const total = (await response.json())
	.flatMap((release) => release.assets)
	.filter((asset) => /\.exe$/i.test(asset.name))
	.reduce((sum, asset) => sum + asset.download_count, 0);

let data;
try {
	data = JSON.parse(readFileSync(file, 'utf8'));
} catch (error) {
	if (error.code !== 'ENOENT') throw error;
	data = { points: [] };
}

if (data.points.at(-1)?.total === total) {
	console.log(`Still ${total}`);
} else {
	data.points.push({ time: new Date().toISOString(), total });
	writeFileSync(file, JSON.stringify(data));
	console.log(`Now ${total}`);
}
