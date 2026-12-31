import { buildFields, capEmbedFields, clampText } from "../utils/embedUtils";

describe("utils/embedUtils", () => {
  describe("clampText", () => {
    it("replaces empty values with fallback and truncates long strings cleanly", () => {
      expect(clampText("", 10)).toBe("N/A");
      expect(clampText("   ", 10, "None")).toBe("None");
      expect(clampText("hello", 10)).toBe("hello");
      expect(clampText("abcdefghijkl", 10)).toBe("abcdefg...");
    });
  });

  describe("buildFields", () => {
    it("sanitizes empty values and pairs up to the shorter array length", () => {
      expect(buildFields(["A", "B", "Extra"], ["", "val"])).toEqual([
        { name: "A", value: "N/A", inline: false },
        { name: "B", value: "val", inline: false },
      ]);
    });
  });

  describe("capEmbedFields", () => {
    it("caps fields to 25 and appends an overflow summary field when provided", () => {
      const fields = Array.from({ length: 30 }, (_, i) => ({
        name: `Field ${i}`,
        value: `${i}`,
      }));

      const capped = capEmbedFields(fields, (omitted) => ({
        name: "Overflow",
        value: `${omitted} omitted`,
      }));

      expect(capped).toHaveLength(25);
      expect(capped[24]).toEqual({ name: "Overflow", value: "6 omitted" });
    });
  });
});
