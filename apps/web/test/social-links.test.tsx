import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SocialLinks } from "../src/SocialLinks";
import { safeExternalUrl } from "../src/lib/text";
import { I18nProvider } from "../src/i18n";

// Social Links of a Run Club (GLOSSARY.md): icon-only row on the club detail
// page — each link only when set, fixed order website → Strava → Instagram,
// new tab, and only http(s) URLs ever become hrefs (the URLs are written
// directly in the database, bypassing any API validation).

function render(element: React.ReactElement): string {
  return renderToStaticMarkup(<I18nProvider initialLocale="en">{element}</I18nProvider>);
}

describe("SocialLinks", () => {
  it("renders all three links in fixed order with accessible names and safe externals", () => {
    const html = render(
      <SocialLinks
        websiteUrl="https://www.paoburun.com/"
        stravaUrl="https://www.strava.com/clubs/1930413"
        instagramUrl="https://www.instagram.com/paobu_running/"
      />
    );
    const websiteIdx = html.indexOf('data-network="website"');
    const stravaIdx = html.indexOf('data-network="strava"');
    const instagramIdx = html.indexOf('data-network="instagram"');
    expect(websiteIdx).toBeGreaterThanOrEqual(0);
    expect(websiteIdx).toBeLessThan(stravaIdx);
    expect(stravaIdx).toBeLessThan(instagramIdx);
    expect(html).toContain('href="https://www.paoburun.com/"');
    expect(html).toContain('href="https://www.strava.com/clubs/1930413"');
    expect(html).toContain('href="https://www.instagram.com/paobu_running/"');
    expect(html.match(/target="_blank"/g)).toHaveLength(3);
    expect(html.match(/rel="noopener noreferrer"/g)).toHaveLength(3);
    expect(html).toContain('aria-label="Website"');
    expect(html).toContain('aria-label="Strava"');
    expect(html).toContain('aria-label="Instagram"');
    expect(html).toContain('title="Strava"');
    // Icon-only: no visible link text.
    expect(html).not.toContain(">Website<");
    expect(html).not.toContain(">Strava<");
    expect(html).not.toContain(">Instagram<");
  });

  it("renders only the links that are set", () => {
    const html = render(<SocialLinks instagramUrl="https://www.instagram.com/paobu_running/" />);
    expect(html).toContain('data-network="instagram"');
    expect(html).not.toContain('data-network="website"');
    expect(html).not.toContain('data-network="strava"');
    expect(html.match(/class="social-link"/g)).toHaveLength(1);
  });

  it("renders nothing at all when no link is set", () => {
    expect(render(<SocialLinks />)).toBe("");
  });

  it("drops unsafe or schemeless URLs instead of rendering them as hrefs", () => {
    const html = render(
      <SocialLinks
        websiteUrl="javascript:alert(1)"
        stravaUrl="strava.com/clubs/1930413"
        instagramUrl="  https://www.instagram.com/paobu_running/  "
      />
    );
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain('data-network="website"');
    expect(html).not.toContain('data-network="strava"');
    // Surrounding whitespace is trimmed; https passes.
    expect(html).toContain('href="https://www.instagram.com/paobu_running/"');
  });
});

describe("safeExternalUrl", () => {
  it("accepts http and https, trims surrounding whitespace", () => {
    expect(safeExternalUrl("https://example.com/")).toBe("https://example.com/");
    expect(safeExternalUrl("http://example.com")).toBe("http://example.com");
    expect(safeExternalUrl("  https://example.com/  ")).toBe("https://example.com/");
    expect(safeExternalUrl("HTTPS://example.com/")).toBe("HTTPS://example.com/");
  });

  it("rejects everything else", () => {
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("example.com")).toBeNull();
    expect(safeExternalUrl("//example.com")).toBeNull();
    expect(safeExternalUrl("")).toBeNull();
    expect(safeExternalUrl("   ")).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
    expect(safeExternalUrl(undefined)).toBeNull();
  });
});
