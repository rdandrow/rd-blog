<script setup lang="ts">
import {
    confirmTwoFactorAuthentication,
    startTwoFactorSetup,
} from '@/actions/App/Http/Controllers/Auth/RegisterController';
import InputError from '@/components/InputError.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import AuthLayout from '@/layouts/AuthLayout.vue';
import { home } from '@/routes';
import { Head, router, useForm } from '@inertiajs/vue3';
import { ref } from 'vue';

/**
 * The server decides the step: `begin` (no secret yet), `scan` (a pending secret),
 * or `recovery` (shown once, right after confirmation).
 */
interface Props {
    step: 'begin' | 'scan' | 'recovery';
    qrCode?: string;
    secretKey?: string;
    recoveryCodes?: string[];
    continueUrl?: string;
}

const props = defineProps<Props>();

// Within the scan step: show the QR code, then the code form.
const scanView = ref<'qr' | 'verify'>('qr');

const startForm = useForm({});

const beginSetup = () => {
    startForm.post(startTwoFactorSetup().url);
};

const confirmForm = useForm({
    code: '',
});

const confirmTwoFactor = () => {
    confirmForm.post(confirmTwoFactorAuthentication().url, {
        // The server reports errors in Fortify's named error bag.
        errorBag: 'confirmTwoFactorAuthentication',
        onError: () => {
            confirmForm.reset('code');
        },
    });
};

const proceedAfterRecovery = () => {
    router.visit(props.continueUrl ?? home().url);
};
</script>

<template>
    <AuthLayout
        title="Setup Two-Factor Authentication"
        description="Two-factor authentication is required to secure your account"
    >
        <Head title="Setup 2FA" />

        <!-- Begin: no secret yet. Creating one is a POST, never a page load. -->
        <div v-if="step === 'begin'" class="space-y-6">
            <div class="text-center">
                <h3 class="mb-2 text-lg font-semibold text-foreground">
                    Set Up Your Authenticator
                </h3>
                <p class="mb-4 text-sm text-muted-foreground">
                    You'll need an authenticator app (Google Authenticator,
                    Authy, etc.) on your phone. When you're ready, we'll show a
                    QR code to scan.
                </p>
            </div>

            <Button
                @click="beginSetup"
                class="w-full"
                :disabled="startForm.processing"
            >
                <Spinner v-if="startForm.processing" />
                Begin Setup
            </Button>
        </div>

        <!-- Scan: show the QR code -->
        <div v-else-if="step === 'scan' && scanView === 'qr'" class="space-y-6">
            <div class="text-center">
                <h3 class="mb-2 text-lg font-semibold text-foreground">
                    Scan QR Code
                </h3>
                <p class="mb-4 text-sm text-muted-foreground">
                    Use your authenticator app (Google Authenticator, Authy,
                    etc.) to scan this QR code:
                </p>
            </div>

            <!-- QR Code -->
            <div class="flex justify-center">
                <div class="rounded-lg border bg-white p-4">
                    <div v-html="qrCode"></div>
                </div>
            </div>

            <!-- Manual Entry -->
            <div class="text-center">
                <p class="mb-2 text-xs text-muted-foreground">
                    Can't scan? Enter this key manually:
                </p>
                <code
                    class="rounded bg-muted px-2 py-1 font-mono text-xs text-muted-foreground"
                >
                    {{ secretKey }}
                </code>
            </div>

            <!-- Action Buttons -->
            <div class="space-y-3">
                <Button
                    @click="scanView = 'verify'"
                    class="w-full"
                    variant="default"
                >
                    I've Added the Account
                </Button>
            </div>
        </div>

        <!-- Scan: confirm with a code -->
        <div v-else-if="step === 'scan'" class="space-y-6">
            <div class="text-center">
                <h3 class="mb-2 text-lg font-semibold text-foreground">
                    Verify Setup
                </h3>
                <p class="mb-4 text-sm text-muted-foreground">
                    Enter the 6-digit code from your authenticator app:
                </p>
            </div>

            <form @submit.prevent="confirmTwoFactor" class="space-y-4">
                <div class="grid gap-2">
                    <Label for="code">Authentication Code</Label>
                    <Input
                        id="code"
                        v-model="confirmForm.code"
                        type="text"
                        required
                        autofocus
                        placeholder="000000"
                        maxlength="6"
                        pattern="[0-9]{6}"
                        class="text-center text-lg tracking-wider"
                        autocomplete="one-time-code"
                    />
                    <InputError :message="confirmForm.errors.code" />
                </div>

                <div class="space-y-3">
                    <Button
                        type="submit"
                        class="w-full"
                        :disabled="
                            confirmForm.processing ||
                            confirmForm.code.length !== 6
                        "
                    >
                        <Spinner v-if="confirmForm.processing" />
                        Verify & Enable 2FA
                    </Button>

                    <Button
                        @click="scanView = 'qr'"
                        variant="ghost"
                        class="w-full"
                        type="button"
                    >
                        ← Back to QR Code
                    </Button>
                </div>
            </form>
        </div>

        <!-- Recovery: shown once, right after confirmation -->
        <div v-else-if="step === 'recovery'" class="space-y-6">
            <div class="text-center">
                <h3 class="mb-2 text-lg font-semibold text-foreground">
                    Save Recovery Codes
                </h3>
                <p class="mb-4 text-sm text-muted-foreground">
                    Store these recovery codes in a safe place. You can use them
                    to access your account if you lose your authentication
                    device.
                </p>
            </div>

            <!-- Recovery Codes -->
            <div class="rounded-lg bg-muted p-4">
                <div class="grid grid-cols-1 gap-2 font-mono text-sm">
                    <code
                        v-for="code in recoveryCodes"
                        :key="code"
                        class="rounded bg-background px-2 py-1 text-center"
                    >
                        {{ code }}
                    </code>
                </div>
            </div>

            <!-- Warning -->
            <div class="rounded-lg border border-yellow-200 bg-yellow-50 p-3">
                <p class="text-xs text-yellow-800">
                    ⚠️ <strong>Important:</strong> Save these codes now. You can
                    view them again later in Settings → Two-Factor
                    Authentication, after confirming your password.
                </p>
            </div>

            <Button @click="proceedAfterRecovery" class="w-full">
                I've Saved My Recovery Codes
            </Button>
        </div>

        <!-- Quick setup info -->
        <div
            v-if="step !== 'recovery'"
            class="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-3"
        >
            <p class="text-xs text-amber-800">
                ⚠️ <strong>Required:</strong> Two-factor authentication is
                mandatory for all accounts to ensure security. Complete this
                setup to access your dashboard.
            </p>
        </div>
    </AuthLayout>
</template>

<style scoped>
/* Ensure QR code displays properly */
:deep(svg) {
    max-width: 200px;
    height: auto;
}
</style>
