import {test, expect, Page} from '@playwright/test';
import {AIActionsWidget, AIFieldsModal, openSportsArticle} from './page-object-models/ai-actions-widget';
import {AuthoringReact} from './page-object-models/authoring-react';
import {getArchiveItem, openArticleId} from './scenarios/authoring-react-article';
import {
    HTML_BODY_BLOCKS_HEADLINE,
    HTML_BODY_BLOCKS_TEXTS,
    IHtmlBodyBlocksTexts,
    expectHtmlBodyBlocksRendered,
    getHtmlBodyBlocksMarkup,
} from './scenarios/html-body-blocks';
import {restoreDatabaseSnapshot} from './utils';
import {createAIAction, createAIProvider} from './utils/ai-api';
import {FAKE_REWRITE_PREFIX, IFakeAIProvider, startFakeAIProvider} from './utils/fake-ai-provider';
import {getStorageState} from './utils/storage-state';

// a rewrite leaves the embed and picture captions alone: only a translation sends them to the provider
const REWRITTEN: IHtmlBodyBlocksTexts = {...HTML_BODY_BLOCKS_TEXTS, paragraphPrefix: FAKE_REWRITE_PREFIX};

const TRANSLATED: IHtmlBodyBlocksTexts = {
    paragraphPrefix: FAKE_REWRITE_PREFIX,
    embedDescription: `${FAKE_REWRITE_PREFIX}${HTML_BODY_BLOCKS_TEXTS.embedDescription}`,
    pictureCaption: `${FAKE_REWRITE_PREFIX}${HTML_BODY_BLOCKS_TEXTS.pictureCaption}`,
};

const REWRITTEN_HEADLINE = `${FAKE_REWRITE_PREFIX}${HTML_BODY_BLOCKS_HEADLINE}`;

async function runAction(
    page: Page,
    action: 'Rewrite' | 'Translate',
): Promise<{authoring: AuthoringReact; modal: AIFieldsModal}> {
    const authoring = new AuthoringReact(page);
    const widget = new AIActionsWidget(page);
    const modal = new AIFieldsModal(page);

    await openSportsArticle(page, HTML_BODY_BLOCKS_HEADLINE, 'Edit');
    await authoring.waitUntilOpen();
    await widget.openInAuthoringReact();
    await widget.runAction(action);

    if (action === 'Translate') {
        await modal.translateTo('Français');
    }

    await expect(modal.answer('headline')).toHaveText(REWRITTEN_HEADLINE);

    return {authoring, modal};
}

test.describe('AI rewrite and translation keep the editor3 blocks of the body (authoring-react)', () => {
    test.use({storageState: getStorageState({}, {authoringReact: true})});

    let fakeProvider: IFakeAIProvider;

    test.beforeAll(async () => {
        fakeProvider = await startFakeAIProvider([]);
    });

    test.afterAll(async () => {
        await fakeProvider.close();
    });

    test.beforeEach(async () => {
        await restoreDatabaseSnapshot({snapshotName: 'html-body-blocks'});

        const providerId = await createAIProvider(fakeProvider.baseUrl, fakeProvider.model);

        await createAIAction(providerId, {
            name: 'Rewrite',
            action_type: 'rewrite',
            input_fields: ['headline', 'body_html'],
            output_field: 'headline',
        });
        await createAIAction(providerId, {
            name: 'Translate',
            action_type: 'translation',
            input_fields: ['headline', 'body_html'],
            output_field: 'headline',
        });
    });

    test('applies a rewrite and keeps each block of the body through a save', async ({page}) => {
        const {authoring, modal} = await runAction(page, 'Rewrite');
        const body = authoring.fieldContainer('body_html');

        await modal.apply();

        await expect(modal.root).toHaveCount(0);
        await expectHtmlBodyBlocksRendered(body, REWRITTEN);

        const saved = await authoring.saveAndGetItem();

        for (const markup of getHtmlBodyBlocksMarkup(REWRITTEN)) {
            expect(saved.body_html).toContain(markup);
        }
    });

    test('creates an article from a rewrite with each block of the body', async ({page}) => {
        const {authoring, modal} = await runAction(page, 'Rewrite');
        const originalId = openArticleId(page);

        await modal.createArticle();

        await expect(modal.root).toHaveCount(0);
        await authoring.waitUntilOpen();
        await expect(authoring.fieldContainer('headline')).toContainText(REWRITTEN_HEADLINE);
        expect(openArticleId(page)).not.toBe(originalId);
        await expectHtmlBodyBlocksRendered(authoring.fieldContainer('body_html'), REWRITTEN);
    });

    test('creates an update from a rewrite with each block of the body', async ({page}) => {
        const {authoring, modal} = await runAction(page, 'Rewrite');
        const originalId = openArticleId(page);

        await modal.createUpdate();

        await expect(modal.root).toHaveCount(0);
        await authoring.waitUntilOpen();
        await expect(authoring.fieldContainer('headline')).toContainText(REWRITTEN_HEADLINE);

        const updateId = openArticleId(page);

        expect(updateId).not.toBe(originalId);
        expect((await getArchiveItem(page, updateId)).rewrite_of).toBe(originalId);
        await expectHtmlBodyBlocksRendered(authoring.fieldContainer('body_html'), REWRITTEN);
    });

    test('applies a translation with translated captions and keeps each block through a save', async ({page}) => {
        const {authoring, modal} = await runAction(page, 'Translate');
        const body = authoring.fieldContainer('body_html');

        await modal.apply();

        await expect(modal.root).toHaveCount(0);
        await expectHtmlBodyBlocksRendered(body, TRANSLATED);

        const saved = await authoring.saveAndGetItem();

        for (const markup of getHtmlBodyBlocksMarkup(TRANSLATED)) {
            expect(saved.body_html).toContain(markup);
        }

        expect(saved.associations.editor_3.description_text).toBe(TRANSLATED.pictureCaption);
    });

    test('creates a translation with each block of the body and translated captions', async ({page}) => {
        const {authoring, modal} = await runAction(page, 'Translate');
        const originalId = openArticleId(page);

        await modal.createArticle();

        await expect(modal.root).toHaveCount(0);
        await authoring.waitUntilOpen();
        await expect(authoring.fieldContainer('headline')).toContainText(REWRITTEN_HEADLINE);

        const translationId = openArticleId(page);

        expect(translationId).not.toBe(originalId);
        expect((await getArchiveItem(page, translationId)).translated_from).toBe(originalId);
        await expectHtmlBodyBlocksRendered(authoring.fieldContainer('body_html'), TRANSLATED);
    });
});
