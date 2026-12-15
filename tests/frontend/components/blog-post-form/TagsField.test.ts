import TagsField from '@/components/blog-post-form/TagsField.vue';
import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The field's model, kept the way the page's form keeps it.
const mountField = (tags: string[]) => {
    const wrapper: VueWrapper = mount(TagsField, {
        props: {
            modelValue: tags,
            'onUpdate:modelValue': (v: string[]) =>
                wrapper.setProps({ modelValue: v }),
        },
    });
    return wrapper;
};

afterEach(() => vi.restoreAllMocks());

describe('TagsField', () => {
    it('adds a tag on Enter as a new array, and clears the box', async () => {
        const tags = ['vue'];
        const wrapper = mountField(tags);

        await wrapper.find('#tags').setValue(' testing ');
        await wrapper.find('#tags').trigger('keydown', { key: 'Enter' });

        expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([
            ['vue', 'testing'],
        ]);
        expect(tags).toEqual(['vue']);
        expect((wrapper.find('#tags').element as HTMLInputElement).value).toBe(
            '',
        );
    });

    it('says why a tag was refused, until the author types again', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const wrapper = mountField(['vue']);

        await wrapper.find('#tags').setValue('vue');
        await wrapper.find('#tags').trigger('keydown', { key: 'Enter' });
        expect(wrapper.text()).toContain('Tag already exists');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();

        await wrapper.find('#tags').trigger('keydown', { key: 'x' });
        expect(wrapper.text()).not.toContain('Tag already exists');
    });
});
