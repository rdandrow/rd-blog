import { onBeforeUnmount, onMounted, ref } from 'vue';

/**
 * A counter that goes up whenever the page's theme changes. Chart colors are read
 * from CSS variables when a chart's data is built, so charts take the counter as
 * an input and are rebuilt in the new theme's colors.
 */
export function useChartTheme() {
    const chartThemeVersion = ref(0);
    let themeObserver: MutationObserver | null = null;

    onMounted(() => {
        if (typeof MutationObserver === 'undefined') {
            return;
        }

        themeObserver = new MutationObserver(() => {
            chartThemeVersion.value += 1;
        });

        themeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['class', 'style', 'data-theme'],
        });
    });

    onBeforeUnmount(() => {
        themeObserver?.disconnect();
        themeObserver = null;
    });

    return chartThemeVersion;
}
