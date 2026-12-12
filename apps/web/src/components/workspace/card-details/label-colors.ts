export const LABEL_COLOR_VALUES = {
  slate: "#64748b",
  red: "#dc2626",
  orange: "#ea580c",
  amber: "#d97706",
  green: "#16a34a",
  teal: "#0d9488",
  blue: "#2563eb",
  violet: "#7c3aed",
  pink: "#db2777",
} as const;

export type LabelColorName = keyof typeof LABEL_COLOR_VALUES;

export const LABEL_COLOR_OPTIONS = Object.keys(LABEL_COLOR_VALUES) as LabelColorName[];

export function labelColorValue(color: string): string {
  if (/^#[0-9a-fA-F]{6}$/.test(color)) {
    return color;
  }

  return LABEL_COLOR_VALUES[color as LabelColorName] ?? LABEL_COLOR_VALUES.slate;
}
