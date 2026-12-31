import LinkifyIt, { type Match } from 'linkify-it';

// What linkify-it takes as the end of a path and a reader takes as the sentence's:
// “https://example.com/a” would link to an address ending in the quote.

/**
 * Sentence marks. linkify-it drops the ASCII ones itself, except `:`, but none of them
 * before a quote. `*` is the end of emphasis: markdown-it passes it along with the
 * address (`**“https://example.com/a”**`) and drops it later, too late to see the quote.
 */
const MARKS = new Set('…。、，！？；：.,;!?:*');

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

const OPENERS = new Set(CLOSERS.values());

/**
 * How many characters at the end of a matched address belong to the text around it:
 * sentence marks, and closing quotes or brackets that close nothing in the address.
 * An address that really ends in a sentence mark has to be written in angle brackets.
 * It reads the address twice and no more: a pattern here would retry at every
 * character of a long run.
 */
const closingLength = (raw: string): number => {
    const last = raw[raw.length - 1];
    if (!MARKS.has(last) && !CLOSERS.has(last)) return 0;

    // Pair them in order, as a reader does: a closer with nothing open before it (an
    // apostrophe, or the quote around the whole address) closes nothing.
    const open = new Map<string, number>();
    const closesNothing = new Set<number>();
    for (let index = 0; index < raw.length; index++) {
        const character = raw[index];
        if (OPENERS.has(character)) {
            open.set(character, (open.get(character) ?? 0) + 1);
            continue;
        }

        const opener = CLOSERS.get(character);
        if (opener === undefined) continue;

        const depth = open.get(opener) ?? 0;
        if (depth > 0) open.set(opener, depth - 1);
        else closesNothing.add(index);
    }

    let end = raw.length;
    while (end > 0 && (MARKS.has(raw[end - 1]) || closesNothing.has(end - 1))) {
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

/**
 * Finds bare links in post text, using linkify-it 5 in place of the version 6 that
 * markdown-it 15 brings. Version 6 makes `vue@3.5.1` an email link, cuts a URL at an en
 * dash or a curly apostrophe, and skips `example.com:8080`. No option changes that.
 */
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
