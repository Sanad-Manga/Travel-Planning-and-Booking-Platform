const DESCRIPTION_LENGTH = 160;

/** The meta description of a post: its first 160 characters on one line, cut at a word. */
export function describePost(body: string): string {
  const text = body.replace(/\s+/g, ' ').trim();
  if (text.length <= DESCRIPTION_LENGTH) return text;
  const cut = text.slice(0, DESCRIPTION_LENGTH - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${lastSpace > 80 ? cut.slice(0, lastSpace) : cut}…`;
}
