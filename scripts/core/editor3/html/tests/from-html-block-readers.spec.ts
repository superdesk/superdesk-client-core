import {ContentState, convertFromRaw, convertToRaw, RawDraftContentState} from 'draft-js';
import {OrderedMap} from 'immutable';
import {sdApi} from 'api';
import {IVocabulary, RICH_FORMATTING_OPTION} from 'superdesk-api';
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

function textBlock(key: string, text: string): RawDraftContentState['blocks'][0] {
    return {key, text, type: 'unstyled', depth: 0, inlineStyleRanges: [], entityRanges: [], data: {}};
}

function atomicBlock(key: string, entityKey: number): RawDraftContentState['blocks'][0] {
    return {
        key,
        text: ' ',
        type: 'atomic',
        depth: 0,
        inlineStyleRanges: [],
        entityRanges: [{offset: 0, length: 1, key: entityKey}],
        data: {},
    };
}

function picture(id: string) {
    return {
        _id: id,
        type: 'picture',
        description_text: `Caption ${id}`,
        alt_text: '',
        renditions: {original: {href: `https://domain.com/${id}.jpg`}},
    };
}

function stateWith(type: CustomEditor3Entity, data: object): ContentState {
    return createBlockAndContent(type, data).contentState;
}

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
 * Each block's type and, for atomic blocks, its entity type.
 */
function blockTypes(contentState: ContentState): Array<[string, string | null]> {
    return contentState.getBlocksAsArray().map((block) => {
        const entityKey = block.getEntityAt(0);

        return [block.getType(), entityKey == null ? null : contentState.getEntity(entityKey).getType()];
    });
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
    return rawWithoutKeys(getContentStateFromHtml(html, associations, undefined, {allowedFormattingOptions: []}));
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
            const read = getContentStateFromHtml(html);

            expect(blockTypes(read)).toEqual([['unstyled', null], ['atomic', CustomEditor3Entity.TABLE]]);
            expect(rawWithoutKeys(read)).toEqual(withoutReaders(html));
        });

        it('does not give a picture in a quote the host picture of the same key', () => {
            // The writer keys a cell's media from `editor_0` again, so this quote holds an `editor_0` as well
            const cell: RawDraftContentState = {
                blocks: [textBlock('c1', 'Quoted start'), atomicBlock('c2', 0), textBlock('c3', 'Quoted end')],
                entityMap: {0: {type: CustomEditor3Entity.MEDIA, mutability: 'MUTABLE', data: {media: picture('B')}}},
            };
            const html = editor3StateToHtml(convertFromRaw({
                blocks: [textBlock('h1', 'Host'), atomicBlock('h2', 0), atomicBlock('h3', 1), textBlock('h4', 'End')],
                entityMap: {
                    0: {type: CustomEditor3Entity.MEDIA, mutability: 'MUTABLE', data: {media: picture('A')}},
                    1: {
                        type: CustomEditor3Entity.MULTI_LINE_QUOTE,
                        mutability: 'MUTABLE',
                        data: {data: {cells: [[cell]], numRows: 1, numCols: 1, withHeader: false}},
                    },
                },
            }));
            const read = getContentStateFromHtml(html, {editor_0: picture('A')});
            const [hostPicture, quotePicture] = atomicEntities(read);

            expect(html.match(/EMBED START Image {id: "editor_0"}/g).length).toBe(2);
            expect(hostPicture).toEqual({type: CustomEditor3Entity.MEDIA, data: {media: picture('A')}});
            expect(quotePicture.type).toBe(CustomEditor3Entity.EMBED);
            expect(quotePicture.data.data.html).toContain('B.jpg');
            expect(quotePicture.data.description).toBe('Caption B');
            expect(read.getPlainText('|')).toBe('Host| |Quoted start| |Quoted end|End');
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
            const read = getContentStateFromHtml(html);

            expect(blockTypes(read)).toEqual([['unstyled', null], ['atomic', CustomEditor3Entity.TABLE]]);
            expect(rawWithoutKeys(read)).toEqual(withoutReaders(html));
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

    describe('table with an empty header', () => {
        it('leaves the header flag out', () => {
            const read = getContentStateFromHtml(
                '<table><thead></thead><tbody><tr><td>1</td></tr><tr><td>2</td></tr></tbody></table>',
            );
            const [entity] = atomicEntities(read);

            expect(entity.type).toBe(CustomEditor3Entity.TABLE);
            expect(entity.data.data.withHeader).toBeUndefined();
            expect(entity.data.data.numRows).toBe(2);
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

    describe('markup that leaves a `<div>` open', () => {
        const unclosedCode = '<div class="wrap"><iframe src="https://example.com/embed"></iframe>';

        function hostWith(entityType: CustomEditor3Entity, data: object): string {
            return editor3StateToHtml(convertFromRaw({
                blocks: [
                    textBlock('b1', 'Before'),
                    atomicBlock('b2', 0),
                    textBlock('b3', 'After one'),
                    textBlock('b4', 'After two'),
                ],
                entityMap: {0: {type: entityType, mutability: 'MUTABLE', data}},
            }));
        }

        it('keeps what follows an embed with a description as the existing conversion reads it', () => {
            const html = hostWith(CustomEditor3Entity.EMBED, {data: {html: unclosedCode}, description: 'Desc'});
            const read = getContentStateFromHtml(html);

            expect(read.getPlainText('|')).toBe('Before| |Desc|After one|After two');
            expect(rawWithoutKeys(read)).toEqual(withoutReaders(html));
        });

        it('keeps what follows an embed without a description as the existing conversion reads it', () => {
            const html = hostWith(CustomEditor3Entity.EMBED, {data: {html: unclosedCode}});
            const read = getContentStateFromHtml(html);

            expect(read.getPlainText('|')).toBe('Before| |After one|After two');
            expect(rawWithoutKeys(read)).toEqual(withoutReaders(html));
        });

        it('keeps what follows an embedded article whose body holds such an embed', () => {
            const article = {
                _id: 'urn:article-1',
                body_html: `<p>Inner</p><div class="embed-block">${unclosedCode}</div>`,
            };
            const html = hostWith(CustomEditor3Entity.ARTICLE_EMBED, {item: article});
            const read = getContentStateFromHtml(html, {[article._id]: article});

            expect(read.getPlainText('|')).toBe('Before|Inner| |After one|After two');
            expect(atomicEntities(read).map(({type}) => type)).toEqual([CustomEditor3Entity.EMBED]);
        });

        it('keeps the host picture after an embed as a media block', () => {
            const html = editor3StateToHtml(convertFromRaw({
                blocks: [
                    textBlock('b1', 'Before'),
                    atomicBlock('b2', 0),
                    textBlock('b3', 'After'),
                    atomicBlock('b4', 1),
                ],
                entityMap: {
                    0: {type: CustomEditor3Entity.EMBED, mutability: 'MUTABLE', data: {data: {html: unclosedCode}}},
                    1: {type: CustomEditor3Entity.MEDIA, mutability: 'MUTABLE', data: {media: picture('A')}},
                },
            }));
            const read = getContentStateFromHtml(html, {editor_1: picture('A')});

            expect(html).toContain('EMBED START Image {id: "editor_1"}');
            expect(read.getPlainText('|')).toBe('Before| |After| ');
            expect(atomicEntities(read).map(({type}) => type))
                .toEqual([CustomEditor3Entity.EMBED, CustomEditor3Entity.MEDIA]);
        });

        it('does not leave the comment it finds unclosed markup with in the content', () => {
            const read = getContentStateFromHtml('<p>a</p><div class="embed-block"><figure><p>code</p>');

            expect(atomicEntities(read).map(({data}) => data.data.html)).toEqual(['<p>code</p>']);
        });

        it('reads blocks before HTML that ends inside an unclosed `<script>`', () => {
            const read = getContentStateFromHtml('<div class="multi-line-quote"><p>Quoted</p></div><script>run()');

            expect(atomicEntities(read).map(({type, data}) => [type, data.data.html])).toEqual([
                [CustomEditor3Entity.MULTI_LINE_QUOTE, undefined],
                [CustomEditor3Entity.EMBED, '<script>run()</script>'],
            ]);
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
            const read = getContentStateFromHtml(html);

            expect(blockTypes(read)).toEqual([['atomic', null]]);
            expect(rawWithoutKeys(read)).toEqual(withoutReaders(html));
        });

        it('leaves a multi-line quote copied from inside the editor to the existing conversion', () => {
            const html = '<div class="multi-line-quote"><table><tbody><tr><td><div data-contents="true">'
                + '<div data-block="true" data-offset-key="q-0-0"><span data-offset-key="q-0-0">'
                + '<span data-text="true">quoted</span></span></div></div></td></tr></tbody></table></div>';
            const read = getContentStateFromHtml(html);

            expect(blockTypes(read)).toEqual([['atomic', CustomEditor3Entity.TABLE]]);
            expect(rawWithoutKeys(read)).toEqual(withoutReaders(html));
        });

        it('leaves block markup inside a table cell to the table', () => {
            const html = '<table><tbody><tr><td><div class="embed-block"><p>Cell</p></div></td></tr></tbody></table>';
            const read = getContentStateFromHtml(html);

            expect(blockTypes(read)).toEqual([['atomic', CustomEditor3Entity.TABLE]]);
            expect(rawWithoutKeys(read)).toEqual(withoutReaders(html));
        });

        it('leaves block markup inside a figure to the figure', () => {
            const html = '<figure><div class="multi-line-quote"><p>Figure</p></div></figure>';
            const read = getContentStateFromHtml(html);

            expect(blockTypes(read)).toEqual([['atomic', CustomEditor3Entity.EMBED]]);
            expect(rawWithoutKeys(read)).toEqual(withoutReaders(html));
        });
    });

    it('keeps text in the HTML that looks like a block placeholder', () => {
        const read = getContentStateFromHtml('<p>a</p><figure>BLOCK_READ_9</figure>');

        expect(read.getBlocksAsArray().map((block) => [block.getType(), block.getText()])).toEqual([
            ['unstyled', 'a'],
            ['atomic', 'BLOCK_READ_9'],
        ]);
    });

    it('reads back a body that mixes text, several blocks and media', () => {
        const quote = (text: string) => ({
            type: CustomEditor3Entity.MULTI_LINE_QUOTE,
            mutability: 'MUTABLE' as const,
            data: {data: {cells: [[rawText(text)]], numRows: 1, numCols: 1, withHeader: false}},
        });
        const embed = {data: {html: '<iframe src="https://example.com/embed"></iframe>'}, description: 'Embed'};
        const table = {
            numRows: 2,
            numCols: 1,
            withHeader: true,
            cells: [[rawText('Head')], [rawText('Cell')]],
        };
        const contentState = convertFromRaw({
            blocks: [
                textBlock('m1', 'Intro'),
                atomicBlock('m2', 0),
                atomicBlock('m3', 1),
                textBlock('m4', 'Middle'),
                atomicBlock('m5', 2),
                atomicBlock('m6', 3),
                atomicBlock('m7', 4),
                textBlock('m8', 'End'),
            ],
            entityMap: {
                0: quote('First quote'),
                1: {type: CustomEditor3Entity.EMBED, mutability: 'MUTABLE', data: embed},
                2: {type: CustomEditor3Entity.TABLE, mutability: 'MUTABLE', data: {data: table}},
                3: {type: CustomEditor3Entity.MEDIA, mutability: 'MUTABLE', data: {media: picture('P')}},
                4: quote('Second quote'),
            },
        });
        const {html, read, htmlAgain} = roundTrip(contentState, {editor_3: picture('P')});
        const entities = atomicEntities(read);
        const quoteText = ({data}) => editor3StateToHtml(convertFromRaw(data.data.cells[0][0]));

        expect(htmlAgain).toBe(html);
        expect(read.getPlainText('|')).toBe('Intro| | |Middle| | | |End');
        expect(entities.map(({type}) => type)).toEqual([
            CustomEditor3Entity.MULTI_LINE_QUOTE,
            CustomEditor3Entity.EMBED,
            CustomEditor3Entity.TABLE,
            CustomEditor3Entity.MEDIA,
            CustomEditor3Entity.MULTI_LINE_QUOTE,
        ]);
        expect(quoteText(entities[0])).toBe('<p>First quote</p>');
        expect(entities[1].data).toEqual(embed);
        expect(entities[3].data).toEqual({media: picture('P')});
        expect(quoteText(entities[4])).toBe('<p>Second quote</p>');
    });

    describe('allowed formatting options', () => {
        const article = {_id: 'urn:article-1', body_html: '<p>Body</p>'};
        const cases: Array<[RICH_FORMATTING_OPTION, string, CustomEditor3Entity]> = [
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
                const read = (allowed: Array<RICH_FORMATTING_OPTION>) => atomicEntities(getContentStateFromHtml(
                    `<p>Before</p>${html}`,
                    {[article._id]: article},
                    undefined,
                    {allowedFormattingOptions: allowed},
                )).map(({type}) => type);

                expect(read([option])).withContext(option).toEqual([entityType]);
                expect(read(allOptions.filter((other) => other !== option))).withContext(option).toEqual([]);
            }
        });
    });
});
