<?php

namespace App\Http\Requests;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

class UpdateBlogPostRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('blog_post'));
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:255'],
            'excerpt' => ['required', 'string', 'max:500'],
            'content' => ['required', 'string'],
            // Uploads are stored as a path and deleted with their post, so the only path a
            // post may keep is its own. Anything new must be a web address.
            'featured_image' => ['nullable', 'string', 'max:255', Rule::unless(
                fn ($input) => $input->featured_image === $this->route('blog_post')?->featured_image,
                ['url:http,https'],
            )],
            'featured_image_file' => ['nullable', 'image', 'mimes:jpeg,png,jpg,gif,webp', 'max:2048'],
            'remove_current_image' => ['boolean'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'is_featured' => ['boolean'],
            'is_published' => ['required', 'boolean'],
            'published_at' => ['nullable', 'date'],
            // The version the form was loaded with. The author and any master admin can
            // edit the same post, so a stale form must not overwrite a newer save.
            'updated_at' => ['bail', 'nullable', 'date', $this->matchesCurrentVersion(...)],
        ];
    }

    private function matchesCurrentVersion(string $attribute, mixed $value, Closure $fail): void
    {
        if (! $this->route('blog_post')->updated_at->equalTo(Carbon::parse($value))) {
            $fail('This post was changed since you opened it. Copy your changes, reload the page, and apply them again.');
        }
    }

    /**
     * Get custom messages for validator errors.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'title.required' => 'The blog post title is required.',
            'excerpt.required' => 'The blog post excerpt is required.',
            'excerpt.max' => 'The excerpt may not be greater than 500 characters.',
            'content.required' => 'The blog post content is required.',
            'featured_image.url' => 'Enter a valid web address starting with http:// or https://. Write spaces as %20.',
            'featured_image_file.image' => 'The file must be an image.',
            'featured_image_file.max' => 'The image may not be greater than 2MB.',
            'tags.array' => 'Tags must be an array.',
            'tags.*.max' => 'Each tag may not be greater than 50 characters.',
        ];
    }
}
