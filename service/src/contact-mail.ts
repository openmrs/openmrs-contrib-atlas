import { NO_REPLY_HTML, NO_REPLY_TEXT, emailLink } from "./help.ts";
import { escapeHtml } from "./html.ts";

/**
 * The two contact emails (specs/contact-relay): the link that confirms a visitor's address, and
 * the message relayed to a marker's contact email. Messages are plain text: the HTML version
 * escapes everything the sender wrote, so nothing they type becomes markup or a link tag.
 */

const site = (siteUrl: string) => siteUrl.replace(/\/+$/, "");
const markerUrl = (siteUrl: string, id: string) =>
  `${site(siteUrl)}/?marker=${encodeURIComponent(id)}`;

const page = (paragraphs: string[]) =>
  [
    '<!doctype html><html><body style="font-family: sans-serif; line-height: 1.5">',
    ...paragraphs.map((p) => `<p>${p}</p>`),
    "</body></html>",
  ].join("\n");

/** Line breaks kept, everything else escaped. */
const paragraphHtml = (value: string) => escapeHtml(value).replace(/\r?\n/g, "<br>");

export const CONFIRM_MINUTES = 10;

export function renderContactConfirm(input: { markerName: string; link: string }) {
  const { markerName, link } = input;
  const asked = `Someone, we hope you, asked to send a message to ${markerName} through the OpenMRS Atlas.`;
  const open = `To send it, open this link within ${CONFIRM_MINUTES} minutes and press "Send my message".`;
  const ignore = "If you didn't ask, ignore this email: nothing will be sent.";
  return {
    subject: `Confirm your message to ${markerName}`,
    text: [asked, "", `${open}`, link, "", ignore, "", NO_REPLY_TEXT, ""].join("\n"),
    html: page([
      escapeHtml(asked),
      `${escapeHtml(open)}<br>${emailLink(link, "Confirm and send my message")}`,
      escapeHtml(ignore),
      NO_REPLY_HTML,
    ]),
  };
}

export interface RelayedMessage {
  markerId: string;
  markerName: string;
  senderName: string;
  /** Set when the sender was signed in; their address came from their OpenMRS ID. */
  username?: string;
  message: string;
}

export function renderContactMessage(input: RelayedMessage, siteUrl: string) {
  const { markerId, markerName, senderName, username, message } = input;
  const who = username ? `${senderName} (OpenMRS ID: ${username})` : senderName;
  const url = markerUrl(siteUrl, markerId);
  const about = `This message was sent to you through the OpenMRS Atlas, about ${markerName}:`;
  const reply = `Reply to this email to answer ${senderName} directly. Your reply will show them your email address.`;
  const how = username
    ? "The sender's email address is the one on their OpenMRS ID."
    : "The sender confirmed their email address by opening a link the Atlas emailed to them.";
  const unchecked = "The Atlas doesn't check what senders write.";
  const stop =
    'To stop these messages, an owner or editor of the site can edit it on the Atlas and untick "Accept messages through the Atlas".';
  return {
    subject: `Message about ${markerName} from the OpenMRS Atlas`,
    text: [
      `${who} wrote:`,
      "",
      message,
      "",
      "--",
      `${about} ${url}`,
      reply,
      `${how} ${unchecked}`,
      stop,
      "",
    ].join("\n"),
    html: page([
      `${escapeHtml(who)} wrote:`,
      paragraphHtml(message),
      "<hr>",
      `${escapeHtml(about)} ${emailLink(url, markerName)}`,
      escapeHtml(reply),
      `${escapeHtml(how)} ${escapeHtml(unchecked)}`,
      escapeHtml(stop),
    ]),
  };
}
