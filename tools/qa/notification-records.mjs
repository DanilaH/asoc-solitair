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
