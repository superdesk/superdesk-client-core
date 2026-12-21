import {test, expect} from '@playwright/test';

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
});
