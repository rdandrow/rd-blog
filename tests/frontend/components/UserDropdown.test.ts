import UserDropdown from '@/components/UserDropdown.vue';
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@inertiajs/vue3', () => ({
    Link: { name: 'Link', template: '<a><slot /></a>' },
    router: { post: vi.fn() },
}));

describe('UserDropdown', () => {
    it.each([
        ['mia member', 'M'],
        ['😀 Emoji Fan', '😀'],
    ])('shows the first whole character of %s', (userName, avatar) => {
        const wrapper = mount(UserDropdown, { props: { userName } });

        expect(wrapper.get('.rounded-full').text()).toBe(avatar);
    });
});
