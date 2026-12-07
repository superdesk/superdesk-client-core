import {test, expect} from '@playwright/test';
import {restoreDatabaseSnapshot} from './utils';
import {AIProviders} from './page-object-models/ai-providers';
import {EditorialActions} from './page-object-models/ai-studio';

test.describe('AI Studio editorial actions', () => {
    test.beforeEach(async ({page}) => {
        await restoreDatabaseSnapshot();

        const providers = new AIProviders(page);

        await providers.open();
        await providers.createProvider({
            name: 'Local OpenAI',
            baseUrl: 'https://example.test/v1',
            apiKey: 'secret-key',
            defaultModel: 'gpt-4o-mini',
        });
    });

    test('creates, renames, filters and deletes a suggestion action', async ({page}) => {
        const actions = new EditorialActions(page);

        await actions.open();
        await expect(actions.items).toHaveCount(0);

        await actions.startNew('suggestion');

        const editor = actions.editor;

        await editor.getByTestId('ai-action-name').fill('Headline ideas');
        await actions.addInputField('Body HTML');
        await editor.getByTestId('ai-action-output-field').selectOption({label: 'Headline'});
        await editor.getByTestId('ai-action-max-characters').fill('120');

        await actions.openTab('AI Settings');
        await editor.getByTestId('ai-action-provider').selectOption({label: 'Local OpenAI'});
        await editor.getByTestId('ai-action-extra-instructions').fill('Write in British English.');

        await actions.save();

        await expect(actions.items).toHaveCount(1);
        await expect(actions.item('Headline ideas')).toContainText('Max. characters: 120');

        await actions.openTab('Configuration');
        await editor.getByTestId('ai-action-name').fill('Headline options');
        await actions.save();

        await expect(actions.item('Headline options')).toBeVisible();
        await expect(actions.item('Headline ideas')).toHaveCount(0);

        await actions.filterBy('Summaries');
        await expect(actions.items).toHaveCount(0);

        await actions.filterBy('All');
        await expect(actions.items).toHaveCount(1);

        await actions.delete('Headline options');

        await expect(actions.items).toHaveCount(0);
        await expect(page.getByText('No editorial actions yet')).toBeVisible();
    });

    test('creates a translation action, finds it under Translations and edits it', async ({page}) => {
        const actions = new EditorialActions(page);

        await actions.open();
        await actions.startNew('translation');

        const editor = actions.editor;

        await expect(editor.getByTestId('ai-action-output-field')).toHaveCount(0);
        await expect(editor.getByTestId('ai-action-output-note')).toContainText('translated in place');

        await editor.getByTestId('ai-action-name').fill('Translate');
        await actions.addInputField('Body HTML');

        await actions.openTab('AI Settings');
        await editor.getByTestId('ai-action-provider').selectOption({label: 'Local OpenAI'});

        const created = await actions.save();

        expect(created.status()).toBe(201);
        // The server ignores the output field of a translation but requires it
        expect(created.request().postDataJSON()).toMatchObject({
            action_type: 'translation',
            input_fields: ['body_html'],
            output_field: 'body_html',
        });

        await editor.getByTestId('ai-action-cancel').click();
        await expect(editor).toHaveCount(0);

        await actions.filterBy('Suggestions');
        await expect(actions.items).toHaveCount(0);

        await actions.filterBy('Translations');
        await expect(actions.items).toHaveCount(1);

        await actions.edit('Translate');
        await editor.getByTestId('ai-action-max-characters').fill('3000');

        const updated = await actions.save();

        expect(updated.status()).toBe(200);
        await expect(actions.item('Translate')).toContainText('Max. characters: 3000');
    });
});
