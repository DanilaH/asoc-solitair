import { copyOrExposeText, StartupResourceDiagnostics, StartupTimeline } from '@danilah/mini-games-kit/startup';

export const startup = new StartupTimeline<'entry' | 'fonts' | 'save' | 'recovery' | 'renderer' | 'paint'>();
export const startupResources = new StartupResourceDiagnostics({ slowestLimit: 6 });
const storageKey = 'solitaire.test.diagnostics.v1';
type Field = string | number | boolean;
const LIMIT = 100;
const validField = (v: unknown): v is Field =>
  typeof v === 'boolean' || typeof v === 'number' && Number.isFinite(v) ||
  typeof v === 'string' && /^[a-zA-Z0-9_.:-]{0,80}$/.test(v);

export function createReleaseDiagnostics() {
  let enabled = false, rows: Record<string, Field>[] = [];
  let exposed: HTMLTextAreaElement | undefined;
  return {
    enable() {
      if (enabled) return;
      enabled = true;
      try {
        const previous: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
        if (Array.isArray(previous)) rows = previous.slice(-LIMIT).flatMap(row =>
          row && typeof row === 'object' ? [Object.fromEntries(Object.entries(row).filter((entry): entry is [string, Field] => validField(entry[0]) && validField(entry[1])))] : []);
      } catch { /* Diagnostics never gate gameplay. */ }
    },
    record(fields: Record<string, Field | undefined>) {
      if (!enabled) return;
      rows.push({ ms: Math.round(performance.now()), ...Object.fromEntries(Object.entries(fields).filter(([, value]) => validField(value))) });
      if (rows.length > LIMIT) rows.shift();
      try { localStorage.setItem(storageKey, JSON.stringify(rows)); } catch { /* Local quota can vary. */ }
    },
    async export(container: HTMLElement, native: unknown) {
      if (!enabled) return;
      exposed?.remove();
      const canvas = document.querySelector('canvas');
      const bounds = canvas?.getBoundingClientRect();
      const content = JSON.stringify({
        native, startup: Object.fromEntries(startup.getMarks()), resources: startupResources.getSnapshot(),
        renderer: { pixelRatio: devicePixelRatio, cssWidth: bounds?.width, cssHeight: bounds?.height, backingWidth: canvas?.width, backingHeight: canvas?.height },
        rows,
      }, null, 2);
      const result = await copyOrExposeText(content, { container, ariaLabel: 'Диагностика рекламы и запуска' });
      exposed = result.exposedElement;
      return result.method;
    },
  };
}
