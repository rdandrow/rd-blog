import { InertiaLinkProps } from '@inertiajs/vue3';
import type { LucideIcon } from 'lucide-vue-next';

export interface Auth {
    /** null for guests. */
    user: User | null;
}

export interface BreadcrumbItem {
    title: string;
    href: string;
}

export interface NavItem {
    title: string;
    href: NonNullable<InertiaLinkProps['href']>;
    icon?: LucideIcon;
    isActive?: boolean;
}

export type AppPageProps<
    T extends Record<string, unknown> = Record<string, unknown>,
> = T & {
    name: string;
    quote: { message: string; author: string };
    auth: Auth;
    sidebarOpen: boolean;
    flash?: {
        email?: string;
        [key: string]: unknown;
    };
};

/** The logged-in user, as `HandleInertiaRequests::share` sends it. */
export interface User {
    id: number;
    name: string;
    email: string;
    role: UserRole;
    website: string | null;
    bio: string | null;
    email_verified_at: string | null;
}

export type UserRole = 'master_admin' | 'admin' | 'member';

export interface BlogPost {
    id: number;
    title: string;
    excerpt: string;
    content?: string;
    slug: string;
    featured_image: string | null;
    author: {
        id: number;
        name: string;
    };
    published_at: string;
    reading_time: number;
    tags: string[];
    is_featured: boolean;
}

export interface Author {
    id: number;
    name: string;
}

/** A page of results, as Laravel's LengthAwarePaginator sends it. */
export interface Paginated<T> {
    data: T[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
    prev_page_url: string | null;
    next_page_url: string | null;
    links: { url: string | null; label: string; active: boolean }[];
}

export interface SearchFilters {
    search?: string | null;
    tag?: string | null;
    author?: string | null;
}

export type BreadcrumbItemType = BreadcrumbItem;
