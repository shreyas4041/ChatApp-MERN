const dns = require("dns").promises;
const net = require("net");

const CACHE_TTL_MS = 15 * 60 * 1000;
const cache = new Map();

const isPrivateIp = (ip) => {
  if (!net.isIP(ip)) return true;
  if (ip === "127.0.0.1" || ip === "::1" || ip === "0.0.0.0") return true;
  if (ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("169.254.")) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true;
  if (ip.toLowerCase().startsWith("fc") || ip.toLowerCase().startsWith("fd") || ip.toLowerCase().startsWith("fe80")) {
    return true;
  }
  return false;
};

const decodeEntities = (str = "") =>
  str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();

const extractMeta = (html, name) => {
  const pattern = new RegExp(
    `<meta[^>]+(?:property|name)=["']${name}["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${name}["']`,
    "i",
  );
  const match = html.match(pattern);
  return decodeEntities(match?.[1] || match?.[2] || "");
};

const fetchLinkPreview = async (rawUrl) => {
  if (typeof rawUrl !== "string") return null;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (!["http:", "https:"].includes(parsed.protocol)) return null;

  const normalized = parsed.toString();
  const hit = cache.get(normalized);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data;

  // SSRF protection: ensure host does not resolve to private/loopback IP.
  try {
    const records = await dns.lookup(parsed.hostname, { all: true });
    if (!records.length || records.some((r) => isPrivateIp(r.address))) {
      return null;
    }
  } catch {
    return null;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(normalized, {
      signal: controller.signal,
      headers: { "User-Agent": "VynoraLinkPreview/1.0" },
      redirect: "follow",
    });
    clearTimeout(timer);

    const contentType = res.headers.get("content-type") || "";
    if (!res.ok || !contentType.includes("text/html")) return null;

    const reader = res.body?.getReader();
    let html = "";
    if (reader) {
      let bytes = 0;
      const decoder = new TextDecoder();
      while (bytes < 180000) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        html += decoder.decode(value, { stream: true });
        if (html.includes("</head>")) break;
      }
      reader.cancel().catch(() => {});
    } else {
      html = (await res.text()).slice(0, 180000);
    }

    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = (extractMeta(html, "og:title") || decodeEntities(titleMatch?.[1] || "")).slice(0, 160);
    const description = (
      extractMeta(html, "og:description") || extractMeta(html, "description")
    ).slice(0, 300);
    let image = extractMeta(html, "og:image");
    if (image && !/^https?:\/\//i.test(image)) {
      try {
        image = new URL(image, normalized).toString();
      } catch {
        image = "";
      }
    }
    const siteName = (extractMeta(html, "og:site_name") || parsed.hostname).slice(0, 80);

    if (!title && !description) return null;
    const data = { url: normalized, title, description, image, siteName };
    cache.set(normalized, { at: Date.now(), data });
    return data;
  } catch {
    return null;
  }
};

module.exports = { fetchLinkPreview, isPrivateIp };
