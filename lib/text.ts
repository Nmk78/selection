// Some bios are typed with "fancy" Unicode letters (Mathematical Bold etc.,
// U+1D400–U+1D7FF), which render in a serif style. NFKC maps them back to
// plain letters without touching Burmese text.
export function plainText(input: string | undefined | null): string {
  return String(input ?? "").replace(/[\u{1D400}-\u{1D7FF}]/gu, (ch) =>
    ch.normalize("NFKC")
  );
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}
