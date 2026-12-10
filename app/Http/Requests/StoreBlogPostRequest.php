<?php

namespace App\Http\Requests;

use App\Models\BlogPost;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StoreBlogPostRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user()?->can('create', BlogPost::class) ?? false;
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
            'featured_image' => ['nullable', 'string', 'max:255', 'url:http,https'],
            'featured_image_file' => ['nullable', 'image', 'mimes:jpeg,png,jpg,gif,webp', 'max:2048'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'is_featured' => ['boolean'],
            'is_published' => ['required', 'boolean'],
            'published_at' => ['nullable', 'date'],
        ];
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
