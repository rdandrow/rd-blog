import SetupTwoFactor from '@/pages/auth/SetupTwoFactor.vue';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { forms, visit } = vi.hoisted(() => ({
    forms: [] as Array<{ post: ReturnType<typeof vi.fn>; code?: string }>,
    visit: vi.fn(),
}));

vi.mock('@inertiajs/vue3', async () => {
    const { reactive } = await import('vue');
    return {
        Head: { name: 'Head', template: '<head><slot /></head>' },
        router: { visit },
        useForm: vi.fn((data: Record<string, unknown>) => {
            const form = reactive({
                ...data,
                errors: {},
                processing: false,
                post: vi.fn(),
                reset: vi.fn(),
            });
            forms.push(form);
            return form;
        }),
    };
});

vi.mock('@/layouts/AuthLayout.vue', () => ({
    default: {
        name: 'AuthLayout',
        template: '<div class="auth-layout"><slot /></div>',
        props: ['title', 'description'],
    },
}));

const scanProps = {
    step: 'scan' as const,
    qrCode: '<svg data-testid="qr"></svg>',
    secretKey: 'JBSWY3DPEHPK3PXP',
};

// useForm is called in setup order: the start form, then the confirm form.
const startForm = () => forms[0];
const confirmForm = () => forms[1];

describe('SetupTwoFactor', () => {
    beforeEach(() => {
        forms.length = 0;
        visit.mockReset();
    });

    describe('begin step', () => {
        it('starts setup with a POST to the start route, not a page load', async () => {
            const wrapper = mount(SetupTwoFactor, { props: { step: 'begin' } });

            const button = wrapper
                .findAll('button')
                .find((b) => b.text().includes('Begin Setup'));
            expect(button).toBeDefined();
            await button!.trigger('click');

            expect(startForm().post).toHaveBeenCalledWith(
                '/register/setup-two-factor',
            );
        });

        it('shows no QR code, key, or recovery codes', () => {
            const wrapper = mount(SetupTwoFactor, { props: { step: 'begin' } });

            expect(wrapper.find('[data-testid="qr"]').exists()).toBe(false);
            expect(wrapper.text()).not.toContain('Enter this key manually');
            expect(wrapper.text()).not.toContain('Save Recovery Codes');
        });
    });

    describe('scan step', () => {
        it('shows the QR code and the manual key', () => {
            const wrapper = mount(SetupTwoFactor, { props: scanProps });

            expect(wrapper.find('[data-testid="qr"]').exists()).toBe(true);
            expect(wrapper.text()).toContain('JBSWY3DPEHPK3PXP');
            expect(wrapper.text()).not.toContain('Begin Setup');
        });

        it('confirms the code with a POST in the Fortify error bag', async () => {
            const wrapper = mount(SetupTwoFactor, { props: scanProps });

            await wrapper
                .findAll('button')
                .find((b) => b.text().includes("I've Added the Account"))!
                .trigger('click');
            confirmForm().code = '123456';
            await wrapper.find('form').trigger('submit');

            expect(confirmForm().post).toHaveBeenCalledWith(
                '/two-factor-challenge/confirm',
                expect.objectContaining({
                    errorBag: 'confirmTwoFactorAuthentication',
                }),
            );
        });
    });

    describe('recovery step', () => {
        const recoveryProps = {
            step: 'recovery' as const,
            recoveryCodes: ['aaaa-bbbb', 'cccc-dddd'],
            continueUrl: 'http://localhost/settings/profile',
        };

        it('shows each recovery code', () => {
            const wrapper = mount(SetupTwoFactor, { props: recoveryProps });

            expect(wrapper.text()).toContain('aaaa-bbbb');
            expect(wrapper.text()).toContain('cccc-dddd');
            expect(wrapper.find('[data-testid="qr"]').exists()).toBe(false);
        });

        it('continues to the URL the server chose, not a hard-coded page', async () => {
            const wrapper = mount(SetupTwoFactor, { props: recoveryProps });

            await wrapper
                .findAll('button')
                .find((b) => b.text().includes("I've Saved My Recovery Codes"))!
                .trigger('click');

            expect(visit).toHaveBeenCalledWith(
                'http://localhost/settings/profile',
            );
        });

        it('falls back to home if the server sent no continue URL', async () => {
            const wrapper = mount(SetupTwoFactor, {
                props: { step: 'recovery', recoveryCodes: ['aaaa-bbbb'] },
            });

            await wrapper
                .findAll('button')
                .find((b) => b.text().includes("I've Saved My Recovery Codes"))!
                .trigger('click');

            expect(visit).toHaveBeenCalledWith('/');
        });
    });
});
