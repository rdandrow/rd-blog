<script setup lang="ts">
import { useClickOutside } from '@/composables/useClickOutside';
import { initial } from '@/lib/text';
import { Link, router } from '@inertiajs/vue3';
import { ref } from 'vue';

defineProps<{
    userName: string;
    userRole?: string;
}>();

const isOpen = ref(false);
const dropdownRef = ref<HTMLElement | null>(null);

const toggleDropdown = () => {
    isOpen.value = !isOpen.value;
};

const closeDropdown = () => {
    isOpen.value = false;
};

const signOut = () => {
    router.post('/logout');
};

// Close dropdown when clicking outside
useClickOutside(dropdownRef, closeDropdown);
</script>

<template>
    <div ref="dropdownRef" class="relative">
        <!-- Dropdown Trigger Button -->
        <button
            @click="toggleDropdown"
            class="inline-flex items-center gap-2 rounded-sm border border-[#19140035] px-4 py-1.5 text-sm leading-normal transition-colors hover:border-[#1915014a] dark:border-[#3E3E3A] dark:hover:border-[#62605b]"
            :aria-expanded="isOpen"
            aria-haspopup="true"
        >
            <!-- User Avatar Circle -->
            <div
                class="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-purple-600 text-xs font-semibold text-white"
            >
                {{ initial(userName) }}
            </div>
            <span class="hidden sm:inline">{{ userName }}</span>
            <!-- Chevron Icon -->
            <svg
                class="h-4 w-4 transition-transform"
                :class="{ 'rotate-180': isOpen }"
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
        </button>

        <!-- Dropdown Menu -->
        <Transition
            enter-active-class="transition ease-out duration-100"
            enter-from-class="transform opacity-0 scale-95"
            enter-to-class="transform opacity-100 scale-100"
            leave-active-class="transition ease-in duration-75"
            leave-from-class="transform opacity-100 scale-100"
            leave-to-class="transform opacity-0 scale-95"
        >
            <div
                v-if="isOpen"
                class="ring-opacity-5 absolute right-0 z-50 mt-2 w-56 divide-y divide-gray-100 rounded-md bg-white shadow-lg ring-1 ring-black dark:divide-gray-800 dark:bg-[#1a1a1a]"
            >
                <!-- User Info Section -->
                <div class="px-4 py-3">
                    <p
                        class="text-sm font-medium text-gray-900 dark:text-gray-100"
                    >
                        {{ userName }}
                    </p>
                    <p
                        v-if="userRole"
                        class="mt-0.5 text-xs text-gray-500 capitalize dark:text-gray-400"
                    >
                        {{ userRole.replace('_', ' ') }}
                    </p>
                </div>

                <!-- Settings Links -->
                <div class="py-1">
                    <Link
                        href="/settings/profile"
                        class="block px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
                        @click="closeDropdown"
                    >
                        <div class="flex items-center gap-2">
                            <svg
                                class="h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                                />
                            </svg>
                            Profile
                        </div>
                    </Link>
                    <Link
                        href="/settings/password"
                        class="block px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
                        @click="closeDropdown"
                    >
                        <div class="flex items-center gap-2">
                            <svg
                                class="h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                                />
                            </svg>
                            Password
                        </div>
                    </Link>
                    <Link
                        href="/settings/two-factor"
                        class="block px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
                        @click="closeDropdown"
                    >
                        <div class="flex items-center gap-2">
                            <svg
                                class="h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                                />
                            </svg>
                            Two-Factor Auth
                        </div>
                    </Link>
                    <Link
                        href="/settings/appearance"
                        class="block px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800"
                        @click="closeDropdown"
                    >
                        <div class="flex items-center gap-2">
                            <svg
                                class="h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01"
                                />
                            </svg>
                            Appearance
                        </div>
                    </Link>
                </div>

                <!-- Sign Out -->
                <div class="py-1">
                    <button
                        @click="signOut"
                        class="block w-full px-4 py-2 text-left text-sm text-red-600 transition-colors hover:bg-gray-100 dark:text-red-400 dark:hover:bg-gray-800"
                    >
                        <div class="flex items-center gap-2">
                            <svg
                                class="h-4 w-4"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                                />
                            </svg>
                            Sign out
                        </div>
                    </button>
                </div>
            </div>
        </Transition>
    </div>
</template>
