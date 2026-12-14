import { lintMarkdown } from '@/lib/markdownLint';
import { describe, expect, it } from 'vitest';

describe('lintMarkdown', () => {
    it('finds nothing wrong with well-formed markdown', () => {
        const text = [
            '# Title',
            '',
            'Some **bold** and *italic* text with a [link](https://x.test).',
            '',
            '- one',
            '- two',
            '',
            '1. first',
            '2. second',
            '',
            '```js',
            'const a = 2 * 3 ** 2; // #nospace *x',
            '```',
        ].join('\n');

        expect(lintMarkdown(text)).toEqual([]);
    });

    it('warns about an unclosed code block', () => {
        expect(lintMarkdown('```\ncode')).toContain(
            'Unclosed code block detected',
        );
    });

    it('warns about unclosed bold', () => {
        expect(lintMarkdown('a **b')).toContain(
            'Unclosed bold formatting (**) detected',
        );
    });

    it('warns about unclosed italic, but not about list markers', () => {
        expect(lintMarkdown('a *b')).toContain(
            'Possible unclosed italic formatting (*) detected',
        );
        expect(lintMarkdown('* item\n* other')).toEqual([]);
    });

    it('ignores formatting inside inline code', () => {
        expect(lintMarkdown('use `a ** b` here')).toEqual([]);
    });

    it('warns about an incomplete link', () => {
        expect(lintMarkdown('see [docs](https://x')).toContain(
            'Incomplete link formatting detected',
        );
    });

    it('warns about heading problems, with the line number', () => {
        const warnings = lintMarkdown('ok\n####### deep\n#tight');

        expect(warnings).toContain(
            'Invalid header level on line 2 (max 6 # allowed)',
        );
        expect(warnings).toContain('Missing space after # on line 3');
    });

    it('warns about list items without a space, outside code blocks only', () => {
        expect(lintMarkdown('1)x')).toContain(
            'Invalid numbered list format on line 1 (missing period and space)',
        );
        expect(lintMarkdown('-item')).toContain(
            'Missing space after bullet on line 1',
        );
        expect(lintMarkdown('```\n-item\n```')).toEqual([]);
    });

    it('warns about mixed bullet markers', () => {
        expect(lintMarkdown('- a\n+ b')).toContain(
            'Inconsistent bullet list markers (mixing -, *, +)',
        );
    });
});
