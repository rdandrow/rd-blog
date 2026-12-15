import MarkdownPreview from '@/components/markdown-editor/MarkdownPreview.vue';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { render } = vi.hoisted(() => ({ render: vi.fn() }));

vi.mock('@/composables/useMarkdown', () => ({
    useMarkdown: () => ({ render }),
}));

// What useMarkdown returns, instead of throwing, when markdown-it fails.
const errorBlock = '<div class="text-destructive">Preview Error</div>';

describe('MarkdownPreview', () => {
    beforeEach(() => {
        render.mockReset();
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('keeps the last good render on screen when a later one fails', async () => {
        render.mockReturnValueOnce('<p>good</p>').mockReturnValue(errorBlock);
        const wrapper = mount(MarkdownPreview, { props: { content: 'good' } });

        await wrapper.setProps({ content: 'bad' });

        expect(wrapper.html()).toContain('<p>good</p>');
        expect(wrapper.html()).not.toContain('text-destructive');
        expect(wrapper.text()).toContain('Preview Error');
    });

    it('shows the error block when there is no good render to keep', () => {
        render.mockReturnValue(errorBlock);
        const wrapper = mount(MarkdownPreview, { props: { content: 'bad' } });

        expect(wrapper.html()).toContain('text-destructive');
    });

    it('falls back to the text, escaped, when rendering throws', () => {
        render.mockImplementation(() => {
            throw new Error('boom');
        });
        const wrapper = mount(MarkdownPreview, {
            props: { content: '<img src=x onerror="alert(1)"> & more' },
        });

        expect(wrapper.find('pre').text()).toBe(
            '<img src=x onerror="alert(1)"> & more',
        );
        expect(wrapper.find('img').exists()).toBe(false);
    });
});
