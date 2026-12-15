/**
 * The markdown editor's formatting actions: the toolbar's buttons, in the order they
 * are shown (keyboard navigation follows it), and the keyboard shortcut for each.
 */
export type EditorAction =
    | 'h1'
    | 'h2'
    | 'h3'
    | 'bold'
    | 'italic'
    | 'strikethrough'
    | 'link'
    | 'codeInline'
    | 'codeBlock'
    | 'bulletList'
    | 'numberedList'
    | 'quote'
    | 'table';

export interface ToolbarButton {
    action: EditorAction;
    label: string;
    shortcut: string;
    group: 'headers' | 'format' | 'lists' | 'structure';
    /** What the button shows, and its classes. */
    text: string;
    textClass?: string;
}

export const TOOLBAR_BUTTONS: readonly ToolbarButton[] = [
    {
        action: 'h1',
        label: 'Heading 1',
        shortcut: 'Ctrl/Cmd+1',
        group: 'headers',
        text: 'H1',
        textClass: 'text-lg font-bold',
    },
    {
        action: 'h2',
        label: 'Heading 2',
        shortcut: 'Ctrl/Cmd+2',
        group: 'headers',
        text: 'H2',
        textClass: 'font-semibold',
    },
    {
        action: 'h3',
        label: 'Heading 3',
        shortcut: 'Ctrl/Cmd+3',
        group: 'headers',
        text: 'H3',
        textClass: 'text-sm font-medium',
    },
    {
        action: 'bold',
        label: 'Bold',
        shortcut: 'Ctrl/Cmd+B',
        group: 'format',
        text: 'B',
        textClass: 'font-semibold',
    },
    {
        action: 'italic',
        label: 'Italic',
        shortcut: 'Ctrl/Cmd+I',
        group: 'format',
        text: 'I',
        textClass: 'italic',
    },
    {
        action: 'strikethrough',
        label: 'Strikethrough',
        shortcut: 'Ctrl/Cmd+Shift+X',
        group: 'format',
        text: 'S',
        textClass: 'line-through',
    },
    {
        action: 'link',
        label: 'Link',
        shortcut: 'Ctrl/Cmd+K',
        group: 'format',
        text: 'Link',
    },
    {
        action: 'codeInline',
        label: 'Inline Code',
        shortcut: 'Ctrl/Cmd+E',
        group: 'format',
        text: '`code`',
    },
    {
        action: 'codeBlock',
        label: 'Code Block',
        shortcut: 'Ctrl/Cmd+Shift+C',
        group: 'format',
        text: '```',
    },
    {
        action: 'quote',
        label: 'Quote',
        shortcut: 'Ctrl/Cmd+Shift+.',
        group: 'format',
        text: '❝ Quote',
    },
    {
        action: 'bulletList',
        label: 'Bulleted List',
        shortcut: 'Ctrl/Cmd+Shift+8',
        group: 'lists',
        text: '• List',
    },
    {
        action: 'numberedList',
        label: 'Numbered List',
        shortcut: 'Ctrl/Cmd+Shift+7',
        group: 'lists',
        text: '1. List',
    },
    {
        action: 'table',
        label: 'Table',
        shortcut: 'Ctrl/Cmd+Shift+T',
        group: 'structure',
        text: '⊞ Table',
    },
];

type ShortcutKey = Pick<
    KeyboardEvent,
    'key' | 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'
>;

/** Shortcuts that work with or without Shift. */
const ANY_SHIFT: Record<string, EditorAction> = {
    '1': 'h1',
    '2': 'h2',
    '3': 'h3',
    b: 'bold',
    i: 'italic',
    k: 'link',
};

/** Shortcuts without Shift. Ctrl+Shift+E toggles ExpandableMarkdownEditor's full screen. */
const NO_SHIFT: Record<string, EditorAction> = {
    e: 'codeInline',
};

/** Shortcuts that need Shift. */
const WITH_SHIFT: Record<string, EditorAction> = {
    x: 'strikethrough',
    c: 'codeBlock',
    '8': 'bulletList',
    '7': 'numberedList',
    t: 'table',
    '.': 'quote',
};

/**
 * The key without Shift. Letters come from `key`, so they follow the keyboard layout.
 * With Shift held, `key` is the shifted character ("*" for Shift+8 on a US layout),
 * so digits and the period come from `code`, the physical key.
 */
const baseKey = (event: ShortcutKey): string => {
    const digit = event.code?.match(/^Digit(\d)$/)?.[1];
    if (digit) return digit;
    if (event.code === 'Period') return '.';
    return event.key.toLowerCase();
};

/** The action a key press asks for, or null when it isn't an editor shortcut. */
export const shortcutAction = (event: ShortcutKey): EditorAction | null => {
    if (!event.ctrlKey && !event.metaKey) return null;
    // Windows types AltGr characters as Ctrl+Alt ("#" is AltGr+3 on a Spanish
    // keyboard), and digits are read from the physical key, so with Alt held this
    // is someone typing, not a shortcut.
    if (event.altKey) return null;

    const key = baseKey(event);
    if (key in ANY_SHIFT) return ANY_SHIFT[key];
    const byShift = event.shiftKey ? WITH_SHIFT : NO_SHIFT;
    return byShift[key] ?? null;
};
