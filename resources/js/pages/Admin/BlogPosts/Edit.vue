<script setup lang="ts">
import ErrorDisplay from '@/components/ErrorDisplay.vue';
import ExpandableMarkdownEditor from '@/components/ExpandableMarkdownEditor.vue';
import { useAutoSave } from '@/composables/useAutoSave';
import {
    useFormValidation,
    useImageValidation,
    useTagManagement,
} from '@/composables/useBlogPostForm';
import AppLayout from '@/layouts/AppLayout.vue';
import { fromDateTimeInput, toDateTimeInput } from '@/lib/publishDate';
import { dashboard } from '@/routes';
import { Head, router, useForm } from '@inertiajs/vue3';
import { computed, onMounted, ref } from 'vue';

// Composables
const {
    generalError,
    clearGeneralError,
    setGeneralError,
    validateRequiredFields,
} = useFormValidation();
const {
    imageError,
    imagePreview,
    validateImageFile,
    handleFileUpload: handleImageUpload,
    clearImageError,
    resetImage,
} = useImageValidation();
const {
    tagError,
    addTag: addTagToList,
    removeTag: removeTagFromList,
    clearTagError,
} = useTagManagement();

interface BlogPost {
    id: number;
    title: string;
    slug: string;
    excerpt: string;
    content: string;
    featured_image: string | null;
    tags: string[];
    is_featured: boolean;
    is_published: boolean;
    published_at: string | null;
    reading_time: number;
    created_at: string;
    updated_at: string;
}

interface PageProps {
    post: BlogPost;
    otherAuthorName?: string | null;
}

const props = defineProps<PageProps>();

const breadcrumbs = [
    { title: 'Dashboard', href: dashboard().url },
    { title: 'Blog Posts', href: '/admin/blog-posts' },
    { title: props.post.title, href: `/admin/blog-posts/${props.post.id}` },
    { title: 'Edit', href: `/admin/blog-posts/${props.post.id}/edit` },
];

// Helper function to determine if a featured_image is a local file path or external URL
const isLocalFilePath = (imagePath: string | null): boolean => {
    if (!imagePath) return false;
    return imagePath.startsWith('/storage/');
};

const isExternalUrl = (imagePath: string | null): boolean => {
    if (!imagePath) return false;
    return imagePath.startsWith('http://') || imagePath.startsWith('https://');
};

// Initialize form with proper handling of file paths vs URLs
const initializeFeaturedImage = () => {
    const existingImage = props.post.featured_image;

    if (isLocalFilePath(existingImage)) {
        // Keep the local file path to preserve the image, but don't show it in URL input
        return existingImage;
    } else if (isExternalUrl(existingImage)) {
        // If it's an external URL, show it in the URL field
        return existingImage;
    } else {
        // If it's empty or invalid, default to empty
        return '';
    }
};

const form = useForm({
    title: props.post.title,
    excerpt: props.post.excerpt,
    content: props.post.content,
    featured_image: initializeFeaturedImage(),
    featured_image_file: null as File | null,
    remove_current_image: false, // Flag to indicate if current image should be removed
    tags: [...props.post.tags],
    is_featured: props.post.is_featured,
    is_published: props.post.is_published,
    published_at: toDateTimeInput(props.post.published_at),
    // The version being edited; the server rejects the save if the post changed since.
    updated_at: props.post.updated_at,
});

// An untouched date goes back exactly as it came: the box drops seconds, and can't tell
// apart the two 1:30 AMs when daylight saving ends.
const loadedPublishedAt = props.post.published_at;
const publishedAtToSend = (value: string | null) =>
    value === toDateTimeInput(loadedPublishedAt)
        ? loadedPublishedAt
        : fromDateTimeInput(value);

form.transform((data) => ({
    ...data,
    published_at: publishedAtToSend(data.published_at),
}));

// Set initial input type based on existing image
const getInitialImageInputType = (): 'url' | 'file' => {
    const existingImage = props.post.featured_image;

    if (isExternalUrl(existingImage)) {
        return 'url';
    } else {
        // Default to 'url' for new entries or local files (user can switch to file if needed)
        return 'url';
    }
};

// Form state
const imageInputType = ref<'url' | 'file'>(getInitialImageInputType());
const tagInput = ref('');
const showDraftRecovery = ref(false);
const draftData = ref<Record<string, any> | null>(null);

// Auto-save composable (unique key per post)
const formDataForAutoSave = computed(() => ({
    title: form.title,
    excerpt: form.excerpt,
    content: form.content,
    featured_image: form.featured_image,
    tags: form.tags,
    is_featured: form.is_featured,
    is_published: form.is_published,
    published_at: form.published_at,
    updated_at: form.updated_at,
}));

const {
    error,
    lastSaved,
    restoreDraft,
    clearDraft,
    startAutoSave,
    stopAutoSave,
    getLastSavedText,
} = useAutoSave(
    `blog-post-edit-draft-${props.post.id}`,
    formDataForAutoSave,
    30000,
);

const addTag = () => {
    tagInput.value = addTagToList(tagInput.value, form.tags);
};

const removeTag = (index: number) => {
    removeTagFromList(index, form.tags);
};

const handleTagKeydown = (event: KeyboardEvent) => {
    // Clear error when user starts typing
    if (event.key !== 'Enter') {
        clearTagError();
    }

    if (event.key === 'Enter') {
        event.preventDefault();
        addTag();
    }
};

const handleImageTypeChange = (type: 'url' | 'file') => {
    clearImageError();
    imageInputType.value = type;

    if (type === 'url') {
        form.featured_image_file = null;
        resetImage();
    } else {
        form.featured_image = null;
    }
};

const handleFileUpload = (event: Event) => {
    handleImageUpload(event, (file) => {
        form.featured_image_file = file;
    });
};

const removeImage = () => {
    form.featured_image = null;
    form.featured_image_file = null;
    resetImage();
};

const removeCurrentImage = () => {
    // Signal to the server to remove the current image
    form.remove_current_image = true;
    form.featured_image = '';
    form.featured_image_file = null;
    imagePreview.value = null;
};

const handleUrlInput = (event: Event) => {
    const target = event.target as HTMLInputElement;
    form.featured_image = target.value;
    // If user enters a URL, they're replacing any existing image
    if (target.value && target.value.trim()) {
        form.remove_current_image = false; // Reset the removal flag since they're providing a new URL
    }
};

// Auto-save functions
const loadDraft = () => {
    const draft = restoreDraft();
    if (draft) {
        draftData.value = draft;
        showDraftRecovery.value = true;
    }
};

const applyDraft = () => {
    if (draftData.value) {
        form.title = draftData.value.title || '';
        form.excerpt = draftData.value.excerpt || '';
        form.content = draftData.value.content || '';
        form.featured_image = draftData.value.featured_image || '';
        form.tags = draftData.value.tags || [];
        form.is_featured = draftData.value.is_featured || false;
        form.is_published = draftData.value.is_published || false;
        form.published_at = draftData.value.published_at || null;
        // Keep the version the auto-save was based on, so restoring old text over a
        // newer save is caught too.
        form.updated_at = draftData.value.updated_at || form.updated_at;
    }
    showDraftRecovery.value = false;
    draftData.value = null;
    // Start auto-save after draft is restored
    startAutoSave();
};

const dismissDraft = () => {
    clearDraft();
    showDraftRecovery.value = false;
    draftData.value = null;
    // Start auto-save after draft is dismissed
    startAutoSave();
};

onMounted(() => {
    // Check for existing draft
    loadDraft();
    // Only start auto-save if no draft is pending
    // (if draft exists, auto-save will start after user restores or dismisses it)
    if (!showDraftRecovery.value) {
        startAutoSave();
    }
});

// An image upload goes through router.post, which doesn't set form.processing. A second
// click would send the version the first one just replaced, and be rejected.
const submitting = ref(false);
const saving = computed(() => form.processing || submitting.value);

const submit = async () => {
    if (saving.value) return;

    try {
        // Clear all previous errors
        clearGeneralError();
        clearImageError();
        clearTagError();

        // Client-side validation as a safety net (server-side validation is authoritative)
        try {
            validateRequiredFields(form);
        } catch (validationError) {
            console.error('Client-side validation failed:', validationError);

            // Check if this is a false positive by examining the actual form state
            const hasTitle = form.title && String(form.title).trim().length > 0;
            const hasExcerpt =
                form.excerpt && String(form.excerpt).trim().length > 0;
            const hasContent =
                form.content && String(form.content).trim().length > 0;

            // If we actually have all required fields, log this as a validation bug but continue
            if (hasTitle && hasExcerpt && hasContent) {
                console.warn(
                    'Client-side validation failed but fields appear to be valid. Continuing with server validation.',
                );
            } else {
                // Re-throw the error if fields are actually missing
                throw validationError;
            }
        }

        // Validate image file if uploaded
        if (form.featured_image_file) {
            validateImageFile(form.featured_image_file);
        }

        // Clear any previous errors
        form.clearErrors();

        // Handle form submission with proper options
        const submitOptions = {
            onSuccess: (page: any) => {
                // Only when the post was saved. A lost session redirects to the login
                // page, which also counts as a success.
                if (page.component !== 'Admin/BlogPosts/Show') return;
                clearDraft();
                stopAutoSave();
            },
            onError: (errors: any) => {
                console.error('Server validation errors:', errors);
                // router.post (image uploads) doesn't fill the form's errors by itself
                form.setError(errors);
                if (errors.updated_at) {
                    setGeneralError(errors.updated_at);
                }
            },
            onFinish: () => {
                submitting.value = false;
            },
        } as any;

        submitting.value = true;

        // Handle file uploads differently to ensure all fields are properly sent
        if (form.featured_image_file) {
            // When we have a file, we need to be extra careful about FormData serialization
            // Let's explicitly ensure all text fields are properly set
            const formDataToSend = new FormData();

            // Add all text fields explicitly
            formDataToSend.append('title', form.title || '');
            formDataToSend.append('excerpt', form.excerpt || '');
            formDataToSend.append('content', form.content || '');
            formDataToSend.append('featured_image', form.featured_image || '');
            formDataToSend.append('is_featured', form.is_featured ? '1' : '0');
            formDataToSend.append(
                'is_published',
                form.is_published ? '1' : '0',
            );
            formDataToSend.append(
                'published_at',
                publishedAtToSend(form.published_at) ?? '',
            );
            formDataToSend.append('updated_at', form.updated_at);

            // Add tags as JSON string or individual entries
            if (form.tags && form.tags.length > 0) {
                form.tags.forEach((tag, index) => {
                    formDataToSend.append(`tags[${index}]`, tag);
                });
            }

            // Add the file
            formDataToSend.append(
                'featured_image_file',
                form.featured_image_file,
            );

            // Add Laravel method spoofing for PUT request
            formDataToSend.append('_method', 'PUT');

            // Use router.post with FormData for file uploads (Laravel will handle _method=PUT)
            await router.post(
                `/admin/blog-posts/${props.post.id}`,
                formDataToSend,
                {
                    ...submitOptions,
                    forceFormData: false, // We're already using FormData
                },
            );
        } else {
            await form.put(`/admin/blog-posts/${props.post.id}`, submitOptions);
        }
    } catch (error) {
        submitting.value = false;
        console.error('Form submission error:', error);

        // Handle client-side validation errors
        if (error instanceof Error) {
            // Show user-friendly error message
            setGeneralError(error.message);
        } else {
            // Handle unexpected errors
            setGeneralError('An unexpected error occurred. Please try again.');
        }
    }
};
</script>

<template>
    <Head title="Edit Blog Post" />

    <AppLayout :breadcrumbs="breadcrumbs">
        <div class="max-w-form mx-auto">
            <div class="mb-6">
                <div class="flex items-center justify-between">
                    <div>
                        <h1 class="text-2xl font-bold text-foreground">
                            Edit Blog Post
                        </h1>
                        <p class="text-muted-foreground">
                            {{
                                otherAuthorName
                                    ? `You are editing a post by ${otherAuthorName}`
                                    : 'Update your blog post content and settings'
                            }}
                        </p>
                    </div>
                    <div v-if="lastSaved" class="text-sm text-muted-foreground">
                        <div class="flex items-center gap-2">
                            <svg
                                class="h-4 w-4 text-green-500"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                            >
                                <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M5 13l4 4L19 7"
                                />
                            </svg>
                            Draft saved {{ getLastSavedText() }}
                        </div>
                    </div>
                </div>
            </div>

            <!-- Auto-save Error Alert -->
            <div
                v-if="error"
                class="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
            >
                <div class="flex items-center gap-3">
                    <svg
                        class="h-5 w-5 flex-shrink-0"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                    >
                        <path
                            fill-rule="evenodd"
                            d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                            clip-rule="evenodd"
                        />
                    </svg>
                    <span class="text-sm font-medium">{{ error }}</span>
                </div>
            </div>

            <!-- Draft Recovery Banner -->
            <div
                v-if="showDraftRecovery"
                class="mb-6 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-900/20"
            >
                <div class="flex items-start gap-3">
                    <svg
                        class="mt-0.5 h-5 w-5 text-blue-600 dark:text-blue-400"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                    >
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                    </svg>
                    <div class="flex-1">
                        <h3
                            class="text-sm font-medium text-blue-900 dark:text-blue-100"
                        >
                            Draft Found
                        </h3>
                        <p
                            class="mt-1 text-sm text-blue-700 dark:text-blue-300"
                        >
                            We found an auto-saved draft from your previous
                            editing session. Would you like to restore it?
                        </p>
                        <div class="mt-3 flex gap-3">
                            <button
                                type="button"
                                @click="applyDraft"
                                class="rounded-md bg-blue-600 px-4 py-2 text-sm text-white transition-colors hover:bg-blue-700"
                            >
                                Restore Draft
                            </button>
                            <button
                                type="button"
                                @click="dismissDraft"
                                class="rounded-md border border-blue-200 bg-white px-4 py-2 text-sm text-blue-600 transition-colors hover:bg-blue-50 dark:border-blue-700 dark:bg-gray-800 dark:text-blue-400 dark:hover:bg-gray-700"
                            >
                                Dismiss
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- General Error Display -->
            <ErrorDisplay
                v-if="generalError"
                :error="generalError"
                type="error"
                class="mb-6"
                dismissible
                @dismiss="clearGeneralError"
            />

            <form @submit.prevent="submit" class="space-y-6">
                <div
                    class="space-y-6 rounded-lg border border-border bg-card p-6"
                >
                    <!-- Title -->
                    <div>
                        <label
                            for="title"
                            class="mb-2 block text-sm font-medium text-foreground"
                        >
                            Title *
                        </label>
                        <input
                            id="title"
                            v-model="form.title"
                            type="text"
                            required
                            class="w-full rounded-md border border-border bg-background px-3 py-2 text-foreground placeholder:text-muted-foreground focus:border-transparent focus:ring-2 focus:ring-ring focus:outline-none"
                            placeholder="Enter post title..."
                        />
                        <ErrorDisplay
                            v-if="form.errors.title"
                            :error="form.errors.title"
                            type="error"
                            class="mt-1"
                        />
                    </div>

                    <!-- Excerpt -->
                    <div>
                        <label
                            for="excerpt"
                            class="mb-2 block text-sm font-medium text-foreground"
                        >
                            Excerpt *
                        </label>
                        <textarea
                            id="excerpt"
                            v-model="form.excerpt"
                            required
                            rows="3"
                            class="w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-foreground placeholder:text-muted-foreground focus:border-transparent focus:ring-2 focus:ring-ring focus:outline-none"
                            placeholder="Brief description of your post..."
                        />
                        <p class="mt-1 text-sm text-muted-foreground">
                            A short summary that appears in post listings and
                            social media previews.
                        </p>
                        <ErrorDisplay
                            v-if="form.errors.excerpt"
                            :error="form.errors.excerpt"
                            type="error"
                            class="mt-1"
                        />
                    </div>

                    <!-- Content (Markdown) -->
                    <div>
                        <ExpandableMarkdownEditor
                            v-model="form.content"
                            label="Content"
                            placeholder="Write your post content in Markdown..."
                            :rows="12"
                        />
                        <ErrorDisplay
                            v-if="form.errors.content"
                            :error="form.errors.content"
                            type="error"
                            class="mt-1"
                        />
                    </div>

                    <!-- Featured Image -->
                    <div>
                        <label
                            class="mb-3 block text-sm font-medium text-foreground"
                        >
                            Featured Image
                        </label>

                        <!-- Image Type Toggle -->
                        <div class="mb-4 flex gap-4">
                            <label class="flex items-center">
                                <input
                                    type="radio"
                                    :checked="imageInputType === 'url'"
                                    @change="handleImageTypeChange('url')"
                                    class="mr-2"
                                />
                                Image URL
                            </label>
                            <label class="flex items-center">
                                <input
                                    type="radio"
                                    :checked="imageInputType === 'file'"
                                    @change="handleImageTypeChange('file')"
                                    class="mr-2"
                                />
                                Upload New File
                            </label>
                        </div>

                        <!-- URL Input -->
                        <div v-if="imageInputType === 'url'">
                            <input
                                id="featured_image_url"
                                :value="
                                    isLocalFilePath(form.featured_image)
                                        ? ''
                                        : (form.featured_image ?? '')
                                "
                                @input="handleUrlInput"
                                type="url"
                                class="w-full rounded-md border border-border bg-background px-3 py-2 text-foreground placeholder:text-muted-foreground focus:border-transparent focus:ring-2 focus:ring-ring focus:outline-none"
                                placeholder="https://example.com/image.jpg"
                            />
                            <p class="mt-1 text-sm text-muted-foreground">
                                Enter a URL to an image hosted elsewhere.
                            </p>
                        </div>

                        <!-- File Upload -->
                        <div v-if="imageInputType === 'file'">
                            <input
                                id="featured_image_file"
                                type="file"
                                accept="image/*"
                                @change="handleFileUpload"
                                class="w-full rounded-md border border-border bg-background px-3 py-2 text-foreground file:mr-4 file:rounded file:border-0 file:bg-muted file:px-4 file:py-2 file:text-sm file:font-semibold file:text-muted-foreground hover:file:bg-muted/80"
                            />
                            <p class="mt-1 text-sm text-muted-foreground">
                                Upload an image from your computer (JPG, PNG,
                                GIF, WebP).
                            </p>
                        </div>

                        <!-- Current Image (if exists and not being removed/replaced) -->
                        <div
                            v-if="
                                props.post.featured_image &&
                                !imagePreview &&
                                !form.remove_current_image &&
                                !form.featured_image_file &&
                                (!isExternalUrl(form.featured_image) ||
                                    form.featured_image ===
                                        props.post.featured_image)
                            "
                            class="mt-4"
                        >
                            <p
                                class="mb-2 text-sm font-medium text-muted-foreground"
                            >
                                Current Image:
                            </p>
                            <div class="flex items-start gap-3">
                                <img
                                    :src="props.post.featured_image"
                                    alt="Current featured image"
                                    class="h-24 w-32 rounded border object-cover"
                                />
                                <div class="flex-1">
                                    <p class="text-sm text-muted-foreground">
                                        <span
                                            v-if="
                                                isLocalFilePath(
                                                    props.post.featured_image,
                                                )
                                            "
                                        >
                                            Uploaded file:
                                            {{
                                                props.post.featured_image
                                                    .split('/')
                                                    .pop()
                                            }}
                                        </span>
                                        <span v-else>
                                            External URL:
                                            {{ props.post.featured_image }}
                                        </span>
                                    </p>
                                    <button
                                        type="button"
                                        @click="removeCurrentImage"
                                        class="mt-1 text-sm text-destructive hover:text-destructive/80"
                                    >
                                        Remove Current Image
                                    </button>
                                </div>
                            </div>
                        </div>

                        <!-- New Image Preview (only show for actual new images) -->
                        <div
                            v-if="
                                imagePreview ||
                                (imageInputType === 'url' &&
                                    form.featured_image &&
                                    isExternalUrl(form.featured_image) &&
                                    form.featured_image !==
                                        props.post.featured_image)
                            "
                            class="mt-4"
                        >
                            <p
                                class="mb-2 text-sm font-medium text-muted-foreground"
                            >
                                New Image Preview:
                            </p>
                            <div class="flex items-start gap-3">
                                <img
                                    :src="
                                        imagePreview ||
                                        form.featured_image ||
                                        ''
                                    "
                                    alt="New image preview"
                                    class="h-24 w-32 rounded border object-cover"
                                    @error="imagePreview = null"
                                />
                                <button
                                    type="button"
                                    @click="removeImage"
                                    class="text-sm text-destructive hover:text-destructive/80"
                                >
                                    Remove
                                </button>
                            </div>
                        </div>

                        <!-- Client-side image error -->
                        <ErrorDisplay
                            v-if="imageError"
                            :error="imageError"
                            type="error"
                            class="mt-1"
                        />
                        <!-- Server-side image error -->
                        <ErrorDisplay
                            v-if="form.errors.featured_image"
                            :error="form.errors.featured_image"
                            type="error"
                            class="mt-1"
                        />
                    </div>

                    <!-- Tags -->
                    <div>
                        <label
                            for="tags"
                            class="mb-2 block text-sm font-medium text-foreground"
                        >
                            Tags
                        </label>
                        <div class="space-y-3">
                            <!-- Tag Input -->
                            <div class="flex gap-2">
                                <input
                                    id="tags"
                                    v-model="tagInput"
                                    type="text"
                                    @keydown="handleTagKeydown"
                                    class="flex-1 rounded-md border border-border bg-background px-3 py-2 text-foreground placeholder:text-muted-foreground focus:border-transparent focus:ring-2 focus:ring-ring focus:outline-none"
                                    placeholder="Add a tag and press Enter..."
                                />
                                <button
                                    type="button"
                                    @click="addTag"
                                    class="rounded-md bg-secondary px-4 py-2 text-secondary-foreground transition-colors hover:bg-secondary/80"
                                >
                                    Add
                                </button>
                            </div>

                            <!-- Tag List -->
                            <div
                                v-if="form.tags.length > 0"
                                class="flex flex-wrap gap-2"
                            >
                                <span
                                    v-for="(tag, index) in form.tags"
                                    :key="index"
                                    class="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-sm text-muted-foreground"
                                >
                                    {{ tag }}
                                    <button
                                        type="button"
                                        @click="removeTag(index)"
                                        class="text-muted-foreground transition-colors hover:text-foreground"
                                    >
                                        <svg
                                            class="h-3 w-3"
                                            fill="none"
                                            stroke="currentColor"
                                            viewBox="0 0 24 24"
                                        >
                                            <path
                                                stroke-linecap="round"
                                                stroke-linejoin="round"
                                                stroke-width="2"
                                                d="M6 18L18 6M6 6l12 12"
                                            />
                                        </svg>
                                    </button>
                                </span>
                            </div>
                        </div>
                        <!-- Client-side tag validation error -->
                        <ErrorDisplay
                            v-if="tagError"
                            :error="tagError"
                            type="error"
                            class="mt-1"
                        />
                        <!-- Server-side tag validation error -->
                        <ErrorDisplay
                            v-if="form.errors.tags"
                            :error="form.errors.tags"
                            type="error"
                            class="mt-1"
                        />
                    </div>
                </div>

                <!-- Publishing Options -->
                <div
                    class="space-y-4 rounded-lg border border-border bg-card p-6"
                >
                    <h3 class="text-lg font-semibold text-foreground">
                        Publishing Options
                    </h3>

                    <!-- Featured -->
                    <div class="flex items-center gap-3">
                        <input
                            id="is_featured"
                            v-model="form.is_featured"
                            type="checkbox"
                            class="h-4 w-4 rounded border border-border focus:ring-2 focus:ring-ring"
                        />
                        <label
                            for="is_featured"
                            class="text-sm font-medium text-foreground"
                        >
                            Featured Post
                        </label>
                        <span class="text-sm text-muted-foreground">
                            Display this post prominently on the blog homepage
                        </span>
                    </div>

                    <!-- Published -->
                    <div class="flex items-center gap-3">
                        <input
                            id="is_published"
                            v-model="form.is_published"
                            type="checkbox"
                            class="h-4 w-4 rounded border border-border focus:ring-2 focus:ring-ring"
                        />
                        <label
                            for="is_published"
                            class="text-sm font-medium text-foreground"
                        >
                            Published
                        </label>
                        <span class="text-sm text-muted-foreground">
                            Make this post visible to readers
                        </span>
                    </div>

                    <!-- Custom Publish Date -->
                    <div v-if="form.is_published" class="ml-7">
                        <label
                            for="published_at"
                            class="mb-2 block text-sm font-medium text-foreground"
                        >
                            Publish Date (Optional)
                        </label>
                        <input
                            id="published_at"
                            v-model="form.published_at"
                            type="datetime-local"
                            class="rounded-md border border-border bg-background px-3 py-2 text-foreground focus:border-transparent focus:ring-2 focus:ring-ring focus:outline-none"
                        />
                        <ErrorDisplay
                            v-if="form.errors.published_at"
                            :error="form.errors.published_at"
                            class="mt-2"
                        />
                        <p class="mt-1 text-sm text-muted-foreground">
                            Leave blank to use current publish date, or set a
                            future date to schedule.
                        </p>
                    </div>
                </div>

                <!-- Post Info -->
                <div class="rounded-lg border border-border bg-muted/50 p-6">
                    <h3 class="mb-3 text-lg font-semibold text-foreground">
                        Post Information
                    </h3>
                    <div class="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
                        <div>
                            <span class="font-medium text-foreground"
                                >Slug:</span
                            >
                            <span class="ml-2 text-muted-foreground">{{
                                post.slug
                            }}</span>
                        </div>
                        <div>
                            <span class="font-medium text-foreground"
                                >Reading Time:</span
                            >
                            <span class="ml-2 text-muted-foreground"
                                >{{ post.reading_time }} minutes</span
                            >
                        </div>
                        <div>
                            <span class="font-medium text-foreground"
                                >Created:</span
                            >
                            <span class="ml-2 text-muted-foreground">{{
                                new Date(post.created_at).toLocaleDateString()
                            }}</span>
                        </div>
                        <div>
                            <span class="font-medium text-foreground"
                                >Last Updated:</span
                            >
                            <span class="ml-2 text-muted-foreground">{{
                                new Date(post.updated_at).toLocaleDateString()
                            }}</span>
                        </div>
                    </div>
                </div>

                <!-- Actions -->
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-3">
                        <button
                            type="button"
                            @click="
                                $inertia.visit(`/admin/blog-posts/${post.id}`)
                            "
                            class="px-4 py-2 text-muted-foreground transition-colors hover:text-foreground"
                        >
                            Cancel
                        </button>
                    </div>

                    <button
                        type="submit"
                        :disabled="saving"
                        class="inline-flex items-center rounded-md bg-primary px-6 py-2 text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <svg
                            v-if="saving"
                            class="mr-2 h-4 w-4 animate-spin"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="2"
                                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                            />
                        </svg>
                        {{ saving ? 'Updating...' : 'Update Post' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>
