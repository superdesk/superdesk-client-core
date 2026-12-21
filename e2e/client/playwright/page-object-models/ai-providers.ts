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
        await this.page.goto('/#/ai-studio/providers');
        await expect(this.page.getByTestId('ai-studio-providers')).toBeVisible();
    }

    /** The `main` snapshot has no providers, so tests create one. Resolves with its `_id` */
    async createProvider(provider: IAIProviderFields): Promise<string> {
        await this.page.getByTestId('ai-provider-create').getByRole('button').click();

        const form = this.page.getByTestId('list-page--new-item');

        await form.getByTestId('gform-input--name').fill(provider.name);
        await form.getByTestId('gform-input--provider_type').selectOption('openai_compatible');
        await form.getByTestId('gform-input--base_url').fill(provider.baseUrl);
        await form.getByTestId('gform-input--api_key').fill(provider.apiKey);

        // Without "Load models" the default model stays a text input, once the loader is gone
        await expect(form.getByTestId('gform-message--default_model')).toBeVisible();
        await form.getByTestId('gform-input--default_model').fill(provider.defaultModel ?? 'gpt-4o-mini');

        const [createResponse] = await Promise.all([
            this.page.waitForResponse((response) => response.request().method() === 'POST'
                && new URL(response.url()).pathname.endsWith('/ai_providers')),
            form.getByTestId('item-view-edit--save').click(),
        ]);

        return (await createResponse.json())._id;
    }
}
