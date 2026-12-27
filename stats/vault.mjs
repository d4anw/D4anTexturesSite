// Used by the stats page and by the hourly job.
// The history is encrypted with a random key, and that key with the password,
// so the password can change without losing the history.
const ROUNDS = 600000;

const pack = (bytes) => btoa(Array.from(new Uint8Array(bytes), (b) => String.fromCharCode(b)).join(''));
const unpack = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const random = (size) => crypto.getRandomValues(new Uint8Array(size));

const aes = (bytes) => crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);

async function passwordKey(password, salt) {
	const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
	return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS },
		base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function encrypt(key, bytes) {
	const iv = random(12);
	return { iv: pack(iv), data: pack(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) };
}

const decrypt = (key, box) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: unpack(box.iv) }, key, unpack(box.data));

export async function lock(history, keyText, password) {
	const salt = random(16);
	return {
		salt: pack(salt),
		key: await encrypt(await passwordKey(password, salt), unpack(keyText)),
		history: await encrypt(await aes(unpack(keyText)), new TextEncoder().encode(JSON.stringify(history))),
	};
}

// The downloads of the app in GitHub's list of releases.
export function count(releases) {
	const versions = releases.map((release) => ({
		name: release.tag_name,
		released: release.published_at,
		count: release.assets.filter((a) => /\.exe$/i.test(a.name)).reduce((sum, a) => sum + a.download_count, 0),
	}));
	return { total: versions.reduce((sum, v) => sum + v.count, 0), versions };
}

// Throws when the password is wrong.
export async function openKey(file, password) {
	return pack(await decrypt(await passwordKey(password, unpack(file.salt)), file.key));
}

export async function openHistory(file, keyText) {
	return JSON.parse(new TextDecoder().decode(await decrypt(await aes(unpack(keyText)), file.history)));
}
