import TwoFactorSetupModal from '@/components/TwoFactorSetupModal.vue';
import { fireEvent, render, screen } from '@testing-library/vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

const KEY = 'JBSWY3DPEHPK3PXP';

vi.mock('@/composables/useTwoFactorAuth', async () => {
    const { ref } = await import('vue');

    return {
        useTwoFactorAuth: () => ({
            qrCodeSvg: ref('<svg></svg>'),
            manualSetupKey: ref('JBSWY3DPEHPK3PXP'),
            errors: ref([]),
            clearSetupData: vi.fn(),
            fetchSetupData: vi.fn(),
        }),
    };
});

// Chrome before 133 takes only blobs here, and throws on a string.
class BlobOnlyClipboardItem {
    constructor(items: Record<string, unknown>) {
        if (Object.values(items).some((item) => typeof item === 'string')) {
            throw new TypeError('Failed to convert value to Blob');
        }
    }
}

describe('TwoFactorSetupModal: copying the setup key', () => {
    let clipboard: string;
    const writeText = vi.fn();

    const copyButton = () =>
        screen.getByDisplayValue(KEY).nextElementSibling as HTMLElement;
    const showsCopied = () =>
        copyButton().querySelector('.text-green-500') !== null;
    const clickCopy = async () => {
        await fireEvent.click(copyButton());
        await vi.advanceTimersByTimeAsync(0);
    };

    beforeEach(async () => {
        vi.useFakeTimers();
        clipboard = 'something else';
        writeText.mockReset().mockImplementation(async (text: string) => {
            clipboard = text;
        });
        vi.stubGlobal('ClipboardItem', BlobOnlyClipboardItem);
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText, write: vi.fn() },
        });
        render(TwoFactorSetupModal, {
            props: {
                isOpen: true,
                requiresConfirmation: true,
                twoFactorEnabled: false,
            },
        });
        await nextTick();
    });

    afterEach(() => {
        Reflect.deleteProperty(navigator, 'clipboard');
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('should copy the key and show a check for a moment', async () => {
        expect(showsCopied()).toBe(false);

        await clickCopy();

        expect(clipboard).toBe(KEY);
        expect(showsCopied()).toBe(true);

        await vi.advanceTimersByTimeAsync(1500);
        expect(showsCopied()).toBe(false);
    });

    it('should not show a check when the browser refuses the copy', async () => {
        writeText.mockRejectedValue(new Error('NotAllowedError'));

        await clickCopy();

        expect(writeText).toHaveBeenCalledWith(KEY);
        expect(showsCopied()).toBe(false);
    });
});
