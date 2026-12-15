import net from "node:net";

// Whether an IP address is one the server must never connect to for a user: loopback, private, link-local, multicast and
// the other ranges that are not public internet. Used to keep the link preview from reaching the internal network.
//
// An IPv6 address can carry an IPv4 one (IPv4-mapped "::ffff:7f00:1", NAT64 "64:ff9b::7f00:1", 6to4 "2002:7f00:1::"),
// and new URL() writes those in the hex form, so they are read from the address's 16 bytes rather than matched as text,
// then judged as the IPv4 address they carry

function isBlockedIPv4(address: string): boolean {
	const [a, b] = address.split(".").map(Number);
	return (
		a === 0 ||
		a === 10 ||
		a === 127 ||
		(a === 100 && b >= 64 && b <= 127) ||
		(a === 169 && b === 254) ||
		(a === 172 && b >= 16 && b <= 31) ||
		(a === 192 && b === 168) ||
		(a === 192 && b === 0) ||
		(a === 198 && (b === 18 || b === 19)) ||
		a >= 224
	);
}

// The eight 16-bit groups of an IPv6 address; null when it can't be read
function parseIPv6(address: string): number[] | null {
	let text = address.toLowerCase();
	// A zone ("fe80::1%eth0") only means something on the local link
	if (text.includes("%")) return null;

	// A dotted IPv4 tail ("::ffff:127.0.0.1") is the last two groups
	const tail = text.match(/\d+\.\d+\.\d+\.\d+$/);
	if (tail) {
		if (!net.isIPv4(tail[0])) return null;
		const [a, b, c, d] = tail[0].split(".").map(Number);
		text = `${text.slice(0, -tail[0].length)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
	}

	const halves = text.split("::");
	if (halves.length > 2) return null;
	const head = halves[0] ? halves[0].split(":") : [];
	const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
	const filler = 8 - head.length - rest.length;
	// "::" stands for at least one group of zeros; without it all eight are written
	if (halves.length === 2 ? filler < 1 : filler !== 0) return null;

	const groups = [
		...head,
		...Array<string>(Math.max(filler, 0)).fill("0"),
		...rest,
	];
	if (!groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) return null;
	return groups.map((group) => Number.parseInt(group, 16));
}

function isBlockedIPv6(address: string): boolean {
	const groups = parseIPv6(address);
	if (!groups) return true;

	// The IPv4 address written in two groups
	const carried = (high: number, low: number) =>
		isBlockedIPv4(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);

	const startsWithZeros = groups.slice(0, 5).every((group) => group === 0);
	// ::/96 (with "::" and "::1") and ::ffff:0:0/96 (IPv4-mapped): the IPv4 address is the last 32 bits
	if (startsWithZeros && (groups[5] === 0 || groups[5] === 0xffff)) {
		return carried(groups[6], groups[7]);
	}
	// 64:ff9b::/96 (NAT64): the IPv4 address is the last 32 bits
	if (
		groups[0] === 0x64 &&
		groups[1] === 0xff9b &&
		groups.slice(2, 6).every((group) => group === 0)
	) {
		return carried(groups[6], groups[7]);
	}

	// Only global unicast, 2000::/3, can be public. Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8),
	// 64:ff9b:1::/48 (local NAT64) and the rest are not
	if ((groups[0] & 0xe000) !== 0x2000) return true;
	// 2002::/16 (6to4): the IPv4 address is bits 16 to 47
	if (groups[0] === 0x2002) return carried(groups[1], groups[2]);
	// 2001::/23 (protocol assignments: Teredo, ORCHID...) and 2001:db8::/32 (documentation)
	if (groups[0] === 0x2001 && (groups[1] < 0x200 || groups[1] === 0x0db8))
		return true;

	return false;
}

// An IPv4 or IPv6 address that must never be reached from here. Anything that isn't an IP address counts as blocked
export function isBlockedAddress(address: string): boolean {
	const family = net.isIP(address);
	if (family === 4) return isBlockedIPv4(address);
	if (family === 6) return isBlockedIPv6(address);
	return true;
}
