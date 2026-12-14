<script setup lang="ts">
import ErrorDisplay from '@/components/ErrorDisplay.vue';
import { useImageValidation } from '@/composables/useBlogPostForm';
import { computed, ref } from 'vue';

const props = defineProps<{
    /** The post's saved image, when editing one that has an image. */
    currentImage?: string | null;
    editing?: boolean;
    serverError?: string;
}>();

/** An image address, or the saved upload's /storage path. */
const image = defineModel<string | null>('image', { required: true });
const file = defineModel<File | null>('file', { required: true });
/** Tells the server to delete the saved image. */
const removeCurrent = defineModel<boolean>('removeCurrent', { default: false });

const isUpload = (path: string | null | undefined) =>
    !!path && path.startsWith('/storage/');
const isExternalUrl = (path: string | null | undefined) =>
    !!path && (path.startsWith('http://') || path.startsWith('https://'));

const {
    imageError,
    imagePreview,
    handleFileUpload,
    clearImageError,
    resetImage,
} = useImageValidation();

const inputType = ref<'url' | 'file'>('url');

const changeInputType = (type: 'url' | 'file') => {
    clearImageError();
    inputType.value = type;
    if (type === 'url') {
        file.value = null;
        resetImage();
    } else {
        image.value = null;
    }
};

const onFileChange = (event: Event) =>
    handleFileUpload(event, (chosen) => (file.value = chosen));

const onUrlInput = (event: Event) => {
    const value = (event.target as HTMLInputElement).value;
    image.value = value;
    // A new address replaces the saved image instead of removing it.
    if (value.trim()) removeCurrent.value = false;
};

const removeNewImage = () => {
    image.value = null;
    file.value = null;
    resetImage();
};

const removeCurrentImage = () => {
    removeCurrent.value = true;
    image.value = '';
    file.value = null;
    imagePreview.value = null;
};

const showCurrent = computed(
    () =>
        !!props.currentImage &&
        !imagePreview.value &&
        !removeCurrent.value &&
        !file.value &&
        (!isExternalUrl(image.value) || image.value === props.currentImage),
);

const showNewPreview = computed(
    () =>
        !!imagePreview.value ||
        (inputType.value === 'url' &&
            isExternalUrl(image.value) &&
            image.value !== props.currentImage),
);

defineExpose({ clearError: clearImageError });
</script>

<template>
    <div>
        <label class="mb-3 block text-sm font-medium text-foreground">
            Featured Image
        </label>

        <div class="mb-4 flex gap-4">
            <label class="flex items-center">
                <input
                    type="radio"
                    :checked="inputType === 'url'"
                    @change="changeInputType('url')"
                    class="mr-2"
                />
                Image URL
            </label>
            <label class="flex items-center">
                <input
                    type="radio"
                    :checked="inputType === 'file'"
                    @change="changeInputType('file')"
                    class="mr-2"
                />
                {{ editing ? 'Upload New File' : 'Upload File' }}
            </label>
        </div>

        <div v-if="inputType === 'url'">
            <input
                id="featured_image_url"
                :value="isUpload(image) ? '' : (image ?? '')"
                @input="onUrlInput"
                type="url"
                class="w-full rounded-md border border-border bg-background px-3 py-2 text-foreground placeholder:text-muted-foreground focus:border-transparent focus:ring-2 focus:ring-ring focus:outline-none"
                placeholder="https://example.com/image.jpg"
            />
            <p class="mt-1 text-sm text-muted-foreground">
                Enter a URL to an image hosted elsewhere.
            </p>
        </div>

        <div v-else>
            <input
                id="featured_image_file"
                type="file"
                accept="image/*"
                @change="onFileChange"
                class="w-full rounded-md border border-border bg-background px-3 py-2 text-foreground file:mr-4 file:rounded file:border-0 file:bg-muted file:px-4 file:py-2 file:text-sm file:font-semibold file:text-muted-foreground hover:file:bg-muted/80"
            />
            <p class="mt-1 text-sm text-muted-foreground">
                Upload an image from your computer (JPG, PNG, GIF, WebP).
            </p>
        </div>

        <div v-if="showCurrent && currentImage" class="mt-4">
            <p class="mb-2 text-sm font-medium text-muted-foreground">
                Current Image:
            </p>
            <div class="flex items-start gap-3">
                <img
                    :src="currentImage"
                    alt="Current featured image"
                    class="h-24 w-32 rounded border object-cover"
                />
                <div class="flex-1">
                    <p class="text-sm text-muted-foreground">
                        <span v-if="isUpload(currentImage)">
                            Uploaded file: {{ currentImage.split('/').pop() }}
                        </span>
                        <span v-else>External URL: {{ currentImage }}</span>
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

        <div v-if="showNewPreview" class="mt-4">
            <p
                v-if="editing"
                class="mb-2 text-sm font-medium text-muted-foreground"
            >
                New Image Preview:
            </p>
            <div class="flex items-start gap-3">
                <img
                    :src="imagePreview || image || ''"
                    :alt="editing ? 'New image preview' : 'Image preview'"
                    class="h-24 w-32 rounded border object-cover"
                    @error="imagePreview = null"
                />
                <button
                    type="button"
                    @click="removeNewImage"
                    class="text-sm text-destructive hover:text-destructive/80"
                >
                    Remove
                </button>
            </div>
        </div>

        <ErrorDisplay
            v-if="imageError"
            :error="imageError"
            type="error"
            class="mt-1"
        />
        <ErrorDisplay
            v-if="serverError"
            :error="serverError"
            type="error"
            class="mt-1"
        />
    </div>
</template>
