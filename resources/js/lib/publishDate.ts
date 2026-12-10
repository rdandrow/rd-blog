/**
 * A `datetime-local` input has no time zone: it shows and returns the user's local time.
 * The server stores UTC. Convert both ways, or a post goes live hours early or late.
 */

/** Server timestamp → the local time a `datetime-local` input shows. */
export function toDateTimeInput(timestamp: string | null): string | null {
    if (!timestamp) return null;
    const date = new Date(timestamp);
    const pad = (value: number, length = 2) =>
        String(value).padStart(length, '0');
    const day = `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

    return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * The local time picked in a `datetime-local` input → a UTC timestamp to send. A value
 * that isn't a date (browsers allow 5-digit years) goes as it is, for the server to reject.
 */
export function fromDateTimeInput(value: string | null): string | null {
    if (!value) return null;
    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? value : date.toISOString();
}
