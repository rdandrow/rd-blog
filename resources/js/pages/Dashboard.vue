<script setup lang="ts">
import DashboardInvitationFunnel from '@/components/dashboard/DashboardInvitationFunnel.vue';
import DashboardSummary from '@/components/dashboard/DashboardSummary.vue';
import DashboardTopPerformers from '@/components/dashboard/DashboardTopPerformers.vue';
import DashboardTrendCharts from '@/components/dashboard/DashboardTrendCharts.vue';
import DashboardUserTrends from '@/components/dashboard/DashboardUserTrends.vue';
import DashboardViewMetrics from '@/components/dashboard/DashboardViewMetrics.vue';
import { useChartTheme } from '@/composables/useChartTheme';
import AppLayout from '@/layouts/AppLayout.vue';
import {
    benchmarks,
    formatGeneratedAt,
    type DashboardScope,
    type ScopeMetrics,
} from '@/lib/dashboardMetrics';
import { dashboard } from '@/routes';
import { type BreadcrumbItem } from '@/types';
import { Head } from '@inertiajs/vue3';
import {
    BarElement,
    CategoryScale,
    Chart as ChartJS,
    Filler,
    Legend,
    LineElement,
    LinearScale,
    PointElement,
    Tooltip,
} from 'chart.js';
import { computed, ref } from 'vue';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    Tooltip,
    Legend,
    Filler,
);

interface Props {
    metricsByScope: {
        personal: ScopeMetrics;
        global?: ScopeMetrics;
    };
    meta: {
        views_tracking_enabled: boolean;
        available_scopes: string[];
        default_scope: DashboardScope;
        generated_at: string;
    };
}

const props = defineProps<Props>();

const selectedScope = ref<DashboardScope>(props.meta.default_scope);
const chartThemeVersion = useChartTheme();

const activeMetrics = computed(() =>
    selectedScope.value === 'global' && props.metricsByScope.global
        ? props.metricsByScope.global
        : props.metricsByScope.personal,
);

const userTrends = computed(() =>
    selectedScope.value === 'global'
        ? (props.metricsByScope.global?.high_value_metrics.user_trends ?? null)
        : null,
);

const showInvitationFunnel = computed(() => {
    const funnel = activeMetrics.value.high_value_metrics.invitation_funnel;

    return (
        funnel.pending !== null ||
        funnel.accepted !== null ||
        funnel.expired !== null
    );
});

const personalGlobalBenchmarks = computed(() =>
    selectedScope.value === 'personal' && props.metricsByScope.global
        ? benchmarks(props.metricsByScope.personal, props.metricsByScope.global)
        : [],
);

const formattedGeneratedAt = computed(() =>
    formatGeneratedAt(props.meta.generated_at),
);

const scopes: Array<{ value: DashboardScope; label: string }> = [
    { value: 'personal', label: 'Personal' },
    { value: 'global', label: 'Global' },
];

const breadcrumbs: BreadcrumbItem[] = [
    {
        title: 'Dashboard',
        href: dashboard().url,
    },
];
</script>

<template>
    <Head title="Dashboard" />

    <AppLayout :breadcrumbs="breadcrumbs">
        <div class="flex h-full flex-1 flex-col gap-6 rounded-xl p-4">
            <!-- Header: scope toggle + last updated -->
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div
                    v-if="meta.available_scopes.length > 1"
                    class="flex items-center gap-2"
                >
                    <span class="text-sm text-muted-foreground">View:</span>
                    <button
                        v-for="scope in scopes"
                        :key="scope.value"
                        type="button"
                        class="rounded-md border border-border px-3 py-1.5 text-sm transition-colors"
                        :class="
                            selectedScope === scope.value
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:bg-muted'
                        "
                        @click="selectedScope = scope.value"
                    >
                        {{ scope.label }}
                    </button>
                </div>
                <p class="text-xs text-muted-foreground">
                    Updated: {{ formattedGeneratedAt }}
                </p>
            </div>

            <DashboardSummary
                :metrics="activeMetrics"
                :scope="selectedScope"
                :benchmarks="personalGlobalBenchmarks"
            />

            <!-- Master admins, global scope only -->
            <DashboardUserTrends
                v-if="userTrends"
                :trends="userTrends"
                :two-factor-adoption-rate="
                    activeMetrics.high_value_metrics.two_factor_adoption_rate
                "
            />

            <DashboardInvitationFunnel
                v-if="showInvitationFunnel"
                :funnel="activeMetrics.high_value_metrics.invitation_funnel"
            />

            <DashboardTrendCharts
                :metrics="activeMetrics.high_value_metrics"
                :scope="selectedScope"
                :theme-version="chartThemeVersion"
            />

            <DashboardTopPerformers
                :posts="activeMetrics.comments_per_blog_post"
                :authors="
                    activeMetrics.high_value_metrics
                        .top_authors_by_published_posts_30d
                "
                :scope="selectedScope"
                :theme-version="chartThemeVersion"
            />

            <DashboardViewMetrics
                v-if="meta.views_tracking_enabled"
                :metrics="activeMetrics"
                :theme-version="chartThemeVersion"
            />
        </div>
    </AppLayout>
</template>
