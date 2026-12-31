// What the dashboard does, pinned before it was split into widgets: these passed
// against the single 960-line page and must keep passing against the parts.
import Dashboard from '@/pages/Dashboard.vue';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clockTime,
    globalMetrics,
    meta,
    personalMetrics,
    shortDate,
    TODAY,
    trend,
} from './dashboardFixtures';

vi.mock('@inertiajs/vue3', () => ({
    Head: { name: 'Head', template: '<div />', props: ['title'] },
}));

vi.mock('@/components/charts/DashboardLineChart.vue', () => ({
    default: {
        name: 'DashboardLineChart',
        template: '<div data-testid="line-chart"></div>',
        props: ['data', 'options', 'heightClass'],
    },
}));

vi.mock('@/components/charts/DashboardBarChart.vue', () => ({
    default: {
        name: 'DashboardBarChart',
        template: '<div data-testid="bar-chart"></div>',
        props: ['data', 'options', 'heightClass'],
    },
}));

vi.mock('@/layouts/AppLayout.vue', () => ({
    default: {
        name: 'AppLayout',
        template: '<div><slot /></div>',
        props: ['breadcrumbs'],
    },
}));

vi.mock('@/routes', () => ({
    dashboard: () => ({ url: '/admin/dashboard' }),
}));

type Wrapper = VueWrapper<any>;

const mountDashboard = (
    metricsByScope: Record<string, unknown>,
    metaOverrides: Record<string, unknown> = {},
) =>
    mount(Dashboard, {
        props: { metricsByScope, meta: meta(metaOverrides) } as any,
        attachTo: document.body,
    });

const bothScopes = (metaOverrides: Record<string, unknown> = {}) =>
    mountDashboard(
        { personal: personalMetrics(), global: globalMetrics() },
        { available_scopes: ['personal', 'global'], ...metaOverrides },
    );

/** The value shown in the stat card with this exact label. */
const stat = (wrapper: Wrapper, label: string) => {
    const labelEl = wrapper
        .findAll('p')
        .find((p) => p.text() === label && p.classes('text-sm'));
    if (!labelEl) {
        throw new Error(`no stat card labelled "${label}"`);
    }

    return (labelEl.element.nextElementSibling?.textContent ?? '').trim();
};

const hasStat = (wrapper: Wrapper, label: string) =>
    wrapper.findAll('p').some((p) => p.text() === label);

const scopeButton = (wrapper: Wrapper, name: string) =>
    wrapper.findAll('button').find((b) => b.text() === name)!;

const lineCharts = (wrapper: Wrapper) =>
    wrapper.findAllComponents({ name: 'DashboardLineChart' });
const barCharts = (wrapper: Wrapper) =>
    wrapper.findAllComponents({ name: 'DashboardBarChart' });

const text = (wrapper: Wrapper) => wrapper.text().replace(/\s+/g, ' ');

let wrapper: Wrapper | undefined;

beforeEach(() => {
    vi.stubEnv('TZ', 'America/New_York');
});

afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.documentElement.className = '';
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe('Dashboard: scope switch', () => {
    it('marks the selected scope and swaps the mark on click', async () => {
        wrapper = bothScopes();

        expect(scopeButton(wrapper, 'Personal').classes()).toContain(
            'bg-primary',
        );
        expect(scopeButton(wrapper, 'Global').classes()).not.toContain(
            'bg-primary',
        );

        await scopeButton(wrapper, 'Global').trigger('click');

        expect(scopeButton(wrapper, 'Global').classes()).toContain(
            'bg-primary',
        );
        expect(scopeButton(wrapper, 'Personal').classes()).not.toContain(
            'bg-primary',
        );

        await scopeButton(wrapper, 'Personal').trigger('click');

        expect(scopeButton(wrapper, 'Personal').classes()).toContain(
            'bg-primary',
        );
        expect(stat(wrapper, 'Total Followers')).toBe('3');
    });

    it('starts on the scope the server names', () => {
        wrapper = bothScopes({ default_scope: 'global' });

        expect(scopeButton(wrapper, 'Global').classes()).toContain(
            'bg-primary',
        );
        expect(stat(wrapper, 'Total Follow Relationships')).toBe(
            (4321).toLocaleString(),
        );
        expect(wrapper.text()).toContain('Top Authors (Last 30 Days)');
        expect(wrapper.text()).not.toContain('Top Authors (Platform');
        expect(wrapper.text()).toContain('30-Day Follower Growth (Platform)');
    });

    it('shows personal numbers under personal labels when global is selected but was not sent', () => {
        wrapper = mountDashboard(
            { personal: personalMetrics() },
            {
                default_scope: 'global',
                available_scopes: ['personal', 'global'],
            },
        );

        expect(stat(wrapper, 'Total Followers')).toBe('3');
        expect(hasStat(wrapper, 'Total Follow Relationships')).toBe(false);
        expect(hasStat(wrapper, 'Active Authors (30d)')).toBe(false);
        expect(wrapper.text()).not.toContain('User Trends');
        expect(wrapper.text()).toContain('30-Day Follower Growth (You)');
        expect(scopeButton(wrapper, 'Personal').classes()).toContain(
            'bg-primary',
        );
    });
});

describe('Dashboard: summary cards', () => {
    it('shows each personal total in its own card, with thousands separators', () => {
        wrapper = bothScopes();

        expect(stat(wrapper, 'Published Posts')).toBe((1234).toLocaleString());
        expect(stat(wrapper, 'Featured Posts')).toBe('11');
        expect(stat(wrapper, 'Total Followers')).toBe('3');
        expect(stat(wrapper, 'Total Comments')).toBe('55');
        expect(stat(wrapper, 'Total Likes')).toBe('77');
        expect(stat(wrapper, 'Avg Comments / Post')).toBe('2.5');
        expect(stat(wrapper, 'Avg Likes / Post')).toBe('3.5');
        expect(hasStat(wrapper, 'Active Authors (30d)')).toBe(false);
    });

    it('shows the global totals after switching', async () => {
        wrapper = bothScopes();
        await scopeButton(wrapper, 'Global').trigger('click');

        expect(stat(wrapper, 'Published Posts')).toBe('100');
        expect(stat(wrapper, 'Featured Posts')).toBe('22');
        expect(stat(wrapper, 'Total Comments')).toBe('280');
        expect(stat(wrapper, 'Total Likes')).toBe('400');
        expect(stat(wrapper, 'Avg Comments / Post')).toBe('2');
        expect(stat(wrapper, 'Avg Likes / Post')).toBe('7');
        expect(stat(wrapper, 'Active Authors (30d)')).toBe('6');
    });

    it('gives the averages row a third column only for the active-authors card', async () => {
        wrapper = bothScopes();
        const row = () =>
            wrapper!
                .findAll('p')
                .find((p) => p.text() === 'Avg Comments / Post')!
                .element.closest('.grid')!;

        expect(row().className).toContain('sm:grid-cols-2');
        expect(row().className).not.toContain('sm:grid-cols-3');

        await scopeButton(wrapper, 'Global').trigger('click');

        expect(row().className).toContain('sm:grid-cols-3');
        expect(row().className).not.toContain('sm:grid-cols-2');
    });
});

describe('Dashboard: personal against global', () => {
    const chips = (w: Wrapper) =>
        w
            .findAll('div.text-xs')
            .filter((d) => d.text().includes('vs Global'))
            .map((d) => d.text().replace(/\s+/g, ' '));

    it('shows how far above or below the platform average the author is', () => {
        wrapper = bothScopes();

        // 2.5 against 2 is +25%; 3.5 against 7 is -50%.
        expect(chips(wrapper)).toEqual([
            'Comments/Post vs Global: +25.0%',
            'Likes/Post vs Global: -50.0%',
        ]);
    });

    it('adds a views chip when both scopes have an average', () => {
        const personal = personalMetrics();
        const global = globalMetrics();
        personal.average_views_per_blog_post = 10;
        global.average_views_per_blog_post = 10;
        wrapper = mountDashboard(
            { personal, global },
            { available_scopes: ['personal', 'global'] },
        );

        expect(chips(wrapper)).toContain('Views/Post vs Global: 0.0%');
    });

    it('leaves the views chip out when either average is missing', () => {
        const personal = personalMetrics();
        personal.average_views_per_blog_post = 10;
        wrapper = mountDashboard(
            { personal, global: globalMetrics() },
            { available_scopes: ['personal', 'global'] },
        );

        expect(chips(wrapper)).toHaveLength(2);
    });

    it('says n/a when the platform average is zero', () => {
        const global = globalMetrics();
        global.high_value_metrics.avg_comments_per_published_post = 0;
        wrapper = mountDashboard(
            { personal: personalMetrics(), global },
            { available_scopes: ['personal', 'global'] },
        );

        expect(chips(wrapper)[0]).toBe('Comments/Post vs Global: n/a');
    });

    it('has no chips in the global scope or without global numbers', async () => {
        wrapper = bothScopes();
        await scopeButton(wrapper, 'Global').trigger('click');
        expect(chips(wrapper)).toEqual([]);
        wrapper.unmount();

        wrapper = mountDashboard({ personal: personalMetrics() });
        expect(chips(wrapper)).toEqual([]);
    });
});

describe('Dashboard: user trends and invitations', () => {
    it('shows the platform user numbers in the global scope', async () => {
        wrapper = bothScopes();
        await scopeButton(wrapper, 'Global').trigger('click');

        expect(stat(wrapper, 'Daily Active Users')).toBe('5');
        expect(stat(wrapper, 'Weekly Active Users')).toBe('12');
        expect(stat(wrapper, 'Active Users (Last 30d)')).toBe('18');
        expect(stat(wrapper, 'Total Users')).toBe((2500).toLocaleString());
        expect(stat(wrapper, 'Total Inactive Users (30d)')).toBe('7');
        expect(stat(wrapper, '2FA Adoption Rate')).toBe('90%');
    });

    it('shows a dash when the 2FA rate is unknown', () => {
        const global = globalMetrics();
        global.high_value_metrics.two_factor_adoption_rate = null;
        wrapper = mountDashboard(
            { personal: personalMetrics(), global },
            {
                available_scopes: ['personal', 'global'],
                default_scope: 'global',
            },
        );

        expect(stat(wrapper, '2FA Adoption Rate')).toBe('—');
    });

    it('never shows user trends from the personal numbers', () => {
        const personal = personalMetrics();
        personal.high_value_metrics.user_trends =
            globalMetrics().high_value_metrics.user_trends;
        wrapper = mountDashboard({ personal }, { default_scope: 'global' });

        expect(wrapper.text()).not.toContain('User Trends');
    });

    it('hides user trends when the global scope has none', () => {
        const global = globalMetrics();
        global.high_value_metrics.user_trends = null;
        wrapper = mountDashboard(
            { personal: personalMetrics(), global },
            {
                available_scopes: ['personal', 'global'],
                default_scope: 'global',
            },
        );

        expect(wrapper.text()).not.toContain('User Trends');
    });

    it('shows the invitation counts, formatted', async () => {
        wrapper = bothScopes();
        await scopeButton(wrapper, 'Global').trigger('click');

        expect(stat(wrapper, 'Pending')).toBe('1');
        expect(stat(wrapper, 'Accepted')).toBe((4444).toLocaleString());
        expect(stat(wrapper, 'Expired')).toBe('2');
    });

    it.each(['pending', 'accepted', 'expired'] as const)(
        'shows the funnel when only %s is known, with dashes for the rest',
        (known) => {
            const personal = personalMetrics();
            personal.high_value_metrics.invitation_funnel[known] = 3;
            wrapper = mountDashboard({ personal });

            expect(wrapper.text()).toContain('User Invitation Funnel');
            for (const [label, key] of [
                ['Pending', 'pending'],
                ['Accepted', 'accepted'],
                ['Expired', 'expired'],
            ]) {
                expect(stat(wrapper, label)).toBe(key === known ? '3' : '—');
            }
        },
    );
});

describe('Dashboard: trend charts', () => {
    it('charts posts, comments, and likes by day', async () => {
        wrapper = bothScopes({ default_scope: 'global' });

        const data = lineCharts(wrapper)[0].props('data');

        expect(data.labels).toHaveLength(30);
        expect(data.labels[29]).toBe(shortDate('2026-04-14'));
        expect(data.labels[0]).toBe(shortDate('2026-03-16'));
        expect(data.datasets.map((d: any) => d.label)).toEqual([
            'Posts',
            'Comments',
            'Likes',
        ]);
        expect(data.datasets.map((d: any) => d.data[29])).toEqual([1, 3, 4]);
        expect(data.datasets.map((d: any) => d.fill)).toEqual([
            false,
            false,
            false,
        ]);
        expect(lineCharts(wrapper)[0].props('heightClass')).toBeUndefined();
        expect(
            lineCharts(wrapper)[0].props('options').plugins.legend.position,
        ).toBe('bottom');
    });

    it('counts a day with no comment or like row as zero', () => {
        const personal = personalMetrics();
        personal.high_value_metrics.comments_created_30d = [];
        personal.high_value_metrics.likes_created_30d = [];
        wrapper = mountDashboard({ personal });

        const data = lineCharts(wrapper)[0].props('data');

        expect(data.datasets[1].data).toEqual(Array(30).fill(0));
        expect(data.datasets[2].data).toEqual(Array(30).fill(0));
    });

    it('charts follower growth as one filled line, and counts its active days', () => {
        wrapper = bothScopes({ default_scope: 'global' });

        const data = lineCharts(wrapper)[1].props('data');

        expect(data.labels[29]).toBe(shortDate('2026-04-14'));
        expect(data.datasets).toHaveLength(1);
        expect(data.datasets[0].label).toBe('Followers');
        expect(data.datasets[0].fill).toBe(true);
        expect(data.datasets[0].data[29]).toBe(2);
        expect(data.datasets[0].data[25]).toBe(1);
        expect(wrapper.text()).toContain('2 day(s) with activity');
    });

    it('says so when nobody followed in the window', () => {
        wrapper = mountDashboard({ personal: personalMetrics() });

        expect(wrapper.text()).toContain('No activity in last 30 days');
        expect(wrapper.text()).not.toContain('day(s) with activity');
    });

    it('shows a day it cannot parse as sent', () => {
        const personal = personalMetrics();
        personal.high_value_metrics.follower_growth_30d = [
            { day: 'not-a-day', count: 1 },
        ];
        wrapper = mountDashboard({ personal });

        expect(lineCharts(wrapper)[1].props('data').labels).toEqual([
            'not-a-day',
        ]);
    });

    it('labels days by their UTC date, whatever the time part', () => {
        const personal = personalMetrics();
        personal.high_value_metrics.follower_growth_30d = [
            { day: '2026-04-14 00:00:00', count: 1 },
        ];
        wrapper = mountDashboard({ personal });

        // In New York, midnight UTC is still the 13th; the label must not be.
        expect(lineCharts(wrapper)[1].props('data').labels).toEqual([
            shortDate('2026-04-14'),
        ]);
    });
});

describe('Dashboard: top performers', () => {
    it('charts comments and likes per post, shortening long titles', () => {
        const personal = personalMetrics();
        personal.comments_per_blog_post = [
            {
                id: 1,
                title: 'Exactly twenty-two chr',
                slug: 'a',
                comments_count: 2,
                likes_count: 1,
            },
            {
                id: 2,
                title: 'This title has twenty-3',
                slug: 'b',
                comments_count: 4,
                likes_count: 9,
            },
        ];
        wrapper = mountDashboard({ personal });

        const chart = barCharts(wrapper)[0];
        const data = chart.props('data');

        expect(data.labels).toEqual([
            'Exactly twenty-two chr',
            'This title has twenty…',
        ]);
        expect(data.datasets.map((d: any) => d.label)).toEqual([
            'Comments',
            'Likes',
        ]);
        expect(data.datasets[0].data).toEqual([2, 4]);
        expect(data.datasets[1].data).toEqual([1, 9]);
        expect(chart.props('heightClass')).toBe('h-80');
        expect(chart.props('options').plugins.legend.position).toBe('bottom');
    });

    it('charts published posts per author, with no legend', () => {
        wrapper = mountDashboard({ personal: personalMetrics() });

        const chart = barCharts(wrapper)[1];
        const data = chart.props('data');

        expect(data.labels).toEqual(['Admin Author']);
        expect(data.datasets).toHaveLength(1);
        expect(data.datasets[0].label).toBe('Published Posts');
        expect(data.datasets[0].data).toEqual([2]);
        expect(chart.props('heightClass')).toBe('h-72');
        expect(chart.props('options').plugins.legend).toEqual({
            display: false,
        });
    });

    it('replaces each chart with a message when it has nothing to show', () => {
        const personal = personalMetrics();
        personal.comments_per_blog_post = [];
        personal.high_value_metrics.top_authors_by_published_posts_30d = [];
        wrapper = mountDashboard({ personal });

        expect(barCharts(wrapper)).toHaveLength(0);
        expect(wrapper.text()).toContain('No published posts available yet.');
        expect(wrapper.text()).toContain(
            'No authors with published posts in the last 30 days.',
        );
    });

    it('shows no empty message beside a chart that has data', () => {
        wrapper = mountDashboard({ personal: personalMetrics() });

        expect(barCharts(wrapper)).toHaveLength(2);
        expect(wrapper.text()).not.toContain('No published posts available');
        expect(wrapper.text()).not.toContain('No authors with published');
    });

    it('follows the scope', async () => {
        wrapper = bothScopes();
        await scopeButton(wrapper, 'Global').trigger('click');

        expect(barCharts(wrapper)[0].props('data').labels).toEqual([
            'Global Post',
        ]);
        expect(barCharts(wrapper)[1].props('data').labels).toEqual([
            'Global Author',
        ]);
    });
});

describe('Dashboard: view metrics', () => {
    const withViews = () => {
        const personal = personalMetrics();
        personal.total_blog_post_views = 4200;
        personal.total_anonymous_blog_post_views = 2800;
        personal.average_views_per_blog_post = 7;
        personal.anonymous_view_share_percentage = 66.7;
        personal.views_30d = trend({
            '2026-04-12': 5,
            '2026-04-13': 1200,
            [TODAY]: 1200,
        });
        personal.anonymous_views_30d = trend({
            '2026-04-13': 1000,
            [TODAY]: 3,
        });

        return personal;
    };

    it('is hidden when view tracking is off, even with numbers', () => {
        wrapper = mountDashboard({ personal: withViews() });

        expect(wrapper.text()).not.toContain('View Metrics');
        expect(lineCharts(wrapper)).toHaveLength(2);
    });

    it('shows the four totals', () => {
        wrapper = mountDashboard(
            { personal: withViews() },
            { views_tracking_enabled: true },
        );

        expect(stat(wrapper, 'Total Blog Post Views')).toBe(
            (4200).toLocaleString(),
        );
        expect(stat(wrapper, 'Anonymous Blog Post Views')).toBe(
            (2800).toLocaleString(),
        );
        expect(stat(wrapper, 'Anonymous View Share')).toBe('66.7%');
        expect(stat(wrapper, 'Average Views per Blog Post')).toBe('7');
    });

    it('shows zeros for totals that were not sent', () => {
        wrapper = mountDashboard(
            { personal: personalMetrics() },
            { views_tracking_enabled: true },
        );

        expect(stat(wrapper, 'Total Blog Post Views')).toBe('0');
        expect(stat(wrapper, 'Anonymous Blog Post Views')).toBe('0');
        expect(stat(wrapper, 'Anonymous View Share')).toBe('0%');
        expect(stat(wrapper, 'Average Views per Blog Post')).toBe('0');
        expect(text(wrapper)).toContain('Peak day: —');
        expect(text(wrapper)).toContain('Total 30d views: 0');
    });

    it('charts total and anonymous views, total filled', () => {
        wrapper = mountDashboard(
            { personal: withViews() },
            { views_tracking_enabled: true },
        );

        const chart = lineCharts(wrapper)[2];
        const data = chart.props('data');

        expect(data.labels[29]).toBe(shortDate('2026-04-14'));
        expect(data.datasets.map((d: any) => d.label)).toEqual([
            'Total Views',
            'Anonymous Views',
        ]);
        expect(data.datasets.map((d: any) => d.fill)).toEqual([true, false]);
        expect(data.datasets[0].data.slice(27)).toEqual([5, 1200, 1200]);
        expect(data.datasets[1].data.slice(27)).toEqual([0, 1000, 3]);
        expect(chart.props('heightClass')).toBe('h-40');
        expect(chart.props('options').plugins.legend.position).toBe('bottom');
    });

    it('sums the window, and names the first of the busiest days', () => {
        wrapper = mountDashboard(
            { personal: withViews() },
            { views_tracking_enabled: true },
        );

        expect(text(wrapper)).toContain(
            `Total 30d views: ${(2405).toLocaleString()}`,
        );
        expect(text(wrapper)).toContain(
            `Anonymous 30d views: ${(1003).toLocaleString()}`,
        );
        expect(text(wrapper)).toContain(
            `Peak day: ${shortDate('2026-04-13')} (${(1200).toLocaleString()})`,
        );
        expect(text(wrapper)).toContain('3 day(s) with activity');
        expect(text(wrapper)).not.toContain('No view counts recorded');
    });
});

describe('Dashboard: header and theme', () => {
    it("shows when the numbers were generated, in the reader's time zone", () => {
        wrapper = mountDashboard({ personal: personalMetrics() });

        // 16:05 UTC is 12:05 PM in New York.
        const at = '2026-04-14T16:05:00Z';
        const zone = 'America/New_York';
        expect(text(wrapper)).toContain(
            `Updated: ${shortDate(at, zone)} at ${clockTime(at, zone)}`.replace(
                /\s+/g,
                ' ',
            ),
        );
    });

    it('rebuilds every chart when the theme changes', async () => {
        const personal = personalMetrics();
        personal.views_30d = trend({ [TODAY]: 1 });
        personal.anonymous_views_30d = trend();
        wrapper = mountDashboard(
            { personal },
            { views_tracking_enabled: true },
        );

        const versions = () => [
            ...lineCharts(wrapper!).flatMap((c) => [
                c.props('data')._themeVersion,
                c.props('options')._themeVersion,
            ]),
            ...barCharts(wrapper!).flatMap((c) => [
                c.props('data')._themeVersion,
                c.props('options')._themeVersion,
            ]),
        ];

        expect(versions()).toEqual(Array(10).fill(0));

        document.documentElement.classList.add('dark');
        await flushPromises();
        await vi.waitFor(() => expect(versions()).toEqual(Array(10).fill(1)));
    });

    it('stops watching the theme when the page goes away', () => {
        const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
        wrapper = mountDashboard({ personal: personalMetrics() });

        expect(disconnect).not.toHaveBeenCalled();
        wrapper.unmount();
        wrapper = undefined;

        expect(disconnect).toHaveBeenCalledTimes(1);
    });
});
