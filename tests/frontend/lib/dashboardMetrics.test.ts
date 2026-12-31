import {
    activeDayCount,
    activityLabel,
    benchmarks,
    contentActivity,
    formatDashboardDate,
    formatGeneratedAt,
    formatNumber,
    shortenLabel,
    sumTrend,
    viewsTrendSummary,
    type ScopeMetrics,
} from '@/lib/dashboardMetrics';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clockTime,
    globalMetrics,
    personalMetrics,
    shortDate,
} from '../pages/dashboardFixtures';

const NY = 'America/New_York';

beforeEach(() => {
    vi.stubEnv('TZ', 'America/New_York');
});

afterEach(() => {
    vi.unstubAllEnvs();
});

const points = (...counts: number[]) =>
    counts.map((count, i) => ({ day: `2026-04-${10 + i}`, count }));

describe('activeDayCount and activityLabel', () => {
    it('counts the days with at least one event', () => {
        expect(activeDayCount(points(0, 2, 0, 1))).toBe(2);
        expect(activeDayCount([])).toBe(0);
    });

    it('says how many days had activity, or that none did', () => {
        expect(activityLabel(points(0, 2, 0, 1))).toBe(
            '2 day(s) with activity',
        );
        expect(activityLabel(points(1))).toBe('1 day(s) with activity');
        expect(activityLabel(points(0, 0))).toBe('No activity in last 30 days');
        expect(activityLabel([])).toBe('No activity in last 30 days');
    });
});

describe('sumTrend', () => {
    it('adds the counts', () => {
        expect(sumTrend(points(1, 2, 3))).toBe(6);
        expect(sumTrend([])).toBe(0);
    });
});

describe('viewsTrendSummary', () => {
    it('has no peak when nothing was viewed', () => {
        const empty = { total: 0, peakCount: 0, peakDay: '' };

        expect(viewsTrendSummary([])).toEqual(empty);
        expect(viewsTrendSummary(points(0, 0))).toEqual(empty);
    });

    it('names the busiest day, the earlier one on a tie', () => {
        expect(viewsTrendSummary(points(1, 5, 5, 2))).toEqual({
            total: 13,
            peakCount: 5,
            peakDay: '2026-04-11',
        });
    });

    it('finds a peak on the last day', () => {
        expect(viewsTrendSummary(points(1, 2, 9)).peakDay).toBe('2026-04-12');
    });
});

describe('contentActivity', () => {
    it('lines comments and likes up with the posts series by position', () => {
        expect(
            contentActivity({
                posts_published_30d: points(1, 2),
                comments_created_30d: points(3, 4),
                likes_created_30d: points(5, 6),
            }),
        ).toEqual([
            { day: '2026-04-10', posts: 1, comments: 3, likes: 5 },
            { day: '2026-04-11', posts: 2, comments: 4, likes: 6 },
        ]);
    });

    it('fills a missing comment or like point with zero', () => {
        expect(
            contentActivity({
                posts_published_30d: points(1, 2),
                comments_created_30d: points(3),
                likes_created_30d: [],
            }),
        ).toEqual([
            { day: '2026-04-10', posts: 1, comments: 3, likes: 0 },
            { day: '2026-04-11', posts: 2, comments: 0, likes: 0 },
        ]);
    });
});

describe('benchmarks', () => {
    const scopes = (): [ScopeMetrics, ScopeMetrics] => [
        personalMetrics(),
        globalMetrics(),
    ];

    it('compares comments and likes per post with the platform', () => {
        const [personal, global] = scopes();

        // Fixtures: 2.5 against 2, and 3.5 against 7.
        expect(benchmarks(personal, global)).toEqual([
            { label: 'Comments/Post vs Global', delta: '+25.0%' },
            { label: 'Likes/Post vs Global', delta: '-50.0%' },
        ]);
    });

    it('has no sign for an exact match, and n/a for a zero platform average', () => {
        const [personal, global] = scopes();
        global.high_value_metrics.avg_comments_per_published_post = 2.5;
        global.high_value_metrics.avg_likes_per_published_post = 0;

        expect(benchmarks(personal, global).map((c) => c.delta)).toEqual([
            '0.0%',
            'n/a',
        ]);
    });

    it('adds views per post only when both sides have it', () => {
        const [personal, global] = scopes();

        personal.average_views_per_blog_post = 15;
        expect(benchmarks(personal, global)).toHaveLength(2);

        personal.average_views_per_blog_post = null;
        global.average_views_per_blog_post = 10;
        expect(benchmarks(personal, global)).toHaveLength(2);

        personal.average_views_per_blog_post = 15;
        expect(benchmarks(personal, global)[2]).toEqual({
            label: 'Views/Post vs Global',
            delta: '+50.0%',
        });

        // Zero is a real average, not a missing one.
        personal.average_views_per_blog_post = 0;
        expect(benchmarks(personal, global)[2].delta).toBe('-100.0%');
    });
});

describe('formatting', () => {
    it('formats a day by its UTC date', () => {
        expect(formatDashboardDate('2026-04-14')).toBe(shortDate('2026-04-14'));
        expect(formatDashboardDate('2026-04-14 00:00:00')).toBe(
            shortDate('2026-04-14'),
        );
        expect(formatDashboardDate('2026-01-01T00:00:00Z')).toBe(
            shortDate('2026-01-01'),
        );
    });

    it('returns a day it cannot parse unchanged', () => {
        expect(formatDashboardDate('not-a-day')).toBe('not-a-day');
        expect(formatDashboardDate('')).toBe('');
    });

    it('formats numbers for the reader', () => {
        expect(formatNumber(1234567)).toBe((1234567).toLocaleString());
        expect(formatNumber(0)).toBe('0');
    });

    it("formats the generated time in the reader's zone", () => {
        expect(formatGeneratedAt('2026-04-14T16:05:00.000000Z')).toBe(
            `${shortDate('2026-04-14T16:05:00Z', NY)} at ${clockTime('2026-04-14T16:05:00Z', NY)}`,
        );
        // Just after midnight UTC is still the evening before in New York.
        expect(formatGeneratedAt('2026-04-15T01:30:00Z')).toBe(
            `${shortDate('2026-04-15T01:30:00Z', NY)} at ${clockTime('2026-04-15T01:30:00Z', NY)}`,
        );
    });

    it('shortens a chart label over 22 characters to 21 and an ellipsis', () => {
        expect(shortenLabel('a'.repeat(22))).toBe('a'.repeat(22));
        expect(shortenLabel('a'.repeat(23))).toBe(`${'a'.repeat(21)}…`);
        expect(shortenLabel('')).toBe('');
    });

    it('never cuts a character in half', () => {
        // 20 letters, then an emoji as the 21st character: the last one kept.
        expect(shortenLabel('Twenty characters ab😀 tail')).toBe(
            'Twenty characters ab😀…',
        );
        // A family emoji is seven code points joined into one character.
        expect(shortenLabel(`${'a'.repeat(20)}👨‍👩‍👧‍👦 and more`)).toBe(
            `${'a'.repeat(20)}👨‍👩‍👧‍👦…`,
        );
    });

    it('still shortens, without halving an emoji, in a browser with no Intl.Segmenter', () => {
        // Firefox before 125.
        vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined });

        try {
            expect(shortenLabel('A fairly ordinary post title')).toBe(
                'A fairly ordinary pos…',
            );
            expect(shortenLabel('Twenty characters ab😀 tail')).toBe(
                'Twenty characters ab😀…',
            );
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('counts characters, not code units, towards the limit', () => {
        const emoji = '😀'.repeat(22);

        expect(shortenLabel(emoji)).toBe(emoji);
        expect(shortenLabel(`${emoji}😀`)).toBe(`${'😀'.repeat(21)}…`);
    });
});
