import LinkifyIt, { type Match } from 'linkify-it';

/**
 * Finds bare links in post text, using linkify-it 5 in place of the version 6 that
 * markdown-it 15 brings. Version 6 makes `vue@3.5.1` an email link, cuts a URL at an en
 * dash or a curly apostrophe, and skips `example.com:8080`. No option changes that.
 */
// Closing quotes and brackets and sentence punctuation that linkify-it takes as the end
// of a path: “https://example.com/a” would link to an address ending in the quote.
const CLOSING = /[”’…。」』】》〉）、，！？；：]+$/u;

const withoutClosing = (match: Match): Match => {
    const extra = match.raw.match(CLOSING)?.[0].length ?? 0;
    if (!extra || !match.url.endsWith(match.raw.slice(-extra))) return match;

    match.lastIndex -= extra;
    match.raw = match.raw.slice(0, -extra);
    match.text = match.text.slice(0, -extra);
    match.url = match.url.slice(0, -extra);

    return match;
};

export class MarkdownLinks extends LinkifyIt {
    // markdown-it 15 calls this on a whole paragraph before its emphasis is parsed, where
    // the strict check misses `_https://example.com_`. markdown-it 14 used the loose one.
    test(text: string): boolean {
        return this.pretest(text);
    }

    // So `test` can be true with nothing to link, and markdown-it reads `.length`.
    match(text: string): Match[] {
        return (super.match(text) ?? []).map(withoutClosing);
    }

    // markdown-it's inline rule, which handles an address that starts with a scheme.
    matchAtStart(text: string): Match | null {
        const match = super.matchAtStart(text);

        return match && withoutClosing(match);
    }
}
