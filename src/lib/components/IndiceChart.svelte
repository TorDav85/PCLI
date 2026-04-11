<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import type { IndicePoint } from '$lib/services/indices';

  interface Props {
    data: IndicePoint[];
    unit?: string;
    color?: string;
    height?: number;
  }

  let { data, unit = '', color = '#2563eb', height = 280 }: Props = $props();

  let container: HTMLDivElement;
  let chart: any = null; // lightweight-charts has dynamic API
  let series: any = null;
  let ro: ResizeObserver | null = null;
  let alive = true; // guard against use-after-destroy

  function toChartData(points: IndicePoint[]) {
    return points
      .filter(p => p.value !== null)
      .map(p => ({ time: p.date, value: p.value as number }));
  }

  onMount(() => {
    import('lightweight-charts').then(({ createChart, AreaSeries, ColorType }) => {
      if (!alive) return; // component destroyed before import resolved

      chart = createChart(container, {
        layout: {
          background: { type: ColorType.Solid, color: '#263347' },
          textColor: '#94a3b8',
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: 12,
        },
        grid: {
          vertLines: { color: '#334155' },
          horzLines: { color: '#334155' },
        },
        crosshair: {
          vertLine: { color: '#64748b', labelBackgroundColor: '#1e293b' },
          horzLine: { color: '#64748b', labelBackgroundColor: '#1e293b' },
        },
        rightPriceScale: { borderColor: '#334155' },
        timeScale: { borderColor: '#334155', fixLeftEdge: true, fixRightEdge: true },
        width: container.clientWidth,
        height,
      });

      series = chart.addSeries(AreaSeries, {
        lineColor: color,
        topColor: color + '33',
        bottomColor: color + '00',
        lineWidth: 2,
        priceFormat: {
          type: 'custom',
          formatter: (price: number) => price.toFixed(2) + (unit ? ' ' + unit : ''),
          minMove: 0.01,
        },
      });

      series.setData(toChartData(data));
      chart.timeScale().fitContent();

      ro = new ResizeObserver(() => {
        if (chart && container) chart.applyOptions({ width: container.clientWidth });
      });
      ro.observe(container);
    });
  });

  $effect(() => {
    const d = data;
    if (series) {
      series.setData(toChartData(d));
      chart?.timeScale().fitContent();
    }
  });

  onDestroy(() => {
    alive = false;
    ro?.disconnect();
    chart?.remove();
    chart = null;
    series = null;
  });
</script>

<div bind:this={container} style="height:{height}px" class="w-full rounded-lg overflow-hidden"></div>
