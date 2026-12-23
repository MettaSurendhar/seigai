import { describe, expect, it } from "vitest";
import { extractTerms, suggestGlossary } from "./terms";

describe("extractTerms", () => {
  it("finds names, acronyms and two-word names, not common capitalised words", () => {
    expect(extractTerms("Real-time data with Apache Kafka\nOur AWS bill. PostgreSQL stores History")).toEqual([
      "Apache",
      "Kafka",
      "Apache Kafka",
      "AWS",
      "PostgreSQL",
    ]);
  });
});

describe("suggestGlossary", () => {
  it("ranks by frequency and skips terms already in the glossary", () => {
    const slides = [
      { index: 0, text: "Kafka and Grafana" },
      { index: 1, text: "Kafka again" },
    ];
    expect(suggestGlossary(slides, ["grafana"])).toEqual(["Kafka"]);
  });

  it("skips everyday slide words such as Demo and Agenda", () => {
    expect(extractTerms("Demo talk\nAgenda\nApache Kafka")).toEqual(["Apache", "Kafka", "Apache Kafka"]);
  });
});
