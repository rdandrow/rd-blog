<script setup lang="ts">
import DashboardLineChart from '@/components/charts/DashboardLineChart.vue';
import StatCard from '@/components/dashboard/StatCard.vue';
import {
    buildChartData,
    buildLineDataset,
    buildTrendOptions,
} from '@/lib/chart';
import {
    activityLabel,
    formatDashboardDate,
    formatNumber,
    sumTrend,
    viewsTrendSummary,
    type ScopeMetrics,
} from '@/lib/dashboardMetrics';
import { computed } from 'vue';

const props = defineProps<{
    metrics: ScopeMetrics;
    themeVersion: number;
}>();

const viewTrendChartData = computed(() =>
    buildChartData(
        props.metrics.views_30d.map((point) => formatDashboardDate(point.day)),
        [
            buildLineDataset(
                'Total Views',
                props.metrics.views_30d.map((point) => point.count),
                '--chart-5',
                true,
            ),
            buildLineDataset(
                'Anonymous Views',
                props.metrics.anonymous_views_30d.map((point) => point.count),
                '--chart-2',
                false,
            ),
        ],
        props.themeVersion,
    ),
);

const viewTrendChartOptions = computed(() =>
    buildTrendOptions(true, props.themeVersion),
);

const summary = computed(() => viewsTrendSummary(props.metrics.views_30d));

const anonymousTotal = computed(() =>
    sumTrend(props.metrics.anonymous_views_30d),
);
</script>

<template>
    <div>
        <h2 class="text-base font-semibold text-foreground">View Metrics</h2>
        <div class="mt-3 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatCard
                compact
                label="Total Blog Post Views"
                :value="formatNumber(metrics.total_blog_post_views ?? 0)"
            />
            <StatCard
                compact
                label="Anonymous Blog Post Views"
                :value="
                    formatNumber(metrics.total_anonymous_blog_post_views ?? 0)
                "
            />
            <StatCard
                compact
                label="Anonymous View Share"
                :value="`${metrics.anonymous_view_share_percentage ?? 0}%`"
            />
            <StatCard
                compact
                label="Average Views per Blog Post"
                :value="metrics.average_views_per_blog_post ?? 0"
            />
        </div>
        <div class="mt-6">
            <h3 class="text-sm font-medium text-foreground">
                30-Day View Trend
            </h3>
            <p class="mt-1 text-xs text-muted-foreground">
                {{ activityLabel(metrics.views_30d) }}
            </p>
            <div class="mt-3 rounded-xl border border-border bg-card p-3">
                <DashboardLineChart
                    :data="viewTrendChartData"
                    :options="viewTrendChartOptions"
                    height-class="h-40"
                />
                <div
                    class="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3"
                >
                    <p>
                        Total 30d views:
                        <span class="font-medium text-foreground">{{
                            formatNumber(summary.total)
                        }}</span>
                    </p>
                    <p>
                        Anonymous 30d views:
                        <span class="font-medium text-foreground">{{
                            formatNumber(anonymousTotal)
                        }}</span>
                    </p>
                    <p>
                        Peak day:
                        <span class="font-medium text-foreground">
                            {{
                                summary.peakDay
                                    ? `${formatDashboardDate(summary.peakDay)} (${formatNumber(summary.peakCount)})`
                                    : '—'
                            }}
                        </span>
                    </p>
                </div>
                <p
                    v-if="summary.total === 0"
                    class="mt-2 text-xs text-muted-foreground"
                >
                    No view counts recorded yet in this 30-day window.
                </p>
            </div>
        </div>
    </div>
</template>
