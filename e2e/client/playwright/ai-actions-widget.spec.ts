import {test, expect} from '@playwright/test';
import {AIActionsWidget, AIFieldsModal, openSportsArticle} from './page-object-models/ai-actions-widget';
import {Authoring} from './page-object-models/authoring';
import {getArchiveItem, openArticleId} from './scenarios/authoring-react-article';
import {restoreDatabaseSnapshot} from './utils';
import {createAIAction, seedAIActions} from './utils/ai-api';
import {FAKE_REWRITE_PREFIX, IFakeAIProvider, startFakeAIProvider} from './utils/fake-ai-provider';

const ARTICLE = 'test sports story';

const ANSWERS = [
    'Sports desk wins the championship',
    'Championship goes to the sports desk',
    'A title for the sports desk',
];

test.describe('AI Actions widget', () => {
    let fakeProvider: IFakeAIProvider;
    let providerId: string;

    test.beforeAll(async () => {
        fakeProvider = await startFakeAIProvider(ANSWERS);
    });

    test.afterAll(async () => {
        await fakeProvider.close();
    });

    test.beforeEach(async () => {
        await restoreDatabaseSnapshot();
        providerId = await seedAIActions(fakeProvider.baseUrl, fakeProvider.model);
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

    test('shows actions with short names two per row', async ({page}) => {
        const widget = new AIActionsWidget(page);

        await createAIAction(providerId, {
            name: 'Kicker',
            action_type: 'suggestion',
            input_fields: ['body_html'],
            output_field: 'headline',
        });

        await openSportsArticle(page, ARTICLE, 'Edit');
        await widget.open();

        const first = await widget.action('Headline ideas').getByRole('button').boundingBox();
        const second = await widget.action('Kicker').getByRole('button').boundingBox();

        if (first == null || second == null) {
            throw new Error('the action cards are not laid out');
        }

        expect(second.y).toBe(first.y);
        expect(second.x).toBeGreaterThan(first.x);
    });

    test('applies a rewrite to the headline and the body', async ({page}) => {
        const widget = new AIActionsWidget(page);
        const modal = new AIFieldsModal(page);
        const authoring = new Authoring(page);

        await createAIAction(providerId, {
            name: 'Rewrite',
            action_type: 'rewrite',
            input_fields: ['headline', 'body_html'],
            output_field: 'headline',
        });

        await openSportsArticle(page, ARTICLE, 'Edit');
        await widget.open();
        await widget.runAction('Rewrite');

        await expect(modal.answer('headline')).toHaveText(`${FAKE_REWRITE_PREFIX}${ARTICLE}`);

        await modal.apply();

        await expect(modal.root).toHaveCount(0);
        await expect(page.getByTestId('field--headline').getByRole('textbox'))
            .toHaveText(`${FAKE_REWRITE_PREFIX}${ARTICLE}`);
        await expect(authoring.fieldContainer('body_html'))
            .toContainText(`${FAKE_REWRITE_PREFIX}test sport story body`);
        await expect(authoring.saveButton()).toBeEnabled();
    });

    test('saves unsaved changes to the article before creating its translation', async ({page}) => {
        const widget = new AIActionsWidget(page);
        const modal = new AIFieldsModal(page);
        const authoring = new Authoring(page);

        await createAIAction(providerId, {
            name: 'Translate',
            action_type: 'translation',
            input_fields: ['headline', 'body_html'],
            output_field: 'headline',
        });

        await openSportsArticle(page, ARTICLE, 'Edit');
        await page.getByTestId('authoring').getByTestId('field--headline').getByRole('textbox')
            .fill('edited');
        await expect(authoring.saveButton()).toBeEnabled();

        const originalId = openArticleId(page);

        await widget.open();
        await widget.runAction('Translate');
        await modal.translateTo('Français');
        await expect(modal.answer('headline')).toContainText(FAKE_REWRITE_PREFIX);

        await modal.createArticle();
        await page.getByTestId('unsaved-changes-dialog').getByRole('button', {name: 'Save', exact: true}).click();

        await expect(modal.root).toHaveCount(0);
        await expect.poll(() => openArticleId(page)).not.toBe(originalId);

        const translation = await getArchiveItem(page, openArticleId(page));
        const original = await getArchiveItem(page, originalId);

        expect(translation.translated_from).toBe(originalId);

        // \`fill\` on angular's editor3 may put the text before the old headline rather than replace it
        expect(original.headline).toContain('edited');
    });

    test('saves unsaved changes to the article before creating a duplicate of it', async ({page}) => {
        const widget = new AIActionsWidget(page);
        const modal = new AIFieldsModal(page);
        const authoring = new Authoring(page);

        await createAIAction(providerId, {
            name: 'Rewrite',
            action_type: 'rewrite',
            input_fields: ['headline', 'body_html'],
            output_field: 'headline',
        });

        await openSportsArticle(page, ARTICLE, 'Edit');
        await page.getByTestId('authoring').getByTestId('field--headline').getByRole('textbox')
            .fill('edited');
        await expect(authoring.saveButton()).toBeEnabled();

        const originalId = openArticleId(page);

        await widget.open();
        await widget.runAction('Rewrite');
        await expect(modal.answer('headline')).toContainText(FAKE_REWRITE_PREFIX);

        await modal.createDuplicate();
        await page.getByTestId('unsaved-changes-dialog').getByRole('button', {name: 'Save', exact: true}).click();

        await expect(modal.root).toHaveCount(0);
        await expect.poll(() => openArticleId(page)).not.toBe(originalId);

        const duplicate = await getArchiveItem(page, openArticleId(page));
        const original = await getArchiveItem(page, originalId);

        expect(duplicate.original_id).toBe(originalId);
        expect(duplicate.headline).toContain(FAKE_REWRITE_PREFIX);
        expect(original.headline).toContain('edited');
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
