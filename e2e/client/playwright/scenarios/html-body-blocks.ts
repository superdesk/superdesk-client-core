import {Locator, expect} from '@playwright/test';
import {getEditor3TextRun} from '../utils/editor3';

/**
 * "HTML body blocks story" in the `html-body-blocks` snapshot. Its `body_html` holds the markup
 * editor3 writes for each atomic block and it has no `fields_meta`, so the editor has to read the
 * blocks back from the HTML.
 */
export const HTML_BODY_BLOCKS_HEADLINE = 'HTML body blocks story';

const CLOSING_PARAGRAPH = 'Closing paragraph of the block story.';

export const EDITED_CLOSING_PARAGRAPH = `${CLOSING_PARAGRAPH} Edited.`;

/** Markup each block is written as, which a save must keep. */
export const HTML_BODY_BLOCKS_MARKUP = [
    '<div class="multi-line-quote">',
    '<thead><tr><th><p>Team</p></th>',
    '<p class="embed-block__description">Embed description text</p>',
    '<!-- EMBED START Image {id: "editor_3"} -->',
    '<div data-custom-block-type="custom-block-1">',
];

/**
 * Asserts that each block renders as the editor3 block the markup was written from. A block that
 * is not read back still shows its text, as plain paragraphs, so each check is on the block's
 * container rather than on its text.
 */
export async function expectHtmlBodyBlocksRendered(body: Locator): Promise<void> {
    const page = body.page();

    // Quotes, tables and custom blocks all render through `TableBlock`, which carries `table-block`.
    const quote = body.getByTestId('table-block').filter({hasText: 'Quoted line with'});

    await expect(quote).toHaveCount(1);
    await expect(quote).toHaveClass(/multi-line-quote/);
    await expect(getEditor3TextRun(quote, 'bold')).toHaveCSS('font-weight', '700');
    await expect(quote.locator('h2').filter({hasText: 'Quote heading'})).toHaveCount(1);

    // The editor renders a header row as the first `td` row of a `table-header` table, not as `th`.
    const table = body.getByTestId('table-block').filter({hasText: 'Team'});

    await expect(table).toHaveCount(1);
    await expect(table).toHaveClass(/table-header/);
    await expect(table.locator('td')).toHaveCount(4);
    await expect(table.locator('tr').first().locator('td').first()).toHaveCSS('font-weight', '500');

    const embed = body.getByTestId('embed-block');

    await expect(embed).toHaveCount(1);
    await expect(embed.locator('iframe')).toHaveAttribute('srcdoc', /Embedded snippet/);
    await expect(embed.locator('iframe')).not.toHaveAttribute('srcdoc', /Embed description text/);
    await expect(embed.getByRole('textbox')).toHaveValue('Embed description text');

    const picture = body.getByTestId('media-block').and(page.locator('[data-test-value="picture"]'));

    await expect(picture).toHaveCount(1);
    await expect(picture.locator('img')).toHaveAttribute('src', /\/api\/upload-raw\/6a763e4b4d252d451595cbf3\.jpg$/);

    // The caption is a Draft.js editor, told apart from the plain `<textarea>` title by contenteditable.
    await expect(picture.getByRole('textbox').and(picture.locator('[contenteditable="true"]')))
        .toHaveText('Minas Tirith at dawn');

    const customBlock = body.getByTestId('custom-block');

    await expect(customBlock).toHaveCount(1);
    await expect(customBlock).toContainText('Custom Block 1');
    await expect(customBlock).toContainText('Custom block text');

    await expect(body).toContainText('Opening paragraph of the block story.');
    await expect(body).not.toContainText('EMBED START');
    await expect(body).not.toContainText('<div');
}

export async function editClosingParagraph(body: Locator): Promise<void> {
    // Selecting and collapsing to the right puts the caret at the end on every platform, End does not on macOS.
    await getEditor3TextRun(body, CLOSING_PARAGRAPH).selectText();
    await body.page().keyboard.press('ArrowRight');
    await body.page().keyboard.type(' Edited.');
    await expect(body).toContainText(EDITED_CLOSING_PARAGRAPH);
}
