import LinkifyIt, { type Match } from 'linkify-it';

/**
 * Finds bare links in post text, using linkify-it 5 in place of the version 6 that
 * markdown-it 15 brings. Version 6 makes `vue@3.5.1` an email link, cuts a URL at an en dash or a
 * curly apostrophe, and skips `example.com:8080`, and no option changes that.
 */
export class MarkdownLinks extends LinkifyIt {
    // markdown-it 15 calls this on a whole paragraph before its emphasis is parsed, where
    // the strict check misses `_https://example.com_`. markdown-it 14 used the loose one.
    test(text: string): boolean {
        return this.pretest(text);
    }

    // So `test` can be true with nothing to link, and markdown-it reads `.length`.
    match(text: string): Match[] {
        return super.match(text) ?? [];
    }
}
