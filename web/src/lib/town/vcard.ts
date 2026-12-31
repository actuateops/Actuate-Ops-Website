// Builds a contact file (vCard 3.0, RFC 2426), the format every iPhone and
// Android phone opens as "add this contact". Version 3.0 because it is the one
// both iOS and Android Contacts read reliably, photo included.
export interface VCardPerson {
  first: string;
  last: string;
  title: string;
  org: string;
  /** International digits without "+", e.g. 917892910231. */
  phoneDigits: string;
  email: string;
  website: string;
  city: string;
  country: string;
  /** A JPEG, base64-encoded, or leave out for no photo. */
  photoJpegBase64?: string;
}
/** Escapes a text value: backslash, comma, semicolon and line breaks. */
export const escapeText = (v: string) =>
  v.replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\r?\n/g, "\\n");
/** Folds a line to 75 characters; each continuation starts with a space. */
export function fold(line: string): string {
  if (line.length <= 75) return line;
  const parts = [line.slice(0, 75)];
  for (let i = 75; i < line.length; i += 74) parts.push(" " + line.slice(i, i + 74));
  return parts.join("\r\n");
}
export function buildVCard(p: VCardPerson): string {
  const e = escapeText;
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${e(p.last)};${e(p.first)};;;`,
    `FN:${e(`${p.first} ${p.last}`)}`,
    `ORG:${e(p.org)}`,
    `TITLE:${e(p.title)}`,
    `TEL;TYPE=CELL,VOICE:+${p.phoneDigits}`,
    `EMAIL;TYPE=INTERNET,WORK:${p.email}`,
    `URL:${p.website}`,
    `ADR;TYPE=WORK:;;;${e(p.city)};;;${e(p.country)}`,
    ...(p.photoJpegBase64 ? [`PHOTO;ENCODING=b;TYPE=JPEG:${p.photoJpegBase64}`] : []),
    "END:VCARD",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
