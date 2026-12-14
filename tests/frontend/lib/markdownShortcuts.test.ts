import { shortcutAction, TOOLBAR_BUTTONS } from '@/lib/markdownShortcuts';
import { describe, expect, it } from 'vitest';

// A key press as a US-layout keyboard reports it: with Shift held, `key` is the
// shifted character ("*" for Shift+8), while `code` names the physical key.
const press = (
    key: string,
    code: string,
    { shift = false, meta = false } = {},
) => ({
    key,
    code,
    ctrlKey: !meta,
    metaKey: meta,
    shiftKey: shift,
});

describe('shortcutAction', () => {
    it.each([
        ['1', 'Digit1', false, 'h1'],
        ['2', 'Digit2', false, 'h2'],
        ['3', 'Digit3', false, 'h3'],
        ['b', 'KeyB', false, 'bold'],
        ['i', 'KeyI', false, 'italic'],
        ['X', 'KeyX', true, 'strikethrough'],
        ['k', 'KeyK', false, 'link'],
        ['e', 'KeyE', false, 'codeInline'],
        ['C', 'KeyC', true, 'codeBlock'],
        ['T', 'KeyT', true, 'table'],
    ])('Ctrl+%s (shift %s) runs %s', (key, code, shift, action) => {
        expect(shortcutAction(press(key, code, { shift }))).toBe(action);
    });

    // With Shift held, a US keyboard reports the shifted character as `key`.
    it.each([
        ['*', 'Digit8', 'bulletList'],
        ['&', 'Digit7', 'numberedList'],
        ['>', 'Period', 'quote'],
    ])('Ctrl+Shift+%s (%s) runs %s', (key, code, action) => {
        expect(shortcutAction(press(key, code, { shift: true }))).toBe(action);
    });

    it('runs the quote shortcut from the key that types "." on other layouts', () => {
        // French AZERTY: "." is Shift plus the key whose code is Comma
        expect(shortcutAction(press('.', 'Comma', { shift: true }))).toBe(
            'quote',
        );
    });

    it('leaves Ctrl+Shift+E to the full-screen toggle', () => {
        expect(shortcutAction(press('E', 'KeyE', { shift: true }))).toBeNull();
    });

    it('accepts Cmd as well as Ctrl', () => {
        expect(shortcutAction(press('b', 'KeyB', { meta: true }))).toBe('bold');
    });

    it('ignores keys without Ctrl or Cmd', () => {
        expect(
            shortcutAction({
                key: 'b',
                code: 'KeyB',
                ctrlKey: false,
                metaKey: false,
                shiftKey: false,
            }),
        ).toBeNull();
    });

    it('leaves Ctrl+C and Ctrl+X (copy and cut) alone', () => {
        expect(shortcutAction(press('c', 'KeyC'))).toBeNull();
        expect(shortcutAction(press('x', 'KeyX'))).toBeNull();
    });

    it('has a toolbar button for every action, each with its shortcut', () => {
        const actions = TOOLBAR_BUTTONS.map((b) => b.action);
        expect(new Set(actions).size).toBe(actions.length);
        expect(actions).toHaveLength(13);
        for (const button of TOOLBAR_BUTTONS) {
            expect(button.shortcut).toMatch(/^Ctrl\/Cmd\+/);
        }
    });
});
