import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { faqItems } from "../src/lib/faqItems";
import { FaqSection } from "../src/App";

// FAQ section on the welcome page: six static Q&As rendered as a native
// <details>/<summary> accordion between "Meet the clubs" and the final CTA.

describe("faqItems", () => {
  it("has six question-and-answer pairs", () => {
    expect(faqItems).toHaveLength(6);
    for (const item of faqItems) {
      expect(item.question).toBeTruthy();
      expect(item.answer).toBeTruthy();
    }
  });

  it("covers participation cost, sign-up, stamp collection, pace, completion, and prizes", () => {
    const questions = faqItems.map((item) => item.question.toLowerCase());
    expect(questions.some((q) => q.includes("free"))).toBe(true);
    expect(questions.some((q) => q.includes("sign up"))).toBe(true);
    expect(questions.some((q) => q.includes("stamp"))).toBe(true);
    expect(questions.some((q) => q.includes("pace"))).toBe(true);
    expect(questions.some((q) => q.includes("every club"))).toBe(true);
    expect(questions.some((q) => q.includes("prize"))).toBe(true);
  });
});

describe("FaqSection", () => {
  it("renders a heading and all six questions as collapsible details", () => {
    const html = renderToStaticMarkup(<FaqSection />);
    expect(html).toContain("Frequently asked questions");
    expect(html).toContain('id="faq"');
    for (const item of faqItems) {
      expect(html).toContain(item.question);
    }
    // Each Q&A is a native <details> with a <summary> — no JavaScript needed.
    const detailsCount = (html.match(/<details/g) ?? []).length;
    const summaryCount = (html.match(/<summary/g) ?? []).length;
    expect(detailsCount).toBe(6);
    expect(summaryCount).toBe(6);
    // Answers are present (checking for distinctive substrings that survive HTML escaping).
    expect(html).toContain("completely free");
    expect(html).toContain("QR code");
    expect(html).toContain("run detail page");
    expect(html).toContain("one slot per club");
    expect(html).toContain("distributed randomly");
  });

  it("starts with all items closed", () => {
    const html = renderToStaticMarkup(<FaqSection />);
    expect(html).not.toContain(" open");
    expect(html).not.toContain("open=");
  });
});
