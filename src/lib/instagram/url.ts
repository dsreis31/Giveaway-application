/**
 * Accepts Instagram post / Reel links (or a bare media ID) and extracts what we
 * need to find the media on the connected account. Pure: safe for client and server.
 *
 *   https://www.instagram.com/p/DAbC123xYz/
 *   https://instagram.com/reel/DAbC123xYz?igsh=...
 *   https://www.instagram.com/diogoscents/reel/DAbC123xYz/
 *   17912345678901234   (media ID)
 */
export type ParsedMediaRef = { kind: "shortcode"; shortcode: string } | { kind: "mediaId"; mediaId: string };

const HOSTS = new Set(["instagram.com", "www.instagram.com", "m.instagram.com", "instagr.am", "www.instagr.am"]);
const SHORTCODE = /^[A-Za-z0-9_-]{5,64}$/;

export function parseMediaReference(input: string): ParsedMediaRef | null {
  const raw = input.trim();
  if (!raw) return null;
  if (/^\d{5,30}$/.test(raw)) return { kind: "mediaId", mediaId: raw };

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!HOSTS.has(url.hostname.toLowerCase())) return null;

  const parts = url.pathname.split("/").filter(Boolean);
  // Optional username segment before p/reel/reels/tv.
  const idx = parts.findIndex((p) => ["p", "reel", "reels", "tv"].includes(p.toLowerCase()));
  if (idx < 0 || idx > 1) return null;
  const code = parts[idx + 1];
  if (!code || !SHORTCODE.test(code)) return null;
  return { kind: "shortcode", shortcode: code };
}
