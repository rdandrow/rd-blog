// Shared fixtures for the dashboard's behavior and widget tests.
import type { ScopeMetrics } from '@/lib/dashboardMetrics';

export const TODAY = '2026-04-14';

/** Thirty days ending on TODAY, all zero except the days named. */
export const trend = (activeDays: Record<string, number> = {}) =>
    Array.from({ length: 30 }, (_, index) => {
        const d = new Date(`${TODAY}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() - (29 - index));
        const day = d.toISOString().slice(0, 10);

        return { day, count: activeDays[day] ?? 0 };
    });

export const personalMetrics = (): ScopeMetrics => ({
    total_blog_post_views: null,
    total_anonymous_blog_post_views: null,
    average_views_per_blog_post: null,
    anonymous_view_share_percentage: null,
    total_followers: 3,
    comments_per_blog_post: [
        {
            id: 1,
            title: 'My Post',
            slug: 'my-post',
            comments_count: 2,
            likes_count: 1,
        },
    ],
    views_30d: [],
    anonymous_views_30d: [],
    high_value_metrics: {
        published_posts: 1234,
        draft_posts: 1,
        featured_posts: 11,
        total_comments_on_published_posts: 55,
        total_likes_on_published_posts: 77,
        avg_comments_per_published_post: 2.5,
        avg_likes_per_published_post: 3.5,
        active_authors_30d: null,
        top_authors_by_published_posts_30d: [
            { id: 1, name: 'Admin Author', published_posts_count: 2 },
        ],
        follower_growth_30d: trend(),
        posts_published_30d: trend(),
        comments_created_30d: trend(),
        likes_created_30d: trend(),
        two_factor_adoption_rate: null,
        invitation_funnel: {
            pending: null,
            accepted: null,
            expired: null,
        },
        user_trends: null,
    },
});

export const globalMetrics = (): ScopeMetrics => {
    const base = personalMetrics();

    return {
        ...base,
        total_followers: 4321,
        comments_per_blog_post: [
            {
                id: 2,
                title: 'Global Post',
                slug: 'global-post',
                comments_count: 5,
                likes_count: 8,
            },
        ],
        high_value_metrics: {
            ...base.high_value_metrics,
            published_posts: 100,
            featured_posts: 22,
            total_comments_on_published_posts: 280,
            total_likes_on_published_posts: 400,
            avg_comments_per_published_post: 2,
            avg_likes_per_published_post: 7,
            active_authors_30d: 6,
            top_authors_by_published_posts_30d: [
                { id: 2, name: 'Global Author', published_posts_count: 10 },
            ],
            follower_growth_30d: trend({ [TODAY]: 2, '2026-04-10': 1 }),
            posts_published_30d: trend({ [TODAY]: 1 }),
            comments_created_30d: trend({ [TODAY]: 3 }),
            likes_created_30d: trend({ [TODAY]: 4 }),
            two_factor_adoption_rate: 90,
            invitation_funnel: { pending: 1, accepted: 4444, expired: 2 },
            user_trends: {
                total_users: 2500,
                daily_active_users: 5,
                weekly_active_users: 12,
                monthly_active_users: 18,
                total_inactive_users: 7,
            },
        },
    };
};

export const meta = (overrides: Record<string, unknown> = {}) => ({
    views_tracking_enabled: false,
    available_scopes: ['personal'],
    default_scope: 'personal' as 'personal' | 'global',
    generated_at: '2026-04-14T16:05:00.000000Z',
    ...overrides,
});

/** A day as the reader's locale writes it, so the tests pass in any locale. */
export const shortDate = (iso: string, timeZone = 'UTC') =>
    new Date(iso).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone,
    });

export const clockTime = (iso: string, timeZone: string) =>
    new Date(iso).toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone,
    });
