import rally from "@/content/rally.json";

/** Every string on the Rally page, typed from `content/rally.json`. */
export const content = rally;

export type Content = typeof rally;

/**
 * Fill `{name}` placeholders in a content template.
 *
 * Each `{name}` whose `name` is an own key of `values` is replaced with
 * `String(values[name])` (so `0` and `""` are valid values). Placeholders with
 * no matching key are left untouched. Replacement text is inserted literally.
 */
export function fill(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{([^{}]+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(values, name)
      ? String(values[name])
      : match,
  );
}
