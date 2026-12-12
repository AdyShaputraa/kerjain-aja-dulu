import { describe, expect, it } from "vitest";

import { localeOrDefault, renderNotificationEmail } from "../src/lib/email-templates";

const variables = {
  actorName: "Andi",
  cardTitle: "Fix login",
  boardName: "Roadmap",
  url: "http://localhost:3000/boards/board-1",
  dueDate: "2026-12-14T00:00:00.000Z",
};

describe("notification email templates", () => {
  it("renders an Indonesian mention email", () => {
    const email = renderNotificationEmail({ template: "mention", locale: "id", variables });

    expect(email.subject).toBe("Anda disebut di Fix login");
    expect(email.text).toContain("Andi menyebut Anda dalam komentar");
    expect(email.text).toContain("Buka board: http://localhost:3000/boards/board-1");
    expect(email.html).toContain("<p>Halo,</p>");
  });

  it("renders an English assignment email", () => {
    const email = renderNotificationEmail({ template: "assignment", locale: "en", variables });

    expect(email.subject).toBe("You were assigned to Fix login");
    expect(email.text).toContain("Andi assigned you");
    expect(email.text).toContain("Open the board");
  });

  it("renders comment and due date copy", () => {
    const comment = renderNotificationEmail({ template: "comment", locale: "id", variables });
    const due = renderNotificationEmail({ template: "due_date", locale: "en", variables });

    expect(comment.subject).toBe("Komentar baru di Fix login");
    expect(due.subject).toBe("Fix login is due soon");
    expect(due.text).toContain("2026-12-14T00:00:00.000Z");
  });

  it("escapes HTML in user-controlled values", () => {
    const email = renderNotificationEmail({
      template: "mention",
      locale: "en",
      variables: {
        ...variables,
        actorName: "<script>alert(1)</script>",
        cardTitle: `"quoted" & <b>bold</b>`,
      },
    });

    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.html).toContain("&quot;quoted&quot; &amp; &lt;b&gt;bold&lt;/b&gt;");
    expect(email.text).toContain("<script>");
  });

  it("rejects non-http links in HTML", () => {
    const email = renderNotificationEmail({
      template: "mention",
      locale: "id",
      variables: { ...variables, url: "javascript:alert(1)" },
    });

    expect(email.html).toContain('href="#"');
  });

  it("normalizes locales", () => {
    expect(localeOrDefault("en")).toBe("en");
    expect(localeOrDefault("id")).toBe("id");
    expect(localeOrDefault("fr")).toBe("id");
    expect(localeOrDefault(null)).toBe("id");
  });
});
