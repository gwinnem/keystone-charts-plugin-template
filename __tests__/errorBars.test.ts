import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ConfigError,
  createChart,
  getSeriesType,
  type ChartConfig,
  type IChart,
  type OverlaySeries,
} from '@keystone-charts/core';
import { ERROR_BARS, errorBars, registerErrorBars } from '../src';
import { installFakeCanvas } from './helpers/fakeCanvas';

const DAY = 86_400_000;
const START = Date.UTC(2025, 0, 1);
const COLOR = '#d9480f';
const DATA = Array.from({ length: 20 }, (_, i) => ({ timestamp: START + i * DAY, value: 100 + i }));

const removers: Array<() => void> = [];
const charts: IChart[] = [];

/** Registers the type for one test and removes it again, so tests do not share the registry. */
const register = (): (() => void) => {
  const remove = registerErrorBars();
  removers.push(remove);
  return remove;
};

/**
 * A series of this type on the days (items of DATA) given, with a half of 4. `extra` overrides any part of it, also with
 * undefined: `{ options: undefined }` is a series with no options.
 */
const seriesOf = (days: number[], extra: Partial<OverlaySeries> = {}): OverlaySeries => ({
  kind: ERROR_BARS,
  color: COLOR,
  options: { half: 4 },
  data: days.map((day) => DATA[day]),
  ...extra,
});

const make = (series: OverlaySeries[]): IChart => {
  const chart = createChart({
    type: 'line',
    data: DATA,
    width: 400,
    height: 300,
    container: document.body.appendChild(document.createElement('div')),
    series,
  } as ChartConfig);
  charts.push(chart);
  return chart;
};

type Item = ReturnType<IChart['getScene']>['items'][number];
type Of<K extends Item['kind']> = Extract<Item, { kind: K }>;

/** What the chart draws, as plain data: render first, since a chart draws on render. */
const items = (chart: IChart): readonly Item[] => {
  chart.render();
  return chart.getScene().items;
};
const bars = (chart: IChart): Of<'line'>[] =>
  items(chart).filter((i): i is Of<'line'> => i.kind === 'line' && i.color === COLOR);
const dots = (chart: IChart): Of<'circle'>[] =>
  items(chart).filter((i): i is Of<'circle'> => i.kind === 'circle' && i.color === COLOR);
const codes = (chart: IChart): string[] => chart.getDiagnostics().issues.map((d) => d.code);

const thrown = (run: () => void): unknown => {
  try {
    run();
  } catch (e) {
    return e;
  }
  return undefined;
};

beforeEach(() => {
  installFakeCanvas();
});
afterEach(() => {
  for (const chart of charts.splice(0)) chart.destroy();
  for (const remove of removers.splice(0)) remove();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('registerErrorBars', () => {
  it('registers the series type, and the function it returns takes it away', () => {
    expect(getSeriesType(ERROR_BARS)).toBeUndefined();
    const remove = register();
    expect(getSeriesType(ERROR_BARS)).toBe(errorBars);
    remove();
    expect(getSeriesType(ERROR_BARS)).toBeUndefined();
  });

  it('does nothing when the type is registered, and its function removes nothing', () => {
    const remove = register();
    const again = registerErrorBars();
    again();
    expect(getSeriesType(ERROR_BARS)).toBe(errorBars);
    remove();
    expect(getSeriesType(ERROR_BARS)).toBeUndefined();
  });

  it('lets the type be registered again after it was removed', () => {
    register()();
    register();
    expect(getSeriesType(ERROR_BARS)).toBe(errorBars);
  });
});

describe('a series of the type on a chart', () => {
  it('draws a bar and a dot for each point in view, in the colour of the series', () => {
    register();
    const chart = make([seriesOf([0, 4, 8, 12, 16])]);
    const lines = bars(chart);
    const circles = dots(chart);
    expect(lines).toHaveLength(5);
    expect(circles).toHaveLength(5);
    lines.forEach((line, i) => {
      expect(line.width).toBe(2);
      expect(line.x1).toBe(line.x2);
      expect(line.x1).toBe(circles[i].cx);
      expect(circles[i].r).toBe(3);
      // The top of the bar is the larger value, so the smaller y.
      expect(line.y1).toBeLessThan(line.y2);
    });
  });

  it('keeps drawing the series of the chart itself', () => {
    register();
    expect(items(make([seriesOf([0, 4])])).some((i) => i.kind === 'polyline')).toBe(true);
  });

  it('draws longer bars for a larger half, on the same scale', () => {
    register();
    const height = (half: number): number => {
      const [bar] = bars(make([seriesOf([2], { options: { half } })]));
      return bar.y2 - bar.y1;
    };
    expect(height(6)).toBeCloseTo(3 * height(2), 6);
  });

  it('draws a bar of no length for a half of 0, and still draws the dot', () => {
    register();
    const chart = make([seriesOf([2, 3], { options: { half: 0 } })]);
    const lines = bars(chart);
    expect(lines).toHaveLength(2);
    expect(lines.every((line) => line.y1 === line.y2)).toBe(true);
    expect(dots(chart)).toHaveLength(2);
  });

  it('draws a series with a single point', () => {
    register();
    const chart = make([seriesOf([5])]);
    expect(bars(chart)).toHaveLength(1);
    expect(dots(chart)).toHaveLength(1);
  });

  it('draws a series on the left scale', () => {
    register();
    const chart = make([seriesOf([1, 2, 3], { options: { half: 1 }, scale: 'left' })]);
    expect(bars(chart)).toHaveLength(3);
  });

  it('draws nothing for a series whose points are all outside the time shown', () => {
    register();
    const chart = make([seriesOf([0, 1, 2])]);
    chart.render();
    expect(chart.setTimeWindow(START + 10 * DAY, START + 19 * DAY)).toBe(true);
    expect(bars(chart)).toHaveLength(0);
    expect(dots(chart)).toHaveLength(0);
    expect(codes(chart)).not.toContain('SERIES_DRAW_FAILED');
  });
});

describe('options and kinds the chart refuses', () => {
  it.each<[string, unknown]>([
    ['no options', undefined],
    ['an empty object', {}],
    ['a negative half', { half: -1 }],
    ['a half that is NaN', { half: Number.NaN }],
    ['a half that is Infinity', { half: Number.POSITIVE_INFINITY }],
    ['a half that is text', { half: '3' }],
  ])('throws a ConfigError for %s', (_name, options) => {
    register();
    const error = thrown(() => make([seriesOf([0], { options })]));
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).code).toBe('CONFIG_SERIES_OPTIONS');
    expect((error as ConfigError).message).toContain('half must be a finite number from 0');
  });

  it('throws a ConfigError for a kind that is not registered', () => {
    const error = thrown(() => make([seriesOf([0])]));
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).code).toBe('CONFIG_SERIES_KIND');
  });

  it('keeps the series the chart had when setSeries is given options it refuses', () => {
    register();
    const chart = make([seriesOf([0, 4, 8])]);
    expect(bars(chart)).toHaveLength(3);
    const error = thrown(() => chart.setSeries([seriesOf([0], { options: { half: -1 } })]));
    expect((error as ConfigError).code).toBe('CONFIG_SERIES_OPTIONS');
    expect(bars(chart)).toHaveLength(3);
  });

  it('accepts new good options with setSeries', () => {
    register();
    const chart = make([seriesOf([0, 4, 8])]);
    chart.setSeries([seriesOf([0, 4], { options: { half: 9 } })]);
    expect(bars(chart)).toHaveLength(2);
  });
});

describe('a type that is removed while a chart uses it', () => {
  it('warns, keeps drawing the rest, and draws the series again when the type is back', () => {
    const remove = register();
    const chart = make([seriesOf([0, 4, 8])]);
    expect(bars(chart)).toHaveLength(3);
    expect(codes(chart)).not.toContain('SERIES_DRAW_FAILED');

    remove();
    expect(bars(chart)).toHaveLength(0);
    expect(items(chart).some((i) => i.kind === 'polyline')).toBe(true);
    const issue = chart.getDiagnostics().issues.find((d) => d.code === 'SERIES_DRAW_FAILED');
    expect(issue?.severity).toBe('warning');
    expect(issue?.message).toContain(ERROR_BARS);

    register();
    expect(bars(chart)).toHaveLength(3);
    expect(codes(chart)).not.toContain('SERIES_DRAW_FAILED');
  });
});
