/**
 * Warnings about markdown that probably won't render the way the author meant
 * (an unclosed code block, a heading with no space after the #...). Shown under the
 * editor's preview. Code blocks and inline code are skipped where they'd cause false
 * positives.
 */
export const lintMarkdown = (content: string): string[] => {
    const warnings: string[] = [];
    const lines = content.split('\n');

    const fenceCount = content.match(/```/g)?.length ?? 0;
    if (fenceCount % 2 !== 0) {
        warnings.push('Unclosed code block detected');
    }

    const withoutCode = content
        .replace(/```[\s\S]*?```/g, '')
        .replace(/`[^`]+`/g, '');

    const boldCount = withoutCode.match(/\*\*/g)?.length ?? 0;
    if (boldCount % 2 !== 0) {
        warnings.push('Unclosed bold formatting (**) detected');
    }

    // Single asterisks that aren't part of a pair. List markers at the start of a
    // line are removed first, so "* item" isn't counted.
    const withoutLists = withoutCode.replace(/^\s*[-*+]\s+/gm, '');
    const pairedCount =
        (withoutLists.match(/\*(?!\*)([^*]+?)\*/g)?.length ?? 0) * 2;
    const singleCount = withoutLists.match(/(?<!\*)\*(?!\*)/g)?.length ?? 0;
    if (singleCount > pairedCount) {
        warnings.push('Possible unclosed italic formatting (*) detected');
    }

    if (/\[[^\]]*\]\([^)]*$/m.test(withoutCode)) {
        warnings.push('Incomplete link formatting detected');
    }

    lines.forEach((line, index) => {
        if (line.trim().startsWith('```')) return;

        if (/^#{7,}/.test(line)) {
            warnings.push(
                `Invalid header level on line ${index + 1} (max 6 # allowed)`,
            );
        }
        if (/^#+\S/.test(line)) {
            warnings.push(`Missing space after # on line ${index + 1}`);
        }
    });

    let inCodeBlock = false;
    const bulletMarkers = new Set<string>();
    lines.forEach((line, index) => {
        if (line.trim().startsWith('```')) {
            inCodeBlock = !inCodeBlock;
            return;
        }
        if (inCodeBlock) return;

        if (/^\s*\d+[^.\s]/.test(line)) {
            warnings.push(
                `Invalid numbered list format on line ${index + 1} (missing period and space)`,
            );
        }
        if (/^\s*[-*+][^\s]/.test(line)) {
            warnings.push(`Missing space after bullet on line ${index + 1}`);
        }

        const marker = line.match(/^\s*([-*+])\s+/)?.[1];
        if (marker) bulletMarkers.add(marker);
    });

    if (bulletMarkers.size > 1) {
        warnings.push('Inconsistent bullet list markers (mixing -, *, +)');
    }

    return warnings;
};
