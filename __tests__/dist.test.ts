import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createChart, getSeriesType, type ChartConfig } from '@keystone-charts/core';
import { installFakeCanvas } from './helpers/fakeCanvas';

// Loads the built package, not the source: it runs after `pnpm build` and is skipped before it. This is the check that a
// build of the template gives a sample plugin that loads.
// The path comes from the folder the tests run in (the root of the package), not from `import.meta.url`: in the jsdom
// environment that is an http address, and `URL` is not the one of Node, which `existsSync` would not take.
const distPath = resolve(process.cwd(), 'dist', 'index.js');
const distHref = pathToFileURL(distPath).href;
type Built = typeof import('../src');

describe.skipIf(!existsSync(distPath))('the built package', () => {
  beforeEach(() => {
    installFakeCanvas();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('exports the series type, the plugin and their helpers', async () => {
    const built = (await import(/* @vite-ignore */ distHref)) as Built;
    expect(Object.keys(built).sort()).toEqual(
      ['ERROR_BARS', 'PLOT_FRAME_ID', 'errorBars', 'plotFrame', 'registerErrorBars'].sort()
    );
  });

  it('registers its series type and loads its plugin into a chart that draws them', async () => {
    const built = (await import(/* @vite-ignore */ distHref)) as Built;
    const remove = built.registerErrorBars();
    try {
      expect(getSeriesType(built.ERROR_BARS)).toBeDefined();
      const chart = createChart(
        {
          type: 'line',
          data: [
            { timestamp: 1, value: 10 },
            { timestamp: 2, value: 12 },
            { timestamp: 3, value: 11 },
          ],
          width: 300,
          height: 200,
          container: document.body.appendChild(document.createElement('div')),
          series: [
            {
              kind: built.ERROR_BARS,
              options: { half: 1 },
              data: [
                { timestamp: 1, value: 10 },
                { timestamp: 3, value: 11 },
              ],
            },
          ],
        } as ChartConfig,
        { plugins: [built.plotFrame()] }
      );
      chart.render();
      expect(chart.getDiagnostics().issues.map((d) => d.code)).not.toContain('SERIES_DRAW_FAILED');
      expect(chart.getDiagnostics().plugins.failures).toEqual([]);
      expect(chart.getScene().items.filter((i) => i.kind === 'circle')).toHaveLength(2);
      chart.destroy();
    } finally {
      remove();
    }
  });
});
