import {OrderedMap} from 'immutable';
import {ContentState, convertToRaw, RawDraftContentState} from 'draft-js';
import {sdApi} from 'api';
import ng from 'core/services/ng';
import {IArticle, IEditor3Config, IEditor3ValueStorage, IVocabulary} from 'superdesk-api';
import {testArticle} from 'test-data/test-article';
import {testVocabulary} from 'test-data/test-vocabulary';
import {
    getContentStateFromStoredStringEditor3,
    getFieldsAdapter,
    getStoredStringValueEditor3,
    retrieveStoredValueEditor3Generic,
} from '.';
import {body_html} from './body_html';
import {ednote} from './ednote';
import {headline} from './headline';

const customTextFieldId = 'custom_text_field';

const customTextVocabulary = {
    ...testVocabulary,
    _id: customTextFieldId,
    field_type: 'text',
} as IVocabulary;

function getConfig(singleLine: boolean): IEditor3Config {
    return {
        editorFormat: [],
        singleLine,
        disallowedCharacters: [],
    };
}

describe('editor3 stored value retrieval', () => {
    // Shared singleton: copy it per test and restore it afterwards so other specs are unaffected.
    let vocabulariesOriginal: typeof sdApi.vocabularies;

    beforeEach(inject(($injector) => {
        ng.register($injector);

        vocabulariesOriginal = {...sdApi.vocabularies};

        Object.assign(sdApi.vocabularies, {
            getAll: () => OrderedMap<string, IVocabulary>(),
            getCustomFieldVocabularies: () => [customTextVocabulary],
            isSelectionVocabulary: () => false,
        });
    }));

    afterEach(() => {
        Object.assign(sdApi.vocabularies, vocabulariesOriginal);
    });

    describe('getStoredStringValueEditor3', () => {
        it('reads top level fields from the article root', () => {
            const article: IArticle = {...testArticle, body_html: '<p>root</p>'};

            expect(getStoredStringValueEditor3('body_html', article, getFieldsAdapter(null))).toBe('<p>root</p>');
        });

        it('reads custom text fields from `extra`', () => {
            const article: IArticle = {...testArticle, extra: {[customTextFieldId]: '<p>from extra</p>'}};

            expect(getStoredStringValueEditor3(customTextFieldId, article, getFieldsAdapter(null)))
                .toBe('<p>from extra</p>');
        });

        it('returns an empty string for fields with no adapter', () => {
            const article: IArticle = {...testArticle, extra: {unknown_field: 'value'}};

            expect(getStoredStringValueEditor3('unknown_field', article, getFieldsAdapter(null))).toBe('');
        });
    });

    describe('getContentStateFromStoredStringEditor3', () => {
        it('parses markup instead of treating it as literal text', () => {
            const contentState = getContentStateFromStoredStringEditor3(
                '<p>Hello <b>world</b></p>',
                getConfig(false),
            );

            expect(contentState.getPlainText()).toBe('Hello world');
        });

        it('leaves single line values alone, because they are stored as plain text', () => {
            const contentState = getContentStateFromStoredStringEditor3('Smith &amp; Jones <ap>', getConfig(true));

            expect(contentState.getPlainText()).toBe('Smith &amp; Jones <ap>');
        });

        it('leaves plain text multi line values alone, newlines included', () => {
            const contentState = getContentStateFromStoredStringEditor3(
                'Contact: John\nPhone: 123',
                getConfig(false),
                undefined,
                true,
            );

            expect(contentState.getPlainText()).toBe('Contact: John\nPhone: 123');
        });

        it('returns an empty content state for an empty value', () => {
            expect(getContentStateFromStoredStringEditor3('', getConfig(false)).getPlainText()).toBe('');
        });
    });

    describe('retrieveStoredValueEditor3Generic', () => {
        it('parses `body_html` of an item that has no draftjs state', () => {
            const article: IArticle = {...testArticle, body_html: '<p>Hello <b>world</b></p>'};

            const value = retrieveStoredValueEditor3Generic('body_html', article, null, getConfig(false));

            expect(value.rawContentState.blocks.map((block) => block.text).join('\n')).toBe('Hello world');
        });

        it('prefers an existing draftjs state over the html string', () => {
            const article: IArticle = {
                ...testArticle,
                body_html: '<p>from html</p>',
                fields_meta: {
                    body_html: {
                        draftjsState: [convertToRaw(ContentState.createFromText('from draftjs state'))],
                    },
                },
            };

            const value = retrieveStoredValueEditor3Generic('body_html', article, null, getConfig(false));

            expect(value.rawContentState.blocks[0].text).toBe('from draftjs state');
        });

        it('parses a custom text field stored in `extra`', () => {
            const article: IArticle = {...testArticle, extra: {[customTextFieldId]: '<p>Hello <b>world</b></p>'}};

            const value = retrieveStoredValueEditor3Generic(
                customTextFieldId,
                article,
                null,
                getConfig(false),
            );

            expect(value.rawContentState.blocks[0].text).toBe('Hello world');
        });

        describe('media keyed `editor_<n>`', () => {
            const image = `<p>Text</p>
<!-- EMBED START Image {id: "editor_0"} -->
<figure>
    <img src="https://example.com/picture.jpg" alt="alt" />
    <figcaption>caption</figcaption>
</figure>
<!-- EMBED END Image {id: "editor_0"} -->
`;
            const article = {
                ...testArticle,
                body_html: image,
                extra: {[customTextFieldId]: image},
                associations: {editor_0: {_id: 'body picture', type: 'picture', renditions: {}}},
            } as unknown as IArticle;

            function getEntityTypes(fieldId: string): Array<string> {
                const {entityMap} = retrieveStoredValueEditor3Generic(fieldId, article, null, getConfig(false))
                    .rawContentState;

                return Object.values(entityMap).map(({type}) => type);
            }

            it('makes a media block of the body\'s image from `associations`', () => {
                expect(getEntityTypes('body_html')).toEqual(['MEDIA']);
            });

            it('does not give another field the body\'s media for a key of its own', () => {
                expect(getEntityTypes(customTextFieldId)).toEqual(['EMBED']);
            });
        });
    });

    // What is read here is written back on save and autosave, so a bad conversion loses the markup.
    describe('round trip through the persisted value', () => {
        it('keeps `body_html` markup intact', () => {
            const article: IArticle = {...testArticle, body_html: '<p>Hello <b>world</b></p>'};
            const config = getConfig(false);

            const stored = body_html.retrieveStoredValue(article, null, config) as IEditor3ValueStorage;
            const updated = body_html.storeValue(stored, article, config, false);

            expect(updated.body_html).toBe('<p>Hello <b>world</b></p>');
        });

        it('leaves a single line field byte identical', () => {
            const article: IArticle = {...testArticle, headline: 'Smith &amp; Jones <ap>'};
            const config = getConfig(true);

            const stored = headline.retrieveStoredValue(article, null, config) as IEditor3ValueStorage;
            const updated = headline.storeValue(stored, article, config, false);

            expect(updated.headline).toBe('Smith &amp; Jones <ap>');
        });

        it('keeps the newlines of `ednote`, which is stored as multi line plain text', () => {
            const article: IArticle = {...testArticle, ednote: 'Contact: John\nPhone: 123'};
            const config = getConfig(false);

            const stored = ednote.retrieveStoredValue(article, null, config) as IEditor3ValueStorage;
            const updated = ednote.storeValue(stored, article, config, false);

            expect(updated.ednote).toBe('Contact: John\nPhone: 123');
        });
    });

    describe('body media in `associations`', () => {
        function getRawWithPicture(descriptionText: string): RawDraftContentState {
            return {
                blocks: [{
                    key: 'picture',
                    text: ' ',
                    type: 'atomic',
                    depth: 0,
                    inlineStyleRanges: [],
                    entityRanges: [{offset: 0, length: 1, key: 0}],
                    data: {},
                }],
                entityMap: {
                    0: {
                        type: 'MEDIA',
                        mutability: 'MUTABLE',
                        data: {media: {
                            _id: 'picture-1',
                            type: 'picture',
                            description_text: descriptionText,
                            renditions: {original: {href: 'picture.jpg'}},
                        }},
                    },
                },
            };
        }

        const article: IArticle = {
            ...testArticle,
            associations: {
                editor_0: {...testArticle, _id: 'picture-1', type: 'picture', description_text: 'saved caption'},
                editor_1: {...testArticle, _id: 'picture-removed', type: 'picture'},
                featuremedia: {...testArticle, _id: 'feature-picture', type: 'picture'},
            },
            fields_meta: {body_html: {draftjsState: [getRawWithPicture('saved caption')]}},
        };

        it('are rewritten from an edited body', () => {
            const updated = body_html.storeValue(
                {rawContentState: getRawWithPicture('edited caption')},
                article,
                getConfig(false),
                false,
            );

            expect((updated.associations.editor_0 as IArticle).description_text).toBe('edited caption');
            expect(updated.associations.editor_1).toBe(null);
            expect(updated.associations.featuremedia).toBe(article.associations.featuremedia);
        });

        it('are left as they are when the body is unchanged', () => {
            const updated = body_html.storeValue(
                {rawContentState: getRawWithPicture('saved caption')},
                article,
                getConfig(false),
                false,
            );

            expect(updated.associations).toBe(article.associations);
        });

        it('are rewritten in an autosave of an edited body, which a later save may start from', () => {
            const autosaved = body_html.storeValue(
                {rawContentState: getRawWithPicture('edited caption')},
                article,
                getConfig(false),
                true,
            );

            expect((autosaved.associations.editor_0 as IArticle).description_text).toBe('edited caption');
            expect(autosaved.associations.editor_1).toBe(null);
            expect(autosaved.associations.featuremedia).toBe(article.associations.featuremedia);
        });

        it('are left as they are in an autosave of an unchanged body', () => {
            const autosaved = body_html.storeValue(
                {rawContentState: getRawWithPicture('saved caption')},
                article,
                getConfig(false),
                true,
            );

            expect(autosaved.associations).toBe(article.associations);
        });
    });
});
