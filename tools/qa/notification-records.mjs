/** Android's active list only. An enqueue, history line or another app's ID is not a post. */
export function activeNotification(dump, packageName, expectedId) {
  const start = dump.search(/^[ \t]*Notification List:[ \t]*$/m);
  if (start < 0) return undefined;
  const active = dump.slice(start).split('\n').slice(1);
  for (const line of active) {
    if (/^ {0,2}\S[^\n]*:\s*$/.test(line)) break;
    const row = line.match(/^\s*NotificationRecord\([^\n]*?\bpkg=([^\s]+)\s[^\n]*?\bid=(\d+)\b/);
    if (!row || row[1] !== packageName) continue;
    const id = Number(row[2]);
    if (expectedId === undefined ? id >= 6800 && id <= 7100 : id === expectedId) return { id, line };
  }
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function attribute(node, name) {
  const value = node.match(new RegExp('(?:^|\\s)' + name + '="([^"]*)"'))?.[1] ?? '';
  return value.replace(/&(#(?:\d+|x[\da-f]+)|amp|lt|gt|quot|apos);/gi, (_, entity) => {
    if (entity[0] !== '#') return entities[entity] ?? '';
    const point = entity[1].toLowerCase() === 'x' ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    return point <= 0x10ffff ? String.fromCodePoint(point) : '';
  });
}

/** Bind visually unlabeled compact rows to the title already read from the active package/ID. */
export function shadeNotification(tree, appLabel, titles, exactPostedTitle) {
  const rows = tree.split('resource-id="com.android.systemui:id/expandableNotificationRow"').slice(1);
  const matches = [];
  for (const row of rows) {
    const nodes = row.match(/<node [^>]+/g) ?? [];
    const byId = id => nodes.find(node => attribute(node, 'resource-id') === 'android:id/' + id);
    const app = attribute(byId('app_name_text') ?? '', 'text');
    const title = byId('title');
    const label = attribute(title ?? '', 'text');
    if (!title || !titles.includes(label)) continue;
    const toggle = byId('expand_button');
    const mode = attribute(toggle ?? '', 'content-desc');
    if (app !== appLabel && (app || mode !== 'Expand' || label !== exactPostedTitle)) continue;
    matches.push({ title, label, toggle, mode, largeIcon: Boolean(byId('right_icon')), bigPicture: Boolean(byId('big_picture')) });
  }
  if (matches.length === 1) return matches[0];
}
