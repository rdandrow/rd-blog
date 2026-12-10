<?php

namespace App\Http\Requests\Settings;

use App\Models\User;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ProfileUpdateRequest extends FormRequest
{
    /**
     * Prepare the data for validation.
     */
    protected function prepareForValidation(): void
    {
        $website = $this->input('website');

        if (is_string($website) && $website !== '' && ! preg_match('~^https?://~i', $website)) {
            $this->merge(['website' => 'https://'.$website]);
        }
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'email' => [
                'required',
                'string',
                'lowercase',
                'email',
                'max:255',
                Rule::unique(User::class)->ignore($this->user()->id),
            ],
            'website' => [
                'nullable',
                'bail',
                'url:http,https',
                // Only plain site names: https://example.com@evil.com, or a character that
                // looks like a slash, reads like example.com but opens evil.com
                'regex:~^https?://[\p{L}\p{M}\p{N}._-]+(:\d+)?([/?#]|$)~iu',
                'max:255',
            ],
            'bio' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * Get the error messages for the defined validation rules.
     *
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'website.url' => 'Enter a web address, such as https://example.com.',
            'website.regex' => 'The site name in a web address can only have letters, numbers, dots, and hyphens.',
        ];
    }
}
