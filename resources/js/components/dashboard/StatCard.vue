<script setup lang="ts">
defineProps<{
    label: string;
    value: string | number;
    /** The smaller card the view metrics use. */
    compact?: boolean;
}>();
</script>

<template>
    <div
        class="rounded-xl border border-border bg-card"
        :class="compact ? 'p-3' : 'p-4'"
    >
        <p class="text-sm text-muted-foreground">{{ label }}</p>
        <p
            class="font-semibold text-foreground"
            :class="compact ? 'mt-1 text-xl' : 'mt-2 text-2xl'"
        >
            {{ value }}
        </p>
    </div>
</template>
