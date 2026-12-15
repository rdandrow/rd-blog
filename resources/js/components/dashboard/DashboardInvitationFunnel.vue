<script setup lang="ts">
import StatCard from '@/components/dashboard/StatCard.vue';
import { formatNumber, type InvitationFunnel } from '@/lib/dashboardMetrics';

defineProps<{
    funnel: InvitationFunnel;
}>();

const count = (value: number | null) =>
    value === null ? '—' : formatNumber(value);
</script>

<template>
    <div>
        <h2 class="text-base font-semibold text-foreground">
            User Invitation Funnel
        </h2>
        <div class="mt-3 grid gap-4 sm:grid-cols-3">
            <StatCard label="Pending" :value="count(funnel.pending)" />
            <StatCard label="Accepted" :value="count(funnel.accepted)" />
            <StatCard label="Expired" :value="count(funnel.expired)" />
        </div>
    </div>
</template>
