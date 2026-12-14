import FeaturedImageField from '@/components/blog-post-form/FeaturedImageField.vue';
import { mount, type VueWrapper } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

// The field's models, kept the way the page's form keeps them.
const mountField = (props: Record<string, unknown>) => {
    const model = {
        image: (props.image ?? '') as string | null,
        file: null as File | null,
        removeCurrent: false,
    };
    const wrapper: VueWrapper = mount(FeaturedImageField, {
        props: {
            ...props,
            image: model.image,
            file: model.file,
            removeCurrent: model.removeCurrent,
            'onUpdate:image': (v: string | null) => {
                model.image = v;
                wrapper.setProps({ image: v });
            },
            'onUpdate:file': (v: File | null) => {
                model.file = v;
                wrapper.setProps({ file: v });
            },
            'onUpdate:removeCurrent': (v: boolean) => {
                model.removeCurrent = v;
                wrapper.setProps({ removeCurrent: v });
            },
        },
    });
    return { wrapper, model };
};

const saved = 'https://example.com/saved.jpg';

describe('FeaturedImageField, editing a post with an image', () => {
    it('shows the saved image, and no new-image preview for the same address', () => {
        const { wrapper } = mountField({
            editing: true,
            currentImage: saved,
            image: saved,
        });

        expect(wrapper.find('img[alt="Current featured image"]').exists()).toBe(
            true,
        );
        expect(wrapper.text()).not.toContain('New Image Preview:');
    });

    it('previews a different address as a new image', async () => {
        const { wrapper } = mountField({
            editing: true,
            currentImage: saved,
            image: saved,
        });

        await wrapper
            .find('#featured_image_url')
            .setValue('https://example.com/other.jpg');

        expect(wrapper.text()).toContain('New Image Preview:');
        expect(
            wrapper.find('img[alt="New image preview"]').attributes('src'),
        ).toBe('https://example.com/other.jpg');
    });

    it('stops removing the saved image once a new address is typed', async () => {
        const { wrapper, model } = mountField({
            editing: true,
            currentImage: '/storage/blog-images/a.png',
            image: '/storage/blog-images/a.png',
        });

        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'Remove Current Image')!
            .trigger('click');
        expect(model.removeCurrent).toBe(true);
        expect(model.image).toBe('');

        await wrapper
            .find('#featured_image_url')
            .setValue('https://example.com/new.jpg');

        expect(model.removeCurrent).toBe(false);
        expect(model.image).toBe('https://example.com/new.jpg');
    });

    it('keeps the removal when the address box is cleared again', async () => {
        const { wrapper, model } = mountField({
            editing: true,
            currentImage: '/storage/blog-images/a.png',
            image: '/storage/blog-images/a.png',
        });
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'Remove Current Image')!
            .trigger('click');

        await wrapper.find('#featured_image_url').setValue('   ');

        expect(model.removeCurrent).toBe(true);
    });
});

describe('FeaturedImageField, creating a post', () => {
    it('previews an image address without the editing labels', async () => {
        const { wrapper } = mountField({});

        await wrapper
            .find('#featured_image_url')
            .setValue('https://example.com/a.jpg');

        expect(wrapper.find('img[alt="Image preview"]').exists()).toBe(true);
        expect(wrapper.text()).not.toContain('New Image Preview:');
        expect(wrapper.text()).toContain('Upload File');
        expect(wrapper.text()).not.toContain('Upload New File');
    });
});
