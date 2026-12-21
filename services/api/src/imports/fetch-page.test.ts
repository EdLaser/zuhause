import { describe, expect, test } from "bun:test";
import { fetchPage, isPublicAddress, PageFetchError } from "./fetch-page.ts";

describe("isPublicAddress", () => {
  test("rejects private, loopback, link-local and reserved IPv4", () => {
    for (const ip of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "224.0.0.1",
      "255.255.255.255",
    ])
      expect(isPublicAddress(ip)).toBe(false);
  });

  test("accepts public IPv4", () => {
    for (const ip of ["93.184.216.34", "172.32.0.1", "8.8.8.8"])
      expect(isPublicAddress(ip)).toBe(true);
  });

  test("rejects private and mapped IPv6", () => {
    for (const ip of [
      "::1",
      "::",
      "fe80::1",
      "fd00::1",
      "::ffff:127.0.0.1",
      "::ffff:7f00:1",
      "64:ff9b::a00:1",
      "ff02::1",
    ])
      expect(isPublicAddress(ip)).toBe(false);
  });

  test("accepts public IPv6 and rejects non-addresses", () => {
    expect(isPublicAddress("2606:4700::6810:84e5")).toBe(true);
    expect(isPublicAddress("::ffff:8.8.8.8")).toBe(true);
    expect(isPublicAddress("localhost")).toBe(false);
  });
});

const html = (body: string, init: ResponseInit = {}) =>
  new Response(body, { headers: { "content-type": "text/html; charset=utf-8" }, ...init });

const publicDns = async () => ["93.184.216.34"];
const pdf = async () => new Response("%PDF", { headers: { "content-type": "application/pdf" } });

const reason = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error instanceof PageFetchError ? error.reason : "other";
  }
  return "none";
};

describe("fetchPage", () => {
  test("returns the page of a public host", async () => {
    const page = await fetchPage("https://moebel.example/sofa", {
      lookup: publicDns,
      fetch: (async () => html("<h1>Sofa</h1>")) as unknown as typeof fetch,
    });
    expect(page).toBe("<h1>Sofa</h1>");
  });

  test("blocks hosts that resolve to private addresses", async () => {
    let fetched = false;
    const result = await reason(
      fetchPage("https://intranet.example/", {
        lookup: async () => ["10.0.0.5"],
        fetch: (async () => ((fetched = true), html(""))) as unknown as typeof fetch,
      }),
    );
    expect(result).toBe("blocked");
    expect(fetched).toBe(false);
  });

  test("blocks IP literals, credentials and custom ports", async () => {
    const deps = { lookup: publicDns, fetch: (async () => html("")) as unknown as typeof fetch };
    expect(await reason(fetchPage("http://127.0.0.1/", deps))).toBe("blocked");
    expect(await reason(fetchPage("http://[::1]/", deps))).toBe("blocked");
    expect(await reason(fetchPage("https://user:pw@moebel.example/", deps))).toBe("blocked");
    expect(await reason(fetchPage("https://moebel.example:8443/", deps))).toBe("blocked");
  });

  test("re-checks every redirect hop", async () => {
    const result = await reason(
      fetchPage("https://moebel.example/go", {
        lookup: async (host) => (host === "moebel.example" ? ["93.184.216.34"] : ["192.168.0.1"]),
        fetch: (async () =>
          new Response(null, {
            status: 302,
            headers: { location: "http://router.example/admin" },
          })) as unknown as typeof fetch,
      }),
    );
    expect(result).toBe("blocked");
  });

  test("rejects non-HTML responses and HTTP errors", async () => {
    expect(
      await reason(
        fetchPage("https://moebel.example/a.pdf", {
          lookup: publicDns,
          fetch: pdf as unknown as typeof fetch,
        }),
      ),
    ).toBe("not-html");
    expect(
      await reason(
        fetchPage("https://moebel.example/gone", {
          lookup: publicDns,
          fetch: (async () => html("", { status: 404 })) as unknown as typeof fetch,
        }),
      ),
    ).toBe("http-error");
  });
});
