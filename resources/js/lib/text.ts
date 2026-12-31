// Text as a reader sees it, not as JavaScript stores it.

/**
 * The characters of a text as a reader counts them: an emoji is one, whatever it is made
 * of. Browsers without Intl.Segmenter (Firefox before 125) get code points, which keeps
 * a simple emoji whole and may still split a joined one.
 */
export const characters = (text: string) =>
    typeof Intl.Segmenter === 'function'
        ? Array.from(
              new Intl.Segmenter(undefined, {
                  granularity: 'grapheme',
              }).segment(text),
              ({ segment }) => segment,
          )
        : Array.from(text);

/** The letter an avatar shows for a name. */
export const initial = (name: string) =>
    (characters(name.trim())[0] ?? '').toUpperCase();
