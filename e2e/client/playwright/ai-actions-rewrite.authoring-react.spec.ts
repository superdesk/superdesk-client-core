import {test, expect, Page} from '@playwright/test';
import {AIActionsWidget, AIFieldsModal, openSportsArticle} from './page-object-models/ai-actions-widget';
import {AuthoringReact} from './page-object-models/authoring-react';
import {getArchiveItem, openArticleId} from './scenarios/authoring-react-article';
import {restoreDatabaseSnapshot} from './utils';
import {createAIAction, createAIProvider} from './utils/ai-api';
import {FAKE_REWRITE_PREFIX, IFakeAIProvider, startFakeAIProvider} from './utils/fake-ai-provider';
import {getStorageState} from './utils/storage-state';

const ARTICLE = 'test sports story';
const BODY = 'test sport story body';
const REWRITTEN_HEADLINE = `${FAKE_REWRITE_PREFIX}${ARTICLE}`;
const REWRITTEN_BODY = `${FAKE_REWRITE_PREFIX}${BODY}`;

async function openRewrite(page: Page): Promise<{authoring: AuthoringReact; modal: AIFieldsModal}> {
    const authoring = new AuthoringReact(page);
    const widget = new AIActionsWidget(page);
    const modal = new AIFieldsModal(page);

    await openSportsArticle(page, ARTICLE, 'Edit');
    await authoring.waitUntilOpen();
    await widget.openInAuthoringReact();
    await widget.runAction('Rewrite');

    await expect(modal.answer('headline')).toHaveText(REWRITTEN_HEADLINE);

    return {authoring, modal};
}

test.describe('AI rewrite side by side in authoring-react', () => {
    test.use({storageState: getStorageState({}, {authoringReact: true})});

    let fakeProvider: IFakeAIProvider;

    test.beforeAll(async () => {
        fakeProvider = await startFakeAIProvider([]);
    });

    test.afterAll(async () => {
        await fakeProvider.close();
    });

    test.beforeEach(async () => {
        await restoreDatabaseSnapshot();

        const providerId = await createAIProvider(fakeProvider.baseUrl, fakeProvider.model);

        await createAIAction(providerId, {
            name: 'Rewrite',
            action_type: 'rewrite',
            input_fields: ['headline', 'body_html'],
            output_field: 'headline',
        });
    });

    // the article has saved editor state for both fields, which the applied text has to replace
    test('shows the original next to the rewrite and applies the headline and the body', async ({page}) => {
        const {authoring, modal} = await openRewrite(page);

        await expect(modal.original('headline')).toContainText(ARTICLE);
        await expect(modal.original('body_html')).toContainText(BODY);
        await expect(modal.answer('body_html')).toHaveText(REWRITTEN_BODY);

        await modal.apply();

        await expect(modal.root).toHaveCount(0);
        await expect(authoring.fieldContainer('headline')).toContainText(REWRITTEN_HEADLINE);
        await expect(authoring.fieldContainer('body_html')).toContainText(REWRITTEN_BODY);
        await expect(authoring.saveButtonReact).toBeEnabled();
    });

    test('creates a new article with the rewrite and opens it', async ({page}) => {
        const {authoring, modal} = await openRewrite(page);
        const originalId = openArticleId(page);

        await modal.createArticle();

        await expect(modal.root).toHaveCount(0);
        await authoring.waitUntilOpen();
        await expect(authoring.fieldContainer('headline')).toContainText(REWRITTEN_HEADLINE);
        await expect(authoring.fieldContainer('body_html')).toContainText(REWRITTEN_BODY);
        expect(openArticleId(page)).not.toBe(originalId);
    });

    test('creates an update of the article with the rewrite and opens it', async ({page}) => {
        const {authoring, modal} = await openRewrite(page);
        const originalId = openArticleId(page);

        await modal.createUpdate();

        await expect(modal.root).toHaveCount(0);
        await authoring.waitUntilOpen();
        await expect(authoring.fieldContainer('headline')).toContainText(REWRITTEN_HEADLINE);
        await expect(authoring.fieldContainer('body_html')).toContainText(REWRITTEN_BODY);

        const updateId = openArticleId(page);

        expect(updateId).not.toBe(originalId);
        expect((await getArchiveItem(page, updateId)).rewrite_of).toBe(originalId);
    });

    test('creates a linked duplicate of the article with the rewrite and opens it', async ({page}) => {
        const {authoring, modal} = await openRewrite(page);
        const originalId = openArticleId(page);

        await modal.createDuplicate();

        await expect(modal.root).toHaveCount(0);
        await authoring.waitUntilOpen();
        await expect(authoring.fieldContainer('headline')).toContainText(REWRITTEN_HEADLINE);
        await expect(authoring.fieldContainer('body_html')).toContainText(REWRITTEN_BODY);

        const duplicateId = openArticleId(page);
        const duplicate = await getArchiveItem(page, duplicateId);

        expect(duplicateId).not.toBe(originalId);
        expect(duplicate.original_id).toBe(originalId);
        expect(duplicate.rewrite_of).toBeUndefined();
    });

    test('explains Create duplicate and Create update in a tooltip', async ({page}) => {
        const {modal} = await openRewrite(page);

        await modal.createDuplicateButton.hover();
        await expect(page.getByText('Create a linked copy with the AI text')).toBeVisible();

        await modal.createUpdateButton.hover();
        await expect(page.getByText('Create the next update of this story with the AI text')).toBeVisible();
    });

    test('closes on Cancel without changing the article', async ({page}) => {
        const {authoring, modal} = await openRewrite(page);

        await modal.cancel();

        await expect(modal.root).toHaveCount(0);
        await expect(authoring.fieldContainer('headline')).toContainText(ARTICLE);
        await expect(authoring.fieldContainer('headline')).not.toContainText(FAKE_REWRITE_PREFIX);
        await expect(authoring.fieldContainer('body_html')).not.toContainText(FAKE_REWRITE_PREFIX);
        await expect(authoring.saveButtonReact).toBeDisabled();
    });
});
