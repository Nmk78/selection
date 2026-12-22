import { describe, it, expect } from "vitest";
import {
  stripSecretParams,
  redactSecretParamsInText,
  withoutSecretParams,
  scrubSecretParamsDeep,
} from "@/lib/secretParams";
import { jsonLd } from "@/lib/jsonLd";
import { networkKey } from "@/convex/network";

describe("stripSecretParams", () => {
  it("removes key and j from absolute URLs and keeps the rest", () => {
    expect(stripSecretParams("https://x.app/my/check?key=AB12CD&ref=qr")).toBe("https://x.app/my/check?ref=qr");
    expect(stripSecretParams("https://x.app/en/judge?j=SECRET")).toBe("https://x.app/en/judge");
    expect(stripSecretParams("https://x.app/en/judge?a=1&j=SECRET#top")).toBe("https://x.app/en/judge?a=1#top");
  });
  it("handles paths and bare query strings", () => {
    expect(stripSecretParams("/my/check?key=AB12")).toBe("/my/check");
    expect(stripSecretParams("?key=AB12&x=1")).toBe("?x=1");
  });
  it("leaves other params and strings alone", () => {
    expect(stripSecretParams("https://x.app/my?monkey=1&jj=2")).toBe("https://x.app/my?monkey=1&jj=2");
    expect(stripSecretParams("https://x.app/my")).toBe("https://x.app/my");
    expect(stripSecretParams("hello")).toBe("hello");
  });
  it("redacts a key nested inside another param", () => {
    const out = stripSecretParams("https://x.app/signin?next=%2Fcheck%3Fkey%3DAB12%26x%3D1");
    expect(out).not.toContain("AB12");
    expect(out).toContain("x%3D1");
  });
});

describe("redactSecretParamsInText / withoutSecretParams / scrubSecretParamsDeep", () => {
  it("blanks values inside text", () => {
    expect(redactSecretParamsInText('a:href="/my/check?key=AB12";nth-child')).toBe('a:href="/my/check?key=";nth-child');
  });
  it("drops key and j from a query string", () => {
    expect(withoutSecretParams("key=AB&j=CD&tab=2")).toBe("tab=2");
    expect(withoutSecretParams(new URLSearchParams("j=1"))).toBe("");
    expect(withoutSecretParams(null)).toBe("");
  });
  it("scrubs URL-looking strings anywhere in an event", () => {
    const event = {
      $current_url: "https://x.app/my/check?key=AB12",
      $referrer: "https://x.app/en/judge?j=ZZ9",
      $pathname: "/my/check",
      $set: { $initial_current_url: "https://x.app/my/check?key=AB12&utm_source=qr" },
      $snapshot_data: [{ type: 4, data: { href: "https://x.app/en/judge?j=ZZ9", width: 390 } }],
      count: 3,
    };
    scrubSecretParamsDeep(event);
    expect(JSON.stringify(event)).not.toMatch(/AB12|ZZ9/);
    expect(event.$set.$initial_current_url).toBe("https://x.app/my/check?utm_source=qr");
    expect(event.count).toBe(3);
  });
});

describe("jsonLd", () => {
  it("escapes characters that could end the script tag", () => {
    const out = jsonLd({ intro: "</script><script>alert(1)</script> & \u2028\u2029" });
    expect(out).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(out)).toEqual({ intro: "</script><script>alert(1)</script> & \u2028\u2029" });
  });
});

describe("networkKey", () => {
  it("keeps IPv4 as is", () => {
    expect(networkKey("203.0.113.7")).toBe("203.0.113.7");
    expect(networkKey("unknown")).toBe("unknown");
  });
  it("buckets IPv6 by /64", () => {
    expect(networkKey("2001:db8:abcd:12:1:2:3:4")).toBe("2001:db8:abcd:12::/64");
    expect(networkKey("2001:0db8:abcd:0012:ffff:0:0:1")).toBe("2001:db8:abcd:12::/64");
    expect(networkKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(networkKey("[2001:db8:1:2::5]")).toBe("2001:db8:1:2::/64");
    expect(networkKey("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
    expect(networkKey("::1")).toBe("0:0:0:0::/64");
  });
  it("treats IPv4-mapped IPv6 as IPv4", () => {
    expect(networkKey("::ffff:198.51.100.2")).toBe("198.51.100.2");
  });
});
