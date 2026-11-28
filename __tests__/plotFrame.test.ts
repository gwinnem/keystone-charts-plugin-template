import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createChart,
  PluginError,
  type ChartConfig,
  type ChartPlugin,
  type IChart,
} from '@keystone-charts/core';
import { PLOT_FRAME_ID, plotFrame } from '../src';
import { installFakeCanvas, type FakeCtx } from './helpers/fakeCanvas';

const DAY = 86_400_000;
const START = Date.UTC(2025, 0, 1);
const DATA = Array.from({ length: 10 }, (_, i) => ({ timestamp: START + i * DAY, value: 50 + i }));

const charts: IChart[] = [];
let fake: FakeCtx;

const make = (plugins: ChartPlugin[]): IChart => {
  const chart = createChart(
    {
      type: 'line',
      data: DATA,
      width: 400,
      height: 300,
      container: document.body.appendChild(document.createElement('div')),
    } as ChartConfig,
    { plugins }
  );
  charts.push(chart);
  return chart;
};

/** How many frames have been framed: the strokeRect calls that match the plot area of the chart. */
const frames = (chart: IChart): number => {
  const { left, top, width, height } = chart.getPlotArea();
  return fake.calls.filter(
    ([name, args]) =>
      name === 'strokeRect' &&
      args[0] === left + 0.5 &&
      args[1] === top + 0.5 &&
      args[2] === width - 1 &&
      args[3] === height - 1
  ).length;
};
const strokeColors = (): unknown[] =>
  fake.sets.filter(([name]) => name === 'strokeStyle').map(([, value]) => value);

beforeEach(() => {
  fake = installFakeCanvas();
});
afterEach(() => {
  for (const chart of charts.splice(0)) chart.destroy();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('plotFrame', () => {
  it('is a plugin with an id and a version', () => {
    const plugin = plotFrame();
    expect(plugin.id).toBe(PLOT_FRAME_ID);
    expect(plugin.version).toBe('0.1.0');
    expect(typeof plugin.afterRender).toBe('function');
  });

  it('is accepted by a chart, which records no failure of its hook', () => {
    const chart = make([plotFrame()]);
    chart.render();
    expect(chart.getDiagnostics().plugins.failures).toEqual([]);
  });

  it('draws a frame round the plot area after a frame of the chart, every time', () => {
    const chart = make([plotFrame()]);
    chart.render();
    const first = frames(chart);
    expect(first).toBeGreaterThan(0);
    chart.render();
    expect(frames(chart)).toBeGreaterThan(first);
  });

  it('draws in the colour it is given, and in grey without one', () => {
    make([plotFrame({ color: '#e03131' })]).render();
    expect(strokeColors()).toContain('#e03131');
    fake.sets.length = 0;
    make([plotFrame()]).render();
    expect(strokeColors()).toContain('#868e96');
  });

  it('refuses an empty colour', () => {
    expect(() => plotFrame({ color: '' })).toThrow(RangeError);
  });

  it('stops drawing the frame when the chart is given no plugins', () => {
    const chart = make([plotFrame()]);
    chart.render();
    chart.setPlugins([]);
    chart.render();
    const before = frames(chart);
    chart.render();
    expect(frames(chart)).toBe(before);
  });

  it('draws again when the plugin is added later', () => {
    const chart = make([]);
    chart.render();
    expect(frames(chart)).toBe(0);
    chart.setPlugins([plotFrame()]);
    expect(frames(chart)).toBeGreaterThan(0);
  });

  it('refuses a second plugin with the same id, and no chart is made', () => {
    let error: unknown;
    try {
      make([plotFrame(), plotFrame({ color: '#000' })]);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(PluginError);
    expect((error as PluginError).code).toBe('PLUGIN_DUPLICATE');
    expect(charts).toHaveLength(0);
  });

  it('can be one object given to several charts', () => {
    const plugin = plotFrame();
    const a = make([plugin]);
    const b = make([plugin]);
    a.render();
    b.render();
    expect(a.getDiagnostics().plugins.failures).toEqual([]);
    expect(b.getDiagnostics().plugins.failures).toEqual([]);
  });
});
