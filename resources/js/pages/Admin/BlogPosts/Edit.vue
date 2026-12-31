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
import { fromDateTimeInput, toDateTimeInput } from '@/lib/publishDate';
import { dashboard } from '@/routes';
import { Head, router, useForm } from '@inertiajs/vue3';
import { computed, ref } from 'vue';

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

const props = defineProps<{
    post: BlogPost;
    otherAuthorName?: string | null;
}>();

const breadcrumbs = [
    { title: 'Dashboard', href: dashboard().url },
    { title: 'Blog Posts', href: '/admin/blog-posts' },
    { title: props.post.title, href: `/admin/blog-posts/${props.post.id}` },
    { title: 'Edit', href: `/admin/blog-posts/${props.post.id}/edit` },
];

// Keep an uploaded image's /storage path or an image address; anything else is dropped.
const savedImage = props.post.featured_image;
const initialImage =
    savedImage &&
    (savedImage.startsWith('/storage/') ||
        savedImage.startsWith('http://') ||
        savedImage.startsWith('https://'))
        ? savedImage
        : '';

const form = useForm({
    title: props.post.title,
    excerpt: props.post.excerpt,
    content: props.post.content,
    featured_image: initialImage as string | null,
    featured_image_file: null as File | null,
    remove_current_image: false,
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
    `blog-post-edit-draft-${props.post.id}`,
    computed(() => ({
        title: form.title,
        excerpt: form.excerpt,
        content: form.content,
        featured_image: form.featured_image,
        tags: form.tags,
        is_featured: form.is_featured,
        is_published: form.is_published,
        published_at: form.published_at,
        updated_at: form.updated_at,
    })),
    form,
    (draft) => {
        // Keep the version the auto-save was based on, so restoring old text over a
        // newer save is caught too.
        form.updated_at = draft.updated_at || form.updated_at;
    },
    uploadingImage,
);

const imageField = ref<InstanceType<typeof FeaturedImageField> | null>(null);
const tagsField = ref<InstanceType<typeof TagsField> | null>(null);

// An image upload goes through router.post, which doesn't set form.processing. A second
// click would send the version the first one just replaced, and be rejected.
const submitting = ref(false);
const saving = computed(() => form.processing || submitting.value);

/** The form as multipart data, for a save that uploads an image. */
const formDataWithImage = (file: File) => {
    const data = new FormData();
    data.append('title', form.title || '');
    data.append('excerpt', form.excerpt || '');
    data.append('content', form.content || '');
    data.append('featured_image', form.featured_image || '');
    data.append('is_featured', form.is_featured ? '1' : '0');
    data.append('is_published', form.is_published ? '1' : '0');
    data.append('published_at', publishedAtToSend(form.published_at) ?? '');
    data.append('updated_at', form.updated_at);
    form.tags.forEach((tag, index) => data.append(`tags[${index}]`, tag));
    data.append('featured_image_file', file);
    // Laravel reads this as a PUT.
    data.append('_method', 'PUT');
    return data;
};

const submit = () => {
    // Enter in a text field submits the form without the disabled button.
    if (uploadingImage.value) return;

    if (saving.value) return;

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
    const options = {
        onSuccess: onSaved,
        onError: (errors: Record<string, string>) => {
            // router.post (image uploads) doesn't fill the form's errors by itself
            form.setError(errors);
            if (errors.updated_at) {
                setGeneralError(errors.updated_at);
            }
        },
        onFinish: () => {
            submitting.value = false;
        },
    };

    submitting.value = true;
    const url = `/admin/blog-posts/${props.post.id}`;
    try {
        if (form.featured_image_file) {
            router.post(url, formDataWithImage(form.featured_image_file), {
                ...options,
                forceFormData: false, // it's FormData already
            });
        } else {
            form.put(url, options);
        }
    } catch (error) {
        // Nothing was sent, so let the author try again.
        submitting.value = false;
        setGeneralError(
            error instanceof Error
                ? error.message
                : 'An unexpected error occurred. Please try again.',
        );
    }
};
</script>

<template>
    <Head title="Edit Blog Post" />

    <AppLayout :breadcrumbs="breadcrumbs">
        <div class="max-w-form mx-auto">
            <PostFormHeader
                title="Edit Blog Post"
                :description="
                    otherAuthorName
                        ? `You are editing a post by ${otherAuthorName}`
                        : 'Update your blog post content and settings'
                "
                :saved-text="savedText()"
            />

            <AutoSaveNotices
                :error="autoSaveError"
                :draft-found="draftFound"
                draft-message="We found an auto-saved draft from your previous editing session. Would you like to restore it?"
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
                        v-model:remove-current="form.remove_current_image"
                        :current-image="post.featured_image"
                        :server-error="form.errors.featured_image"
                        editing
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
                    editing
                />

                <div class="rounded-lg border border-border bg-muted/50 p-6">
                    <h3 class="mb-3 text-lg font-semibold text-foreground">
                        Post Information
                    </h3>
                    <div class="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
                        <div
                            v-for="[term, detail] in [
                                ['Slug', post.slug],
                                [
                                    'Reading Time',
                                    `${post.reading_time} minutes`,
                                ],
                                [
                                    'Created',
                                    new Date(
                                        post.created_at,
                                    ).toLocaleDateString(),
                                ],
                                [
                                    'Last Updated',
                                    new Date(
                                        post.updated_at,
                                    ).toLocaleDateString(),
                                ],
                            ]"
                            :key="term"
                        >
                            <span class="font-medium text-foreground"
                                >{{ term }}:</span
                            >
                            <span class="ml-2 text-muted-foreground">{{
                                detail
                            }}</span>
                        </div>
                    </div>
                </div>

                <p
                    v-if="uploadingImage"
                    role="status"
                    class="text-right text-sm text-muted-foreground"
                >
                    An image is still uploading. You can save once it has
                    finished, or after you delete its “Uploading” text.
                </p>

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
                        :disabled="saving || uploadingImage"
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
