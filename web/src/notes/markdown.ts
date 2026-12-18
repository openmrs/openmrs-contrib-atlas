import MarkdownItCallable, { type MarkdownIt, type StateInline } from "markdown-it";

/**
 * The Markdown a site's notes may use: a small CommonMark subset (specs/notes-formatting).
 *
 * markdown-it's `zero` preset has only paragraphs and text; the rules enabled below are the
 * whole allowlist. Anything else (headings, images, tables, quotes, rules, code, strikethrough,
 * HTML) has no rule to claim it, so it stays as the characters typed.
 */
export const RULES = ["list", "emphasis", "link", "autolink", "escape", "newline", "linkify"];

/** Links are made only to these schemes; any other link stays as the text typed. */
export function allowedLink(url: string): boolean {
  return /^(https:|mailto:)/i.test(url.trim());
}

/** An image kept as the characters typed; drawn as text. */
export const IMAGE_TEXT = "image_text";

/**
 * `![alt](url)` with images off would read as "!" and a link. This rule, ahead of `link`, keeps
 * the whole image as text instead.
 */
function imageAsText(state: StateInline, silent: boolean): boolean {
  const { src, pos, posMax } = state;
  if (src.charCodeAt(pos) !== 0x21 /* ! */ || src.charCodeAt(pos + 1) !== 0x5b /* [ */) {
    return false;
  }
  const labelEnd = state.md.helpers.parseLinkLabel(state, pos + 1, false);
  if (labelEnd < 0 || src.charCodeAt(labelEnd + 1) !== 0x28 /* ( */) return false;
  // The destination and optional title run to the matching ")"; nested parentheses count.
  let depth = 0;
  let end = labelEnd + 1;
  for (; end < posMax; end++) {
    const c = src.charCodeAt(end);
    if (c === 0x5c /* \ */) end++;
    else if (c === 0x28) depth++;
    else if (c === 0x29 && --depth === 0) break;
  }
  if (end >= posMax) return false;
  // Its own token type, so the linkify pass (which scans `text` tokens) leaves its URL alone.
  if (!silent) state.push(IMAGE_TEXT, "", 0).content = src.slice(pos, end + 1);
  state.pos = end + 1;
  return true;
}

export function createMarkdown(): MarkdownIt {
  const md = new MarkdownItCallable("zero", {
    html: false,
    breaks: true,
    linkify: true,
    maxNesting: 20,
  });
  md.enable(RULES);
  md.linkify.set({ fuzzyLink: false, fuzzyEmail: true, fuzzyIP: false });
  md.validateLink = allowedLink;
  md.inline.ruler.before("link", "image_as_text", imageAsText);
  md.renderer.rules[IMAGE_TEXT] = (tokens, i) => md.utils.escapeHtml(tokens[i]!.content);
  return md;
}

export const markdown = createMarkdown();
