import { canDeleteComment, formatCommentDate } from '@/lib/comments';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const comment = (userId: number) => ({
    id: 1,
    content: 'Hi',
    created_at: '2024-01-15T15:30:00Z',
    user: { id: userId, name: 'Someone' },
});

describe('canDeleteComment', () => {
    it('lets nobody delete without logging in', () => {
        expect(canDeleteComment(null, comment(7))).toBe(false);
        expect(canDeleteComment(undefined, comment(7))).toBe(false);
    });

    it('lets a member delete their own comment only', () => {
        const member = { id: 7, role: 'member' };

        expect(canDeleteComment(member, comment(7))).toBe(true);
        expect(canDeleteComment(member, comment(8))).toBe(false);
    });

    it.each(['admin', 'master_admin'])(
        "lets a %s delete anyone's comment",
        (role) => {
            expect(canDeleteComment({ id: 99, role }, comment(7))).toBe(true);
        },
    );
});

describe('formatCommentDate', () => {
    beforeEach(() => {
        vi.stubEnv('TZ', 'America/New_York');
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("writes the date and time in the reader's zone", () => {
        // 15:30 UTC is 10:30 AM in New York.
        expect(
            formatCommentDate('2024-01-15T15:30:00Z').replace(/\s+/g, ' '),
        ).toBe('January 15, 2024 at 10:30 AM');
    });

    it('moves to the day before when the zone is behind midnight UTC', () => {
        expect(
            formatCommentDate('2024-03-05T02:05:00Z').replace(/\s+/g, ' '),
        ).toBe('March 4, 2024 at 9:05 PM');
    });
});
