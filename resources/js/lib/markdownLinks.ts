import LinkifyIt, { type Match } from 'linkify-it';

/**
 * Finds bare links in post text, using linkify-it 5 in place of the version 6 that
 * markdown-it 15 brings. Version 6 makes `vue@3.5.1` an email link, cuts a URL at an en
 * dash or a curly apostrophe, and skips `example.com:8080`. No option changes that.
 */
// What linkify-it takes as the end of a path and a reader takes as the sentence's:
// “https://example.com/a” would link to an address ending in the quote.

/** Sentence marks. linkify-it drops the ASCII ones itself, but not before a quote. */
const MARKS = new Set('…。、，！？；：.,;!?');

/** Closing quotes and brackets, each with the opener that makes it part of the address. */
const CLOSERS = new Map([
    ['”', '“'],
    ['’', '‘'],
    ['」', '「'],
    ['』', '『'],
    ['】', '【'],
    ['》', '《'],
    ['〉', '〈'],
    ['）', '（'],
]);

const count = (text: string, character: string) =>
    text.split(character).length - 1;

/**
 * How many characters at the end of a matched address belong to the text around it:
 * sentence marks, and each closing quote or bracket the address has no opener for.
 * An address that really ends in a sentence mark has to be written in angle brackets.
 * It reads from the end, once: a pattern here would retry at every character of a run.
 */
const closingLength = (raw: string): number => {
    // How many more of each closer the address may drop, counted when first met.
    const unmatched = new Map<string, number>();
    let end = raw.length;

    while (end > 0) {
        const character = raw[end - 1];
        const opener = CLOSERS.get(character);

        if (opener !== undefined) {
            const spare =
                unmatched.get(character) ??
                count(raw, character) - count(raw, opener);
            if (spare <= 0) break;
            unmatched.set(character, spare - 1);
        } else if (!MARKS.has(character)) {
            break;
        }
        end--;
    }

    return raw.length - end;
};

const withoutClosing = (match: Match): Match => {
    const extra = closingLength(match.raw);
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
