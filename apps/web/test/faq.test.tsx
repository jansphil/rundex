import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { FaqSection } from "../src/App";
import { I18nProvider } from "../src/i18n";

// FAQ section on the welcome page: six static Q&As rendered as a native
// <details>/<summary> accordion between "Meet the clubs" and the final CTA.

function render(element: React.ReactElement): string {
  return renderToStaticMarkup(<I18nProvider initialLocale="en">{element}</I18nProvider>);
}

describe("FaqSection", () => {
  it("renders a heading and all six questions as collapsible details", () => {
    const html = render(<FaqSection />);
    expect(html).toContain("Frequently asked questions");
    expect(html).toContain('id="faq"');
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
    const html = render(<FaqSection />);
    expect(html).not.toContain(" open");
    expect(html).not.toContain("open=");
  });

  it("renders German FAQ when locale is de", () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLocale="de">
        <FaqSection />
      </I18nProvider>
    );
    expect(html).toContain("Häufig gestellte Fragen");
    expect(html).toContain("kostenlos");
  });

  it("groups the six questions into two labeled clusters of at most four (critique F15)", () => {
    const html = render(<FaqSection />);
    expect(html).toContain("Joining");
    expect(html).toContain("Stamps &amp; prizes");
    // Joining: free / sign up / pace — then the Stamps & prizes cluster starts.
    expect(html.indexOf("Is it free")).toBeLessThan(html.indexOf("Stamps &amp; prizes"));
    expect(html.indexOf("What pace")).toBeLessThan(html.indexOf("Stamps &amp; prizes"));
    expect(html.indexOf("Stamps &amp; prizes")).toBeLessThan(html.indexOf("How do I collect"));
    // Each cluster holds at most four questions.
    const groups = html.split(/<h3 class="faq-group-label">/).slice(1);
    expect(groups.length).toBe(2);
    for (const group of groups) {
      expect((group.match(/<details/g) ?? []).length).toBeLessThanOrEqual(4);
    }
  });

  it("renders German group labels when locale is de", () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLocale="de">
        <FaqSection />
      </I18nProvider>
    );
    expect(html).toContain("Mitmachen");
    expect(html).toContain("Stempel &amp; Preise");
  });
});
