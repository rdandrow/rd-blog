<script setup lang="ts">
// The help under the markdown editor. Shortcuts for the full-screen and split views
// are handled by ExpandableMarkdownEditor, which wraps every editor in the app.

const SHORTCUT_GROUPS: { title: string; keys: [string, string][] }[] = [
    {
        title: 'Headers',
        keys: [
            ['Ctrl/Cmd+1', 'Heading 1'],
            ['Ctrl/Cmd+2', 'Heading 2'],
            ['Ctrl/Cmd+3', 'Heading 3'],
        ],
    },
    {
        title: 'Formatting',
        keys: [
            ['Ctrl/Cmd+B', 'Bold'],
            ['Ctrl/Cmd+I', 'Italic'],
            ['Ctrl/Cmd+Shift+X', 'Strikethrough'],
            ['Ctrl/Cmd+K', 'Link'],
            ['Ctrl/Cmd+E', 'Inline Code'],
            ['Ctrl/Cmd+Shift+.', 'Quote'],
        ],
    },
    {
        title: 'Lists & Blocks',
        keys: [
            ['Ctrl/Cmd+Shift+8', 'Bullet List'],
            ['Ctrl/Cmd+Shift+7', 'Number List'],
            ['Ctrl/Cmd+Shift+C', 'Code Block'],
            ['Ctrl/Cmd+Shift+T', 'Table'],
            ['Enter', 'Continue List'],
        ],
    },
    {
        title: 'Navigation',
        keys: [
            ['Ctrl/Cmd+Tab', 'Focus Toolbar'],
            ['Arrow Keys', 'Navigate Toolbar'],
        ],
    },
    {
        title: 'View Modes',
        keys: [
            ['Ctrl/Cmd+Shift+S', 'Toggle Split View'],
            ['Ctrl/Cmd+Shift+E', 'Toggle Expanded'],
            ['Esc', 'Exit Expanded'],
        ],
    },
];

const LANGUAGES: string[][] = [
    ['javascript', 'js'],
    ['typescript', 'ts'],
    ['python', 'py'],
    ['php'],
    ['ruby', 'rb'],
    ['bash', 'sh'],
    ['sql'],
    ['css'],
    ['html'],
    ['vue'],
    ['yaml', 'yml'],
    ['dockerfile'],
    ['ini'],
];

const kbd = 'rounded bg-background px-1 py-0.5 text-xs';
</script>

<template>
    <div class="mt-2 space-y-1 text-xs text-muted-foreground">
        <p>
            Supports Markdown: headings, lists, links, images, code, and more.
        </p>

        <details class="cursor-pointer">
            <summary class="hover:text-foreground">Tables</summary>
            <div class="mt-2 space-y-3 rounded border bg-muted/30 p-3 text-xs">
                <div>
                    <p class="mb-2 font-medium text-foreground">
                        Create tables with pipes and dashes:
                    </p>
                    <div
                        class="space-y-1 rounded bg-background/50 p-2 font-mono text-xs"
                    >
                        <div>| Header 1 | Header 2 | Header 3 |</div>
                        <div>|----------|----------|----------|</div>
                        <div>| Cell 1 | Cell 2 | Cell 3 |</div>
                        <div>| Cell 4 | Cell 5 | Cell 6 |</div>
                    </div>
                </div>
                <div>
                    <p class="mb-1 font-medium text-foreground">Tips:</p>
                    <ul class="ml-4 space-y-1">
                        <li>
                            • Use <kbd :class="kbd">Ctrl/Cmd+Shift+T</kbd> to
                            insert a template
                        </li>
                        <li>• Pipes <code>|</code> separate columns</li>
                        <li>• Second row defines the header separator</li>
                        <li>
                            • Alignment is optional (spaces for readability)
                        </li>
                    </ul>
                </div>
            </div>
        </details>

        <details class="cursor-pointer">
            <summary class="hover:text-foreground">Image Upload</summary>
            <div class="mt-2 space-y-3 rounded border bg-muted/30 p-3 text-xs">
                <div>
                    <p class="mb-2 font-medium text-foreground">
                        Upload images directly to your post:
                    </p>
                    <ul class="ml-4 space-y-1">
                        <li>
                            • <kbd :class="kbd">Ctrl/Cmd+V</kbd> Paste images
                            from your clipboard
                        </li>
                        <li>• Drag and drop image files into the editor</li>
                        <li>
                            • Add multiple images - each will be uploaded
                            separately
                        </li>
                    </ul>
                </div>
                <div>
                    <p class="mb-1 font-medium text-foreground">
                        Supported formats:
                    </p>
                    <p class="ml-4">JPEG, PNG, GIF, WebP</p>
                </div>
                <div>
                    <p class="mb-1 font-medium text-foreground">
                        Maximum file size:
                    </p>
                    <p class="ml-4">2 MB per image</p>
                </div>
            </div>
        </details>

        <details class="cursor-pointer">
            <summary class="hover:text-foreground">
                Code Syntax Highlighting
            </summary>
            <div class="mt-2 rounded border bg-muted/30 p-3 text-xs">
                <p class="mb-2">
                    Add a language identifier after the opening backticks for
                    syntax highlighting:
                </p>
                <div
                    class="mb-2 rounded bg-background/50 p-2 font-mono text-xs"
                >
                    ```javascript<br />
                    const greeting = "Hello World";<br />
                    ```
                </div>
                <div class="grid grid-cols-2 gap-x-4 gap-y-1">
                    <div class="col-span-2 mb-1 font-medium text-foreground">
                        Supported Languages:
                    </div>
                    <div v-for="names in LANGUAGES" :key="names[0]">
                        •
                        <template v-for="(name, i) in names" :key="name">
                            <template v-if="i > 0"> or </template>
                            <code class="text-xs">{{ name }}</code>
                        </template>
                    </div>
                </div>
            </div>
        </details>

        <details class="cursor-pointer">
            <summary class="hover:text-foreground">Keyboard Shortcuts</summary>
            <div class="mt-2 space-y-3 rounded border bg-muted/30 p-3 text-xs">
                <div
                    v-for="group in SHORTCUT_GROUPS"
                    :key="group.title"
                    class="grid grid-cols-2 gap-x-4 gap-y-1"
                >
                    <div class="col-span-2 mb-1 font-medium text-foreground">
                        {{ group.title }}
                    </div>
                    <div v-for="[keys, label] in group.keys" :key="keys">
                        <kbd :class="kbd">{{ keys }}</kbd>
                        {{ label }}
                    </div>
                </div>
            </div>
        </details>
    </div>
</template>
