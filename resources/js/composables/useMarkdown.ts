import { MAX_BLOG_POST_CHARACTERS } from '@/constants/editor';
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import ini from 'highlight.js/lib/languages/ini';
import javascript from 'highlight.js/lib/languages/javascript';
import php from 'highlight.js/lib/languages/php';
import python from 'highlight.js/lib/languages/python';
import ruby from 'highlight.js/lib/languages/ruby';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml'; // Used for HTML and Vue templates
import yaml from 'highlight.js/lib/languages/yaml';
import MarkdownIt, { type MarkdownIt as MarkdownItInstance } from 'markdown-it';

// Register languages
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('php', php);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('ruby', ruby);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('css', css);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('vue', xml);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('yml', yaml);
hljs.registerLanguage('dockerfile', dockerfile);
hljs.registerLanguage('ini', ini);

// Common aliases
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('ts', typescript);
hljs.registerLanguage('py', python);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('rb', ruby);

/**
 * Shared markdown configuration and utilities
 * Centralizes markdown-it setup to ensure consistency across components
 */
export const useMarkdown = () => {
    // Singleton pattern - create one instance and reuse it
    let mdInstance: MarkdownItInstance | null = null;

    const createMarkdownInstance = (): MarkdownItInstance => {
        if (!mdInstance) {
            mdInstance = new MarkdownIt({
                html: false, // Disable raw HTML for security
                linkify: true, // Auto-convert URLs to links
                breaks: true, // Convert line breaks to <br>
                typographer: true, // Enable smart quotes and other typographic replacements
                highlight: function (str, lang) {
                    if (lang && hljs.getLanguage(lang)) {
                        try {
                            return (
                                '<pre class="hljs"><code>' +
                                hljs.highlight(str, {
                                    language: lang,
                                    ignoreIllegals: true,
                                }).value +
                                '</code></pre>'
                            );
                        } catch {
                            // Fallback to default escaping
                        }
                    }

                    // Use default escaping for unknown languages
                    return (
                        '<pre class="hljs"><code>' +
                        mdInstance!.utils.escapeHtml(str) +
                        '</code></pre>'
                    );
                },
            });
            // Off by default since markdown-it 15. Without them `example.com` stays plain
            // text, and `https://user:pw@host` links to `https://user`.
            mdInstance.linkify.set({ fuzzyLink: true, urlAuth: true });
        }
        return mdInstance;
    };

    const render = (content: string | null | undefined): string => {
        try {
            const md = createMarkdownInstance();
            const inputContent = String(content ?? '');

            // Validate input before processing
            if (inputContent.length > MAX_BLOG_POST_CHARACTERS) {
                return `<div class="text-amber-600 p-4 border border-amber-200 bg-amber-50 rounded">
          <p class="font-medium">Content Too Large</p>
          <p class="text-sm">Content exceeds ${MAX_BLOG_POST_CHARACTERS.toLocaleString()} characters. Please reduce the size for better performance.</p>
        </div>`;
            }

            return md.render(inputContent);
        } catch (error) {
            console.error('Markdown render error:', error);

            // Provide specific error messages for common issues
            let errorMessage = 'Failed to render markdown';

            if (error instanceof Error) {
                if (error.message.includes('unexpected')) {
                    errorMessage = 'Invalid markdown syntax detected';
                } else if (
                    error.message.includes('memory') ||
                    error.message.includes('stack')
                ) {
                    errorMessage = 'Content too complex to render';
                } else {
                    errorMessage = error.message;
                }
            }

            return `<div class="text-destructive p-4 border border-destructive/20 bg-destructive/5 rounded">
        <p class="font-medium flex items-center gap-2">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
          Markdown Preview Error
        </p>
        <p class="text-sm mt-1">${errorMessage}</p>
        <p class="text-xs mt-2 text-muted-foreground">The content will still be saved correctly.</p>
      </div>`;
        }
    };

    const renderInline = (content: string | null | undefined): string => {
        try {
            const md = createMarkdownInstance();
            return md.renderInline(String(content ?? ''));
        } catch (error) {
            console.error('Markdown inline render error:', error);
            return String(content ?? '');
        }
    };

    // Expose the instance for advanced usage if needed
    const getInstance = (): MarkdownItInstance => createMarkdownInstance();

    return {
        render,
        renderInline,
        getInstance,
    };
};
