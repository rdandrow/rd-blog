/**
 * A `datetime-local` input has no time zone: it shows and returns the user's local time.
 * The server stores UTC. Convert both ways, or a post goes live hours early or late.
 */

/** Server timestamp → the local time a `datetime-local` input shows. */
export function toDateTimeInput(timestamp: string | null): string | null {
    if (!timestamp) return null;
    const date = new Date(timestamp);
    const pad = (value: number) => String(value).padStart(2, '0');
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

    return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The local time picked in a `datetime-local` input → a UTC timestamp to send. */
export function fromDateTimeInput(value: string | null): string | null {
    return value ? new Date(value).toISOString() : null;
}
