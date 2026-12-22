// JSON for a <script type="application/ld+json"> tag. Plain JSON.stringify
// lets a value such as a candidate's intro end the script early with
// "</script>" and run its own HTML, so <, >, & and the two line separators
// JavaScript treats as newlines are written as \u escapes (still valid JSON).
const UNSAFE = /[<>&\u2028\u2029]/g;
const ESCAPES: Record<string, string> = {
  "<": "\\u003c",
  ">": "\\u003e",
  "&": "\\u0026",
  "\u2028": "\\u2028",
  "\u2029": "\\u2029",
};

export function jsonLd(obj: unknown): string {
  return (JSON.stringify(obj) ?? "null").replace(UNSAFE, (c) => ESCAPES[c]);
}
