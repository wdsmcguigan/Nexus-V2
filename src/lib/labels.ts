/**
 * Label name helpers.
 *
 * Gmail nested labels store the full path in the label name, using "/" as the
 * hierarchy separator (e.g. "Other Services/Amazon/AWS" — see
 * src-tauri/src/gmail/label_map.rs). For compact surfaces like the inbox row
 * chip we show only the leaf segment; the full path stays available as a
 * hover title.
 */

/** Returns the trailing segment of a slash-delimited label path. */
export function labelLeaf(name: string): string {
  const idx = name.lastIndexOf("/");
  return idx === -1 ? name : name.slice(idx + 1);
}
