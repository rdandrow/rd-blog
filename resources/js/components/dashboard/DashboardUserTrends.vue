<script setup lang="ts">
import StatCard from '@/components/dashboard/StatCard.vue';
import { formatNumber, type UserTrends } from '@/lib/dashboardMetrics';

defineProps<{
    trends: UserTrends;
    twoFactorAdoptionRate: number | null;
}>();
</script>

<template>
    <div>
        <h2 class="text-base font-semibold text-foreground">User Trends</h2>
        <div class="mt-3 grid gap-4 sm:grid-cols-3">
            <StatCard
                label="Daily Active Users"
                :value="formatNumber(trends.daily_active_users)"
            />
            <StatCard
                label="Weekly Active Users"
                :value="formatNumber(trends.weekly_active_users)"
            />
            <StatCard
                label="Active Users (Last 30d)"
                :value="formatNumber(trends.monthly_active_users)"
            />
            <StatCard
                label="Total Users"
                :value="formatNumber(trends.total_users)"
            />
            <StatCard
                label="Total Inactive Users (30d)"
                :value="formatNumber(trends.total_inactive_users)"
            />
            <StatCard
                label="2FA Adoption Rate"
                :value="
                    twoFactorAdoptionRate === null
                        ? '—'
                        : `${twoFactorAdoptionRate}%`
                "
            />
        </div>
    </div>
</template>
