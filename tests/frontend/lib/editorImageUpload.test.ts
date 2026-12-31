import {
    findStrayMarkers,
    imageMarkdown,
    markerLikeness,
    uploadEditorImage,
    validateEditorImage,
} from '@/lib/editorImageUpload';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const image = (type = 'image/png', size = 10, name = 'photo.png') => {
    const file = new File(['x'], name, { type });
    Object.defineProperty(file, 'size', { value: size });
    return file;
};

const response = (
    status: number,
    body: unknown,
    contentType = 'application/json',
    statusText = '',
) => ({
    ok: status >= 200 && status < 300,
    status,
    statusText,
    headers: { get: () => contentType },
    json: async () => {
        if (typeof body === 'string') throw new SyntaxError('not json');
        return body;
    },
});

describe('validateEditorImage', () => {
    it('accepts the four image types the server accepts', () => {
        for (const type of [
            'image/jpeg',
            'image/png',
            'image/gif',
            'image/webp',
        ]) {
            expect(() => validateEditorImage(image(type))).not.toThrow();
        }
    });

    it('rejects other types', () => {
        expect(() => validateEditorImage(image('image/svg+xml'))).toThrow(
            'Only JPEG, PNG, GIF, and WebP images are allowed',
        );
    });

    it('rejects files over 2 MB, but not exactly 2 MB', () => {
        expect(() =>
            validateEditorImage(image('image/png', 2 * 1024 * 1024)),
        ).not.toThrow();
        expect(() =>
            validateEditorImage(image('image/png', 2 * 1024 * 1024 + 1)),
        ).toThrow('Image must be less than 2MB');
    });
});

describe('imageMarkdown', () => {
    it('uses the file name without its extension as alt text', () => {
        expect(imageMarkdown('my.photo.jpg', '/storage/a.jpg')).toBe(
            '![my.photo](/storage/a.jpg)',
        );
    });
});

describe('findStrayMarkers', () => {
    it('finds each text that starts like a mark, and only that far', () => {
        expect(
            findStrayMarkers(
                'a ![Uploading one.png…](b ![Uploading two](/x.png) c\n![Uploading three\nd ![other]()',
            ),
        ).toEqual([
            '![Uploading one.png…',
            '![Uploading two](/x.png',
            '![Uploading three',
        ]);
        expect(findStrayMarkers('nothing')).toEqual([]);
    });
});

describe('markerLikeness', () => {
    const likest = (stray: string, ...names: string[]) =>
        names
            .map((name) => `![Uploading ${name}…]()`)
            .sort(
                (a, b) => markerLikeness(stray, b) - markerLikeness(stray, a),
            )[0];

    it('is highest for the mark a damaged one was', () => {
        // Changed at its start, so only the end tells them apart.
        expect(likest('![Uploading xbc.png…', 'x.gif', 'abc.png')).toBe(
            '![Uploading abc.png…]()',
        );
        // The number is what is left out, and the plain name is closer.
        expect(
            likest('![Uploading imag.png…', 'image.png (2)', 'image.png'),
        ).toBe('![Uploading image.png…]()');
        // Everything it has is in both.
        expect(likest('![Uploading a…', 'a long name', 'ab')).toBe(
            '![Uploading ab…]()',
        );
    });
});

describe('uploadEditorImage', () => {
    const fetchMock = vi.fn();

    // tests/frontend/setup.ts adds a csrf-token meta tag for every test file.
    const csrfMeta = () =>
        document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement;
    let savedMeta: HTMLMetaElement;
    let savedToken: string;

    beforeEach(() => {
        vi.stubGlobal('fetch', fetchMock);
        savedMeta = csrfMeta();
        savedToken = savedMeta.content;
        savedMeta.content = 'token-123';
    });

    afterEach(() => {
        fetchMock.mockReset();
        vi.unstubAllGlobals();
        savedMeta.content = savedToken;
        if (!csrfMeta()) document.head.appendChild(savedMeta);
    });

    it('gives up on an upload that is never answered', async () => {
        const timeout = vi
            .spyOn(AbortSignal, 'timeout')
            .mockReturnValue(
                AbortSignal.abort(new DOMException('', 'TimeoutError')),
            );
        fetchMock.mockImplementationOnce((_url, { signal }) =>
            Promise.reject(signal.reason),
        );

        await expect(uploadEditorImage(image())).rejects.toThrow(
            'The upload took too long. Please try again.',
        );
        expect(timeout).toHaveBeenCalledExactlyOnceWith(120000);
        timeout.mockRestore();
    });

    it('posts the image with the CSRF token and returns its address', async () => {
        fetchMock.mockResolvedValueOnce(
            response(200, { url: '/storage/a.png' }),
        );
        const file = image();

        await expect(uploadEditorImage(file)).resolves.toBe('/storage/a.png');

        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('/admin/blog-posts/upload-image');
        expect(init.method).toBe('POST');
        expect(init.headers['X-CSRF-TOKEN']).toBe('token-123');
        expect((init.body as FormData).get('image')).toBe(file);
    });

    it('fails without a CSRF token, before sending anything', async () => {
        csrfMeta().remove();

        await expect(uploadEditorImage(image())).rejects.toThrow(
            'Security token not found. Please refresh the page.',
        );
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('treats an HTML answer as a lost session', async () => {
        fetchMock.mockResolvedValueOnce(
            response(200, '<html>', 'text/html; charset=UTF-8'),
        );

        await expect(uploadEditorImage(image())).rejects.toThrow(
            'Authentication required. Please refresh the page and try again.',
        );
    });

    it('shows the first validation error the server sends', async () => {
        fetchMock.mockResolvedValueOnce(
            response(422, {
                message: 'The given data was invalid.',
                errors: { image: ['The image is too wide.'] },
            }),
        );

        await expect(uploadEditorImage(image())).rejects.toThrow(
            'The image is too wide.',
        );
    });

    it('shows the server error message when there are no field errors', async () => {
        fetchMock.mockResolvedValueOnce(response(500, { error: 'Disk full' }));

        await expect(uploadEditorImage(image())).rejects.toThrow('Disk full');
    });

    it('falls back to the status text when the error is not JSON', async () => {
        fetchMock.mockResolvedValueOnce(
            response(502, 'oops', 'text/plain', 'Bad Gateway'),
        );

        await expect(uploadEditorImage(image())).rejects.toThrow('Bad Gateway');
    });

    it('fails when the answer has no address', async () => {
        fetchMock.mockResolvedValueOnce(response(200, {}));

        await expect(uploadEditorImage(image())).rejects.toThrow(
            'Invalid response from server',
        );
    });
});
