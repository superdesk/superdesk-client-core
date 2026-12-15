import {ContentState, convertFromRaw, convertToRaw, RawDraftContentState} from 'draft-js';
import {OrderedMap} from 'immutable';
import {sdApi} from 'api';
import {IVocabulary} from 'superdesk-api';
import {CustomEditor3Entity} from 'core/editor3/constants';
import {createBlockAndContent} from '../../components/tests/utils';
import {editor3StateToHtml} from '../to-html/editor3StateToHtml';
import {getContentStateFromHtml} from '../from-html';

function rawText(text: string): RawDraftContentState {
    return convertToRaw(ContentState.createFromText(text));
}

const quotedCell: RawDraftContentState = {
    blocks: [
        {
            key: 'q1',
            text: 'Quoted text',
            type: 'unstyled',
            depth: 0,
            inlineStyleRanges: [{offset: 7, length: 4, style: 'BOLD'}],
            entityRanges: [],
            data: {},
        },
        {key: 'q2', text: 'Heading', type: 'header-two', depth: 0, inlineStyleRanges: [], entityRanges: [], data: {}},
    ],
    entityMap: {},
};

function stateWith(type: CustomEditor3Entity, data: object): ContentState {
    return createBlockAndContent(type, data).contentState;
}

/**
 * Writes the state to HTML, reads it back, and writes it again.
 */
function roundTrip(contentState: ContentState, associations: object = {}) {
    const html = editor3StateToHtml(contentState);
    const read = getContentStateFromHtml(html, associations);

    return {html, read, htmlAgain: editor3StateToHtml(read)};
}

function atomicEntities(contentState: ContentState) {
    return contentState.getBlocksAsArray()
        .filter((block) => block.getType() === 'atomic')
        .map((block) => contentState.getEntity(block.getEntityAt(0)))
        .map((entity) => ({type: entity.getType(), data: entity.getData()}));
}

/**
 * Block keys are random, also in the raw states that table cells hold.
 */
function rawWithoutKeys(contentState: ContentState) {
    return JSON.parse(JSON.stringify(convertToRaw(contentState)).replace(/"key":"[a-z0-9]+",/g, ''));
}

/**
 * The output the converter gives when none of the block readers may run.
 */
function withoutReaders(html: string, associations: object = {}) {
    return rawWithoutKeys(getContentStateFromHtml(html, associations, undefined, {formattingOptions: []}));
}

describe('core.editor3.html.from-html block readers', () => {
    describe('multi-line quote', () => {
        it('reads back a multi-line quote with its formatted content', () => {
            const {html, read, htmlAgain} = roundTrip(stateWith(CustomEditor3Entity.MULTI_LINE_QUOTE, {
                data: {cells: [[quotedCell]], numRows: 1, numCols: 1, withHeader: false},
            }));
            const [entity] = atomicEntities(read);

            expect(htmlAgain).toBe(html);
            expect(entity.type).toBe(CustomEditor3Entity.MULTI_LINE_QUOTE);
            expect(entity.data.data.numRows).toBe(1);
            expect(entity.data.data.numCols).toBe(1);
            expect(entity.data.data.withHeader).toBe(false);
            expect(editor3StateToHtml(convertFromRaw(entity.data.data.cells[0][0])))
                .toBe('<p>Quoted <b>text</b></p>\n<h2>Heading</h2>');
        });

        it('leaves a multi-line quote holding a table to the existing conversion', () => {
            const html = '<div class="multi-line-quote"><p>Quoted</p>'
                + '<table><tbody><tr><td>Cell</td></tr></tbody></table></div>';

            expect(rawWithoutKeys(getContentStateFromHtml(html))).toEqual(withoutReaders(html));
        });

        it('reads back an empty multi-line quote', () => {
            const {html, read, htmlAgain} = roundTrip(stateWith(CustomEditor3Entity.MULTI_LINE_QUOTE, {
                data: {cells: [[]], numRows: 1, numCols: 1, withHeader: false},
            }));

            expect(htmlAgain).toBe(html);
            expect(atomicEntities(read)).toEqual([{
                type: CustomEditor3Entity.MULTI_LINE_QUOTE,
                data: {data: {cells: [[]], numRows: 1, numCols: 1, withHeader: false}},
            }]);
        });
    });

    describe('custom block', () => {
        const factBox = {_id: 'fact-box', display_name: 'Fact box', field_type: 'editor-block'} as IVocabulary;

        it('reads back a custom block with its vocabulary', () => {
            spyOn(sdApi.vocabularies, 'getAll').and.returnValue(OrderedMap({[factBox._id]: factBox}));

            const {html, read, htmlAgain} = roundTrip(stateWith(CustomEditor3Entity.CUSTOM_BLOCK, {
                data: {
                    cells: [[quotedCell]],
                    numRows: 1,
                    numCols: 1,
                    withHeader: false,
                    vocabularyId: factBox._id,
                    label: factBox.display_name,
                },
            }));
            const [entity] = atomicEntities(read);

            expect(htmlAgain).toBe(html);
            expect(entity.type).toBe(CustomEditor3Entity.CUSTOM_BLOCK);
            expect(entity.data.data.vocabularyId).toBe('fact-box');
            expect(entity.data.data.label).toBe('Fact box');
            expect(editor3StateToHtml(convertFromRaw(entity.data.data.cells[0][0])))
                .toBe('<p>Quoted <b>text</b></p>\n<h2>Heading</h2>');
        });

        it('leaves a custom block holding a table to the existing conversion', () => {
            spyOn(sdApi.vocabularies, 'getAll').and.returnValue(OrderedMap({[factBox._id]: factBox}));

            const html = '<div data-custom-block-type="fact-box"><p>Fact</p>'
                + '<table><tbody><tr><td>Cell</td></tr></tbody></table></div>';

            expect(rawWithoutKeys(getContentStateFromHtml(html))).toEqual(withoutReaders(html));
        });

        it('keeps the content of a custom block whose vocabulary is gone as it reads plain HTML', () => {
            spyOn(sdApi.vocabularies, 'getAll').and.returnValue(OrderedMap());

            const html = '<p>Before</p><div data-custom-block-type="gone"><p>Inside</p></div>';
            const read = getContentStateFromHtml(html);

            expect(atomicEntities(read)).toEqual([]);
            expect(rawWithoutKeys(read)).toEqual(withoutReaders(html));
            expect(read.getPlainText('|')).toBe('Before|Inside');
        });
    });

    describe('embedded article', () => {
        const article = {_id: 'urn:article-1', headline: 'Embedded', body_html: '<p>Embedded body</p>'};
        const hostPicture = {type: 'picture', description_text: 'Host', alt_text: 'Host alt', renditions: {}};

        it('rebuilds an embedded article from its association', () => {
            const {html, read, htmlAgain} = roundTrip(
                stateWith(CustomEditor3Entity.ARTICLE_EMBED, {item: article}),
                {[article._id]: article},
            );

            expect(htmlAgain).toBe(html);
            expect(atomicEntities(read)).toEqual([{type: CustomEditor3Entity.ARTICLE_EMBED, data: {item: article}}]);
        });

        it('rebuilds an embedded article whose body has its own media from its association', () => {
            const articleWithImage = {
                ...article,
                body_html: '<p>Embedded body</p>\n<!-- EMBED START Image {id: "editor_0"} -->\n'
                    + '<figure>\n    <img src="https://domain.com/own.jpg" alt="" />\n</figure>\n'
                    + '<!-- EMBED END Image {id: "editor_0"} -->',
            };
            const {html, read, htmlAgain} = roundTrip(
                stateWith(CustomEditor3Entity.ARTICLE_EMBED, {item: articleWithImage}),
                {[article._id]: articleWithImage, editor_0: hostPicture},
            );

            expect(htmlAgain).toBe(html);
            expect(atomicEntities(read)).toEqual([
                {type: CustomEditor3Entity.ARTICLE_EMBED, data: {item: articleWithImage}},
            ]);
        });

        it('keeps the body of an article with no association without taking the host media', () => {
            const ownImage = '<img src="https://domain.com/own.jpg" alt="">';
            const html = '<p>Host</p><div data-association-key="urn:missing"><p>Inner</p>'
                + `<!-- EMBED START Image {id: "editor_0"} --><figure>${ownImage}</figure>`
                + '<!-- EMBED END Image {id: "editor_0"} --></div>';
            const read = getContentStateFromHtml(html, {editor_0: hostPicture});

            expect(read.getPlainText('|')).toBe('Host|Inner| ');
            expect(atomicEntities(read)).toEqual([
                {type: CustomEditor3Entity.EMBED, data: {data: {html: ownImage}, description: ''}},
            ]);
        });
    });

    describe('table', () => {
        it('reads back the header row of a table', () => {
            const {html, read, htmlAgain} = roundTrip(stateWith(CustomEditor3Entity.TABLE, {
                data: {
                    numRows: 2,
                    numCols: 2,
                    withHeader: true,
                    cells: [[rawText('Name'), rawText('Age')], [rawText('Ann'), rawText('31')]],
                },
            }));
            const [entity] = atomicEntities(read);

            expect(html).toContain('<thead>');
            expect(htmlAgain).toBe(html);
            expect(entity.type).toBe(CustomEditor3Entity.TABLE);
            expect(entity.data.data.withHeader).toBe(true);
            expect(entity.data.data.numRows).toBe(2);
        });

        it('reads back a table that only has a header row', () => {
            const {html, read, htmlAgain} = roundTrip(stateWith(CustomEditor3Entity.TABLE, {
                data: {numRows: 1, numCols: 2, withHeader: true, cells: [[rawText('Name'), rawText('Age')]]},
            }));
            const [entity] = atomicEntities(read);

            expect(htmlAgain).toBe(html);
            expect(entity.data.data.withHeader).toBe(true);
            expect(entity.data.data.numRows).toBe(1);
        });

        it('leaves the header flag out of a table without a header row', () => {
            const read = getContentStateFromHtml('<table><tbody><tr><td>1</td><td>2</td></tr></tbody></table>');
            const [entity] = atomicEntities(read);

            expect(entity.type).toBe(CustomEditor3Entity.TABLE);
            expect(Object.keys(entity.data.data)).toEqual(['numRows', 'numCols', 'cells']);
        });
    });

    describe('embed', () => {
        const embedHtml = '<blockquote class="twitter-tweet"><p>Tweet</p></blockquote>'
            + '<iframe src="https://example.com/embed" allowfullscreen=""></iframe>';

        it('reads back an embed and its description', () => {
            const {html, read, htmlAgain} = roundTrip(stateWith(CustomEditor3Entity.EMBED, {
                data: {html: embedHtml},
                description: 'Photo & text: AP',
            }));

            expect(htmlAgain).toBe(html);
            expect(atomicEntities(read)).toEqual([{
                type: CustomEditor3Entity.EMBED,
                data: {data: {html: embedHtml}, description: 'Photo & text: AP'},
            }]);
            expect(read.getPlainText('|')).not.toContain('Photo');
        });

        it('reads back an embed without a description', () => {
            const {html, read, htmlAgain} = roundTrip(stateWith(CustomEditor3Entity.EMBED, {data: {html: embedHtml}}));

            expect(htmlAgain).toBe(html);
            expect(atomicEntities(read)).toEqual([{type: CustomEditor3Entity.EMBED, data: {data: {html: embedHtml}}}]);
        });
    });

    describe('audio', () => {
        it('makes a media block of body audio from its association', () => {
            const audio = {
                type: 'audio',
                alt_text: '',
                description_text: 'Interview',
                renditions: {original: {href: 'https://domain.com/sound.mp3'}},
            };
            const {html, read, htmlAgain} = roundTrip(
                stateWith(CustomEditor3Entity.MEDIA, {media: audio}),
                {editor_0: audio},
            );

            expect(html).toContain('EMBED START Audio {id: "editor_0"}');
            expect(htmlAgain).toBe(html);
            expect(atomicEntities(read)).toEqual([{type: CustomEditor3Entity.MEDIA, data: {media: audio}}]);
        });
    });

    describe('markup the writer does not output', () => {
        it('leaves an embed copied from the editor to the existing conversion', () => {
            const html = '<figure data-block="true" data-editor="ed1" data-offset-key="k1-0-0" contenteditable="false">'
                + '<div class="embed-block"><div class="embed-block__wrapper"><iframe srcdoc="<p>x</p>"></iframe></div>'
                + '<textarea class="image-block__description">desc</textarea></div></figure>';

            expect(rawWithoutKeys(getContentStateFromHtml(html))).toEqual(withoutReaders(html));
        });

        it('leaves a multi-line quote copied from inside the editor to the existing conversion', () => {
            const html = '<div class="multi-line-quote"><table><tbody><tr><td><div data-contents="true">'
                + '<div data-block="true" data-offset-key="q-0-0"><span data-offset-key="q-0-0">'
                + '<span data-text="true">quoted</span></span></div></div></td></tr></tbody></table></div>';

            expect(rawWithoutKeys(getContentStateFromHtml(html))).toEqual(withoutReaders(html));
        });

        it('leaves block markup inside a table cell to the table', () => {
            const html = '<table><tbody><tr><td><div class="embed-block"><p>Cell</p></div></td></tr></tbody></table>';

            expect(rawWithoutKeys(getContentStateFromHtml(html))).toEqual(withoutReaders(html));
        });

        it('leaves block markup inside a figure to the figure', () => {
            const html = '<figure><div class="multi-line-quote"><p>Figure</p></div></figure>';

            expect(rawWithoutKeys(getContentStateFromHtml(html))).toEqual(withoutReaders(html));
        });
    });

    describe('allowed formatting options', () => {
        const article = {_id: 'urn:article-1', body_html: '<p>Body</p>'};
        const cases: Array<[string, string, CustomEditor3Entity]> = [
            [
                'multi-line quote',
                '<div class="multi-line-quote"><p>Quoted</p></div>',
                CustomEditor3Entity.MULTI_LINE_QUOTE,
            ],
            [
                'custom blocks',
                '<div data-custom-block-type="fact-box"><p>Fact</p></div>',
                CustomEditor3Entity.CUSTOM_BLOCK,
            ],
            [
                'embed articles',
                `<div data-association-key="${article._id}"><p>Body</p></div>`,
                CustomEditor3Entity.ARTICLE_EMBED,
            ],
            ['embed', '<div class="embed-block"><p>Embed</p></div>', CustomEditor3Entity.EMBED],
        ];
        const allOptions = cases.map(([option]) => option);

        beforeEach(() => {
            spyOn(sdApi.vocabularies, 'getAll').and.returnValue(OrderedMap({
                'fact-box': {_id: 'fact-box', display_name: 'Fact box', field_type: 'editor-block'} as IVocabulary,
            }));
        });

        it('reads each block only when its own formatting option is allowed', () => {
            for (const [option, html, entityType] of cases) {
                const read = (formattingOptions: Array<string>) => atomicEntities(getContentStateFromHtml(
                    `<p>Before</p>${html}`,
                    {[article._id]: article},
                    undefined,
                    {formattingOptions},
                )).map(({type}) => type);

                expect(read([option])).withContext(option).toEqual([entityType]);
                expect(read(allOptions.filter((other) => other !== option))).withContext(option).toEqual([]);
            }
        });
    });
});
