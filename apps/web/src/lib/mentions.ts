export interface MentionQuery {
  start: number;
  query: string;
}

/**
 * Finds the active @mention token directly before the caret. Mentions only
 * start at the beginning of the text, after whitespace, or after an opening
 * parenthesis so email addresses do not trigger the picker.
 */
export function findMentionQuery(value: string, caret = value.length): MentionQuery | null {
  const before = value.slice(0, Math.max(0, Math.min(caret, value.length)));
  const match = /(^|[\s(])@([\p{L}\p{N}._-]*)$/u.exec(before);

  if (!match) {
    return null;
  }

  const query = match[2] ?? "";

  return {
    start: before.length - query.length - 1,
    query,
  };
}

export function applyMention(
  value: string,
  caret: number,
  mention: MentionQuery,
  displayName: string,
): { value: string; caret: number } {
  const name = displayName.replace(/\s+/g, " ").trim() || "member";
  const inserted = `@${name} `;

  return {
    value: `${value.slice(0, mention.start)}${inserted}${value.slice(caret)}`,
    caret: mention.start + inserted.length,
  };
}
