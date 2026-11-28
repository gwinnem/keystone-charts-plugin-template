import type { ChartPlugin } from '@keystone-charts/core';

/** The id of the plugin. A chart accepts one plugin for each id. */
export const PLOT_FRAME_ID = 'template-plot-frame';

export interface PlotFrameOptions {
  /** The colour of the frame. Default grey. */
  readonly color?: string;
}

/**
 * A plugin: draws a one pixel frame round the plot area after every frame the chart draws. It reads only what the hook
 * is given and keeps no state, so one object can be given to any number of charts.
 */
export function plotFrame(options: PlotFrameOptions = {}): ChartPlugin {
  const color = options.color ?? '#868e96';
  if (color === '') throw new RangeError('plotFrame: color must not be empty');
  return {
    id: PLOT_FRAME_ID,
    version: '0.1.0',
    afterRender({ ctx, area }) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(area.left + 0.5, area.top + 0.5, area.width - 1, area.height - 1);
      ctx.restore();
    },
  };
}
