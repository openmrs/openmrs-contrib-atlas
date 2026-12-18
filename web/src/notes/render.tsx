import { createElement, type ReactNode } from "react";
import type { Token } from "markdown-it";
import { allowedLink, IMAGE_TEXT, markdown } from "./markdown.ts";

/**
 * Notes as React elements (specs/notes-formatting). Built from markdown-it's tokens, never from
 * its HTML output, so no markup string reaches the page: React escapes every text node. Only
 * the token types below become elements; any other token is drawn as its text.
 */
const ELEMENTS: Record<string, string> = {
  paragraph: "p",
  bullet_list: "ul",
  ordered_list: "ol",
  list_item: "li",
  strong: "strong",
  em: "em",
  link: "a",
};

/** rel for every link in notes: they come from users, and open in a new tab. */
export const LINK_REL = "nofollow ugc noopener noreferrer";

interface Frame {
  tag: string;
  props: Record<string, unknown>;
  children: ReactNode[];
}

function propsFor(token: Token): Record<string, unknown> {
  if (token.type === "link_open") {
    const href = String(token.attrGet("href") ?? "");
    // markdown-it has already checked it; checked again so nothing else can slip through.
    return allowedLink(href) ? { href, target: "_blank", rel: LINK_REL } : {};
  }
  if (token.type === "ordered_list_open") {
    const start = Number(token.attrGet("start"));
    return Number.isInteger(start) && start !== 1 ? { start } : {};
  }
  return {};
}

function build(tokens: Token[]): ReactNode[] {
  const root: Frame = { tag: "", props: {}, children: [] };
  const stack: Frame[] = [root];
  let key = 0;
  for (const token of tokens) {
    const top = stack[stack.length - 1]!;
    // A tight list's items hold paragraphs markdown-it marks hidden: no <p> for those.
    if (token.hidden) continue;
    const base = token.type.replace(/_(open|close)$/, "");
    const tag = ELEMENTS[base];
    if (tag && token.nesting === 1) {
      stack.push({ tag, props: propsFor(token), children: [] });
    } else if (tag && token.nesting === -1 && stack.length > 1) {
      const frame = stack.pop()!;
      // A link whose address didn't pass is drawn as its text alone.
      const element =
        frame.tag === "a" && !frame.props.href
          ? frame.children
          : createElement(frame.tag, { ...frame.props, key: key++ }, ...frame.children);
      stack[stack.length - 1]!.children.push(element);
    } else if (token.type === "inline") {
      top.children.push(...build(token.children ?? []));
    } else if (token.type === "softbreak" || token.type === "hardbreak") {
      top.children.push(createElement("br", { key: key++ }));
    } else if (token.type === "text" || token.type === IMAGE_TEXT || token.content) {
      top.children.push(token.content);
    }
  }
  return root.children;
}

/** The notes, formatted. */
export function renderNotes(source: string): ReactNode[] {
  return build(markdown.parse(source, {}));
}
