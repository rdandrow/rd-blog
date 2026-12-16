<script setup lang="ts">
// One drop-down of the search panel: a label, an icon, an "all" choice, and a note
// when there is nothing to choose from.
defineProps<{
    id: string;
    label: string;
    /** The SVG path of the icon inside the field. */
    iconPath: string;
    allLabel: string;
    emptyText: string;
    options: Array<{ value: string | number; label: string }>;
}>();

const selected = defineModel<string | number>({ required: true });
</script>

<template>
    <div>
        <label
            :for="id"
            class="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300"
        >
            {{ label }}
        </label>
        <div class="relative">
            <div
                class="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3"
            >
                <svg
                    class="h-5 w-5 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        :d="iconPath"
                    />
                </svg>
            </div>
            <select
                :id="id"
                v-model="selected"
                class="w-full cursor-pointer appearance-none rounded-lg border border-gray-300 bg-white py-3 pr-4 pl-10 text-gray-900 focus:border-transparent focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-white dark:focus:ring-blue-400"
            >
                <option value="">{{ allLabel }}</option>
                <option
                    v-for="option in options"
                    :key="option.value"
                    :value="option.value"
                >
                    {{ option.label }}
                </option>
            </select>
            <div
                class="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3"
            >
                <svg
                    class="h-5 w-5 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M19 9l-7 7-7-7"
                    />
                </svg>
            </div>
        </div>
        <p
            v-if="options.length === 0"
            class="mt-1 text-xs text-gray-500 dark:text-gray-400"
        >
            {{ emptyText }}
        </p>
    </div>
</template>
