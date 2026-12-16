import createEditorStore, {getInitialContent} from '..';
import {convertToRaw, ContentState} from 'draft-js';

describe('editor3.store', () => {
    it('should initialize with correct values', inject(($q) => {
        const spellcheck = {
            setLanguage: jasmine.createSpy(),
            getDict: jasmine.createSpy().and.returnValue($q.when(null)),
            getAbbreviationsDict: jasmine.createSpy().and.returnValue($q.when(null)),
            isCorrectWord: jasmine.createSpy(),
        };

        const store = createEditorStore(
            {
                editorState: convertToRaw(ContentState.createFromText('')),
                language: 'en',
                editorFormat: ['h1'],
                readOnly: false,
                trim: true,
                onChange: () => { /* no-op */ },
                value: 'abc',
                item: {},
                limitBehavior: 'highlight',
                limit: 42,
            },
            spellcheck,
        );

        const state = store.getState();

        expect(spellcheck.setLanguage).toHaveBeenCalledWith('en');
        expect(spellcheck.getDict).toHaveBeenCalled();
        expect(state.readOnly).toBe(false);
        expect(state.showToolbar).toBe(true);
        expect(state.editorFormat.length).toBe(1);
        expect(state.editorFormat[0]).toBe('h1');
        expect(state.limitConfig.ui).toBe('highlight');
        expect(state.limitConfig.chars).toBe(42);
    }));

    describe('initial content of media keyed `editor_<n>`', () => {
        const image = `<p>Text</p>
<!-- EMBED START Image {id: "editor_0"} -->
<figure>
    <img src="https://example.com/picture.jpg" alt="alt" />
    <figcaption>caption</figcaption>
</figure>
<!-- EMBED END Image {id: "editor_0"} -->
`;
        const item = {
            body_html: image,
            extra: {teaser: image},
            associations: {editor_0: {_id: 'body picture', type: 'picture', renditions: {}}},
        };

        function getEntityTypes(pathToValue: string): Array<string> {
            const {entityMap} = convertToRaw(getInitialContent({item, pathToValue}));

            return Object.values(entityMap).map(({type}) => type);
        }

        it('makes a media block of the body\'s image from `associations`', () => {
            expect(getEntityTypes('body_html')).toEqual(['MEDIA']);
        });

        it('does not give another field the body\'s media for a key of its own', () => {
            expect(getEntityTypes('extra>teaser')).toEqual(['EMBED']);
        });

        it('makes an embedded article in another field from `associations`', () => {
            const article = {_id: 'urn:article-1', body_html: '<p>Embedded body</p>'};
            const html = `<p>Before</p><div data-association-key="${article._id}">${article.body_html}</div>`;
            const {entityMap} = convertToRaw(getInitialContent({
                item: {...item, extra: {teaser: html}, associations: {...item.associations, [article._id]: article}},
                pathToValue: 'extra>teaser',
            }));

            expect(Object.values(entityMap)).toEqual([
                jasmine.objectContaining({type: 'ARTICLE_EMBED', data: {item: article}}),
            ]);
        });
    });
});
