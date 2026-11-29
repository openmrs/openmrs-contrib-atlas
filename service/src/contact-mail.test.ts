import { describe, expect, it } from "vitest";
import { renderContactConfirm, renderContactMessage } from "./contact-mail.ts";

const SITE = "https://atlas.openmrs.org/";

describe("The relayed email (specs/contact-relay)", () => {
  const message = {
    markerId: "m1",
    markerName: "Kisumu Clinic",
    senderName: "Ana",
    username: "ana",
    message: 'Hello!\nSee <a href="https://evil.example">click</a>',
  };

  it("Scenario: What the recipient sees", () => {
    const email = renderContactMessage(message, SITE);
    expect(email.subject).toBe("Message about Kisumu Clinic from the OpenMRS Atlas");
    expect(email.text.startsWith("Ana (OpenMRS ID: ana) wrote:\n\nHello!")).toBe(true);
    expect(email.text).toContain("https://atlas.openmrs.org/?marker=m1");
    expect(email.text).toContain("The sender's email address is the one on their OpenMRS ID.");
    expect(email.text).toContain('untick "Accept messages through the Atlas"');
    expect(email.html).toContain("Ana (OpenMRS ID: ana) wrote:");
  });

  it("doesn't say replies are unread: replies go to the sender", () => {
    const email = renderContactMessage(message, SITE);
    expect(email.text).not.toContain("replies aren't read");
    expect(email.html).not.toContain("replies aren't read");
    expect(email.text).toContain("Reply to this email to answer Ana directly.");
  });

  it("Scenario: Markup in a message", () => {
    const { html, text } = renderContactMessage(message, SITE);
    expect(html).not.toContain('<a href="https://evil.example">');
    expect(html).toContain("&lt;a href=&quot;https://evil.example&quot;&gt;click&lt;/a&gt;");
    expect(html).toContain("Hello!<br>See");
    expect(text).toContain('<a href="https://evil.example">click</a>');
  });

  it("says how an anonymous sender's address was confirmed", () => {
    const email = renderContactMessage({ ...message, username: undefined }, SITE);
    expect(email.text.startsWith("Ana wrote:")).toBe(true);
    expect(email.text).toContain("confirmed their email address by opening a link");
  });
});

describe("The confirmation email", () => {
  it("gives the link, the 10 minutes, and what to do if it wasn't them", () => {
    const email = renderContactConfirm({
      markerName: "Kisumu <Clinic>",
      link: "https://atlas.openmrs.org/message?t=abc",
    });
    expect(email.subject).toBe("Confirm your message to Kisumu <Clinic>");
    expect(email.text).toContain("https://atlas.openmrs.org/message?t=abc");
    expect(email.text).toContain("within 10 minutes");
    expect(email.text).toContain("nothing will be sent");
    expect(email.text).toContain("replies aren't read");
    expect(email.html).toContain("Kisumu &lt;Clinic&gt;");
  });
});
