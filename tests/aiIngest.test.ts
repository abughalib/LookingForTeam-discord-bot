import { describe, expect, it } from "@jest/globals";
import {
  buildContextualHeader,
  chunkPages,
  computeContentHash,
  deriveDocId,
  detectHeading,
  extractImageAssetPaths,
  extractTextFromHtml,
  normalizeStructuredText,
} from "../utils/ai/ingest";

describe("AI ingestion helpers", () => {
  it("normalizes structured text while preserving paragraph and bullet breaks", () => {
    const raw =
      "Intro line-\nwrap\r\n\r\n12\n\n- Bullet one   with   spaces\n- Bullet two\n\n\n\nNext paragraph";
    const cleaned = normalizeStructuredText(raw);
    expect(cleaned).toContain("Intro linewrap");
    expect(cleaned).not.toMatch(/^\s*12\s*$/m);
    expect(cleaned).toContain("- Bullet one with spaces\n- Bullet two");
    expect(cleaned).toContain("\n\nNext paragraph");
  });

  it("extracts readable text and headings from HTML", () => {
    const html = `
      <html>
        <head><style>.x{color:red}</style><script>alert(1)</script></head>
        <body>
          <nav>Home | About</nav>
          <h2>War Mechanics</h2>
          <p>Combat bonds win wars &amp; civil wars.</p>
          <ul><li>Low CZ</li><li>High CZ</li></ul>
        </body>
      </html>
    `;
    const text = extractTextFromHtml(html);
    expect(text).not.toContain("alert(1)");
    expect(text).not.toContain("Home | About");
    expect(text).toContain("## War Mechanics");
    expect(text).toContain("wars & civil wars.");
    expect(text).toContain("- Low CZ");
  });

  it("detects markdown, numbered, and uppercase PDF headings", () => {
    expect(detectHeading("## War & Elections")).toBe("War & Elections");
    expect(detectHeading("2.1 Conflict Zones")).toBe("2.1 Conflict Zones");
    expect(detectHeading("RETREAT MECHANICS")).toBe("RETREAT MECHANICS");
    expect(
      detectHeading(
        "This is a regular prose sentence describing how bounty hunting works.",
      ),
    ).toBeNull();
  });

  it("chunks pages with section/page metadata and contextual search headers", () => {
    const pages = [
      {
        pageNumber: 1,
        text: "# Reputation vs Influence\n\nReputation tracks your personal standing with a faction.\n\nInfluence measures a faction's control in the star system.",
      },
      {
        pageNumber: 2,
        text: "## War and Elections\n\n" + "Combat bonds push the war bar forward every daily BGS tick. ".repeat(12),
      },
    ];

    const chunks = chunkPages(pages, {
      title: "BGS Guide",
      tags: ["bgs", "factions"],
      maxChunkChars: 450,
      overlapChars: 80,
    });

    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0].section).toBe("Reputation vs Influence");
    expect(chunks[0].pageStart).toBe(1);
    expect(chunks[0].searchText).toContain(
      "[Document: BGS Guide | Section: Reputation vs Influence | Page: 1 | Topics: bgs, factions]",
    );
    expect(chunks[chunks.length - 1].section).toBe("War and Elections");
    expect(chunks[chunks.length - 1].pageStart).toBe(2);
  });

  it("builds contextual headers, hashes, and safe docIds cleanly", () => {
    expect(
      buildContextualHeader({
        title: "BGS Guide",
        section: "Expansion",
        pageStart: 10,
        pageEnd: 11,
      }),
    ).toBe("[Document: BGS Guide | Section: Expansion | Page: 10-11]");
    expect(deriveDocId("https://example.com/guides/BGS_Guide_2026.pdf?v=2")).toBe(
      "bgs-guide-2026",
    );
    expect(computeContentHash("abc")).toBe(computeContentHash("abc"));
    expect(computeContentHash("abc")).not.toBe(computeContentHash("abcd"));
  });

  it("extracts safe relative image asset paths and strips base64 data URIs", () => {
    const sample =
      "See chart:\n[ImageAsset: bgs-v4/page-14-img-1.png]\n" +
      "[ImageAsset: ../etc/passwd]\n" +
      "[ImageAsset: /abs/path.png]\n" +
      "![logo](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==)";
    expect(extractImageAssetPaths(sample)).toEqual(["bgs-v4/page-14-img-1.png"]);
    expect(normalizeStructuredText(sample)).not.toContain("data:image/png;base64");
  });
});
