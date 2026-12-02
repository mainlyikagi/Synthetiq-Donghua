// Anime Cube module (donghua). Generic WordPress "AnimeStream"-theme scraper.
// NOTE: untested. The http() adapter below is a guess at the Synthetiq runtime; adjust if needed.
const BASE = "https://animecube.live";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15";

async function http(url) {
  const headers = { "User-Agent": UA, "Referer": BASE + "/" };
  if (typeof nativeHttp === "function") {
    const r = await nativeHttp({ url, method: "GET", headers });
    return typeof r === "string" ? r : (r.body || r.text || "");
  }
  const r = await fetch(url, { headers });
  return await r.text();
}
const clean = s => (s || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#8217;|&#039;/g, "'").replace(/\s+/g, " ").trim();
const abs = u => !u ? "" : u.startsWith("http") ? u : u.startsWith("//") ? "https:" + u : BASE + (u.startsWith("/") ? "" : "/") + u;

function parseCards(html) {
  const out = [], seen = {};
  const re = /<article[^>]*class="[^"]*bs[^"]*"[\s\S]*?<\/article>/g;
  (html.match(re) || []).forEach(block => {
    const a = block.match(/<a[^>]+href="([^"]+)"[^>]*(?:title="([^"]*)")?/);
    if (!a || seen[a[1]]) return;
    seen[a[1]] = 1;
    const img = block.match(/<img[^>]+(?:data-src|src)="([^"]+)"/);
    const t = block.match(/class="tt"[^>]*>([\s\S]*?)<\/(?:div|h2)>/);
    out.push({ id: a[1], title: clean(t ? t[1] : a[2]), image: abs(img && img[1]), url: a[1] });
  });
  return out;
}

async function discoveryHome() {
  const html = await http(BASE + "/");
  return [{ title: "Latest", items: parseCards(html) }];
}
async function discoveryFeed(page) {
  return parseCards(await http(BASE + "/anime/?page=" + (page || 1) + "&order=update"));
}
async function search(query, page) {
  return parseCards(await http(BASE + "/?s=" + encodeURIComponent(query) + (page > 1 ? "&paged=" + page : "")));
}
async function extractDetails(url) {
  const html = await http(url);
  const title = clean((html.match(/<h1[^>]*class="entry-title"[^>]*>([\s\S]*?)<\/h1>/) || [])[1]);
  const desc = clean((html.match(/class="entry-content[^"]*"[^>]*>([\s\S]*?)<\/div>/) || [])[1]);
  const img = (html.match(/class="thumb"[\s\S]*?<img[^>]+(?:data-src|src)="([^"]+)"/) || [])[1];
  return { title, description: desc, image: abs(img), url };
}
async function extractEpisodes(url) {
  const html = await http(url);
  const eps = [], re = /<li[^>]*data-index="[^"]*"[\s\S]*?<a[^>]+href="([^"]+)"[\s\S]*?<div class="epl-num">([\s\S]*?)<\/div>/g;
  let m;
  while ((m = re.exec(html))) eps.push({ id: m[1], url: m[1], number: clean(m[2]) });
  return eps.reverse();
}
async function extractStreams(episodeUrl) {
  const html = await http(episodeUrl);
  const streams = [];
  const opt = /<option[^>]+value="([^"]+)"[^>]*>([\s\S]*?)<\/option>/g;
  let m;
  while ((m = opt.exec(html))) {
    let v = m[1];
    if (!v || v.length < 8) continue;
    try { if (!/^https?:|^</.test(v)) v = atob(v); } catch (e) { continue; }
    const src = (v.match(/src=["']([^"']+)/) || [null, v])[1];
    if (/^(https?:)?\/\//.test(src)) streams.push({ server: clean(m[2]), url: abs(src), type: /\.m3u8/.test(src) ? "hls" : "embed", headers: { Referer: BASE + "/" } });
  }
  const f = html.match(/<iframe[^>]+src="([^"]+)"/);
  if (!streams.length && f) streams.push({ server: "Default", url: abs(f[1]), type: "embed", headers: { Referer: BASE + "/" } });
  return streams;
}
module.exports = { discoveryHome, discoveryFeed, search, extractDetails, extractEpisodes, extractStreams };
