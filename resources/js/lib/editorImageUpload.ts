import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_FILE_SIZE } from '@/constants/editor';

/**
 * Uploading an image pasted or dropped into the markdown editor. Each function throws
 * an Error whose message can be shown to the author as it is.
 */

/** Checks the type and size the server will also check, before sending anything. */
export const validateEditorImage = (file: File): void => {
    if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
        throw new Error('Only JPEG, PNG, GIF, and WebP images are allowed');
    }
    if (file.size > MAX_IMAGE_FILE_SIZE) {
        throw new Error('Image must be less than 2MB');
    }
};

/** The markdown for an uploaded image, with the file name as its alt text. */
export const imageMarkdown = (fileName: string, url: string): string =>
    `![${fileName.replace(/\.[^/.]+$/, '')}](${url})`;

/** How every mark starts, so that a damaged one can still be told from other text. */
const UPLOAD_MARKER_START = '![Uploading ';

/**
 * The mark that holds an image's place in the text while it uploads. It is an image
 * with no address, so a preview shows its text. Names repeat (screenshots are often all
 * "image.png"), so a mark in `text`, whole or damaged, or `used` before gets a number: none is used
 * twice.
 */
export const uploadMarker = (
    fileName: string,
    text: string,
    used: ReadonlyMap<string, unknown>,
): string => {
    const marker = (count: number) =>
        `${UPLOAD_MARKER_START}${fileName}${count > 1 ? ` (${count})` : ''}…]()`;

    let count = 1;
    while (
        text.includes(uploadMarkerLabel(marker(count))) ||
        used.has(marker(count))
    ) {
        count++;
    }

    return marker(count);
};

/** What a mark says, which is still in the text when the mark was only damaged. */
export const uploadMarkerLabel = (marker: string): string =>
    marker.slice('!['.length, -']()'.length);

/** Every text that starts like a mark, up to where a mark's label would end. */
export const findStrayMarkers = (text: string): string[] =>
    text.match(/!\[Uploading (?:[^\n…]*…|[^\n)]*)/g) ?? [];

/** How much of a mark's label a text still has, counted from both its ends. */
export const markerLikeness = (stray: string, marker: string): number => {
    const label = marker.slice(0, -']()'.length);
    const shortest = Math.min(stray.length, label.length);
    let start = 0;
    while (start < shortest && stray[start] === label[start]) start++;
    let end = 0;
    while (
        end < shortest - start &&
        stray.at(-1 - end) === label.at(-1 - end)
    ) {
        end++;
    }

    // A label that is longer or shorter than the text is less like it.
    return start + end - Math.max(stray.length, label.length);
};

/** The most useful message in a failed upload's response. */
const errorMessage = async (response: Response): Promise<string> => {
    let message = 'Upload failed';
    try {
        const body = await response.json();
        if (body && typeof body === 'object') {
            message = body.error || body.message || message;

            // A Laravel validation error: show the first field's first message.
            if (body.errors && typeof body.errors === 'object') {
                const first = Object.values(body.errors)[0];
                if (Array.isArray(first) && first.length > 0) {
                    message = String(first[0]);
                } else if (first) {
                    message = String(first);
                }
            }
        }
    } catch {
        message = response.statusText || message;
    }
    return message;
};

/** While an upload is on its way the post can't be saved, so it can't wait for good. */
const UPLOAD_TIMEOUT_MS = 2 * 60 * 1000;

/** Uploads the image and returns its address. */
export const uploadEditorImage = async (file: File): Promise<string> => {
    const csrfToken = document
        .querySelector('meta[name="csrf-token"]')
        ?.getAttribute('content');
    if (!csrfToken) {
        throw new Error('Security token not found. Please refresh the page.');
    }

    const body = new FormData();
    body.append('image', file);

    const response = await fetch('/admin/blog-posts/upload-image', {
        method: 'POST',
        body,
        headers: {
            'X-CSRF-TOKEN': csrfToken,
            'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'same-origin',
        signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    }).catch((error) => {
        throw error?.name === 'TimeoutError'
            ? new Error('The upload took too long. Please try again.')
            : error;
    });

    // An HTML page here is the login page after a redirect.
    if (response.headers.get('content-type')?.includes('text/html')) {
        throw new Error(
            'Authentication required. Please refresh the page and try again.',
        );
    }

    if (!response.ok) {
        throw new Error(await errorMessage(response));
    }

    const data = await response.json();
    if (!data.url) {
        throw new Error('Invalid response from server');
    }
    return data.url;
};
