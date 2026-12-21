import {test, expect, Page} from '@playwright/test';
import {restoreDatabaseSnapshot} from './utils';
import {AIProviders} from './page-object-models/ai-providers';

function waitForProviderPatch(page: Page, providerId: string) {
    return page.waitForRequest((request) => request.method() === 'PATCH'
        && new URL(request.url()).pathname.endsWith(`/ai_providers/${providerId}`));
}

test.describe('AI providers', () => {
    test.beforeEach(async ({page}) => {
        await restoreDatabaseSnapshot();

        await new AIProviders(page).open();
    });

    test('creates a provider', async ({page}) => {
        const items = page.getByTestId('list-page--items').getByTestId('ai-providers-item');

        await expect(items).toHaveCount(0);

        await new AIProviders(page).createProvider({
            name: 'Local OpenAI',
            baseUrl: 'https://example.test/v1',
            apiKey: 'secret-key',
        });

        await expect(items).toHaveCount(1);
        await expect(items.first().getByTestId('gform-output--name')).toHaveText('Local OpenAI');
        await expect(items.first().getByTestId('ai-providers-item--type')).toHaveText('OpenAI compatible');
        await expect(items.first().getByTestId('ai-providers-item--base-url'))
            .toHaveText('https://example.test/v1');
    });

    test('creates a provider in one step, picking its models from the typed connection', async ({page}) => {
        const listingBodies: Array<{[key: string]: string}> = [];

        // The provider is unreachable here, so the pickers are fed the answer the backend would relay.
        await page.route('**/ai_providers/models', (route) => {
            listingBodies.push(route.request().postDataJSON());

            return route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({models: ['gpt-4o-mini', 'gpt-4o', 'o1-mini']}),
            });
        });

        await page.getByTestId('ai-provider-create').getByRole('button').click();

        const newForm = page.getByTestId('list-page--new-item');
        const loadModels = newForm.getByTestId('gform-button--load_models');
        const availableModels = newForm.getByTestId('gform-input--available_models');
        const defaultModel = newForm.getByTestId('gform-input--default_model');
        const popover = page.getByTestId('tree-select-popover');

        await newForm.getByTestId('gform-input--name').fill('Local OpenAI');
        await newForm.getByTestId('gform-input--provider_type').selectOption('openai_compatible');
        await newForm.getByTestId('gform-input--base_url').fill('https://example.test/v1');
        await expect(loadModels).toBeDisabled();

        await newForm.getByTestId('gform-input--api_key').fill('typed-key');
        await expect(loadModels).toBeEnabled();
        await expect(newForm.getByTestId('gform-message--default_model')).toBeVisible();

        // The key is only sent to the server on an explicit click, never while it is being typed
        expect(listingBodies).toEqual([]);

        await Promise.all([
            page.waitForRequest('**/ai_providers/models'),
            loadModels.click(),
        ]);

        for (const model of ['gpt-4o-mini', 'o1-mini']) {
            await availableModels.getByTestId('open-popover').click();
            await popover.getByTestId('option').filter({hasText: new RegExp(`^${model}$`)}).click();
        }

        await defaultModel.getByTestId('open-popover').click();
        await expect(popover.getByTestId('option')).toHaveText(['gpt-4o-mini', 'gpt-4o', 'o1-mini']);
        await popover.getByTestId('option').filter({hasText: /^gpt-4o$/}).click();

        expect(listingBodies.length).toBeGreaterThan(0);

        for (const body of listingBodies) {
            expect(body).toEqual({
                provider_type: 'openai_compatible',
                base_url: 'https://example.test/v1',
                api_key: 'typed-key',
            });
        }

        const [createRequest] = await Promise.all([
            page.waitForRequest((request) => request.method() === 'POST'
                && new URL(request.url()).pathname.endsWith('/ai_providers')),
            newForm.getByTestId('item-view-edit--save').click(),
        ]);

        const payload = createRequest.postDataJSON();

        expect(payload.available_models).toEqual(['gpt-4o-mini', 'o1-mini']);
        expect(payload.default_model).toBe('gpt-4o');
        expect(payload).not.toHaveProperty('load_models');

        const items = page.getByTestId('list-page--items').getByTestId('ai-providers-item');

        await expect(items).toHaveCount(1);
    });

    test('says why the models of a new provider could not be loaded', async ({page}) => {
        await page.route('**/ai_providers/models', (route) => route.fulfill({
            status: 502,
            contentType: 'application/json',
            body: JSON.stringify({
                _status: 'ERR',
                _message: 'The AI provider rejected the credentials (HTTP 401)',
                error_kind: 'auth',
            }),
        }));

        await page.getByTestId('ai-provider-create').getByRole('button').click();

        const newForm = page.getByTestId('list-page--new-item');

        await newForm.getByTestId('gform-input--provider_type').selectOption('openai_compatible');
        await newForm.getByTestId('gform-input--base_url').fill('https://example.test/v1');
        await newForm.getByTestId('gform-input--api_key').fill('wrong-key');
        await newForm.getByTestId('gform-button--load_models').click();

        await expect(newForm.getByTestId('gform-message--default_model'))
            .toHaveText('The AI provider rejected the credentials (HTTP 401)');

        // The default model can still be typed by hand
        await newForm.getByTestId('gform-input--default_model').fill('gpt-4o');
        await expect(newForm.getByTestId('gform-input--default_model')).toHaveValue('gpt-4o');
    });

    test('edits a provider and replaces its stored api key', async ({page}) => {
        const items = page.getByTestId('list-page--items').getByTestId('ai-providers-item');

        const providerId = await new AIProviders(page).createProvider({
            name: 'Local OpenAI',
            baseUrl: 'https://example.test/v1',
            apiKey: 'secret-key',
        });

        await expect(items).toHaveCount(1);

        const firstItem = items.first();

        await firstItem.hover();
        await firstItem.getByTestId('edit').click();

        const form = page.getByTestId('list-page--view-edit');

        // The key is write-only, so the edit form starts empty even though one was set.
        await expect(form.getByTestId('gform-input--api_key')).toHaveValue('');
        await expect(form.getByTestId('gform-alert--api_key_alert')).toBeVisible();

        await form.getByTestId('gform-input--api_key').fill('rotated-key');
        await form.getByTestId('gform-input--name').fill('Renamed provider');
        await form.getByTestId('gform-input--base_url').fill('https://renamed.test/v1');

        const patchRequest = waitForProviderPatch(page, providerId);

        await form.getByTestId('item-view-edit--save').click();

        // Asserted on the request: the server never returns a stored key, so the list cannot show it.
        expect((await patchRequest).postDataJSON().api_key).toBe('rotated-key');

        await expect(firstItem.getByTestId('gform-output--name')).toHaveText('Renamed provider');
        await expect(firstItem.getByTestId('ai-providers-item--base-url'))
            .toHaveText('https://renamed.test/v1');
    });

    test('reports a successful connection test', async ({page}) => {
        const testRequestUrls: Array<string> = [];

        // The provider is unreachable from the test environment, only the client handling is tested.
        await page.route('**/ai_providers/*/test', (route) => {
            testRequestUrls.push(route.request().url());

            return route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({ok: true, models_count: 3}),
            });
        });

        const items = page.getByTestId('list-page--items').getByTestId('ai-providers-item');

        const providerId = await new AIProviders(page).createProvider({
            name: 'Local OpenAI',
            baseUrl: 'https://example.test/v1',
            apiKey: 'secret-key',
        });

        await expect(items).toHaveCount(1);

        const firstItem = items.first();

        await firstItem.hover();
        await firstItem.getByTestId('test-connection').click();

        await expect(
            page.getByTestId('notification--success').filter({hasText: 'Models available: 3'}),
        ).toBeVisible();

        // The row action must test this provider, not another value the row carries.
        expect(testRequestUrls.length).toBeGreaterThan(0);
        expect(testRequestUrls[0]).toContain(`/ai_providers/${providerId}/test`);
    });

    test('reports a failed connection test', async ({page}) => {
        await page.route('**/ai_providers/*/test', (route) => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ok: false, error: 'invalid api key'}),
        }));

        const items = page.getByTestId('list-page--items').getByTestId('ai-providers-item');

        await new AIProviders(page).createProvider({
            name: 'Local OpenAI',
            baseUrl: 'https://example.test/v1',
            apiKey: 'secret-key',
        });
        await expect(items).toHaveCount(1);

        const firstItem = items.first();

        await firstItem.hover();
        await firstItem.getByTestId('test-connection').click();

        await expect(
            page.getByTestId('notification--error').filter({hasText: 'invalid api key'}),
        ).toBeVisible();
    });

    test('offers the models of the provider as the default model', async ({page}) => {
        const modelsRequestUrls: Array<string> = [];

        // The provider is unreachable here, so the picker is fed the answer the backend would relay.
        await page.route('**/ai_providers/*/models', (route) => {
            modelsRequestUrls.push(route.request().url());

            return route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({models: ['gpt-4o-mini', 'gpt-4o']}),
            });
        });

        const items = page.getByTestId('list-page--items').getByTestId('ai-providers-item');

        const providerId = await new AIProviders(page).createProvider({
            name: 'Local OpenAI',
            baseUrl: 'https://example.test/v1',
            apiKey: 'secret-key',
        });

        await expect(items).toHaveCount(1);

        const firstItem = items.first();

        await firstItem.hover();
        await firstItem.getByTestId('edit').click();

        const form = page.getByTestId('list-page--view-edit');
        const defaultModel = form.getByTestId('gform-input--default_model');

        await defaultModel.getByTestId('open-popover').click();

        const popover = page.getByTestId('tree-select-popover');

        await expect(popover.getByTestId('option')).toHaveText(['gpt-4o-mini', 'gpt-4o']);

        // The picker must ask for this provider's models, not another value on the form.
        expect(modelsRequestUrls.length).toBeGreaterThan(0);
        expect(modelsRequestUrls[0]).toContain(`/ai_providers/${providerId}/models`);

        await popover.getByTestId('option').filter({hasText: /^gpt-4o$/}).click();
        await form.getByTestId('item-view-edit--save').click();

        await firstItem.hover();
        await firstItem.getByTestId('edit').click();

        await expect(defaultModel.getByTestId('item')).toHaveText('gpt-4o');
    });

    test('offers every model as the default model, whatever the available models hold', async ({page}) => {
        // The provider is unreachable here, so the pickers are fed the answer the backend would relay.
        await page.route('**/ai_providers/*/models', (route) => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({models: ['gpt-4o-mini', 'gpt-4o', 'o1-mini']}),
        }));

        const items = page.getByTestId('list-page--items').getByTestId('ai-providers-item');

        const providerId = await new AIProviders(page).createProvider({
            name: 'Local OpenAI',
            baseUrl: 'https://example.test/v1',
            apiKey: 'secret-key',
        });

        await expect(items).toHaveCount(1);

        const firstItem = items.first();

        await firstItem.hover();
        await firstItem.getByTestId('edit').click();

        const form = page.getByTestId('list-page--view-edit');
        const availableModels = form.getByTestId('gform-input--available_models');
        const defaultModel = form.getByTestId('gform-input--default_model');
        const popover = page.getByTestId('tree-select-popover');

        for (const model of ['gpt-4o-mini', 'o1-mini']) {
            await availableModels.getByTestId('open-popover').click();
            await popover.getByTestId('option').filter({hasText: new RegExp(`^${model}$`)}).click();
        }

        await expect(availableModels.getByTestId('item')).toHaveText(['gpt-4o-mini', 'o1-mini']);

        await defaultModel.getByTestId('open-popover').click();

        // The shortlist restricts the AI actions, not the fallback the provider hands them, so
        // `gpt-4o` is still on offer here despite being left out of it.
        await expect(popover.getByTestId('option')).toHaveText(['gpt-4o-mini', 'gpt-4o', 'o1-mini']);

        await popover.getByTestId('option').filter({hasText: /^gpt-4o$/}).click();

        const patchRequest = waitForProviderPatch(page, providerId);

        await form.getByTestId('item-view-edit--save').click();

        const payload = (await patchRequest).postDataJSON();

        expect(payload.available_models).toEqual(['gpt-4o-mini', 'o1-mini']);
        expect(payload.default_model).toBe('gpt-4o');

        await firstItem.hover();
        await firstItem.getByTestId('edit').click();

        await expect(availableModels.getByTestId('item')).toHaveText(['gpt-4o-mini', 'o1-mini']);
        await expect(defaultModel.getByTestId('item')).toHaveText('gpt-4o');
    });

    test('requires a default model', async ({page}) => {
        await page.route('**/ai_providers/*/models', (route) => route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({models: ['gpt-4o-mini', 'gpt-4o']}),
        }));

        const writes: Array<string> = [];

        page.on('request', (request) => {
            const {pathname} = new URL(request.url());

            // Listing the models of the provider being typed is a POST too, but writes nothing
            if (['POST', 'PATCH'].includes(request.method()) && pathname.endsWith('/ai_providers')) {
                writes.push(request.method());
            }
        });

        await page.getByTestId('ai-provider-create').getByRole('button').click();

        const newForm = page.getByTestId('list-page--new-item');

        await newForm.getByTestId('gform-input--name').fill('Local OpenAI');
        await newForm.getByTestId('gform-input--provider_type').selectOption('openai_compatible');
        await newForm.getByTestId('gform-input--base_url').fill('https://example.test/v1');
        await newForm.getByTestId('gform-input--api_key').fill('secret-key');
        await newForm.getByTestId('item-view-edit--save').click();

        await expect(newForm.getByText('Field is required')).toBeVisible();
        expect(writes).toEqual([]);

        await newForm.getByTestId('gform-input--default_model').fill('gpt-4o');
        await newForm.getByTestId('item-view-edit--save').click();

        const items = page.getByTestId('list-page--items').getByTestId('ai-providers-item');

        await expect(items).toHaveCount(1);

        await items.first().hover();
        await items.first().getByTestId('edit').click();

        // A required picker offers no way to clear it once a model is stored
        const defaultModel = page.getByTestId('list-page--view-edit').getByTestId('gform-input--default_model');

        await expect(defaultModel.getByTestId('item')).toHaveText('gpt-4o');
        await expect(defaultModel.getByTestId('clear-value')).toHaveCount(0);
    });

    test('keeps editing possible when the models cannot be listed', async ({page}) => {
        await page.route('**/ai_providers/*/models', (route) => route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({_error: {message: 'provider unreachable'}}),
        }));

        const items = page.getByTestId('list-page--items').getByTestId('ai-providers-item');

        const providerId = await new AIProviders(page).createProvider({
            name: 'Local OpenAI',
            baseUrl: 'https://example.test/v1',
            apiKey: 'secret-key',
        });

        await expect(items).toHaveCount(1);

        const firstItem = items.first();

        await firstItem.hover();
        await firstItem.getByTestId('edit').click();

        const form = page.getByTestId('list-page--view-edit');

        await expect(form.getByTestId('gform-message--default_model')).toBeVisible();

        // With the models out of reach the picker becomes a text input, so an id can still be typed.
        await form.getByTestId('gform-input--default_model').fill('hand-typed-model');
        await form.getByTestId('gform-input--name').fill('Renamed provider');

        const patchRequest = waitForProviderPatch(page, providerId);

        await form.getByTestId('item-view-edit--save').click();

        expect((await patchRequest).postDataJSON().default_model).toBe('hand-typed-model');

        await expect(firstItem.getByTestId('gform-output--name')).toHaveText('Renamed provider');
    });

    test('deletes a provider', async ({page}) => {
        const items = page.getByTestId('list-page--items').getByTestId('ai-providers-item');

        await new AIProviders(page).createProvider({
            name: 'Local OpenAI',
            baseUrl: 'https://example.test/v1',
            apiKey: 'secret-key',
        });
        await expect(items).toHaveCount(1);

        const firstItem = items.first();

        await firstItem.hover();
        await firstItem.getByTestId('delete').click();

        await page.getByTestId('confirmation-modal').getByRole('button', {name: 'Delete'}).click();

        await expect(items).toHaveCount(0);
    });
});
