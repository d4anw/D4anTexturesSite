const RELEASES = 'https://api.github.com/repos/d4anw/D4AN-Textures/releases?per_page=100';
const HISTORY = 'https://raw.githubusercontent.com/d4anw/D4anTexturesSite/stats/downloads.json';
const FILE = /\.exe$/i;
const DAYS = 30;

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

// The total at a moment: the last point before it. Points are only saved when the total changes.
function totalAt(points, time) {
	let total = points[0].total;
	for (const point of points) {
		if (point.time > time) break;
		total = point.total;
	}
	return total;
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

async function main() {
	const [releases, history] = await Promise.allSettled([get(RELEASES), get(HISTORY)]);
	const points = history.status === 'fulfilled'
		? history.value.points.map((p) => ({ time: new Date(p.time), total: p.total }))
		: [];

	let total = points.length ? points.at(-1).total : null;
	if (releases.status === 'fulfilled') {
		total = 0;
		for (const release of releases.value) {
			const count = release.assets.filter((a) => FILE.test(a.name)).reduce((sum, a) => sum + a.download_count, 0);
			total += count;
			$('versions').append(row(release.tag_name, new Date(release.published_at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }), number(count)));
		}
	}
	if (total === null) {
		$('updated').textContent = 'GitHub did not answer. Try again in a few minutes.';
		return;
	}

	$('total').textContent = number(total);
	$('updated').textContent = releases.status === 'fulfilled'
		? `Live, ${new Date().toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: false })}`
		: 'Last saved numbers';

	if (!points.length) {
		$('note').textContent = 'Daily numbers start after the first hourly check.';
		draw(Array.from({ length: DAYS }, (_, i) => ({ date: midnight(DAYS - 1 - i), count: null })));
		return;
	}

	const started = points[0].time;
	const now = new Date();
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
	$('note').textContent = `The total is live from GitHub. Daily numbers are saved every hour and started on ${dayName(started)}. Someone who downloads twice counts twice.`;
}

main();
