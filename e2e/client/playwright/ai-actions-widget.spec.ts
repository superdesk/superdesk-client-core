import {test, expect} from '@playwright/test';
import {AIActionsWidget, openSportsArticle} from './page-object-models/ai-actions-widget';
import {restoreDatabaseSnapshot} from './utils';
import {seedAIActions} from './utils/ai-api';
import {IFakeAIProvider, startFakeAIProvider} from './utils/fake-ai-provider';

const ARTICLE = 'test sports story';

const ANSWERS = [
    'Sports desk wins the championship',
    'Championship goes to the sports desk',
    'A title for the sports desk',
];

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
        await seedAIActions(fakeProvider.baseUrl, fakeProvider.model);
    });

    test('runs a suggestion action and applies an answer to the headline', async ({page}) => {
        const widget = new AIActionsWidget(page);

        await openSportsArticle(page, ARTICLE, 'Edit');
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

    test('keeps the answers when the widget is pinned', async ({page}) => {
        const widget = new AIActionsWidget(page);

        await openSportsArticle(page, ARTICLE, 'Edit');
        await widget.open();
        await widget.runAction('Headline ideas');
        await expect(widget.suggestions).toHaveCount(ANSWERS.length);

        await widget.togglePin();

        await expect(widget.suggestions.getByTestId('ai-actions-suggestion-text')).toHaveText(ANSWERS);

        // unpin, so the pinned widget preference does not leak into later tests
        await widget.togglePin();
    });

    test('does not apply answers to an article opened read-only', async ({page}) => {
        const widget = new AIActionsWidget(page);

        // a published item offers Open; one still in progress only offers Edit
        await openSportsArticle(page, 'Story 5', 'Open', 'Sports desk output');
        await widget.open();
        await widget.runAction('Headline ideas');

        await expect(widget.suggestions).toHaveCount(ANSWERS.length);
        await expect(widget.applyButton(0)).toBeDisabled();
    });
});
