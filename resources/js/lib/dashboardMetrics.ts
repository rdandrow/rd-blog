// The dashboard's payload (DashboardMetricsService) and the sums, comparisons, and
// formatting its widgets share.

export interface TrendPoint {
    day: string;
    count: number;
}

export interface CommentMetric {
    id: number;
    title: string;
    slug: string;
    comments_count: number;
    likes_count: number;
}

export interface AuthorMetric {
    id: number;
    name: string;
    published_posts_count: number;
}

export interface InvitationFunnel {
    pending: number | null;
    accepted: number | null;
    expired: number | null;
}

export interface UserTrends {
    total_users: number;
    daily_active_users: number;
    weekly_active_users: number;
    monthly_active_users: number;
    total_inactive_users: number;
}

export interface HighValueMetrics {
    published_posts: number;
    draft_posts: number;
    featured_posts: number;
    total_comments_on_published_posts: number;
    total_likes_on_published_posts: number;
    avg_comments_per_published_post: number;
    avg_likes_per_published_post: number;
    active_authors_30d: number | null;
    top_authors_by_published_posts_30d: AuthorMetric[];
    follower_growth_30d: TrendPoint[];
    posts_published_30d: TrendPoint[];
    comments_created_30d: TrendPoint[];
    likes_created_30d: TrendPoint[];
    two_factor_adoption_rate: number | null;
    invitation_funnel: InvitationFunnel;
    user_trends: UserTrends | null;
}

export interface ScopeMetrics {
    total_blog_post_views: number | null;
    total_anonymous_blog_post_views: number | null;
    average_views_per_blog_post: number | null;
    anonymous_view_share_percentage: number | null;
    total_followers: number;
    comments_per_blog_post: CommentMetric[];
    views_30d: TrendPoint[];
    anonymous_views_30d: TrendPoint[];
    high_value_metrics: HighValueMetrics;
}

export type DashboardScope = 'personal' | 'global';

export interface Benchmark {
    label: string;
    delta: string;
}

const CHART_LABEL_MAX_LENGTH = 22;

export const activeDayCount = (trend: TrendPoint[]) =>
    trend.filter((point) => point.count > 0).length;

export const activityLabel = (trend: TrendPoint[]) =>
    activeDayCount(trend) > 0
        ? `${activeDayCount(trend)} day(s) with activity`
        : 'No activity in last 30 days';

export const sumTrend = (points: TrendPoint[]) =>
    points.reduce((sum, point) => sum + point.count, 0);

export const viewsTrendSummary = (points: TrendPoint[]) => {
    const total = sumTrend(points);

    // With no views there is no peak; an empty peakDay lets the template render '—'.
    if (total === 0) {
        return {
            total: 0,
            peakCount: 0,
            peakDay: '',
        };
    }

    const peakPoint = points.reduce((peak, point) =>
        point.count > peak.count ? point : peak,
    );

    return {
        total,
        peakCount: peakPoint.count,
        peakDay: peakPoint.day,
    };
};

export const contentActivity = (
    high: Pick<
        HighValueMetrics,
        'posts_published_30d' | 'comments_created_30d' | 'likes_created_30d'
    >,
) =>
    high.posts_published_30d.map((postsPoint, index) => ({
        day: postsPoint.day,
        posts: postsPoint.count,
        comments: high.comments_created_30d[index]?.count ?? 0,
        likes: high.likes_created_30d[index]?.count ?? 0,
    }));

const formatDelta = (personalValue: number, globalValue: number) => {
    if (globalValue === 0) {
        return 'n/a';
    }

    const delta = ((personalValue - globalValue) / globalValue) * 100;
    const sign = delta > 0 ? '+' : '';

    return `${sign}${delta.toFixed(1)}%`;
};

/** How an author's averages compare with the platform's. */
export const benchmarks = (
    personal: ScopeMetrics,
    global: ScopeMetrics,
): Benchmark[] => {
    const chips: Benchmark[] = [];

    chips.push({
        label: 'Comments/Post vs Global',
        delta: formatDelta(
            personal.high_value_metrics.avg_comments_per_published_post,
            global.high_value_metrics.avg_comments_per_published_post,
        ),
    });

    chips.push({
        label: 'Likes/Post vs Global',
        delta: formatDelta(
            personal.high_value_metrics.avg_likes_per_published_post,
            global.high_value_metrics.avg_likes_per_published_post,
        ),
    });

    if (
        personal.average_views_per_blog_post !== null &&
        global.average_views_per_blog_post !== null
    ) {
        chips.push({
            label: 'Views/Post vs Global',
            delta: formatDelta(
                personal.average_views_per_blog_post,
                global.average_views_per_blog_post,
            ),
        });
    }

    return chips;
};

export const formatDashboardDate = (day: string) => {
    const dayToken = day.slice(0, 10);
    const parsedDate = new Date(`${dayToken}T00:00:00Z`);

    if (Number.isNaN(parsedDate.getTime())) {
        return day;
    }

    return parsedDate.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
    });
};

export const formatNumber = (n: number) => n.toLocaleString();

export const formatGeneratedAt = (generatedAt: string) => {
    // PHP sends ISO 8601 with UTC offset (now()->toISOString()), so new Date() parses correctly.
    // toLocaleDateString/toLocaleTimeString display in the browser's local timezone — intentional.
    const d = new Date(generatedAt);
    const date = d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
    const time = d.toLocaleTimeString(undefined, {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
    });

    return `${date} at ${time}`;
};

/**
 * The characters of a text as a reader counts them: an emoji is one, whatever it is made
 * of. Browsers without Intl.Segmenter (Firefox before 125) get code points, which keeps
 * a simple emoji whole and may still split a joined one.
 */
export const characters = (text: string) =>
    typeof Intl.Segmenter === 'function'
        ? Array.from(
              new Intl.Segmenter(undefined, {
                  granularity: 'grapheme',
              }).segment(text),
              ({ segment }) => segment,
          )
        : Array.from(text);

/** A post title short enough for a bar chart's axis. */
export const shortenLabel = (title: string) => {
    // No title of this many code units can have more characters than the limit.
    if (title.length <= CHART_LABEL_MAX_LENGTH) return title;

    const all = characters(title);

    return all.length > CHART_LABEL_MAX_LENGTH
        ? `${all.slice(0, CHART_LABEL_MAX_LENGTH - 1).join('')}…`
        : title;
};
