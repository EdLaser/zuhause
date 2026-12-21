import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

/** Why a page could not be fetched; the web app words these for people. */
export type FetchFailure = "blocked" | "unreachable" | "not-html" | "http-error";

export class PageFetchError extends Error {
  constructor(readonly reason: FetchFailure) {
    super(`Page fetch failed: ${reason}`);
  }
}

export interface FetchPageDeps {
  lookup?: (hostname: string) => Promise<string[]>;
  fetch?: typeof fetch;
}

const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 8000;
const MAX_BYTES = 3 * 1024 * 1024;

/** IPv4 ranges that are not on the public internet (private, loopback, link-local, reserved…). */
const PRIVATE_V4: Array<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

const v4ToInt = (ip: string) =>
  ip.split(".").reduce((n, octet) => (n << 8) + Number(octet), 0) >>> 0;

function isPublicV4(ip: string): boolean {
  const n = v4ToInt(ip);
  return !PRIVATE_V4.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (n & mask) === (v4ToInt(base) & mask);
  });
}

const hexGroups = (part?: string) => (part ? part.split(":").map((g) => parseInt(g, 16)) : []);

/** Expands an IPv6 address into its eight 16-bit groups. */
function v6Groups(ip: string): number[] {
  let address = ip.toLowerCase().split("%")[0]!;
  // An embedded IPv4 tail (e.g. ::ffff:10.0.0.1) becomes two groups.
  const v4 = address.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const n = v4ToInt(v4[1]!);
    address = `${address.slice(0, -v4[1]!.length)}${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`;
  }
  const [head, tail] = address.split("::");
  const front = hexGroups(head);
  const back = tail === undefined ? [] : hexGroups(tail);
  return [...front, ...Array(8 - front.length - back.length).fill(0), ...back];
}

function isPublicV6(ip: string): boolean {
  const g = v6Groups(ip);
  const embeddedV4 = () => `${g[6]! >> 8}.${g[6]! & 255}.${g[7]! >> 8}.${g[7]! & 255}`;
  if (g.every((x) => x === 0)) return false; // ::
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return false; // ::1
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return isPublicV4(embeddedV4()); // ::ffff:a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b) return isPublicV4(embeddedV4()); // NAT64
  if ((g[0]! & 0xfe00) === 0xfc00) return false; // fc00::/7 unique local
  if ((g[0]! & 0xffc0) === 0xfe80) return false; // fe80::/10 link-local
  if ((g[0]! & 0xff00) === 0xff00) return false; // ff00::/8 multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false; // documentation
  return true;
}

/** True when `ip` is an address on the public internet. */
export function isPublicAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return isPublicV4(ip);
  if (version === 6) return isPublicV6(ip);
  return false;
}

const defaultLookup = async (hostname: string) =>
  (await dnsLookup(hostname, { all: true, verbatim: true })).map((a) => a.address);

/** Rejects anything but http(s) on default ports to hosts that resolve to public addresses only. */
async function assertFetchable(url: URL, lookup: (hostname: string) => Promise<string[]>) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new PageFetchError("blocked");
  if (url.username || url.password || url.port) throw new PageFetchError("blocked");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  try {
    addresses = isIP(host) ? [host] : await lookup(host);
  } catch {
    throw new PageFetchError("unreachable");
  }
  if (!addresses.length || !addresses.every(isPublicAddress)) throw new PageFetchError("blocked");
}

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  // Product data sits early in the page; past the cap the rest is dropped, not an error.
  while (size < MAX_BYTES) {
    // oxlint-disable-next-line no-await-in-loop -- a stream is read one chunk after the other
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder().decode(Buffer.concat(chunks).subarray(0, MAX_BYTES));
}

/**
 * Fetches a product page for import, guarding against server-side request forgery: only
 * public hosts, redirects re-checked hop by hop, a time limit and a size cap.
 *
 * Residual risk: the check resolves DNS separately from fetch, so a host that changes its
 * answer between the two (DNS rebinding) could still reach a private address. Run the API
 * with outbound access restricted to the public internet as the second line of defence.
 */
export async function fetchPage(rawUrl: string, deps: FetchPageDeps = {}): Promise<string> {
  const lookup = deps.lookup ?? defaultLookup;
  const doFetch = deps.fetch ?? fetch;
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = new URL(rawUrl);

  // Redirects are followed one hop at a time, each hop checked before it is fetched.
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    // oxlint-disable-next-line no-await-in-loop -- each hop depends on the previous response
    await assertFetchable(url, lookup);
    let response: Response;
    try {
      // oxlint-disable-next-line no-await-in-loop -- each hop depends on the previous response
      response = await doFetch(url, {
        redirect: "manual",
        signal,
        headers: {
          accept: "text/html,application/xhtml+xml",
          "accept-language": "de-DE,de;q=0.9,en;q=0.5",
          "user-agent": "Mozilla/5.0 (compatible; zuhause-import/0.1)",
        },
      });
    } catch {
      throw new PageFetchError("unreachable");
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new PageFetchError("http-error");
      url = new URL(location, url);
      continue;
    }
    if (!response.ok) throw new PageFetchError("http-error");
    const type = response.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml\+xml/i.test(type)) throw new PageFetchError("not-html");
    return readCapped(response);
  }
  throw new PageFetchError("unreachable");
}
