import { describe, expect, it } from "vitest";
import { isBlockedAddress } from "./network-address";

// What new URL() makes of an IPv6 host: the hex form the guard really receives
const hostOf = (url: string) => new URL(url).hostname.replace(/^\[|\]$/g, "");

describe("isBlockedAddress", () => {
	it.each([
		"0.0.0.0",
		"10.1.2.3",
		"127.0.0.1",
		"169.254.169.254",
		"172.16.0.1",
		"172.31.255.255",
		"192.168.1.1",
		"100.64.0.1",
		"198.18.0.1",
		"224.0.0.1",
		"255.255.255.255",
	])("blocks the IPv4 address %s", (address) => {
		expect(isBlockedAddress(address)).toBe(true);
	});

	it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "93.184.216.34"])(
		"allows the public IPv4 address %s",
		(address) => {
			expect(isBlockedAddress(address)).toBe(false);
		},
	);

	it.each([
		"::",
		"::1",
		"fc00::1",
		"fd12:3456::1",
		"fe80::1",
		"febf::1",
		"ff02::1",
		"2001:db8::1",
		"2001::1", // Teredo
	])("blocks the IPv6 address %s", (address) => {
		expect(isBlockedAddress(address)).toBe(true);
	});

	it.each([
		["IPv4-mapped loopback", "http://[::ffff:127.0.0.1]/"],
		["IPv4-mapped loopback in hex", "http://[::ffff:7f00:1]/"],
		["IPv4-mapped private network", "http://[::ffff:10.0.0.5]/"],
		["IPv4-mapped metadata address", "http://[::ffff:169.254.169.254]/"],
		["IPv4-compatible loopback", "http://[::127.0.0.1]/"],
		["NAT64 loopback", "http://[64:ff9b::127.0.0.1]/"],
		["NAT64 private network", "http://[64:ff9b::a00:1]/"],
		["local-use NAT64", "http://[64:ff9b:1::1]/"],
		["6to4 loopback", "http://[2002:7f00:1::]/"],
		["fully written loopback", "http://[0:0:0:0:0:0:0:1]/"],
	])("blocks %s (%s)", (_label, url) => {
		expect(isBlockedAddress(hostOf(url))).toBe(true);
	});

	it.each([
		["IPv4-mapped public address", "http://[::ffff:8.8.8.8]/"],
		["NAT64 public address", "http://[64:ff9b::808:808]/"],
		["6to4 public address", "http://[2002:808:808::]/"],
		["Google public DNS", "http://[2001:4860:4860::8888]/"],
	])("allows %s (%s)", (_label, url) => {
		expect(isBlockedAddress(hostOf(url))).toBe(false);
	});

	it("blocks what is not an IP address", () => {
		expect(isBlockedAddress("example.com")).toBe(true);
		expect(isBlockedAddress("")).toBe(true);
		expect(isBlockedAddress("fe80::1%eth0")).toBe(true);
	});
});
