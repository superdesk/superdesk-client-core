import {test, expect, Page} from '@playwright/test';
import {restoreDatabaseSnapshot} from './utils';
import {EditorialActions} from './page-object-models/ai-studio';
import {AIProviders} from './page-object-models/ai-providers';

function getTab(page: Page, name: string) {
    return page.getByTestId('ai-studio-page-tabs').getByRole('tab', {name});
}

function getDiscardPrompt(page: Page) {
    return page.getByTestId('confirmation-modal');
}

test.describe('AI Studio tabs', () => {
    test('switches between the editorial actions and the AI providers', async ({page}) => {
        await page.goto('/#/ai-studio');

        const tabs = page.getByTestId('ai-studio-page-tabs');

        await expect(page.getByTestId('ai-studio-editorial-actions')).toBeVisible();
        await expect(tabs.getByRole('tab', {name: 'Editorial Actions'})).toHaveAttribute('aria-selected', 'true');

        await tabs.getByRole('tab', {name: 'AI Providers'}).click();

        await expect(page).toHaveURL(/#\/ai-studio\/providers$/);
        await expect(page.getByTestId('ai-studio-providers').getByTestId('ai-providers-page')).toBeVisible();
        await expect(page.getByTestId('ai-studio-editorial-actions')).toHaveCount(0);
        await expect(tabs.getByRole('tab', {name: 'AI Providers'})).toHaveAttribute('aria-selected', 'true');

        await tabs.getByRole('tab', {name: 'Editorial Actions'}).click();

        await expect(page).toHaveURL(/#\/ai-studio\/editorial-actions$/);
        await expect(page.getByTestId('ai-studio-editorial-actions')).toBeVisible();
    });

    test('opens the AI providers tab from the old settings link', async ({page}) => {
        await page.goto('/#/settings/ai-providers');

        await expect(page).toHaveURL(/#\/ai-studio\/providers$/);
        await expect(page.getByTestId('ai-studio-providers').getByTestId('ai-providers-page')).toBeVisible();
        await expect(
            page.getByTestId('ai-studio-page-tabs').getByRole('tab', {name: 'AI Providers'}),
        ).toHaveAttribute('aria-selected', 'true');
    });

    test.describe('with unsaved changes', () => {
        test.beforeEach(async () => {
            await restoreDatabaseSnapshot();
        });

        test('asks before leaving an action being edited', async ({page}) => {
            const editorialActions = new EditorialActions(page);

            await editorialActions.open();
            await editorialActions.startNew('suggestion');
            await editorialActions.editor.getByTestId('ai-action-name').fill('Unsaved action');

            await getTab(page, 'AI Providers').click();
            await getDiscardPrompt(page).getByRole('button', {name: 'Cancel'}).click();

            await expect(page).toHaveURL(/#\/ai-studio\/editorial-actions$/);
            await expect(getTab(page, 'Editorial Actions')).toHaveAttribute('aria-selected', 'true');
            await expect(editorialActions.editor).toBeVisible();

            await getTab(page, 'AI Providers').click();
            await getDiscardPrompt(page).getByTestId('confirmation-modal--confirm').click();

            await expect(page).toHaveURL(/#\/ai-studio\/providers$/);
            await expect(page.getByTestId('ai-studio-providers')).toBeVisible();
        });

        test('asks before leaving a provider being created', async ({page}) => {
            await page.goto('/#/ai-studio/providers');
            await page.getByTestId('list-page--add-item').click();
            await page.getByTestId('list-page--new-item').getByTestId('gform-input--name').fill('Unsaved provider');

            await getTab(page, 'Editorial Actions').click();
            await getDiscardPrompt(page).getByRole('button', {name: 'Cancel'}).click();

            await expect(page).toHaveURL(/#\/ai-studio\/providers$/);
            await expect(getTab(page, 'AI Providers')).toHaveAttribute('aria-selected', 'true');
            await expect(page.getByTestId('list-page--new-item')).toBeVisible();

            await getTab(page, 'Editorial Actions').click();
            await getDiscardPrompt(page).getByTestId('confirmation-modal--confirm').click();

            await expect(page).toHaveURL(/#\/ai-studio\/editorial-actions$/);
            await expect(page.getByTestId('ai-studio-editorial-actions')).toBeVisible();
        });

        test('asks before leaving a provider being edited', async ({page}) => {
            const providers = new AIProviders(page);

            await providers.open();
            await providers.createProvider({name: 'Local OpenAI', baseUrl: 'https://example.test/v1', apiKey: 'key'});

            const item = page.getByTestId('list-page--items').getByTestId('ai-providers-item').first();

            await item.hover();
            await item.getByTestId('edit').click();
            await page.getByTestId('list-page--view-edit').getByTestId('gform-input--name').fill('Renamed provider');

            await getTab(page, 'Editorial Actions').click();
            await expect(getDiscardPrompt(page)).toBeVisible();
            await getDiscardPrompt(page).getByRole('button', {name: 'Cancel'}).click();

            await expect(page).toHaveURL(/#\/ai-studio\/providers$/);
            await expect(page.getByTestId('list-page--view-edit')).toBeVisible();
        });

        test('switches at once when nothing was changed', async ({page}) => {
            await page.goto('/#/ai-studio/providers');
            await page.getByTestId('list-page--add-item').click();

            await getTab(page, 'Editorial Actions').click();

            await expect(page).toHaveURL(/#\/ai-studio\/editorial-actions$/);
            await expect(getDiscardPrompt(page)).toHaveCount(0);
        });
    });
});
