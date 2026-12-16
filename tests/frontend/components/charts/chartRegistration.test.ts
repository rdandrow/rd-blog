import { Chart, registerables } from 'chart.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Each chart component registers the Chart.js parts it draws with, so a chart
// works wherever it is mounted, not only after the dashboard page was imported.
// The page tests replace these components, so this is the only test of it.
const components = {
    DashboardLineChart: () =>
        import('@/components/charts/DashboardLineChart.vue'),
    DashboardBarChart: () =>
        import('@/components/charts/DashboardBarChart.vue'),
};

describe('chart components register Chart.js themselves', () => {
    beforeEach(() => {
        // chart.js stays loaded between tests (Vitest doesn't reload packages), so
        // empty its registry, and reload our modules so the set-up runs again.
        Chart.unregister(...registerables);
        vi.resetModules();
    });

    it.each(Object.keys(components) as Array<keyof typeof components>)(
        '%s',
        async (name) => {
            expect(() => Chart.registry.getScale('category')).toThrow();

            await components[name]();

            for (const scale of ['category', 'linear']) {
                expect(Chart.registry.getScale(scale)).toBeDefined();
            }
            for (const element of ['point', 'line', 'bar']) {
                expect(Chart.registry.getElement(element)).toBeDefined();
            }
            for (const plugin of ['tooltip', 'legend', 'filler']) {
                expect(Chart.registry.getPlugin(plugin)).toBeDefined();
            }
        },
    );
});
