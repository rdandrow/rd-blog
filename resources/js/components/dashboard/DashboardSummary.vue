<script setup lang="ts">
import StatCard from '@/components/dashboard/StatCard.vue';
import {
    formatNumber,
    type Benchmark,
    type DashboardScope,
    type ScopeMetrics,
} from '@/lib/dashboardMetrics';

// Several root elements on purpose: each row is its own item in the page's column,
// so the page's gap applies between them.
defineProps<{
    metrics: ScopeMetrics;
    scope: DashboardScope;
    benchmarks: Benchmark[];
}>();
</script>

<template>
    <!-- Row 1: Content overview -->
    <div class="grid gap-4 sm:grid-cols-2">
        <StatCard
            label="Published Posts"
            :value="formatNumber(metrics.high_value_metrics.published_posts)"
        />
        <StatCard
            label="Featured Posts"
            :value="formatNumber(metrics.high_value_metrics.featured_posts)"
        />
    </div>

    <!-- Row 2: Audience & engagement totals -->
    <div class="grid gap-4 sm:grid-cols-3">
        <StatCard
            :label="
                scope === 'global'
                    ? 'Total Follow Relationships'
                    : 'Total Followers'
            "
            :value="formatNumber(metrics.total_followers)"
        />
        <StatCard
            label="Total Comments"
            :value="
                formatNumber(
                    metrics.high_value_metrics
                        .total_comments_on_published_posts,
                )
            "
        />
        <StatCard
            label="Total Likes"
            :value="
                formatNumber(
                    metrics.high_value_metrics.total_likes_on_published_posts,
                )
            "
        />
    </div>

    <!-- Row 3: Averages, plus active authors in the global scope -->
    <div
        class="grid gap-4"
        :class="scope === 'global' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'"
    >
        <StatCard
            label="Avg Comments / Post"
            :value="metrics.high_value_metrics.avg_comments_per_published_post"
        />
        <StatCard
            label="Avg Likes / Post"
            :value="metrics.high_value_metrics.avg_likes_per_published_post"
        />
        <StatCard
            v-if="scope === 'global'"
            label="Active Authors (30d)"
            :value="
                formatNumber(metrics.high_value_metrics.active_authors_30d ?? 0)
            "
        />
    </div>

    <div v-if="benchmarks.length > 0" class="flex flex-wrap gap-2">
        <div
            v-for="chip in benchmarks"
            :key="chip.label"
            class="w-full rounded-md border border-border bg-card px-3 py-1 text-xs text-muted-foreground sm:w-auto sm:rounded-full"
        >
            {{ chip.label }}:
            <span class="font-medium text-foreground">{{ chip.delta }}</span>
        </div>
    </div>
</template>
