import type { EditorAction } from '@/lib/markdownShortcuts';

/**
 * Text edits behind the markdown editor's toolbar, shortcuts, and Enter key. Each
 * takes the text and the selection, and returns the new text and where the selection
 * goes, so the component only has to apply the result to its textarea.
 */
export interface TextEdit {
    text: string;
    selectionStart: number;
    selectionEnd: number;
}

const caretAt = (text: string, position: number): TextEdit => ({
    text,
    selectionStart: position,
    selectionEnd: position,
});

export const countWords = (text: string): number => {
    const trimmed = text.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).filter((word) => word.length > 0).length;
};

/** Wraps the selection (or the placeholder, when nothing is selected). */
export const wrapSelection = (
    text: string,
    start: number,
    end: number,
    before: string,
    after: string,
    placeholder = '',
): TextEdit => {
    const inner = text.slice(start, end) || placeholder;
    return caretAt(
        text.slice(0, start) + before + inner + after + text.slice(end),
        start + before.length + inner.length,
    );
};

/** Replaces the selection with `insert`, and puts the caret after it. */
export const insertText = (
    text: string,
    start: number,
    end: number,
    insert: string,
): TextEdit =>
    caretAt(
        text.slice(0, start) + insert + text.slice(end),
        start + insert.length,
    );

const TABLE_TEMPLATE = `
| Header 1 | Header 2 | Header 3 |
|----------|----------|----------|
| Cell 1   | Cell 2   | Cell 3   |
| Cell 4   | Cell 5   | Cell 6   |
`;

/** Inserts a 3x3 table and selects its first header, ready to be typed over. */
export const insertTable = (
    text: string,
    start: number,
    end: number,
): TextEdit => {
    const headerStart = start + TABLE_TEMPLATE.indexOf('Header 1');
    return {
        text: text.slice(0, start) + TABLE_TEMPLATE + text.slice(end),
        selectionStart: headerStart,
        selectionEnd: headerStart + 'Header 1'.length,
    };
};

/**
 * Applies a line prefix (a heading, list marker, or quote) to every line the
 * selection touches, replacing a heading or list marker that's already there.
 * Blank lines are left alone. `ordered` numbers the lines that aren't blank 1, 2, 3...
 */
export const prefixLines = (
    text: string,
    start: number,
    end: number,
    prefix: string,
    ordered = false,
): TextEdit => {
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const lineEnd = text.indexOf('\n', end);
    const blockEnd = lineEnd === -1 ? text.length : lineEnd;

    const isHeader = prefix.startsWith('#');
    const isList = prefix.startsWith('-') || /^\d+\.\s/.test(prefix);
    let number = 0;

    const transformed = text
        .slice(lineStart, blockEnd)
        .split('\n')
        .map((line) => {
            if (!line.trim()) return line;

            let clean = line;
            if (isHeader) {
                clean = line.replace(/^#{1,6}\s+/, '');
            } else if (isList) {
                clean = line.replace(/^(\s*)([-*+]|\d+\.)\s+/, '$1');
            }

            const indent = line.match(/^\s*/)?.[0] || '';
            if (ordered) return `${indent}${++number}. ${clean.trim()}`;
            if (isList) return `${indent}${prefix}${clean.trim()}`;
            return `${prefix}${clean.trim()}`;
        })
        .join('\n');

    return caretAt(
        text.slice(0, lineStart) + transformed + text.slice(blockEnd),
        lineStart + transformed.length,
    );
};

/**
 * What Enter does at `cursor`: continue a bullet or numbered list, end the list on
 * an empty item, or add a blank line after a heading. Returns null when Enter should
 * just insert a newline, which is also what it does over a selection (one that ends
 * at `selectionEnd`): the browser replaces the selection and can undo that, and an
 * edit made here can't be undone.
 */
export const continueList = (
    text: string,
    cursor: number,
    selectionEnd = cursor,
): TextEdit | null => {
    if (selectionEnd !== cursor) return null;

    const lineStart = text.lastIndexOf('\n', cursor - 1) + 1;
    const lineEnd = text.indexOf('\n', cursor);
    const line = text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd);

    const bullet = line.match(/^(\s*)([-*+])\s+(.*)$/);
    const numbered = line.match(/^(\s*)(\d+)\.\s+(.*)$/);
    const match = bullet ?? numbered;

    if (match) {
        const [, indent, marker, content] = match;
        if (!content.trim()) {
            return caretAt(
                text.slice(0, lineStart) + indent + text.slice(cursor),
                lineStart + indent.length,
            );
        }
        const next = bullet ? marker : `${parseInt(marker) + 1}.`;
        return insertText(text, cursor, cursor, `\n${indent}${next} `);
    }

    if (/^(#{1,6})\s+(.*)$/.test(line) && cursor >= lineStart + line.length) {
        return insertText(text, cursor, cursor, '\n\n');
    }

    return null;
};

/**
 * Where a selection belongs after the text changed under it (an uploaded image took
 * its mark's place): one before the change stays, one after it moves with the text,
 * and one inside it goes to the end of what replaced it.
 */
export const shiftSelection = (
    previous: string,
    next: string,
    start: number,
    end: number,
): { start: number; end: number } => {
    const shortest = Math.min(previous.length, next.length);
    let same = 0;
    while (same < shortest && previous[same] === next[same]) same++;
    let sameAtEnd = 0;
    while (
        sameAtEnd < shortest - same &&
        previous[previous.length - 1 - sameAtEnd] ===
            next[next.length - 1 - sameAtEnd]
    ) {
        sameAtEnd++;
    }

    const changeEnd = previous.length - sameAtEnd;
    const shift = (position: number) =>
        position <= same
            ? position
            : Math.max(position, changeEnd) + next.length - previous.length;

    return { start: shift(start), end: shift(end) };
};

/** The edit a toolbar button or shortcut makes to the selection. */
export const editFor = (
    action: EditorAction,
    text: string,
    start: number,
    end: number,
): TextEdit => {
    const wrap = (before: string, after: string, placeholder: string) =>
        wrapSelection(text, start, end, before, after, placeholder);
    const prefix = (linePrefix: string, ordered = false) =>
        prefixLines(text, start, end, linePrefix, ordered);

    switch (action) {
        case 'h1':
            return prefix('# ');
        case 'h2':
            return prefix('## ');
        case 'h3':
            return prefix('### ');
        case 'bold':
            return wrap('**', '**', 'bold');
        case 'italic':
            return wrap('*', '*', 'italic');
        case 'strikethrough':
            return wrap('~~', '~~', 'strikethrough');
        case 'link':
            return wrap('[', '](https://)', 'link-text');
        case 'codeInline':
            return wrap('`', '`', 'code');
        case 'codeBlock':
            return wrap('\n```javascript\n', '\n```\n', 'code');
        case 'quote':
            return prefix('> ');
        case 'bulletList':
            return prefix('- ');
        case 'numberedList':
            return prefix('1. ', true);
        case 'table':
            return insertTable(text, start, end);
    }
};
