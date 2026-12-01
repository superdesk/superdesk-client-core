import {test, expect, Page} from '@playwright/test';
import {Monitoring} from './page-object-models/monitoring';
import {AIActionsWidget} from './page-object-models/ai-actions-widget';
import {restoreDatabaseSnapshot} from './utils';
import {createAIAction, createAIProvider} from './utils/ai-api';
import {IFakeAIProvider, startFakeAIProvider} from './utils/fake-ai-provider';

const ARTICLE = 'test sports story';

const ANSWERS = [
    'Sports desk wins the championship',
    'Championship goes to the sports desk',
    'A title for the sports desk',
];

async function openArticleForEditing(page: Page): Promise<void> {
    const monitoring = new Monitoring(page);

    await page.goto('/#/workspace/monitoring');
    await monitoring.selectDeskOrWorkspace('Sports');

    const workingStage = page.getByTestId('monitoring-group')
        .and(page.locator('[data-test-value="Sports / Working Stage"]'));

    await monitoring.executeActionOnMonitoringItem(
        workingStage.getByTestId('article-item').filter({hasText: ARTICLE}),
        'Edit',
    );
}

test.describe('AI Actions widget', () => {
    let fakeProvider: IFakeAIProvider;

    test.beforeAll(async () => {
        fakeProvider = await startFakeAIProvider(ANSWERS);
    });

    test.afterAll(async () => {
        await fakeProvider.close();
    });

    test.beforeEach(async () => {
        await restoreDatabaseSnapshot();

        const providerId = await createAIProvider(fakeProvider.baseUrl, fakeProvider.model);

        await createAIAction(providerId, {
            name: 'Headline ideas',
            action_type: 'suggestion',
            input_fields: ['body_html'],
            output_field: 'headline',
            suggestions_count: 3,
        });
        await createAIAction(providerId, {
            name: 'Abstract summary',
            action_type: 'summary',
            input_fields: ['body_html'],
            output_field: 'abstract',
        });
    });

    test('runs a suggestion action and applies an answer to the headline', async ({page}) => {
        const widget = new AIActionsWidget(page);

        await openArticleForEditing(page);
        await widget.open();

        await expect(widget.groups).toHaveCount(2);
        await expect(widget.group('suggestion')).toContainText('Suggestions');
        await expect(widget.group('suggestion').getByTestId('ai-actions-action')).toHaveCount(1);
        await expect(widget.group('summary')).toContainText('Summaries');
        await expect(widget.group('summary').getByTestId('ai-actions-action')).toHaveCount(1);

        await widget.runAction('Headline ideas');

        await expect(widget.suggestions.getByTestId('ai-actions-suggestion-text')).toHaveText(ANSWERS);

        await widget.apply(0);

        await expect(page.getByTestId('field--headline').getByRole('textbox')).toHaveText(ANSWERS[0]);
    });
});
