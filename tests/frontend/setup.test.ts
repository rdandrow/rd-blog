import { updateTheme } from '@/composables/useAppearance';
import { describe, expect, it, vi } from 'vitest';

describe('Vitest Setup', () => {
    it('should run basic test', () => {
        expect(1 + 1).toBe(2);
    });

    it('should have access to globals', () => {
        expect(window).toBeDefined();
        expect(document).toBeDefined();
    });

    it('should have localStorage mocked', () => {
        localStorage.setItem('test', 'value');
        expect(localStorage.getItem('test')).toBe('value');
        localStorage.clear();
    });

    it('should have CSRF token available', () => {
        const csrfToken = document.querySelector('meta[name="csrf-token"]');
        expect(csrfToken).toBeDefined();
        expect(csrfToken?.getAttribute('content')).toBe('test-csrf-token');
    });

    it('keeps matchMedia working after vi.resetAllMocks()', () => {
        vi.resetAllMocks();

        expect(window.matchMedia('(prefers-color-scheme: dark)').matches).toBe(
            false,
        );
        expect(() => updateTheme('system')).not.toThrow();
    });
});
