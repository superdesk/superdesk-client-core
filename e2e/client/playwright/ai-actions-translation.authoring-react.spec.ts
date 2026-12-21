import {test, expect, Page} from '@playwright/test';
import {AIActionsWidget, AIFieldsModal, openSportsArticle} from './page-object-models/ai-actions-widget';
import {AuthoringReact} from './page-object-models/authoring-react';
import {getArchiveItem, openArticleId} from './scenarios/authoring-react-article';
import {restoreDatabaseSnapshot} from './utils';
import {createAIAction, createAIProvider} from './utils/ai-api';
import {FAKE_REWRITE_PREFIX, IFakeAIProvider, startFakeAIProvider} from './utils/fake-ai-provider';
import {getStorageState} from './utils/storage-state';

// "test sports story" as the `body-media` snapshot has it: a picture with a caption in the body
const ARTICLE = 'test sports story';
const BODY = 'test sport story body';
const CAPTION = 'A pineapple on a table';
const ALT_TEXT = 'A yellow pineapple';
const TRANSLATED_HEADLINE = `${FAKE_REWRITE_PREFIX}${ARTICLE}`;
const TRANSLATED_BODY = `${FAKE_REWRITE_PREFIX}${BODY}`;
const TRANSLATED_CAPTION = `${FAKE_REWRITE_PREFIX}${CAPTION}`;
const TRANSLATED_ALT_TEXT = `${FAKE_REWRITE_PREFIX}${ALT_TEXT}`;

async function openTranslation(page: Page): Promise<{authoring: AuthoringReact; modal: AIFieldsModal}> {
    const authoring = new AuthoringReact(page);
    const widget = new AIActionsWidget(page);
    const modal = new AIFieldsModal(page);

    await openSportsArticle(page, ARTICLE, 'Edit');
    await authoring.waitUntilOpen();
    await widget.openInAuthoringReact();
    await widget.runAction('Translate');
    await expect(modal.root).toBeVisible();

    return {authoring, modal};
}

async function translateToFrench(page: Page): Promise<{authoring: AuthoringReact; modal: AIFieldsModal}> {
    const {authoring, modal} = await openTranslation(page);

    await modal.translateTo('Français');
    await expect(modal.answer('headline')).toHaveText(TRANSLATED_HEADLINE);
    await expect(modal.answer('body_html')).toContainText(TRANSLATED_BODY);

    return {authoring, modal};
}

function bodyMedia(authoring: AuthoringReact) {
    return authoring.fieldContainer('body_html').getByTestId('media-block');
}

test.describe('AI translation side by side in authoring-react', () => {
    test.use({storageState: getStorageState({}, {authoringReact: true})});

    let fakeProvider: IFakeAIProvider;

    test.beforeAll(async () => {
        fakeProvider = await startFakeAIProvider([]);
    });

    test.afterAll(async () => {
        await fakeProvider.close();
    });

    test.beforeEach(async () => {
        await restoreDatabaseSnapshot({snapshotName: 'body-media'});

        const providerId = await createAIProvider(fakeProvider.baseUrl, fakeProvider.model);

        await createAIAction(providerId, {
            name: 'Translate',
            action_type: 'translation',
            input_fields: ['headline', 'body_html'],
            output_field: 'headline',
        });
    });

    test('translates only once a language is chosen, into that language', async ({page}) => {
        const runs: Array<{language?: string}> = [];

        page.on('request', (request) => {
            if (request.method() === 'POST' && /\/ai_actions\/[^/]+\/run$/.test(request.url())) {
                runs.push(request.postDataJSON());
            }
        });

        const {modal} = await openTranslation(page);

        await expect(modal.originalLanguage).toHaveText('Original: English');
        await expect(modal.languageSelect).toHaveText('To: Choose a language');
        await expect(modal.emptyFields).toHaveCount(2);
        await expect(modal.original('headline')).toContainText(ARTICLE);
        expect(runs).toEqual([]);

        await modal.translateTo('Français');

        await expect(modal.answer('headline')).toHaveText(TRANSLATED_HEADLINE);
        await expect(modal.emptyFields).toHaveCount(0);
        expect(runs.map(({language}) => language)).toEqual(['fr']);
    });

    test('applies the translation, and the saved article keeps the translated picture caption', async ({page}) => {
        const {authoring, modal} = await translateToFrench(page);

        await modal.apply();

        await expect(modal.root).toHaveCount(0);
        await expect(authoring.fieldContainer('headline')).toContainText(TRANSLATED_HEADLINE);
        await expect(authoring.fieldContainer('body_html')).toContainText(TRANSLATED_BODY);
        await expect(bodyMedia(authoring)).toContainText(TRANSLATED_CAPTION);

        await authoring.saveAndGetItem();

        const saved = await getArchiveItem(page, openArticleId(page));

        expect(saved.associations.editor_0.description_text).toBe(TRANSLATED_CAPTION);
        expect(saved.associations.editor_0.alt_text).toBe(TRANSLATED_ALT_TEXT);

        await authoring.closeExpectingNoPrompt();
        await openSportsArticle(page, ARTICLE, 'Edit');
        await authoring.waitUntilOpen();

        await expect(bodyMedia(authoring)).toContainText(TRANSLATED_CAPTION);
    });

    test('creates a translation of the article in the chosen language and opens it', async ({page}) => {
        const {authoring, modal} = await translateToFrench(page);
        const originalId = openArticleId(page);

        await modal.createArticle();

        await expect(modal.root).toHaveCount(0);
        await authoring.waitUntilOpen();
        await expect(authoring.fieldContainer('headline')).toContainText(TRANSLATED_HEADLINE);
        await expect(authoring.fieldContainer('body_html')).toContainText(TRANSLATED_BODY);
        await expect(bodyMedia(authoring)).toContainText(TRANSLATED_CAPTION);

        const translationId = openArticleId(page);

        expect(translationId).not.toBe(originalId);

        const translation = await getArchiveItem(page, translationId);

        expect(translation.translated_from).toBe(originalId);
        expect(translation.language).toBe('fr');
        expect(translation.associations.editor_0.description_text).toBe(TRANSLATED_CAPTION);
    });

    test('saves unsaved changes to the article before creating its translation', async ({page}) => {
        const authoring = new AuthoringReact(page);
        const widget = new AIActionsWidget(page);
        const modal = new AIFieldsModal(page);

        await openSportsArticle(page, ARTICLE, 'Edit');
        await authoring.waitUntilOpen();
        await authoring.input('headline').click();
        await page.keyboard.press('End');
        await page.keyboard.type(' edited');
        await expect(authoring.saveButtonReact).toBeEnabled();

        const originalId = openArticleId(page);

        await widget.openInAuthoringReact();
        await widget.runAction('Translate');
        await modal.translateTo('Français');
        await expect(modal.answer('headline')).toHaveText(`${TRANSLATED_HEADLINE} edited`);

        await modal.createArticle();
        await authoring.unsavedChangesDialog.getByRole('button', {name: 'Save', exact: true}).click();

        await expect(modal.root).toHaveCount(0);
        await authoring.waitUntilOpen();
        await expect.poll(() => openArticleId(page)).not.toBe(originalId);

        const translation = await getArchiveItem(page, openArticleId(page));
        const original = await getArchiveItem(page, originalId);

        expect(translation.translated_from).toBe(originalId);
        expect(original.headline).toBe(`${ARTICLE} edited`);
    });

    test('keeps the answers when the user cancels saving the article', async ({page}) => {
        const authoring = new AuthoringReact(page);
        const widget = new AIActionsWidget(page);
        const modal = new AIFieldsModal(page);

        await openSportsArticle(page, ARTICLE, 'Edit');
        await authoring.waitUntilOpen();
        await authoring.input('headline').click();
        await page.keyboard.press('End');
        await page.keyboard.type(' edited');

        const originalId = openArticleId(page);

        await widget.openInAuthoringReact();
        await widget.runAction('Translate');
        await modal.translateTo('Français');
        await expect(modal.answer('headline')).toHaveText(`${TRANSLATED_HEADLINE} edited`);

        await modal.createArticle();
        await authoring.unsavedChangesDialog.getByRole('button', {name: 'Cancel', exact: true}).click();

        await expect(authoring.unsavedChangesDialog).toHaveCount(0);
        await expect(modal.answer('headline')).toHaveText(`${TRANSLATED_HEADLINE} edited`);
        expect(openArticleId(page)).toBe(originalId);
        expect((await getArchiveItem(page, originalId)).headline).toBe(ARTICLE);
    });

    test('closes on Cancel without changing the article', async ({page}) => {
        const {authoring, modal} = await translateToFrench(page);

        await modal.cancel();

        await expect(modal.root).toHaveCount(0);
        await expect(authoring.fieldContainer('headline')).toContainText(ARTICLE);
        await expect(authoring.fieldContainer('headline')).not.toContainText(FAKE_REWRITE_PREFIX);
        await expect(authoring.fieldContainer('body_html')).not.toContainText(FAKE_REWRITE_PREFIX);
        await expect(bodyMedia(authoring)).toContainText(CAPTION);
        await expect(authoring.saveButtonReact).toBeDisabled();
    });
});
