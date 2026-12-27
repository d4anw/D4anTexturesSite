import { count, openHistory, openKey } from './vault.mjs?v=3';

const RELEASES = 'https://api.github.com/repos/d4anw/D4AN-Textures/releases?per_page=100';
const HISTORY = 'https://raw.githubusercontent.com/d4anw/D4anTexturesSite/stats/downloads.json';
const DAYS = 30;
const FRESH = 2 * 60 * 1000;

const $ = (id) => document.getElementById(id);
const number = (n) => n.toLocaleString('en');
const dayName = (d) => d.toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' });

const midnight = (daysAgo) => {
	const d = new Date();
	d.setHours(0, 0, 0, 0);
	d.setDate(d.getDate() - daysAgo);
	return d;
};

async function get(url) {
	const response = await fetch(url, { cache: 'no-cache' });
	if (!response.ok) throw new Error(`${url}: ${response.status}`);
	return response.json();
}

// GitHub answers 60 times an hour per internet connection, so a refresh reuses the last
// answer for two minutes. When GitHub says no, the newest numbers we know are shown.
async function newest(history) {
	let known = null;
	try {
		known = JSON.parse(localStorage.getItem('downloads'));
	} catch {}
	const age = known ? Date.now() - known.time : Infinity;
	if (age >= 0 && age < FRESH) return { ...known, live: true };
	try {
		const now = { ...count(await get(RELEASES)), time: Date.now() };
		try {
			localStorage.setItem('downloads', JSON.stringify(now));
		} catch {}
		return { ...now, live: true };
	} catch {
		const last = history.points.at(-1);
		const saved = { total: last.total, versions: history.versions ?? [], time: Date.parse(last.time) };
		return { ...(known?.total >= saved.total ? known : saved), live: false };
	}
}

// The total at a moment. Between two points the downloads are spread evenly over the time.
function totalAt(points, time) {
	const next = points.findIndex((p) => p.time > time);
	if (next === 0) return points[0].total;
	if (next < 0) return points.at(-1).total;
	const [a, b] = [points[next - 1], points[next]];
	return Math.round(a.total + (b.total - a.total) * ((time - a.time) / (b.time - a.time)));
}

function between(points, from, to) {
	return Math.max(0, totalAt(points, to) - totalAt(points, from));
}

function row(...cells) {
	const tr = document.createElement('tr');
	for (const text of cells) {
		const td = document.createElement('td');
		td.textContent = text;
		tr.append(td);
	}
	return tr;
}

function draw(days) {
	const chart = $('chart');
	const most = Math.max(1, ...days.map((d) => d.count ?? 0));
	const tip = document.createElement('div');
	tip.className = 'tip';
	tip.hidden = true;

	for (const day of days) {
		const known = day.count !== null;
		const text = `${dayName(day.date)}: ${known ? number(day.count) : 'not tracked yet'}`;
		const bar = document.createElement('button');
		bar.type = 'button';
		bar.className = known ? 'day' : 'day unknown';
		bar.setAttribute('aria-label', text);
		const fill = document.createElement('i');
		if (known) fill.style.height = `${(day.count / most) * 100}%`;
		bar.append(fill);

		const open = () => {
			tip.textContent = text;
			tip.hidden = false;
			const half = tip.offsetWidth / 2;
			const middle = bar.offsetLeft + bar.offsetWidth / 2;
			tip.style.left = `${Math.min(Math.max(middle, half), chart.clientWidth - half)}px`;
		};
		const close = () => { tip.hidden = true; };
		bar.addEventListener('pointerenter', open);
		bar.addEventListener('pointerleave', close);
		bar.addEventListener('focus', open);
		bar.addEventListener('blur', close);
		chart.append(bar);
		if (known) $('days').prepend(row(dayName(day.date), number(day.count)));
	}
	chart.append(tip);
	$('from').textContent = dayName(days[0].date);
}

async function show(history) {
	$('login').hidden = true;
	$('board').hidden = false;
	$('updated').textContent = 'Loading…';
	const points = history.points.map((p) => ({ time: new Date(p.time), total: p.total }));
	const { total, versions, time, live } = await newest(history);
	for (const version of versions) {
		$('versions').append(row(version.name, new Date(version.released).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }), number(version.count)));
	}
	$('total').textContent = number(total);
	const clock = new Date(time).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
	$('updated').textContent = live ? `Live, ${clock}` : `Saved ${dayName(new Date(time))}, ${clock}`;

	const started = points[0].time;
	const now = new Date();
	// The last time the total was looked at and had not changed.
	if (history.checked) points.push({ time: new Date(history.checked), total: points.at(-1).total });
	points.push({ time: now, total });
	const days = Array.from({ length: DAYS }, (_, i) => {
		const date = midnight(DAYS - 1 - i);
		const end = i === DAYS - 1 ? now : new Date(midnight(DAYS - 2 - i) - 1);
		return { date, count: end < started ? null : between(points, new Date(date - 1), end) };
	});
	draw(days);

	const sum = (n) => number(days.slice(-n).reduce((all, d) => all + (d.count ?? 0), 0));
	$('today').textContent = sum(1);
	$('week').textContent = sum(7);
	$('month').textContent = sum(DAYS);
	$('note').textContent = `${live ? 'The total comes from GitHub.' : 'GitHub is not answering right now, so these are the last known numbers. This fixes itself within an hour.'} Daily numbers started on ${dayName(started)}. Downloads between two saves are spread over that time, so a day can be a few off. Someone who downloads twice counts twice.`;
}

// The key stays in this tab only, so a refresh doesn't ask again.
const remembered = sessionStorage.getItem('stats-key');
if (remembered) {
	$('login').hidden = true;
	get(HISTORY).then((file) => openHistory(file, remembered)).then(show).catch(() => {
		sessionStorage.removeItem('stats-key');
		location.reload();
	});
}

$('login').addEventListener('submit', async (event) => {
	event.preventDefault();
	$('wrong').textContent = '';
	$('open').disabled = true;
	try {
		const file = await get(HISTORY).catch(() => null);
		if (!file) {
			$('wrong').textContent = 'The numbers could not be loaded. Try again in a minute.';
			return;
		}
		const key = await openKey(file, $('password').value).catch(() => null);
		if (!key) {
			$('wrong').textContent = 'Wrong password.';
			$('password').select();
			return;
		}
		const history = await openHistory(file, key);
		sessionStorage.setItem('stats-key', key);
		await show(history);
	} finally {
		$('open').disabled = false;
	}
});

$('open').disabled = false;

$('lock').addEventListener('click', () => {
	sessionStorage.removeItem('stats-key');
	location.reload();
});
