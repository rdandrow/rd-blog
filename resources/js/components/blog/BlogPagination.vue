<script setup lang="ts">
import type { Paginated } from '@/types';
import { Link } from '@inertiajs/vue3';
import { computed } from 'vue';

const props = defineProps<{
    page: Paginated<unknown>;
    perPageOptions: number[];
}>();

const emit = defineEmits<{ 'update:perPage': [perPage: number] }>();

// Laravel's list starts with Previous and ends with Next, as HTML; those are drawn below
const numberedLinks = computed(() => props.page.links.slice(1, -1));

const showsPerPage = computed(
    () => props.page.total > Math.min(...props.perPageOptions),
);

const linkClass =
    'inline-flex min-h-10 min-w-10 items-center justify-center rounded-md px-3 text-sm transition-colors';
</script>

<template>
    <div
        class="flex flex-col items-center gap-6 sm:flex-row sm:justify-between"
    >
        <div
            v-if="showsPerPage"
            class="flex items-center gap-2 text-sm text-muted-foreground"
        >
            <label for="posts-per-page">Posts per page</label>
            <select
                id="posts-per-page"
                :value="page.per_page"
                class="min-h-10 cursor-pointer rounded-md border border-border bg-background px-2 text-foreground"
                @change="
                    emit(
                        'update:perPage',
                        Number(($event.target as HTMLSelectElement).value),
                    )
                "
            >
                <option
                    v-for="option in perPageOptions"
                    :key="option"
                    :value="option"
                >
                    {{ option }}
                </option>
            </select>
        </div>

        <nav
            v-if="page.last_page > 1"
            aria-label="Blog pages"
            class="flex flex-wrap items-center justify-center gap-1"
        >
            <Link
                v-if="page.prev_page_url"
                :href="page.prev_page_url"
                :class="[linkClass, 'hover:bg-muted']"
            >
                Previous
            </Link>
            <template v-for="(link, index) in numberedLinks" :key="index">
                <Link
                    v-if="link.url"
                    :href="link.url"
                    :aria-current="link.active ? 'page' : undefined"
                    :class="[
                        linkClass,
                        link.active
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    ]"
                >
                    {{ link.label }}
                </Link>
                <span v-else :class="[linkClass, 'text-muted-foreground']">
                    {{ link.label }}
                </span>
            </template>
            <Link
                v-if="page.next_page_url"
                :href="page.next_page_url"
                :class="[linkClass, 'hover:bg-muted']"
            >
                Next
            </Link>
        </nav>
    </div>
</template>
