import {test, expect, Page} from '@playwright/test';
import {Authoring} from './page-object-models/authoring';
import {Monitoring} from './page-object-models/monitoring';
import {restoreDatabaseSnapshot} from './utils';
import {
    EDITED_CLOSING_PARAGRAPH,
    HTML_BODY_BLOCKS_HEADLINE,
    editClosingParagraph,
    expectHtmlBodyBlocksRendered,
    getHtmlBodyBlocksMarkup,
} from './scenarios/html-body-blocks';

test.describe('an article whose body holds editor3 blocks only as HTML', () => {
    async function openItem(page: Page): Promise<void> {
        await new Monitoring(page).getArticleLocator(HTML_BODY_BLOCKS_HEADLINE).dblclick();
        await expect(page.getByTestId('authoring-topbar')).toBeVisible();
    }

    // The Story profile allows `embed`, so once saved the item opens from its draft state rather than
    // from the HTML. Only the first open reads the blocks back from HTML.
    test('renders each block and keeps it through a save', async ({page}) => {
        await restoreDatabaseSnapshot({snapshotName: 'html-body-blocks'});

        const authoring = new Authoring(page);
        const body = authoring.fieldContainer('body_html');

        await page.goto('/#/workspace/monitoring');
        await new Monitoring(page).selectDeskOrWorkspace('Sports');
        await openItem(page);

        await expectHtmlBodyBlocksRendered(body);

        await editClosingParagraph(body);

        const {response} = await authoring.saveAndGetRequest();

        for (const markup of getHtmlBodyBlocksMarkup()) {
            expect(response.body_html).toContain(markup);
        }

        await authoring.close();
        await openItem(page);

        await expectHtmlBodyBlocksRendered(body);
        await expect(body).toContainText(EDITED_CLOSING_PARAGRAPH);
    });
});
