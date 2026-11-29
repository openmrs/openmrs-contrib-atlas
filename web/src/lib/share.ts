import type { PublicMarker } from "./types.ts";

/** How a marker was shared, as recorded by the `share` analytics event. */
export type ShareMethod =
  | "copy_link"
  | "linkedin"
  | "facebook"
  | "x"
  | "whatsapp"
  | "native"
  | "badge_copy"
  | "image_download"
  | "view_link"
  | "embed_copy"
  | "feed_copy";

/** Where the Share dialog was opened from; "view" is the top bar's Share this view. */
export type ShareSource = "details" | "prompt" | "email" | "view";

export type BadgeTheme = "light" | "dark";
export const BADGE_WIDTH = 200;
export const BADGE_HEIGHT = 44;
export const BADGE_ALT = "On the OpenMRS Atlas";

/** The marker's permalink on the address the visitor is using (specs/marker-sharing, "Copy link"). */
export function permalink(id: string, origin: string): string {
  return `${origin.replace(/\/$/, "")}/marker/${encodeURIComponent(id)}`;
}

export const shareText = (marker: Pick<PublicMarker, "name">) =>
  `${marker.name} on the OpenMRS Atlas`;

export type Network = "linkedin" | "facebook" | "x" | "whatsapp";
export const NETWORKS: { id: Network; label: string }[] = [
  { id: "linkedin", label: "LinkedIn" },
  { id: "facebook", label: "Facebook" },
  { id: "x", label: "X" },
  { id: "whatsapp", label: "WhatsApp" },
];

/** Each network's own share page, as a plain link: nothing is loaded from the networks. */
export function shareLinks(
  marker: Pick<PublicMarker, "id" | "name">,
  origin: string,
): Record<Network, string> {
  const url = encodeURIComponent(permalink(marker.id, origin));
  const text = encodeURIComponent(shareText(marker));
  return {
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
    x: `https://x.com/intent/post?url=${url}&text=${text}`,
    whatsapp: `https://wa.me/?text=${text}%20${url}`,
  };
}

export const badgeUrl = (origin: string, theme: BadgeTheme) =>
  `${origin.replace(/\/$/, "")}/badges/on-the-atlas-${theme}.svg`;

const attr = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => `&${{ "&": "amp", "<": "lt", ">": "gt", '"': "quot", "'": "#39" }[c]};`,
  );

/** The website badge as plain HTML: a link around an image, with no script or iframe. */
export function badgeSnippet(id: string, origin: string, theme: BadgeTheme): string {
  return (
    `<a href="${attr(permalink(id, origin))}">` +
    `<img src="${attr(badgeUrl(origin, theme))}" alt="${BADGE_ALT}" width="${BADGE_WIDTH}" height="${BADGE_HEIGHT}">` +
    `</a>`
  );
}

export const EMBED_TITLE = "OpenMRS Atlas map";
export const EMBED_SIZE = { min: 200, max: 4000 };

export interface EmbedSize {
  /** A width in pixels, or "full" for the width of the page it's put in. */
  width: number | "full";
  height: number;
}

/** A size as typed, as a whole number of pixels within what the snippet allows. */
export function clampSize(value: number): number {
  if (!Number.isFinite(value)) return EMBED_SIZE.min;
  return Math.min(EMBED_SIZE.max, Math.max(EMBED_SIZE.min, Math.round(value)));
}

/** The embed page's `<iframe>`, for any website (specs/map-embed, "Embed snippet"). */
export function embedSnippet(src: string, size: EmbedSize): string {
  const width = size.width === "full" ? "100%" : String(clampSize(size.width));
  return (
    `<iframe src="${attr(src)}" title="${EMBED_TITLE}" width="${width}" height="${clampSize(size.height)}"` +
    ` style="border:0" loading="lazy" allowfullscreen></iframe>`
  );
}

/** "Clínica Nuevas Raíces" → "clinica-nuevas-raices-openmrs-atlas.png". */
export function cardFileName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-+|-+$/g, "");
  return `${slug || "openmrs-atlas-site"}-openmrs-atlas.png`;
}
