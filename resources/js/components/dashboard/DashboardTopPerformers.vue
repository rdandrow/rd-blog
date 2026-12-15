<script setup lang="ts">
import DashboardBarChart from '@/components/charts/DashboardBarChart.vue';
import {
    buildBarChartData,
    buildBarDataset,
    buildBarOptions,
} from '@/lib/chart';
import {
    shortenLabel,
    type AuthorMetric,
    type CommentMetric,
    type DashboardScope,
} from '@/lib/dashboardMetrics';
import { computed } from 'vue';

const props = defineProps<{
    posts: CommentMetric[];
    authors: AuthorMetric[];
    scope: DashboardScope;
    themeVersion: number;
}>();

const topPostsChartData = computed(() =>
    buildBarChartData(
        props.posts.map((p) => shortenLabel(p.title)),
        [
            buildBarDataset(
                'Comments',
                props.posts.map((p) => p.comments_count),
                '--chart-1',
            ),
            buildBarDataset(
                'Likes',
                props.posts.map((p) => p.likes_count),
                '--chart-2',
            ),
        ],
        props.themeVersion,
    ),
);

const topPostsChartOptions = computed(() =>
    buildBarOptions(true, props.themeVersion),
);

const topAuthorsChartData = computed(() =>
    buildBarChartData(
        props.authors.map((a) => a.name),
        [
            buildBarDataset(
                'Published Posts',
                props.authors.map((a) => a.published_posts_count),
                '--chart-4',
            ),
        ],
        props.themeVersion,
    ),
);

const topAuthorsChartOptions = computed(() =>
    buildBarOptions(false, props.themeVersion),
);
</script>

<template>
    <div>
        <h2 class="text-base font-semibold text-foreground">Top Performers</h2>
        <div class="mt-3 grid gap-4 md:grid-cols-2">
            <div class="rounded-xl border border-border bg-card p-3">
                <h3 class="text-sm font-medium text-foreground">
                    Top Posts by Engagement
                </h3>
                <div
                    v-if="posts.length === 0"
                    class="mt-3 text-xs text-muted-foreground"
                >
                    No published posts available yet.
                </div>
                <DashboardBarChart
                    v-else
                    class="mt-3"
                    :data="topPostsChartData"
                    :options="topPostsChartOptions"
                    height-class="h-80"
                />
            </div>
            <div class="rounded-xl border border-border bg-card p-3">
                <h3 class="text-sm font-medium text-foreground">
                    {{
                        scope === 'global'
                            ? 'Top Authors (Last 30 Days)'
                            : 'Top Authors (Platform, Last 30 Days)'
                    }}
                </h3>
                <div
                    v-if="authors.length === 0"
                    class="mt-3 text-xs text-muted-foreground"
                >
                    No authors with published posts in the last 30 days.
                </div>
                <DashboardBarChart
                    v-else
                    class="mt-3"
                    :data="topAuthorsChartData"
                    :options="topAuthorsChartOptions"
                    height-class="h-72"
                />
            </div>
        </div>
    </div>
</template>
