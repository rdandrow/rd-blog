import { formatCommentDate } from '@/lib/comments';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
