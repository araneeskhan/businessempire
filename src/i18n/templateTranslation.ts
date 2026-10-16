export type TemplateMatch = { key: string; values: Record<string, string> };
type Pattern = { key: string; expression: RegExp; slots: string[] };
const SLOT = /{{\s*([a-zA-Z_]\w*)\s*}}/g;
const RESERVED = new Set(['lng', 'ns', 'defaultValue', 'interpolation', 'returnObjects']);
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** English anchors match UI templates; interpolated names, money and IDs stay literal. */
export function createTemplateMatcher(keys: Iterable<string>) {
  const buckets = new Map<string, Pattern[]>();
  for (const key of keys) {
    const slots: string[] = [], pieces: string[] = [];
    let offset = 0;
    for (const match of key.matchAll(SLOT)) {
      pieces.push(key.slice(offset, match.index)); slots.push(match[1]);
      offset = match.index! + match[0].length;
    }
    if (!slots.length || slots.some(slot => RESERVED.has(slot))) continue;
    pieces.push(key.slice(offset));
    // Pure counters are not language. Requiring a word also prevents a generic
    // interpolation-only pattern from swallowing unrelated player text.
    if (!/[a-zA-Z]{3}/.test(pieces.join(''))) continue;
    const prefix = pieces[0].toLocaleLowerCase('en');
    const bucket = prefix ? prefix[0] : '*';
    const pattern = { key, slots, expression: new RegExp('^' + pieces.map(escape).join('(.+?)') + '$', 'iu') };
    const list = buckets.get(bucket) ?? [];
    list.push(pattern); buckets.set(bucket, list);
  }
  // Most-specific anchors win when a general and a detailed message overlap.
  for (const list of buckets.values()) list.sort((a, b) => b.key.length - a.key.length);
  return (value: string): TemplateMatch | undefined => {
    const text = value.replace(/\s+/g, ' ').trim();
    const candidates = [...(buckets.get(text[0]?.toLocaleLowerCase('en')) ?? []), ...(buckets.get('*') ?? [])];
    for (const pattern of candidates) {
      const matched = pattern.expression.exec(text);
      if (!matched) continue;
      const values: Record<string, string> = {};
      let valid = true;
      pattern.slots.forEach((slot, index) => {
        if (values[slot] !== undefined && values[slot] !== matched[index + 1]) valid = false;
        values[slot] = matched[index + 1];
      });
      if (valid) return { key: pattern.key, values };
    }
    return undefined;
  };
}
