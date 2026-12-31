import {
    continueList,
    countWords,
    editFor,
    insertTable,
    insertText,
    prefixLines,
    shiftSelection,
    wrapSelection,
} from '@/lib/markdownEditing';
import { describe, expect, it } from 'vitest';

describe('countWords', () => {
    it.each([
        ['', 0],
        ['   \n\t ', 0],
        ['one', 1],
        ['one two  three', 3],
        ['one\ntwo\n\nthree ', 3],
    ])('counts %j as %i', (text, expected) => {
        expect(countWords(text)).toBe(expected);
    });
});

describe('wrapSelection', () => {
    it('wraps the selected text and puts the caret after it', () => {
        // "say hello now", with "hello" selected
        expect(wrapSelection('say hello now', 4, 9, '**', '**')).toEqual({
            text: 'say **hello** now',
            selectionStart: 11,
            selectionEnd: 11,
        });
    });

    it('inserts the placeholder when nothing is selected', () => {
        expect(wrapSelection('ab', 1, 1, '[', '](https://)', 'link')).toEqual({
            text: 'a[link](https://)b',
            selectionStart: 6,
            selectionEnd: 6,
        });
    });
});

describe('prefixLines', () => {
    it('prefixes every line the selection touches, leaving blank lines alone', () => {
        const text = 'intro\nfirst\n\nsecond\noutro';
        // selection from inside "first" to inside "second"
        const start = text.indexOf('irst');
        const end = text.indexOf('cond');

        const result = prefixLines(text, start, end, '> ');

        expect(result.text).toBe('intro\n> first\n\n> second\noutro');
        expect(result.selectionStart).toBe('intro\n> first\n\n> second'.length);
        expect(result.selectionEnd).toBe(result.selectionStart);
    });

    it('replaces an existing heading level', () => {
        expect(prefixLines('### Title', 0, 0, '# ').text).toBe('# Title');
    });

    it('replaces existing list markers and keeps indentation', () => {
        expect(prefixLines('  * a\n  1. b', 0, 12, '- ').text).toBe(
            '  - a\n  - b',
        );
    });

    it('numbers lines in order', () => {
        expect(prefixLines('a\n- b\nc', 0, 7, '1. ', true).text).toBe(
            '1. a\n2. b\n3. c',
        );
    });

    it('skips no number for the blank lines between items', () => {
        expect(prefixLines('a\n\nb\n\n\nc', 0, 8, '1. ', true).text).toBe(
            '1. a\n\n2. b\n\n\n3. c',
        );
    });
});

describe('insertText', () => {
    it('replaces the selection and puts the caret after the insert', () => {
        expect(insertText('abXYcd', 2, 4, '![img](/u.png)')).toEqual({
            text: 'ab![img](/u.png)cd',
            selectionStart: 16,
            selectionEnd: 16,
        });
    });
});

describe('insertTable', () => {
    it('inserts a 3x3 table and selects the first header', () => {
        const result = insertTable('ab', 1, 1);

        expect(result.text).toContain('| Header 1 | Header 2 | Header 3 |');
        expect(result.text.startsWith('a\n|')).toBe(true);
        expect(result.text.endsWith('|\nb')).toBe(true);
        expect(
            result.text.slice(result.selectionStart, result.selectionEnd),
        ).toBe('Header 1');
    });
});

describe('continueList', () => {
    it('continues a bullet list with the same marker and indentation', () => {
        const text = '  * item';
        expect(continueList(text, text.length)).toEqual({
            text: '  * item\n  * ',
            selectionStart: 13,
            selectionEnd: 13,
        });
    });

    it('continues a numbered list with the next number', () => {
        const text = '9. item';
        expect(continueList(text, text.length)?.text).toBe('9. item\n10. ');
    });

    // The browser replaces a selection with the new line, and can undo it. An edit
    // made here can't be undone, so it must not delete what was selected.
    it('leaves Enter over a selection to the browser', () => {
        expect(continueList('- one two three', 6, 9)).toBeNull();
        expect(continueList('3. abcdef', 4, 6)).toBeNull();
        expect(continueList('- one\n- two', 3, 9)).toBeNull();
        expect(continueList('# Title', 2, 7)).toBeNull();
    });

    it('splits the item at the caret', () => {
        expect(continueList('- ab', 3)?.text).toBe('- a\n- b');
    });

    it('ends the list on an empty item, keeping its indentation', () => {
        const text = 'x\n  - ';
        expect(continueList(text, text.length)).toEqual({
            text: 'x\n  ',
            selectionStart: 4,
            selectionEnd: 4,
        });
    });

    it('ends a numbered list on an empty item', () => {
        const text = '1. a\n2. ';
        expect(continueList(text, text.length)?.text).toBe('1. a\n');
    });

    it('adds a blank line after a heading when the caret is at its end', () => {
        const text = '## Title';
        expect(continueList(text, text.length)).toEqual({
            text: '## Title\n\n',
            selectionStart: 10,
            selectionEnd: 10,
        });
    });

    it('leaves Enter alone inside a heading', () => {
        expect(continueList('## Title', 4)).toBeNull();
    });

    it('leaves Enter alone on a plain line', () => {
        expect(continueList('plain', 5)).toBeNull();
    });
});

describe('editFor', () => {
    // "a word b", with "word" selected
    it.each([
        ['h1', '# a word b'],
        ['h2', '## a word b'],
        ['h3', '### a word b'],
        ['bold', 'a **word** b'],
        ['italic', 'a *word* b'],
        ['strikethrough', 'a ~~word~~ b'],
        ['link', 'a [word](https://) b'],
        ['codeInline', 'a `word` b'],
        ['codeBlock', 'a \n```javascript\nword\n```\n b'],
        ['quote', '> a word b'],
        ['bulletList', '- a word b'],
        ['numberedList', '1. a word b'],
    ] as const)('%s gives %j', (action, expected) => {
        expect(editFor(action, 'a word b', 2, 6).text).toBe(expected);
    });

    it('uses a placeholder when nothing is selected', () => {
        expect(editFor('bold', '', 0, 0).text).toBe('**bold**');
        expect(editFor('link', '', 0, 0).text).toBe('[link-text](https://)');
        expect(editFor('codeBlock', '', 0, 0).text).toBe(
            '\n```javascript\ncode\n```\n',
        );
    });

    it('inserts a table', () => {
        expect(editFor('table', '', 0, 0).text).toContain('| Header 1 |');
    });
});

describe('shiftSelection', () => {
    // 'ab<MARK>cd' becomes 'ab[IMAGE!]cd': the text between 2 and 8 changes.
    const before = 'ab<MARK>cd';
    const after = 'ab[IMAGE!]cd';

    it('leaves a caret before the change alone', () => {
        expect(shiftSelection(before, after, 1, 2)).toEqual({
            start: 1,
            end: 2,
        });
    });

    it('moves a caret after the change by the difference in length', () => {
        expect(shiftSelection(before, after, 8, 10)).toEqual({
            start: 10,
            end: 12,
        });
    });

    it('puts a caret inside the change at its end', () => {
        expect(shiftSelection(before, after, 5, 5)).toEqual({
            start: 10,
            end: 10,
        });
    });

    it('follows text taken away', () => {
        expect(shiftSelection('ab<MARK>cd', 'abcd', 9, 9)).toEqual({
            start: 3,
            end: 3,
        });
        expect(shiftSelection('ab<MARK>cd', 'abcd', 4, 4)).toEqual({
            start: 2,
            end: 2,
        });
    });

    it('changes nothing when the text is the same', () => {
        expect(shiftSelection('same', 'same', 2, 3)).toEqual({
            start: 2,
            end: 3,
        });
    });
});
