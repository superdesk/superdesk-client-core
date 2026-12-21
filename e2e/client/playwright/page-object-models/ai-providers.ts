import {expect, Page} from '@playwright/test';

export interface IAIProviderFields {
    name: string;
    baseUrl: string;
    apiKey: string;
    defaultModel?: string;
}

export class AIProviders {
    private page: Page;

    constructor(page: Page) {
        this.page = page;
    }

    async open() {
        await this.page.goto('/#/settings/ai-providers');
    }

    /** The `main` snapshot has no providers, so tests create one. Resolves with its `_id` */
    async createProvider(provider: IAIProviderFields): Promise<string> {
        await this.failModelsListingOfUnsavedProvider();
        await this.page.getByTestId('list-page--add-item').click();

        const form = this.page.getByTestId('list-page--new-item');

        await form.getByTestId('gform-input--name').fill(provider.name);
        await form.getByTestId('gform-input--provider_type').selectOption('openai_compatible');
        await form.getByTestId('gform-input--base_url').fill(provider.baseUrl);
        await form.getByTestId('gform-input--api_key').fill(provider.apiKey);

        // Until the fallback text input is in, the field is a picker or a loader, neither of which can be filled
        await expect(form.getByTestId('gform-message--default_model')).toBeVisible();
        await form.getByTestId('gform-input--default_model').fill(provider.defaultModel ?? 'gpt-4o-mini');

        const [createResponse] = await Promise.all([
            this.page.waitForResponse((response) => response.request().method() === 'POST'
                && new URL(response.url()).pathname.endsWith('/ai_providers')),
            form.getByTestId('item-view-edit--save').click(),
        ]);

        return (await createResponse.json())._id;
    }

    /**
     * Answers the create form's model listing with a failure, which makes the default model a text
     * input. Left to the server, the listing would dial the test provider and wait on its DNS.
     */
    async failModelsListingOfUnsavedProvider() {
        await this.page.route('**/ai_providers/models', (route) => route.fulfill({
            status: 502,
            contentType: 'application/json',
            body: JSON.stringify({_message: 'provider unreachable'}),
        }));
    }
}
