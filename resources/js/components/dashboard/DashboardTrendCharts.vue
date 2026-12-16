<script setup lang="ts">
import DashboardLineChart from '@/components/charts/DashboardLineChart.vue';
import {
    buildChartData,
    buildLineDataset,
    buildTrendOptions,
} from '@/lib/chart';
import {
    activityLabel,
    contentActivity,
    formatDashboardDate,
    type DashboardScope,
    type HighValueMetrics,
} from '@/lib/dashboardMetrics';
import { computed } from 'vue';

const props = defineProps<{
    metrics: HighValueMetrics;
    scope: DashboardScope;
    themeVersion: number;
}>();

const contentActivity30d = computed(() => contentActivity(props.metrics));

const contentActivityChartData = computed(() =>
    buildChartData(
        contentActivity30d.value.map((point) => formatDashboardDate(point.day)),
        [
            buildLineDataset(
                'Posts',
                contentActivity30d.value.map((point) => point.posts),
                '--chart-1',
            ),
            buildLineDataset(
                'Comments',
                contentActivity30d.value.map((point) => point.comments),
                '--chart-2',
            ),
            buildLineDataset(
                'Likes',
                contentActivity30d.value.map((point) => point.likes),
                '--chart-3',
            ),
        ],
        props.themeVersion,
    ),
);

const followerGrowthChartData = computed(() =>
    buildChartData(
        props.metrics.follower_growth_30d.map((point) =>
            formatDashboardDate(point.day),
        ),
        [
            buildLineDataset(
                'Followers',
                props.metrics.follower_growth_30d.map((point) => point.count),
                '--chart-4',
                true,
            ),
        ],
        props.themeVersion,
    ),
);

const trendChartOptions = computed(() =>
    buildTrendOptions(true, props.themeVersion),
);
</script>

<template>
    <div>
        <h2 class="text-base font-semibold text-foreground">30-Day Trends</h2>
        <div class="mt-3 grid gap-4 md:grid-cols-2">
            <div class="rounded-xl border border-border bg-card p-3">
                <h3 class="text-sm font-medium text-foreground">
                    30-Day Content Activity
                </h3>
                <p class="mt-1 text-xs text-muted-foreground">
                    Posts / Comments / Likes
                </p>
                <DashboardLineChart
                    class="mt-3"
                    :data="contentActivityChartData"
                    :options="trendChartOptions"
                />
            </div>
            <div class="rounded-xl border border-border bg-card p-3">
                <h3 class="text-sm font-medium text-foreground">
                    {{
                        scope === 'global'
                            ? '30-Day Follower Growth (Platform)'
                            : '30-Day Follower Growth (You)'
                    }}
                </h3>
                <p class="mt-1 text-xs text-muted-foreground">
                    {{ activityLabel(metrics.follower_growth_30d) }}
                </p>
                <DashboardLineChart
                    class="mt-3"
                    :data="followerGrowthChartData"
                    :options="trendChartOptions"
                />
            </div>
        </div>
    </div>
</template>
