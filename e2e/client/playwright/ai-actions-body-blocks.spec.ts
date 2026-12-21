import {test, expect, Page} from '@playwright/test';
import {AIActionsWidget, AIFieldsModal, openSportsArticle} from './page-object-models/ai-actions-widget';
import {Authoring} from './page-object-models/authoring';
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

// a rewrite leaves the embed and picture captions alone: only a translation sends them to the provider
const REWRITTEN: IHtmlBodyBlocksTexts = {...HTML_BODY_BLOCKS_TEXTS, paragraphPrefix: FAKE_REWRITE_PREFIX};

const TRANSLATED: IHtmlBodyBlocksTexts = {
    paragraphPrefix: FAKE_REWRITE_PREFIX,
    embedDescription: `${FAKE_REWRITE_PREFIX}${HTML_BODY_BLOCKS_TEXTS.embedDescription}`,
    pictureCaption: `${FAKE_REWRITE_PREFIX}${HTML_BODY_BLOCKS_TEXTS.pictureCaption}`,
};

async function applyAction(page: Page, action: 'Rewrite' | 'Translate'): Promise<Authoring> {
    const authoring = new Authoring(page);
    const widget = new AIActionsWidget(page);
    const modal = new AIFieldsModal(page);

    await openSportsArticle(page, HTML_BODY_BLOCKS_HEADLINE, 'Edit');
    await widget.open();
    await widget.runAction(action);

    if (action === 'Translate') {
        await modal.translateTo('Français');
    }

    await expect(modal.answer('headline')).toHaveText(`${FAKE_REWRITE_PREFIX}${HTML_BODY_BLOCKS_HEADLINE}`);
    await modal.apply();
    await expect(modal.root).toHaveCount(0);

    return authoring;
}

test.describe('AI rewrite and translation keep the editor3 blocks of the body', () => {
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
        const authoring = await applyAction(page, 'Rewrite');

        await expectHtmlBodyBlocksRendered(authoring.fieldContainer('body_html'), REWRITTEN);

        const {response} = await authoring.saveAndGetRequest();

        for (const markup of getHtmlBodyBlocksMarkup(REWRITTEN)) {
            expect(response.body_html).toContain(markup);
        }
    });

    test('applies a translation with translated captions and keeps each block through a save', async ({page}) => {
        const authoring = await applyAction(page, 'Translate');

        await expectHtmlBodyBlocksRendered(authoring.fieldContainer('body_html'), TRANSLATED);

        const {response} = await authoring.saveAndGetRequest();

        for (const markup of getHtmlBodyBlocksMarkup(TRANSLATED)) {
            expect(response.body_html).toContain(markup);
        }

        expect(response.associations.editor_3.description_text).toBe(TRANSLATED.pictureCaption);
    });
});
