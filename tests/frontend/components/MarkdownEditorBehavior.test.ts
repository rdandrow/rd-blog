import MarkdownEditor from '@/components/MarkdownEditor.vue';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

// What the editor does with the text, as an author would see it. MarkdownEditor.test.ts
// covers what it renders; the text edits themselves are in tests/frontend/lib.

vi.mock('@/composables/useMarkdown', () => ({
    useMarkdown: () => ({ render: (md: string) => `<p>${md}</p>` }),
}));

let wrapper: VueWrapper | undefined;

const mountEditor = (modelValue = '') => {
    wrapper = mount(MarkdownEditor, {
        props: {
            modelValue,
            'onUpdate:modelValue': (v: string) =>
                wrapper!.setProps({ modelValue: v }),
        },
        attachTo: document.body,
    });
    return wrapper;
};

const textarea = (w: VueWrapper) =>
    w.find('textarea').element as HTMLTextAreaElement;

const lastEmitted = (w: VueWrapper) =>
    (w.emitted('update:modelValue') ?? []).at(-1)?.[0];

const select = (w: VueWrapper, start: number, end = start) => {
    const el = textarea(w);
    el.focus();
    el.setSelectionRange(start, end);
};

const toolbarButton = (w: VueWrapper, label: string) =>
    w.find(`button[aria-label^="${label} ("]`);

afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.unstubAllGlobals();
});

describe('MarkdownEditor toolbar', () => {
    it('wraps the selection when a button is clicked', async () => {
        const w = mountEditor('say hello');
        select(w, 4, 9);

        await toolbarButton(w, 'Bold').trigger('click');

        expect(lastEmitted(w)).toBe('say **hello**');
        expect(textarea(w).selectionStart).toBe(11);
    });

    it('turns the current line into a heading', async () => {
        const w = mountEditor('Title');
        select(w, 2);

        await toolbarButton(w, 'Heading 2').trigger('click');

        expect(lastEmitted(w)).toBe('## Title');
    });

    it('inserts a table with its first header selected', async () => {
        const w = mountEditor('');
        select(w, 0);

        await toolbarButton(w, 'Table').trigger('click');
        await nextTick();

        const el = textarea(w);
        expect(el.value.slice(el.selectionStart, el.selectionEnd)).toBe(
            'Header 1',
        );
    });

    it('has one button per action, in groups, with only the first in the tab order', () => {
        const w = mountEditor();
        const buttons = w.findAll(
            '[role="toolbar"] button[data-toolbar-button]',
        );

        expect(buttons.map((b) => b.text())).toEqual([
            'H1',
            'H2',
            'H3',
            'B',
            'I',
            'S',
            'Link',
            '`code`',
            '```',
            '❝ Quote',
            '• List',
            '1. List',
            '⊞ Table',
        ]);
        expect(buttons.map((b) => b.attributes('tabindex'))).toEqual([
            '0',
            ...Array(12).fill('-1'),
        ]);
    });

    it('moves focus along the toolbar with the arrow keys, and back with Escape', async () => {
        const w = mountEditor('text');
        select(w, 0);

        // Not Ctrl/Cmd+Tab: the browser or macOS takes that before the page sees it.
        await w.find('textarea').trigger('keydown', {
            key: 'Tab',
            ctrlKey: true,
        });
        expect(document.activeElement).toBe(w.find('textarea').element);

        // F10 alone is the browser's or the system's menu key.
        await w.find('textarea').trigger('keydown', { key: 'F10' });
        expect(document.activeElement).toBe(w.find('textarea').element);

        await w.find('textarea').trigger('keydown', {
            key: 'F10',
            altKey: true,
        });
        const buttons = w.findAll('button[data-toolbar-button]');
        expect(document.activeElement).toBe(buttons[0].element);

        await buttons[0].trigger('keydown', { key: 'ArrowRight' });
        expect(document.activeElement).toBe(buttons[1].element);

        await buttons[1].trigger('keydown', { key: 'ArrowLeft' });
        await w.find('[role="toolbar"]').trigger('keydown', {
            key: 'ArrowLeft',
        });
        expect(document.activeElement).toBe(buttons.at(-1)!.element);

        await w.find('[role="toolbar"]').trigger('keydown', { key: 'Escape' });
        expect(document.activeElement).toBe(textarea(w));
    });

    it('jumps to the last and first button with End and Home', async () => {
        const w = mountEditor('text');
        const toolbar = w.find('[role="toolbar"]');
        const buttons = w.findAll('button[data-toolbar-button]');
        (buttons[3].element as HTMLButtonElement).focus();

        await toolbar.trigger('keydown', { key: 'End' });
        expect(document.activeElement).toBe(buttons.at(-1)!.element);

        await toolbar.trigger('keydown', { key: 'Home' });
        expect(document.activeElement).toBe(buttons[0].element);
    });

    it.each(['Enter', ' '])(
        'runs the focused button on %j, and goes back to the text',
        async (key) => {
            vi.useFakeTimers({ toFake: ['setTimeout'] });
            try {
                const w = mountEditor('word');
                select(w, 0, 4);
                const bold = toolbarButton(w, 'Bold');
                (bold.element as HTMLButtonElement).focus();

                await bold.trigger('keydown', { key });
                vi.runAllTimers();
                await nextTick();

                expect(lastEmitted(w)).toBe('**word**');
                expect(document.activeElement).toBe(textarea(w));
            } finally {
                vi.useRealTimers();
            }
        },
    );
});

describe('MarkdownEditor keyboard', () => {
    it('runs a shortcut while the textarea has focus', async () => {
        const w = mountEditor('word');
        select(w, 0, 4);

        document.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'i', ctrlKey: true }),
        );
        await nextTick();

        expect(lastEmitted(w)).toBe('*word*');
    });

    it('ignores shortcuts when the textarea does not have focus', async () => {
        const w = mountEditor('word');

        document.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'b', ctrlKey: true }),
        );
        await nextTick();

        expect(w.emitted('update:modelValue')).toBeUndefined();
    });

    it('continues a list on Enter', async () => {
        const w = mountEditor('- one');
        select(w, 5);

        await w.find('textarea').trigger('keydown', { key: 'Enter' });

        expect(lastEmitted(w)).toBe('- one\n- ');
    });

    it('leaves Enter over a selection in a list item to the browser', async () => {
        const w = mountEditor('- one two');
        select(w, 6, 9);
        const event = new KeyboardEvent('keydown', {
            key: 'Enter',
            cancelable: true,
            bubbles: true,
        });

        textarea(w).dispatchEvent(event);
        await nextTick();

        // Not prevented, so the browser replaces "two" with a new line; no marker is
        // added after the text that was selected.
        expect(event.defaultPrevented).toBe(false);
        expect(w.emitted('update:modelValue')).toBeUndefined();
    });

    it('removes its document listener once unmounted', () => {
        // A leftover listener does nothing visible (its textarea is gone), so check
        // the listener itself.
        const add = vi.spyOn(document, 'addEventListener');
        const remove = vi.spyOn(document, 'removeEventListener');
        const w = mountEditor('word');
        const keydownHandlers = add.mock.calls
            .filter(([type]) => type === 'keydown')
            .map(([, handler]) => handler);
        expect(keydownHandlers).toHaveLength(1);

        w.unmount();
        wrapper = undefined;

        expect(remove).toHaveBeenCalledWith('keydown', keydownHandlers[0]);
        add.mockRestore();
        remove.mockRestore();
    });
});

describe('MarkdownEditor image paste', () => {
    const paste = async (w: VueWrapper, file: File) => {
        const event = new Event('paste', { cancelable: true });
        Object.defineProperty(event, 'clipboardData', {
            value: { items: [{ type: file.type, getAsFile: () => file }] },
        });
        textarea(w).dispatchEvent(event);
        await flushPromises();
    };

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('uploads a pasted image and inserts it at the caret', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: true,
                headers: { get: () => 'application/json' },
                json: async () => ({ url: '/storage/x.png' }),
            }),
        );
        const w = mountEditor('ab');
        select(w, 1);

        await paste(w, new File(['x'], 'shot.png', { type: 'image/png' }));

        expect(lastEmitted(w)).toBe('a![shot](/storage/x.png)b');
        expect(w.text()).toContain('Image uploaded successfully!');

        vi.advanceTimersByTime(2000);
        await nextTick();
        expect(w.text()).not.toContain('Image uploaded successfully!');
    });

    it('shows why an upload failed, and sends nothing for a wrong type', async () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const w = mountEditor('');
        select(w, 0);

        await paste(w, new File(['x'], 'a.bmp', { type: 'image/bmp' }));

        expect(fetchMock).not.toHaveBeenCalled();
        expect(w.text()).toContain(
            'Error: Only JPEG, PNG, GIF, and WebP images are allowed',
        );
        expect(w.emitted('update:modelValue')).toBeUndefined();
    });

    it('shows the server error when the upload is refused', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: false,
                statusText: 'Unprocessable',
                headers: { get: () => 'application/json' },
                json: async () => ({ errors: { image: ['Too big.'] } }),
            }),
        );
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const w = mountEditor('');
        select(w, 0);

        await paste(w, new File(['x'], 'a.png', { type: 'image/png' }));

        expect(w.text()).toContain('Error: Too big.');
    });

    it('uploads a dropped image, taking the first image among the files', async () => {
        const fetchMock = vi.fn().mockResolvedValue({
            ok: true,
            headers: { get: () => 'application/json' },
            json: async () => ({ url: '/storage/d.png' }),
        });
        vi.stubGlobal('fetch', fetchMock);
        const w = mountEditor('ab');
        select(w, 2);

        const event = new Event('drop', { cancelable: true });
        Object.defineProperty(event, 'dataTransfer', {
            value: {
                files: [
                    new File(['x'], 'notes.txt', { type: 'text/plain' }),
                    new File(['x'], 'dropped.png', { type: 'image/png' }),
                ],
            },
        });
        textarea(w).dispatchEvent(event);
        await flushPromises();

        expect(event.defaultPrevented).toBe(true);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(lastEmitted(w)).toBe('ab![dropped](/storage/d.png)');
    });

    it('keeps a newer message for its full time when an older one was still showing', async () => {
        vi.stubGlobal('fetch', vi.fn());
        const w = mountEditor('');
        select(w, 0);
        const wrongType = () => new File(['x'], 'a.bmp', { type: 'image/bmp' });

        await paste(w, wrongType());
        vi.advanceTimersByTime(2500);
        await paste(w, wrongType());

        // The first message's 3 seconds are up; the second's are not.
        vi.advanceTimersByTime(1000);
        await nextTick();
        expect(w.text()).toContain('Error: Only JPEG, PNG, GIF, and WebP');

        vi.advanceTimersByTime(2000);
        await nextTick();
        expect(w.text()).not.toContain('Error: Only JPEG, PNG, GIF, and WebP');
    });
});

describe('MarkdownEditor image upload, edge cases', () => {
    const paste = async (w: VueWrapper, file: File) => {
        const event = new Event('paste', { cancelable: true });
        Object.defineProperty(event, 'clipboardData', {
            value: { items: [{ type: file.type, getAsFile: () => file }] },
        });
        textarea(w).dispatchEvent(event);
        await nextTick();
    };

    /** An upload that is answered when the test says so. */
    const slowUpload = () => {
        let respond!: (value: unknown) => void;
        vi.stubGlobal(
            'fetch',
            vi.fn(() => new Promise((resolve) => (respond = resolve))),
        );

        return {
            succeed: async (url: string) => {
                respond({
                    ok: true,
                    headers: { get: () => 'application/json' },
                    json: async () => ({ url }),
                });
                await flushPromises();
            },
            fail: async (message: string) => {
                respond({
                    ok: false,
                    statusText: 'Unprocessable',
                    headers: { get: () => 'application/json' },
                    json: async () => ({ errors: { image: [message] } }),
                });
                await flushPromises();
            },
        };
    };

    const png = (name: string) => new File(['x'], name, { type: 'image/png' });

    it('marks the place while the image uploads, then puts the image there', async () => {
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);

        await paste(w, png('late.png'));

        expect(lastEmitted(w)).toBe('a![Uploading late.png…]()b');
        expect(textarea(w).selectionStart).toBe(25);
        expect(w.text()).toContain('Uploading late.png...');
        expect(w.find('.animate-spin').exists()).toBe(true);

        await upload.succeed('/storage/late.png');

        expect(lastEmitted(w)).toBe('a![late](/storage/late.png)b');
        expect(w.text()).toContain('Image uploaded successfully!');
        expect(w.find('.animate-spin').exists()).toBe(false);
    });

    it('keeps the caret where the author was typing when the image arrives', async () => {
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);
        await paste(w, png('late.png'));

        // The author goes on typing after it, and is now between "and" and "more".
        await w
            .find('textarea')
            .setValue('a![Uploading late.png…]()b and more');
        select(w, 30, 31);
        await upload.succeed('/storage/late.png');

        // The image's markdown is two characters longer than its mark.
        expect(textarea(w).value).toBe('a![late](/storage/late.png)b and more');
        expect(textarea(w).selectionStart).toBe(32);
        expect(textarea(w).selectionEnd).toBe(33);
    });

    it('leaves the textarea alone when the author is in another field', async () => {
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);
        await paste(w, png('late.png'));
        const elsewhere = document.createElement('input');
        document.body.append(elsewhere);
        elsewhere.focus();
        const setSelection = vi.spyOn(textarea(w), 'setSelectionRange');

        await upload.succeed('/storage/late.png');

        // Some browsers move focus to a field whose selection is set.
        expect(lastEmitted(w)).toBe('a![late](/storage/late.png)b');
        expect(setSelection).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(elsewhere);
        elsewhere.remove();
    });

    it('leaves the caret alone while the author types', async () => {
        const w = mountEditor('abcd');
        const el = textarea(w);
        el.focus();

        // As the browser does it: the text and the caret change, then the event.
        el.value = 'abcxd';
        el.setSelectionRange(4, 4);
        await w.find('textarea').trigger('input');
        await nextTick();

        expect(el.selectionStart).toBe(4);

        await w.unmount();
        wrapper = undefined;
    });

    it('puts the image in place when the upload finishes in Preview', async () => {
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);
        await paste(w, png('late.png'));

        await w
            .findAll('button')
            .find((b) => b.text() === 'Preview')!
            .trigger('click');
        await upload.succeed('/storage/late.png');

        expect(lastEmitted(w)).toBe('a![late](/storage/late.png)b');
        expect(w.text()).not.toContain('paste it again');
    });

    it('takes the mark away again when the upload is refused', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);
        await paste(w, png('big.png'));

        await upload.fail('Too big.');

        expect(lastEmitted(w)).toBe('ab');
        expect(w.text()).toContain('Error: Too big.');
        expect(w.text()).not.toContain('still in the text');
    });

    it('says the image has nowhere to go when its mark was damaged', async () => {
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);
        await paste(w, png('late.png'));

        // One Backspace right after pasting.
        await w.find('textarea').setValue('a![Uploading late.png…](b');
        await upload.succeed('/storage/late.png');

        expect(lastEmitted(w)).toBe('a![Uploading late.png…](b');
        expect(w.text()).not.toContain('Image uploaded successfully!');
        expect(w.text()).toContain(
            'Error: late.png was uploaded, but its mark was changed. Paste it again.',
        );
    });

    it('takes a deleted mark as the image called off, and says nothing', async () => {
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);
        await paste(w, png('late.png'));

        await w.find('textarea').setValue('changed my mind');
        await upload.succeed('/storage/late.png');

        expect(lastEmitted(w)).toBe('changed my mind');
        expect(w.text()).not.toContain('Image uploaded successfully!');
        expect(w.text()).not.toContain('Error');
        expect(w.text()).not.toContain('Uploading');
    });

    it('keeps the mark of an upload still on its way when a later one is refused', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const responders: ((value: unknown) => void)[] = [];
        vi.stubGlobal(
            'fetch',
            vi.fn(() => new Promise((resolve) => responders.push(resolve))),
        );
        const w = mountEditor('hello');
        select(w, 5);
        await paste(w, png('image.png'));
        select(w, 0, textarea(w).value.length);
        await paste(w, png('image.png'));

        // The second is refused while the first is still uploading.
        responders[1]({
            ok: false,
            statusText: 'Unprocessable',
            headers: { get: () => 'application/json' },
            json: async () => ({ errors: { image: ['Too big.'] } }),
        });
        await flushPromises();
        expect(lastEmitted(w)).toBe('hello![Uploading image.png…]()');

        responders[0]({
            ok: true,
            headers: { get: () => 'application/json' },
            json: async () => ({ url: '/storage/first.png' }),
        });
        await flushPromises();
        expect(lastEmitted(w)).toBe('hello![image](/storage/first.png)');
    });

    it('keeps an image that arrived while a later one, pasted over it, was refused', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const responders: ((value: unknown) => void)[] = [];
        vi.stubGlobal(
            'fetch',
            vi.fn(() => new Promise((resolve) => responders.push(resolve))),
        );
        const w = mountEditor('hello');
        select(w, 5);
        await paste(w, png('image.png'));
        // Select everything, the first image's mark with it, and paste over it.
        select(w, 0, textarea(w).value.length);
        await paste(w, png('image.png'));
        expect(lastEmitted(w)).toBe(
            'hello![Uploading image.png…]()![Uploading image.png (2)…]()',
        );

        responders[0]({
            ok: true,
            headers: { get: () => 'application/json' },
            json: async () => ({ url: '/storage/first.png' }),
        });
        await flushPromises();
        responders[1]({
            ok: false,
            statusText: 'Unprocessable',
            headers: { get: () => 'application/json' },
            json: async () => ({ errors: { image: ['Too big.'] } }),
        });
        await flushPromises();

        expect(lastEmitted(w)).toBe('hello![image](/storage/first.png)');
    });

    it('keeps the selected text when the upload is refused', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const upload = slowUpload();
        const w = mountEditor('keep this text');
        select(w, 5, 9);
        await paste(w, png('big.png'));
        expect(lastEmitted(w)).toBe('keep this![Uploading big.png…]() text');

        await upload.fail('Too big.');

        expect(lastEmitted(w)).toBe('keep this text');
    });

    it('replaces the selected text once the image arrives', async () => {
        const upload = slowUpload();
        const w = mountEditor('keep this text');
        select(w, 5, 9);
        await paste(w, png('late.png'));

        await upload.succeed('/storage/late.png');

        expect(lastEmitted(w)).toBe('keep ![late](/storage/late.png) text');
    });

    it('keeps the selected text when the author deletes the mark', async () => {
        const upload = slowUpload();
        const w = mountEditor('keep this text');
        select(w, 5, 9);
        await paste(w, png('late.png'));

        await w.find('textarea').setValue('keep this text');
        await upload.succeed('/storage/late.png');

        expect(lastEmitted(w)).toBe('keep this text');
    });

    it('puts the image where a mark cut before the answer is pasted after it', async () => {
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);
        await paste(w, png('late.png'));

        await w.find('textarea').setValue('ab');
        await upload.succeed('/storage/late.png');
        await w.find('textarea').setValue('ab![Uploading late.png…]()');
        await flushPromises();

        expect(textarea(w).value).toBe('ab![late](/storage/late.png)');
        expect(lastEmitted(w)).toBe('ab![late](/storage/late.png)');
    });

    it('takes away the mark of a refused image when it is pasted again', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);
        await paste(w, png('a[1].png'));

        await upload.fail('Too big.');
        await w.find('textarea').setValue('ab![Uploading a[1].png…]()');
        await flushPromises();

        expect(textarea(w).value).toBe('ab');
        expect(lastEmitted(w)).toBe('ab');
    });

    it('puts the image in place when it arrives during an IME composition', async () => {
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);
        await paste(w, png('late.png'));
        const el = textarea(w);

        // The browser owns the textarea while composing, and Vue leaves it alone.
        el.dispatchEvent(new Event('compositionstart'));
        const setSelection = vi.spyOn(el, 'setSelectionRange');
        await upload.succeed('/storage/late.png');
        expect(setSelection).not.toHaveBeenCalled();
        expect(el.value).toBe('a![Uploading late.png…]()b');
        el.value = 'a![Uploading late.png…]()bに';
        el.dispatchEvent(new Event('compositionend'));
        await flushPromises();

        expect(el.value).toBe('a![late](/storage/late.png)bに');
        expect(lastEmitted(w)).toBe('a![late](/storage/late.png)bに');
    });

    it('says so when the wording of a mark was changed', async () => {
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);
        await paste(w, png('late.png'));

        await w.find('textarea').setValue('a![Uploading lat.png…]()b');
        await upload.succeed('/storage/late.png');

        expect(w.text()).toContain('but its mark was changed. Paste it again.');
    });

    it('says to delete what is left of a refused image', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);
        await paste(w, png('big.png'));

        await w.find('textarea').setValue('a![Uploading big.png…](b');
        await upload.fail('Too big.');

        expect(w.text()).toContain(
            'Error: Too big. Part of its mark is still in the text: delete it.',
        );
    });

    it('keeps the selection for a toolbar button when the image arrives meanwhile', async () => {
        const upload = slowUpload();
        const w = mountEditor(' say hello');
        select(w, 0);
        await paste(w, png('late.png'));
        const at = textarea(w).value.indexOf('hello');
        select(w, at, at + 5);
        const bold = toolbarButton(w, 'Bold');
        (bold.element as HTMLElement).focus();

        await upload.succeed('/storage/late.png');
        await bold.trigger('click');

        expect(lastEmitted(w)).toBe('![late](/storage/late.png) say **hello**');
    });

    it('gives the selection back when the focus returns to the text', async () => {
        const upload = slowUpload();
        const w = mountEditor(' say hello');
        select(w, 0);
        await paste(w, png('late.png'));
        const at = textarea(w).value.indexOf('hello');
        select(w, at, at + 5);
        (toolbarButton(w, 'Bold').element as HTMLElement).focus();
        await upload.succeed('/storage/late.png');

        const el = textarea(w);
        el.focus();

        expect(el.value.slice(el.selectionStart, el.selectionEnd)).toBe(
            'hello',
        );
    });

    it('uses a selection made after the image arrived', async () => {
        const upload = slowUpload();
        const w = mountEditor(' say hello');
        select(w, 0);
        await paste(w, png('late.png'));
        await upload.succeed('/storage/late.png');

        const at = textarea(w).value.indexOf('hello');
        select(w, at, at + 5);
        await toolbarButton(w, 'Bold').trigger('click');

        expect(lastEmitted(w)).toBe('![late](/storage/late.png) say **hello**');
    });

    it('does not ask for a mark to be deleted that already was', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const upload = slowUpload();
        const w = mountEditor('ab');
        select(w, 1);
        await paste(w, png('big.png'));

        await w.find('textarea').setValue('ab');
        await upload.fail('Too big.');

        expect(w.text()).toContain('Error: Too big.');
        expect(w.text()).not.toContain('still in the text');
    });

    it('replaces a selection that held the mark of an image that arrived since', async () => {
        const first = slowUpload();
        const w = mountEditor('hello');
        select(w, 0, 5);
        await paste(w, png('image.png'));
        select(w, 0, textarea(w).value.length);
        const second = slowUpload();
        await paste(w, png('image.png'));

        await first.succeed('/storage/first.png');
        await second.succeed('/storage/second.png');

        expect(lastEmitted(w)).toBe('![image](/storage/second.png)');
    });

    it('removes no text the author did not select when the mark was copied', async () => {
        const upload = slowUpload();
        const w = mountEditor('keep this text');
        select(w, 5, 9);
        await paste(w, png('late.png'));
        const mark = '![Uploading late.png…]()';
        await w
            .find('textarea')
            .setValue(`keep this${mark} text, see this${mark}`);

        await upload.succeed('/storage/late.png');

        const image = '![late](/storage/late.png)';
        expect(lastEmitted(w)).toBe(`keep this${image} text, see this${image}`);
    });

    it('removes no text before a mark pasted back after its image arrived', async () => {
        const upload = slowUpload();
        const w = mountEditor('keep this text');
        select(w, 5, 9);
        await paste(w, png('late.png'));
        await w.find('textarea').setValue('keep this text');
        await upload.succeed('/storage/late.png');

        await w
            .find('textarea')
            .setValue('see this![Uploading late.png…]() text');
        await flushPromises();

        expect(lastEmitted(w)).toBe('see this![late](/storage/late.png) text');
    });

    it.each([
        '![Uploading old.png…]()',
        '![Uploading late.png…](',
        '![Uploading a file](/a.png)',
    ])(
        'takes a deleted mark as called off beside %s from before',
        async (old) => {
            const upload = slowUpload();
            const w = mountEditor(old);
            select(w, old.length);
            await paste(w, png('late.png'));

            await w.find('textarea').setValue(old);
            await upload.succeed('/storage/late.png');

            expect(lastEmitted(w)).toBe(old);
            expect(w.text()).not.toContain('Error');
        },
    );

    it('keeps the caret after the mark when the window gets the focus later', async () => {
        slowUpload();
        const w = mountEditor('one two');
        await nextTick();
        select(w, 0, 3);
        const el = textarea(w);
        el.blur();
        // A drop from another window: the field is active, but told so only later.
        const quiet = (event: Event) => event.stopImmediatePropagation();
        window.addEventListener('focus', quiet, true);
        await paste(w, png('late.png'));
        await flushPromises();
        window.removeEventListener('focus', quiet, true);
        expect(document.activeElement).toBe(el);

        el.dispatchEvent(new FocusEvent('focus'));

        expect(el.selectionStart).toBe('one![Uploading late.png…]()'.length);
        expect(el.selectionEnd).toBe(el.selectionStart);
    });

    describe('beside what an earlier upload left in the text', () => {
        // Pastes b.png after `before`, then deletes its mark; the image is called off.
        const pasteAndDelete = async (w: VueWrapper) => {
            const before = textarea(w).value;
            const upload = slowUpload();
            select(w, before.length);
            await paste(w, png('b.png'));
            await w.find('textarea').setValue(before);
            await upload.succeed('/storage/b.png');
        };

        it.each([
            [
                'arrived',
                (u: ReturnType<typeof slowUpload>) => u.succeed('/a.png'),
            ],
            [
                'was refused',
                (u: ReturnType<typeof slowUpload>) => u.fail('Too big.'),
            ],
        ])(
            'takes a deleted mark as called off when a damaged one %s meanwhile',
            async (_how, answer) => {
                vi.spyOn(console, 'error').mockImplementation(() => {});
                const first = slowUpload();
                const w = mountEditor('');
                select(w, 0);
                await paste(w, png('a.png'));
                const second = slowUpload();
                await paste(w, png('b.png'));
                await w.find('textarea').setValue('![Uploading aa.png…]()');
                await answer(first);
                expect(w.text()).toContain('Error');

                await second.succeed('/storage/b.png');

                expect(w.text()).not.toContain('b.png was uploaded, but');
            },
        );

        it('still reports a damaged mark when another image is pasted after it', async () => {
            const first = slowUpload();
            const w = mountEditor('');
            select(w, 0);
            await paste(w, png('a.png'));
            await w.find('textarea').setValue('![Uploading aa.png…]()');
            slowUpload();
            await paste(w, png('b.png'));

            await first.succeed('/storage/a.png');

            expect(w.text()).toContain('a.png was uploaded, but its mark');
        });

        it('does not take an image named like a mark for a damaged one', async () => {
            const first = slowUpload();
            const w = mountEditor('');
            select(w, 0);
            await paste(w, png('Uploading a.png'));
            const second = slowUpload();
            await paste(w, png('c.png'));
            await first.succeed('/storage/a.png');
            await w.find('textarea').setValue('![Uploading a](/storage/a.png)');

            await second.succeed('/storage/c.png');

            expect(w.text()).not.toContain('its mark was changed');
        });

        /** Pastes a.png and b.png into an empty text; each is answered on its own. */
        const pasteTwo = async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            const w = mountEditor('');
            select(w, 0);
            const a = slowUpload();
            await paste(w, png('a.png'));
            const b = slowUpload();
            await paste(w, png('b.png'));

            return { w, a, b };
        };

        it('blames the mark that was damaged, not the one that was deleted', async () => {
            const { w, a, b } = await pasteTwo();
            await w.find('textarea').setValue('![Uploading aa.png…]()');

            await b.succeed('/storage/b.png');
            expect(w.text()).not.toContain('b.png was uploaded, but');

            await a.succeed('/storage/a.png');
            expect(w.text()).toContain('a.png was uploaded, but its mark');
        });

        it('leaves an error up when a called-off image arrives after it', async () => {
            const { w, a, b } = await pasteTwo();
            await w.find('textarea').setValue('![Uploading aa.png…]()');

            await a.succeed('/storage/a.png');
            await b.succeed('/storage/b.png');

            expect(w.text()).toContain('a.png was uploaded, but its mark');
        });

        it('reports a damaged mark right before a whole one', async () => {
            const first = slowUpload();
            const w = mountEditor('');
            select(w, 0);
            await paste(w, png('a.png'));
            slowUpload();
            await paste(w, png('banner.png'));
            await w
                .find('textarea')
                .setValue('![Uploading aa.png]()![Uploading banner.png…]()');

            await first.succeed('/storage/a.png');

            expect(w.text()).toContain('a.png was uploaded, but its mark');
        });

        it('reports each of two damaged marks', async () => {
            const { w, a, b } = await pasteTwo();
            await w
                .find('textarea')
                .setValue('[Uploading a.png…]()![Uploading bb.png…]()');

            await a.succeed('/storage/a.png');
            expect(w.text()).toContain('a.png was uploaded, but its mark');
            await b.succeed('/storage/b.png');
            expect(w.text()).toContain('b.png was uploaded, but its mark');
        });

        it('says nothing for one pasted and deleted after it', async () => {
            const w = mountEditor('![Uploading old.png…]()');
            await pasteAndDelete(w);
            expect(w.text()).not.toContain('Error');
        });
    });

    it('never uses a mark twice', async () => {
        const upload = slowUpload();
        const w = mountEditor('');
        select(w, 0);
        await paste(w, png('image.png'));
        await upload.succeed('/storage/first.png');
        await w.find('textarea').setValue('');

        await paste(w, png('image.png'));

        expect(lastEmitted(w)).toBe('![Uploading image.png (2)…]()');
    });

    it('gives a later paste its own mark when an earlier one was deleted', async () => {
        const responders: ((value: unknown) => void)[] = [];
        vi.stubGlobal(
            'fetch',
            vi.fn(() => new Promise((resolve) => responders.push(resolve))),
        );
        const answer = async (index: number, url: string) => {
            responders[index]({
                ok: true,
                headers: { get: () => 'application/json' },
                json: async () => ({ url }),
            });
            await flushPromises();
        };
        const w = mountEditor('');
        select(w, 0);
        await paste(w, png('image.png'));
        // The wrong screenshot: the author deletes its mark and pastes another.
        await w.find('textarea').setValue('');
        select(w, 0);
        await paste(w, png('image.png'));

        await answer(0, '/storage/wrong.png');
        expect(lastEmitted(w)).not.toContain('/storage/wrong.png');
        // The right one is still on its way, and its line stays up.
        expect(w.text()).toContain('Uploading image.png...');
        expect(w.text()).not.toContain('Error');

        await answer(1, '/storage/right.png');
        expect(lastEmitted(w)).toBe('![image](/storage/right.png)');
    });

    it('tells two uploads of the same file name apart', async () => {
        const responders: ((value: unknown) => void)[] = [];
        vi.stubGlobal(
            'fetch',
            vi.fn(() => new Promise((resolve) => responders.push(resolve))),
        );
        const answer = async (index: number, url: string) => {
            responders[index]({
                ok: true,
                headers: { get: () => 'application/json' },
                json: async () => ({ url }),
            });
            await flushPromises();
        };
        const w = mountEditor('');
        select(w, 0);
        await paste(w, png('image.png'));
        await paste(w, png('image.png'));

        // The second one pasted is answered first.
        await answer(1, '/storage/second.png');
        await answer(0, '/storage/first.png');

        expect(lastEmitted(w)).toBe(
            '![image](/storage/first.png)![image](/storage/second.png)',
        );
    });

    it('shows a failure that is not an Error as an error', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue('offline'));
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const w = mountEditor('');
        select(w, 0);

        await paste(w, new File(['x'], 'a.png', { type: 'image/png' }));
        await flushPromises();

        expect(w.text()).toContain('Error: Upload failed');
        expect(w.find('.text-destructive').exists()).toBe(true);
    });
});

describe('MarkdownEditor preview', () => {
    it('lists markdown problems in preview, and clears them on going back to write', async () => {
        const w = mountEditor('**open');

        await w
            .findAll('button')
            .find((b) => b.text() === 'Preview')!
            .trigger('click');
        expect(w.text()).toContain('Unclosed bold formatting (**) detected');

        await w
            .findAll('button')
            .find((b) => b.text() === 'Write')!
            .trigger('click');
        expect(w.text()).not.toContain('Markdown Syntax Issues');
    });

    it('lists the keyboard shortcuts in the help', () => {
        const help = mountEditor()
            .findAll('details')
            .find((d) => d.text().startsWith('Keyboard Shortcuts'))!;

        for (const shortcut of [
            'Ctrl/Cmd+1',
            'Ctrl/Cmd+B',
            'Ctrl/Cmd+Shift+X',
            'Ctrl/Cmd+Shift+8',
            'Ctrl/Cmd+Shift+T',
            'Alt+F10',
            'Ctrl/Cmd+Shift+S',
        ]) {
            expect(help.text()).toContain(shortcut);
        }
    });
});
