import { describe, expect, it } from "vitest";
import { buildVCard, escapeText, fold } from "../src/lib/town/vcard.ts";
import { CARD_PERSON } from "../src/data/town/card.ts";
const person = {
  first: CARD_PERSON.first,
  last: CARD_PERSON.last,
  title: CARD_PERSON.title,
  org: CARD_PERSON.org,
  phoneDigits: CARD_PERSON.phone.digits,
  email: CARD_PERSON.email,
  website: CARD_PERSON.website,
  city: CARD_PERSON.city,
  country: CARD_PERSON.country,
};
describe("contact file (vCard)", () => {
  it("holds the card's details in vCard 3.0", () => {
    const v = buildVCard(person);
    expect(v.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\n")).toBe(true);
    expect(v.endsWith("END:VCARD\r\n")).toBe(true);
    expect(v).toContain("N:Jain;Neelesh;;;\r\n");
    expect(v).toContain("FN:Neelesh Jain\r\n");
    expect(v).toContain("ORG:Actuate Ops\r\n");
    expect(v).toContain("TITLE:CTO\r\n");
    expect(v).toContain("TEL;TYPE=CELL,VOICE:+917892910231\r\n");
    expect(v).toContain("EMAIL;TYPE=INTERNET,WORK:neelesh@actuateops.com\r\n");
    expect(v).not.toContain("PHOTO");
  });
  it("uses CRLF line ends only", () => {
    expect(buildVCard(person).replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });
  it("escapes commas, semicolons, backslashes and line breaks", () => {
    expect(escapeText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });
  it("folds long lines to 75 characters with a leading space", () => {
    const v = buildVCard({ ...person, photoJpegBase64: "A".repeat(500) });
    const lines = v.split("\r\n");
    expect(lines.every((l) => l.length <= 75)).toBe(true);
    const start = lines.findIndex((l) => l.startsWith("PHOTO"));
    const end = lines.findIndex((l) => l === "END:VCARD");
    const joined = lines.slice(start, end).map((l, i) => (i === 0 ? l : l.slice(1))).join("");
    expect(joined).toBe(`PHOTO;ENCODING=b;TYPE=JPEG:${"A".repeat(500)}`);
    expect(fold("short")).toBe("short");
  });
});
