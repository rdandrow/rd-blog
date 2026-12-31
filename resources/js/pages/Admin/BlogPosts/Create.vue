<script setup lang="ts">
import AutoSaveNotices from '@/components/blog-post-form/AutoSaveNotices.vue';
import FeaturedImageField from '@/components/blog-post-form/FeaturedImageField.vue';
import PostFormHeader from '@/components/blog-post-form/PostFormHeader.vue';
import PostTextFields from '@/components/blog-post-form/PostTextFields.vue';
import PublishingOptions from '@/components/blog-post-form/PublishingOptions.vue';
import TagsField from '@/components/blog-post-form/TagsField.vue';
import ErrorDisplay from '@/components/ErrorDisplay.vue';
import {
    useFormValidation,
    useImageValidation,
} from '@/composables/useBlogPostForm';
import { usePostDraft } from '@/composables/usePostDraft';
import AppLayout from '@/layouts/AppLayout.vue';
import { fromDateTimeInput } from '@/lib/publishDate';
import { dashboard } from '@/routes';
import { Head, useForm } from '@inertiajs/vue3';
import { computed, ref } from 'vue';

const breadcrumbs = [
    { title: 'Dashboard', href: dashboard().url },
    { title: 'Blog Posts', href: '/admin/blog-posts' },
    { title: 'Create Post', href: '/admin/blog-posts/create' },
];

const form = useForm({
    title: '',
    excerpt: '',
    content: '',
    featured_image: '' as string | null,
    featured_image_file: null as File | null,
    tags: [] as string[],
    is_featured: false,
    is_published: false,
    published_at: null as string | null,
});

form.transform((data) => ({
    ...data,
    published_at: fromDateTimeInput(data.published_at),
}));

const {
    generalError,
    clearGeneralError,
    setGeneralError,
    validateRequiredFields,
} = useFormValidation();
const { validateImageFile } = useImageValidation();

// An image pasted into the text is uploading, and its mark is in the text: a save
// or an auto-save now would keep the mark for good.
const uploadingImage = ref(false);

const {
    autoSaveError,
    savedText,
    draftFound,
    restoreFoundDraft,
    dismissFoundDraft,
    onSaved,
} = usePostDraft(
    'blog-post-create-draft',
    computed(() => ({
        title: form.title,
        excerpt: form.excerpt,
        content: form.content,
        featured_image: form.featured_image,
        tags: form.tags,
        is_featured: form.is_featured,
        is_published: form.is_published,
        published_at: form.published_at,
    })),
    form,
    undefined,
    uploadingImage,
);

const imageField = ref<InstanceType<typeof FeaturedImageField> | null>(null);
const tagsField = ref<InstanceType<typeof TagsField> | null>(null);

const submit = () => {
    // Enter in a text field submits the form without the disabled button.
    if (uploadingImage.value) return;

    clearGeneralError();
    imageField.value?.clearError();
    tagsField.value?.clearError();

    // The server validates too; these only catch the obvious before sending.
    try {
        validateRequiredFields(form);
        if (form.featured_image_file) {
            validateImageFile(form.featured_image_file);
        }
    } catch (error) {
        setGeneralError(
            error instanceof Error
                ? error.message
                : 'An unexpected error occurred. Please try again.',
        );
        return;
    }

    form.clearErrors();
    try {
        form.post('/admin/blog-posts', {
            onSuccess: onSaved,
            // A file has to go as multipart form data.
            ...(form.featured_image_file ? { forceFormData: true } : {}),
        });
    } catch (error) {
        setGeneralError(
            error instanceof Error
                ? error.message
                : 'An unexpected error occurred. Please try again.',
        );
    }
};
</script>

<template>
    <Head title="Create Blog Post" />

    <AppLayout :breadcrumbs="breadcrumbs">
        <div class="max-w-form mx-auto">
            <PostFormHeader
                title="Create New Blog Post"
                description="Write and publish a new article for your blog"
                :saved-text="savedText()"
            />

            <AutoSaveNotices
                :error="autoSaveError"
                :draft-found="draftFound"
                draft-message="We found an auto-saved draft from your previous session. Would you like to restore it?"
                @restore="restoreFoundDraft"
                @dismiss="dismissFoundDraft"
            />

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
                    <PostTextFields
                        v-model:title="form.title"
                        v-model:excerpt="form.excerpt"
                        v-model:content="form.content"
                        v-model:uploading="uploadingImage"
                        :errors="form.errors"
                    />

                    <FeaturedImageField
                        ref="imageField"
                        v-model:image="form.featured_image"
                        v-model:file="form.featured_image_file"
                        :server-error="form.errors.featured_image"
                    />

                    <TagsField
                        ref="tagsField"
                        v-model="form.tags"
                        :server-error="form.errors.tags"
                    />
                </div>

                <PublishingOptions
                    v-model:featured="form.is_featured"
                    v-model:published="form.is_published"
                    v-model:published-at="form.published_at"
                    :date-error="form.errors.published_at"
                />

                <p
                    v-if="uploadingImage"
                    role="status"
                    class="text-right text-sm text-muted-foreground"
                >
                    An image is still uploading. You can save once it has
                    finished, or after you delete its “Uploading” text.
                </p>

                <div class="flex items-center justify-end gap-3">
                    <button
                        type="button"
                        @click="$inertia.visit('/admin/blog-posts')"
                        class="px-4 py-2 text-muted-foreground transition-colors hover:text-foreground"
                    >
                        Cancel
                    </button>

                    <button
                        type="submit"
                        :disabled="form.processing || uploadingImage"
                        class="inline-flex items-center rounded-md bg-primary px-6 py-2 text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <svg
                            v-if="form.processing"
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
                        {{ form.processing ? 'Creating...' : 'Create Post' }}
                    </button>
                </div>
            </form>
        </div>
    </AppLayout>
</template>
