import { initial } from '@/lib/text';
import { describe, expect, it } from 'vitest';

describe('initial', () => {
    it.each([
        ['jane', 'J'],
        ['  jane', 'J'],
        ['👨‍👩‍👧 Family', '👨‍👩‍👧'],
        ['', ''],
        ['   ', ''],
    ])('of %j is %j', (name, expected) => {
        expect(initial(name)).toBe(expected);
    });
});
