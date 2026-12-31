<script setup lang="ts">
import UserDropdown from '@/components/UserDropdown.vue';
import { dashboard, login, register } from '@/routes';
import { Link, router, usePage } from '@inertiajs/vue3';
import { computed } from 'vue';

// The header of the home page and /blog. Each links to the other.
defineProps<{
    linkHref: string;
    linkLabel: string;
    canRegister: boolean;
}>();

const emit = defineEmits<{
    search: [];
}>();

const page = usePage();

// Check if user is authenticated and is a member
const user = computed(() => page.props.auth.user);
const isMember = computed(() => user.value?.role === 'member');

// Sign out function
const signOut = () => {
    router.post('/logout');
};
</script>

<template>
    <header class="border-b border-[#19140035] dark:border-[#3E3E3A]">
        <div class="mx-auto max-w-7xl px-4 py-4 sm:px-6">
            <!-- At phone width the gaps and padding shrink so that no label wraps. When
                 the row still doesn't fit (an admin's buttons below about 370 px), the
                 buttons move to a second row; the page never scrolls sideways. -->
            <nav
                class="flex flex-wrap items-center justify-between gap-x-2 gap-y-2"
            >
                <div class="flex items-center gap-4 sm:gap-8">
                    <h1 class="text-2xl font-bold">Blog</h1>
                    <Link
                        :href="linkHref"
                        class="text-sm whitespace-nowrap hover:text-gray-600 dark:hover:text-gray-300"
                    >
                        {{ linkLabel }}
                    </Link>
                </div>
                <div class="ml-auto flex items-center gap-1 sm:gap-4">
                    <!-- Search Icon Button -->
                    <button
                        @click="emit('search')"
                        class="inline-flex items-center gap-2 rounded-sm border border-transparent px-2 py-1.5 text-sm leading-normal transition-colors hover:border-[#19140035] sm:px-3 dark:hover:border-[#3E3E3A]"
                        aria-label="Open search"
                    >
                        <svg
                            class="h-5 w-5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                            />
                        </svg>
                        <span class="hidden sm:inline">Search</span>
                    </button>

                    <template v-if="user">
                        <!-- Dashboard link for admins -->
                        <Link
                            v-if="!isMember"
                            :href="dashboard()"
                            class="inline-block rounded-sm border border-[#19140035] px-3 py-1.5 text-sm leading-normal whitespace-nowrap hover:border-[#1915014a] sm:px-5 dark:border-[#3E3E3A] dark:hover:border-[#62605b]"
                        >
                            Dashboard
                        </Link>

                        <!-- User dropdown for members -->
                        <UserDropdown
                            v-if="isMember"
                            :userName="user.name"
                            :userRole="user.role"
                        />

                        <!-- Sign out button for admins -->
                        <button
                            v-if="!isMember"
                            @click="signOut"
                            class="inline-block rounded-sm border border-[#19140035] px-3 py-1.5 text-sm leading-normal whitespace-nowrap hover:border-[#1915014a] sm:px-5 dark:border-[#3E3E3A] dark:hover:border-[#62605b]"
                        >
                            Sign out
                        </button>
                    </template>

                    <template v-else>
                        <Link
                            :href="login()"
                            class="inline-block rounded-sm border border-transparent px-2 py-1.5 text-sm leading-normal whitespace-nowrap hover:border-[#19140035] sm:px-5 dark:hover:border-[#3E3E3A]"
                        >
                            Log in
                        </Link>
                        <Link
                            v-if="canRegister"
                            :href="register()"
                            class="inline-block rounded-sm border border-[#19140035] px-3 py-1.5 text-sm leading-normal whitespace-nowrap hover:border-[#1915014a] sm:px-5 dark:border-[#3E3E3A] dark:hover:border-[#62605b]"
                        >
                            Register
                        </Link>
                    </template>
                </div>
            </nav>
        </div>
    </header>
</template>
