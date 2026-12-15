import ExpandableMarkdownEditor from '@/components/ExpandableMarkdownEditor.vue';
import { mount, type VueWrapper } from '@vue/test-utils';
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
