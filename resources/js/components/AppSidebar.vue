<script setup lang="ts">
import NavMain from '@/components/NavMain.vue';
import NavUser from '@/components/NavUser.vue';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { dashboard } from '@/routes';
import { type NavItem } from '@/types';
import { Link, usePage } from '@inertiajs/vue3';
import { FilePenLine, FileText, LayoutGrid, UserCog, Users } from '@lucide/vue';
import { computed } from 'vue';
import AppLogo from './AppLogo.vue';

const page = usePage();
const user = computed(() => page.props.auth.user);
const isMasterAdmin = computed(() => user.value?.role === 'master_admin');

const mainNavItems = computed<NavItem[]>(() => {
    const items: NavItem[] = [
        {
            title: 'Dashboard',
            href: dashboard(),
            icon: LayoutGrid,
        },
        {
            title: 'Blog Posts',
            href: '/admin/blog-posts',
            icon: FileText,
        },
        {
            title: isMasterAdmin.value ? 'All Drafts' : 'My Drafts',
            href: '/admin/blog-posts/drafts',
            icon: FilePenLine,
        },
    ];

    // Add user management items only for master admins
    if (isMasterAdmin.value) {
        items.push({
            title: 'Admin Users',
            href: '/admin/users/admins',
            icon: UserCog,
        });
        items.push({
            title: 'Member Users',
            href: '/admin/users/members',
            icon: Users,
        });
    }

    return items;
});
</script>

<template>
    <Sidebar collapsible="icon" variant="inset">
        <SidebarHeader>
            <SidebarMenu>
                <SidebarMenuItem>
                    <SidebarMenuButton size="lg" as-child>
                        <Link :href="dashboard()">
                            <AppLogo />
                        </Link>
                    </SidebarMenuButton>
                </SidebarMenuItem>
            </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
            <NavMain :items="mainNavItems" />
        </SidebarContent>

        <SidebarFooter>
            <NavUser />
        </SidebarFooter>
    </Sidebar>
    <slot />
</template>
