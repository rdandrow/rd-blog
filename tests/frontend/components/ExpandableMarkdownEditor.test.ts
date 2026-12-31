import ExpandableMarkdownEditor from '@/components/ExpandableMarkdownEditor.vue';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

vi.mock('@/composables/useMarkdown', () => ({
    useMarkdown: () => ({ render: (md: string) => `<p>${md}</p>` }),
}));

let wrapper: VueWrapper | undefined;

const mountEditor = (modelValue = '') => {
    wrapper = mount(ExpandableMarkdownEditor, {
        props: {
            modelValue,
            label: 'Content',
            'onUpdate:modelValue': (v: string) =>
                wrapper!.setProps({ modelValue: v }),
        },
        attachTo: document.body,
    });
    return wrapper;
};

const press = async (key: string, code: string, shift = true) => {
    document.dispatchEvent(
        new KeyboardEvent('keydown', {
            key,
            code,
            ctrlKey: true,
            shiftKey: shift,
            cancelable: true,
        }),
    );
    await nextTick();
};

const button = (w: VueWrapper, text: string) =>
    w.findAll('button').find((b) => b.text() === text)!;

const overlay = () => document.body.querySelector('.fixed.inset-0');

afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.unstubAllGlobals();
});

describe('ExpandableMarkdownEditor', () => {
    it('starts with the tabbed editor', () => {
        const w = mountEditor('hello');

        expect(w.find('[role="toolbar"]').exists()).toBe(true);
        expect(w.text()).not.toContain('Preview will appear here...');
    });

    it('shows the text and its live preview side by side in split view', async () => {
        const w = mountEditor('hello there');

        await button(w, 'Split View').trigger('click');

        expect(w.find('[role="toolbar"]').exists()).toBe(false);
        expect(w.find('textarea').element.value).toBe('hello there');
        expect(w.html()).toContain('<p>hello there</p>');
        expect(w.text()).toContain('2 words');
        expect(w.text()).toContain('11 / 50,000 characters');
        expect(w.find('textarea').attributes('maxlength')).toBe('50000');
        // Inline, the text box has the form's fixed height.
        expect(w.find('textarea').attributes('rows')).toBe('12');

        await w.find('textarea').setValue('changed');
        expect(w.emitted('update:modelValue')!.at(-1)).toEqual(['changed']);
        expect(w.html()).toContain('<p>changed</p>');
    });

    it('shows a placeholder preview when there is no text', async () => {
        const w = mountEditor('');

        await button(w, 'Split View').trigger('click');

        expect(w.text()).toContain('Preview will appear here...');
    });

    it('opens full screen, locks the page scroll, and closes with Escape', async () => {
        const w = mountEditor('hello');

        await button(w, 'Expand').trigger('click');

        expect(overlay()).not.toBeNull();
        expect(overlay()!.textContent).toContain('5 / 50,000');
        expect(document.body.style.overflow).toBe('hidden');

        document.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }),
        );
        await nextTick();

        expect(overlay()).toBeNull();
        expect(document.body.style.overflow).toBe('');
        expect(w.find('[role="toolbar"]').exists()).toBe(true);
    });

    it('switches to split view inside full screen', async () => {
        const w = mountEditor('hello');
        await button(w, 'Expand').trigger('click');

        await press('S', 'KeyS');

        expect(overlay()!.innerHTML).toContain('<p>hello</p>');
        // Full screen, the text box fills the window instead of a fixed height.
        const box = overlay()!.querySelector('textarea')!;
        expect(box.hasAttribute('rows')).toBe(false);
        expect(box.classList.contains('resize-none')).toBe(true);
    });

    it('toggles full screen with Ctrl+Shift+E', async () => {
        mountEditor('word');

        await press('E', 'KeyE');
        expect(overlay()).not.toBeNull();

        await press('E', 'KeyE');
        expect(overlay()).toBeNull();
    });

    it('unlocks the page scroll if it is removed while full screen', async () => {
        const w = mountEditor('hello');
        await button(w, 'Expand').trigger('click');

        w.unmount();
        wrapper = undefined;

        expect(document.body.style.overflow).toBe('');
    });
});

// Each of these toggles replaces the editor the image was pasted into.
describe('ExpandableMarkdownEditor: an image still uploading when the view changes', () => {
    const pasteImage = async (w: VueWrapper, selectionEnd = 1) => {
        let respond!: (value: unknown) => void;
        vi.stubGlobal(
            'fetch',
            vi.fn(() => new Promise((resolve) => (respond = resolve))),
        );
        const el = w.find('textarea').element as HTMLTextAreaElement;
        el.focus();
        el.setSelectionRange(1, selectionEnd);
        const file = new File(['x'], 'late.png', { type: 'image/png' });
        const event = new Event('paste', { cancelable: true });
        Object.defineProperty(event, 'clipboardData', {
            value: { items: [{ type: file.type, getAsFile: () => file }] },
        });
        el.dispatchEvent(event);
        await nextTick();

        return {
            succeed: async () => {
                respond({
                    ok: true,
                    headers: { get: () => 'application/json' },
                    json: async () => ({ url: '/storage/late.png' }),
                });
                await flushPromises();
            },
            fail: async () => {
                respond({
                    ok: false,
                    statusText: 'Unprocessable',
                    headers: { get: () => 'application/json' },
                    json: async () => ({ errors: { image: ['Too big.'] } }),
                });
                await flushPromises();
            },
        };
    };

    const lastEmitted = (w: VueWrapper) =>
        (w.emitted('update:modelValue') ?? []).at(-1)?.[0];

    it.each([
        [
            'split view',
            (w: VueWrapper) => button(w, 'Split View').trigger('click'),
        ],
        ['full screen', () => press('E', 'KeyE')],
    ])(
        'puts the image in place after a switch to %s',
        async (_view, toggle) => {
            const w = mountEditor('ab');
            const upload = await pasteImage(w);
            expect(lastEmitted(w)).toBe('a![Uploading late.png…]()b');

            await toggle(w);
            await upload.succeed();

            expect(lastEmitted(w)).toBe('a![late](/storage/late.png)b');
        },
    );

    it('tells the form while an image is uploading, so that it can hold a save', async () => {
        const w = mountEditor('ab');
        expect(w.emitted('update:uploading')).toBeUndefined();

        const upload = await pasteImage(w);
        expect(w.emitted('update:uploading')).toEqual([[true]]);

        await upload.succeed();
        expect(w.emitted('update:uploading')).toEqual([[true], [false]]);
    });

    it('keeps the caret where the author is typing in split view', async () => {
        const w = mountEditor('ab');
        const upload = await pasteImage(w);
        await button(w, 'Split View').trigger('click');
        const split = w.find('textarea').element as HTMLTextAreaElement;
        expect(split.value).toBe('a![Uploading late.png…]()b');
        split.focus();
        split.setSelectionRange(0, 1);

        await upload.succeed();

        expect(split.value).toBe('a![late](/storage/late.png)b');
        expect([split.selectionStart, split.selectionEnd]).toEqual([0, 1]);
    });

    it('takes the mark away and says why, in the view the author is now in', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const w = mountEditor('ab');
        const upload = await pasteImage(w);

        await button(w, 'Split View').trigger('click');
        await upload.fail();

        expect(lastEmitted(w)).toBe('ab');
        expect(w.text()).toContain('Error: Too big.');
    });

    it('lets the form save again once the author deletes the mark', async () => {
        const w = mountEditor('ab');
        const upload = await pasteImage(w);

        // The upload is still on its way, and may never be answered.
        await w.find('textarea').setValue('ab');
        await flushPromises();
        expect(w.emitted('update:uploading')).toEqual([[true], [false]]);

        // An undo brings the mark back, and the hold with it.
        await w.find('textarea').setValue('a![Uploading late.png…]()b');
        await flushPromises();
        expect(w.emitted('update:uploading')).toEqual([
            [true],
            [false],
            [true],
        ]);

        await upload.succeed();
        expect(lastEmitted(w)).toBe('a![late](/storage/late.png)b');
        expect(w.emitted('update:uploading')!.at(-1)).toEqual([false]);
    });

    it.each([
        'a![Uploading late.png…](b',
        'a![Uploading lat.png…]()b',
        'a[Uploading late.png…]()b',
    ])(
        'keeps the form from saving while part of the mark is in %s',
        async (text) => {
            const w = mountEditor('ab');
            await pasteImage(w);

            await w.find('textarea').setValue(text);
            await flushPromises();

            expect(w.emitted('update:uploading')).toEqual([[true]]);
        },
    );

    it('puts both images in place when two uploads are answered together', async () => {
        const w = mountEditor('ab');
        const first = await pasteImage(w);
        await flushPromises();
        const second = await pasteImage(w);
        await flushPromises();

        await Promise.all([first.succeed(), second.succeed()]);

        const image = '![late](/storage/late.png)';
        expect(lastEmitted(w)).toBe(`a${image}${image}b`);
        expect(w.emitted('update:uploading')!.at(-1)).toEqual([false]);
    });

    it('puts the image in every place the author copied its mark to', async () => {
        const w = mountEditor('ab');
        const upload = await pasteImage(w);
        const mark = '![Uploading late.png…]()';
        await w.find('textarea').setValue(`a${mark}b\n${mark}`);

        await upload.succeed();

        expect(lastEmitted(w)).toBe(
            'a![late](/storage/late.png)b\n![late](/storage/late.png)',
        );
    });

    it('leaves no copy of the mark behind when the upload is refused', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const w = mountEditor('ab');
        const upload = await pasteImage(w);
        const mark = '![Uploading late.png…]()';
        await w.find('textarea').setValue(`a${mark}b\n${mark}c`);

        await upload.fail();

        expect(lastEmitted(w)).toBe('ab\nc');
    });

    it('keeps the selected text once when a copied mark is refused', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const w = mountEditor('a-selected-b');
        const upload = await pasteImage(w, 11);
        const mark = '![Uploading late.png…]()';
        expect(lastEmitted(w)).toBe(`a-selected-${mark}b`);
        await w.find('textarea').setValue(`a-selected-${mark}b\n${mark}c`);

        await upload.fail();

        expect(lastEmitted(w)).toBe('a-selected-b\nc');
    });

    it('puts the image in place when it arrives during an IME composition', async () => {
        const w = mountEditor('ab');
        const upload = await pasteImage(w);
        const el = w.find('textarea').element as HTMLTextAreaElement;

        el.dispatchEvent(new Event('compositionstart'));
        await upload.succeed();
        // Canceled: the browser leaves the text as it was, with the mark.
        el.dispatchEvent(new Event('compositionend'));
        await flushPromises();

        expect(el.value).toBe('a![late](/storage/late.png)b');
        expect(lastEmitted(w)).toBe('a![late](/storage/late.png)b');
    });

    it('lets the form save after a deleted mark beside an older leftover one', async () => {
        const old = 'ab ![Uploading old.png…]()';
        const w = mountEditor(old);
        await pasteImage(w);

        await w.find('textarea').setValue(old);
        await flushPromises();

        expect(w.emitted('update:uploading')).toEqual([[true], [false]]);
    });

    // A post saved with an image file goes as multipart, which stores CRLF.
    it('keeps the caret in a post stored with Windows line endings', async () => {
        const w = mountEditor('a\r\nb\r\nc');
        const upload = await pasteImage(w);
        const el = w.find('textarea').element as HTMLTextAreaElement;
        const caret = el.selectionStart;

        await upload.succeed();

        expect(el.value).toBe('a![late](/storage/late.png)\nb\nc');
        expect(el.selectionStart).toBe(caret + 2);
    });

    it('edits the selected word in a post stored with Windows line endings', async () => {
        const w = mountEditor('a\r\nb\r\nword');
        const el = w.find('textarea').element as HTMLTextAreaElement;
        el.focus();
        el.setSelectionRange(4, 8);

        await w.find('button[aria-label^="Bold ("]').trigger('click');

        expect(lastEmitted(w)).toBe('a\nb\n**word**');
    });

    it('replaces the selection when the image arrives during an IME composition', async () => {
        const w = mountEditor('a-selected-b');
        const upload = await pasteImage(w, 11);
        const el = w.find('textarea').element as HTMLTextAreaElement;

        el.dispatchEvent(new Event('compositionstart'));
        await upload.succeed();
        el.dispatchEvent(new Event('compositionend'));
        await flushPromises();

        expect(lastEmitted(w)).toBe('a![late](/storage/late.png)b');
    });

    it('replaces the selection when another upload is answered with it', async () => {
        const w = mountEditor('a-selected-b');
        const first = await pasteImage(w, 11);
        await flushPromises();
        const second = await pasteImage(w);
        await flushPromises();
        const marks = '-selected-![Uploading late.png…]()';
        expect(lastEmitted(w)).toBe(`a![Uploading late.png (2)…]()${marks}b`);

        await Promise.all([first.succeed(), second.succeed()]);

        const image = '![late](/storage/late.png)';
        expect(lastEmitted(w)).toBe(`a${image}${image}b`);
    });

    it('holds the save for a damaged mark after an older leftover one is deleted', async () => {
        const w = mountEditor('ab ![Uploading old.png…]()');
        await pasteImage(w);

        await w.find('textarea').setValue('a![Uploading lat.png…]()b ');
        await flushPromises();

        expect(w.emitted('update:uploading')).toEqual([[true]]);
    });

    it('does not hold the save for text like a mark when nothing is uploading', async () => {
        const w = mountEditor('ab ![Uploading old.png…]()');
        const upload = await pasteImage(w);

        await upload.succeed();

        expect(w.emitted('update:uploading')).toEqual([[true], [false]]);
    });

    it('shows text the form sets itself, such as a restored draft', async () => {
        const w = mountEditor('ab');

        await w.setProps({ modelValue: 'The restored draft' });

        expect(w.find('textarea').element.value).toBe('The restored draft');
    });
});
