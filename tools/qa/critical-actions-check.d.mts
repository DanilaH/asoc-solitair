import type { Page } from '@playwright/test';

interface Probe {
  selector: string;
  passed: boolean;
  reason?: string;
  rect?: { x: number; y: number; width: number; height: number };
}
export function inspectInitialActions(page: Page, selectors: string[], options?: { minimumCssSize?: number; interiorOnly?: boolean }): Promise<Probe[]>;
