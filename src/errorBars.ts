import { getSeriesType, registerSeries, type CustomSeriesDefinition } from '@keystone-charts/core';

/** The `kind` a series asks for. Prefix the id of your own series type with the name of your package, so it is unique. */
export const ERROR_BARS = 'template-error-bars';

/** The `options` of a series of this type: how far a bar reaches above and below each point. */
export interface ErrorBarsOptions {
  readonly half: number;
}

/**
 * A series type: a bar from `half` below each point to `half` above it, and a dot on the point. It draws only through
 * the Painter, so it also reaches the GPU renderers, the image, SVG and PDF exports and the render worker.
 */
export const errorBars: CustomSeriesDefinition = {
  id: ERROR_BARS,
  validate(options) {
    const half = (options as { half?: unknown } | undefined)?.half;
    return typeof half === 'number' && Number.isFinite(half) && half >= 0
      ? undefined
      : 'half must be a finite number from 0';
  },
  draw({ painter, points, color, options, yAt }) {
    const { half } = options as ErrorBarsOptions;
    for (const point of points) {
      painter.line(point.x, yAt(point.value + half), point.x, yAt(point.value - half), color, 2);
      painter.circle(point.x, point.y, 3, color);
    }
  },
};

/**
 * Registers the series type. Call it once, before the first chart that has a series of this type is made: the series of
 * a chart are checked when the chart is made, before its plugins start, so a plugin hook is too late. Calling it again
 * while the type is registered does nothing. Returns a function that removes the type again.
 */
export function registerErrorBars(): () => void {
  if (getSeriesType(ERROR_BARS) !== undefined) return () => undefined;
  return registerSeries(errorBars);
}
