
import {EditorState, ContentState, ContentBlock, CharacterMetadata, SelectionState, convertFromRaw} from 'draft-js';
import {List, OrderedSet} from 'immutable';
import {cursorAtEndPosition, cursorAtPosition} from './utils';
import {
    insertContentInState,
    createHtmlFromText,
    pasteContentFromOpenEditor,
    handlePastedText,
} from '../handlePastedText';
import {EDITOR_COPY_METADATA, EDITOR_GLOBAL_REFS} from '../Editor3Component';
import {hashString} from 'core/editor3/helpers/hashString';
import {getAnnotationsFromContentState} from 'core/editor3/helpers/editor3CustomData';
import {getContentStateFromHtml} from 'core/editor3/html/from-html';
import {htmlComesFromDraftjsEditor} from 'core/editor3/helpers/htmlComesFromDraftjsEditor';
import HTML_WITH_TABLE from './pastedHtmlWithTable.html';
import ng from 'core/services/ng';
import {CustomEditor3Entity} from 'core/editor3/constants';
import {editor3StateToHtml} from 'core/editor3/html/to-html/editor3StateToHtml';
import {createBlockAndContent} from './utils';

describe('editor3.handlePastedText', () => {
    it('should insert text without selection', () => {
        const editorState = EditorState.createWithContent(
            ContentState.createFromText('paste before this'),
        );
        const pastedContent = ContentState.createFromText('some text ');

        const editorAfterPaste = insertContentInState(editorState, pastedContent, []);
        const [text] = editorAfterPaste.getCurrentContent().getBlocksAsArray()
            .map((b) => b.getText());

        expect(text).toBe('some text paste before this');
    });

    it('should insert text with selection at the end', () => {
        let editorState = EditorState.createWithContent(
            ContentState.createFromText('paste after this '),
        );
        const pastedContent = ContentState.createFromText('some text');

        editorState = cursorAtEndPosition(editorState);

        const editorAfterPaste = insertContentInState(editorState, pastedContent, []);
        const [text] = editorAfterPaste.getCurrentContent().getBlocksAsArray()
            .map((b) => b.getText());

        expect(text).toBe('paste after this some text');
    });

    it('should insert text with selection in the middle', () => {
        let editorState = EditorState.createWithContent(
            ContentState.createFromText('paste after this!'),
        );
        const pastedContent = ContentState.createFromText(' some text');

        editorState = cursorAtPosition(editorState, 16);

        const editorAfterPaste = insertContentInState(editorState, pastedContent, []);
        const [text] = editorAfterPaste.getCurrentContent().getBlocksAsArray()
            .map((b) => b.getText());

        expect(text).toBe('paste after this some text!');
    });

    it('should keep undo/redo history consistent', () => {
        let editorState = EditorState.createWithContent(
            ContentState.createFromText('paste after this'),
        );
        const pastedContent = ContentState.createFromText(' some text');

        editorState = cursorAtEndPosition(editorState);

        const editorAfterPaste = insertContentInState(editorState, pastedContent, []);
        const [text] = editorAfterPaste.getCurrentContent().getBlocksAsArray()
            .map((b) => b.getText());

        expect(text).toBe('paste after this some text');

        const cursorAfterPaste = editorAfterPaste.getSelection().getEndOffset();
        const editorAfterUndo = EditorState.undo(editorAfterPaste);

        const cursorAfterUndo = editorAfterUndo.getSelection().getEndOffset();
        const editorAfterRedo = EditorState.redo(EditorState.redo(editorAfterUndo));
        const cursorAfterRedo = editorAfterRedo.getSelection().getEndOffset();

        expect(cursorAfterPaste).toBe(26);
        expect(cursorAfterUndo).toBe(16);
        expect(cursorAfterRedo).toBe(26);
    });

    describe('insertContentInState', () => {
        it('should maintain the data stored on the first block after pasting', () => {
            // tslint:disable
            /* eslint-disable */
            const rawState: any = {"blocks":[{"key":"38k8j","text":"","type":"unstyled","depth":0,"inlineStyleRanges":[],"entityRanges":[],"data":{"MULTIPLE_HIGHLIGHTS":{"lastHighlightIds":{"COMMENT":0,"ANNOTATION":1,"ADD_SUGGESTION":0,"DELETE_SUGGESTION":0,"TOGGLE_BOLD_SUGGESTION":0,"TOGGLE_ITALIC_SUGGESTION":0,"TOGGLE_UNDERLINE_SUGGESTION":0,"TOGGLE_SUBSCRIPT_SUGGESTION":0,"TOGGLE_SUPERSCRIPT_SUGGESTION":0,"TOGGLE_STRIKETHROUGH_SUGGESTION":0,"BLOCK_STYLE_SUGGESTION":0,"SPLIT_PARAGRAPH_SUGGESTION":0,"MERGE_PARAGRAPHS_SUGGESTION":0,"DELETE_EMPTY_PARAGRAPH_SUGGESTION":0,"ADD_LINK_SUGGESTION":0,"REMOVE_LINK_SUGGESTION":0,"CHANGE_LINK_SUGGESTION":0},"highlightsStyleMap":{"ANNOTATION-1":{"borderBottom":"4px solid rgba(100, 205, 0, 0.6)"}},"highlightsData":{"ANNOTATION-1":{"data":{"msg":"{\"blocks\":[{\"key\":\"67k35\",\"text\":\"test annotation\",\"type\":\"unstyled\",\"depth\":0,\"inlineStyleRanges\":[],\"entityRanges\":[],\"data\":{}}],\"entityMap\":{}}","annotationType":"regular","authorId":"5acb79292e03ed5d2a84bbd6","author":"John Doe","email":"a@a.com","date":"2019-04-05T10:41:55.672Z","avatar":null},"type":"ANNOTATION"}}}}},{"key":"eh526","text":"second line","type":"unstyled","depth":0,"inlineStyleRanges":[{"offset":7,"length":4,"style":"ANNOTATION-1"}],"entityRanges":[],"data":{}}],"entityMap":{}};

            const contentState = convertFromRaw(rawState);

            const selectionState = SelectionState.createEmpty(contentState.getFirstBlock().getKey()).merge({
                anchorOffset: 0,
                focusOffset: 0,
            }) as SelectionState;

            const editorState1 = EditorState.acceptSelection(
                EditorState.createWithContent(contentState),
                selectionState,
            );

            expect(
                getAnnotationsFromContentState(editorState1.getCurrentContent())[0].body,
            ).toBe('<p>test annotation</p>');

            const editorState2 = insertContentInState(editorState1, ContentState.createFromText('first line'), []);

            expect(
                getAnnotationsFromContentState(editorState2.getCurrentContent())[0].body,
            ).toBe('<p>test annotation</p>');
        });
    });

    it('can keep spaces/line-breaks in plain text', () => {
        const text = '  foo\n   bar';
        const contentState = getContentStateFromHtml(createHtmlFromText(text));

        expect(contentState.getPlainText('\n')).toEqual(text);
    });

    it('should handle table blocks', () => {
        const contentState = getContentStateFromHtml(HTML_WITH_TABLE);
        const blocks = contentState.getBlocksAsArray();

        expect(htmlComesFromDraftjsEditor(HTML_WITH_TABLE, false)).toBe(false);

        expect(blocks.length).toBe(2);
        expect(blocks[0].getType()).toBe("atomic");

        const entity = contentState.getEntity(blocks[0].getEntityAt(0));
        expect(entity.getType()).toBe("TABLE");

        const tableData = entity.getData().data;
        expect(tableData.numRows).toBe(6);
        expect(tableData.numCols).toBe(4);
    });
});

describe('pasteContentFromOpenEditor', () => {
    const destEditorKey = 'dest-editor';
    const srcEditorKey = 'src-editor';
    const text = 'pasted text';
    let editorState: EditorState;
    let onChangeCalled: boolean;
    let onChange: (e: EditorState) => void;

    beforeEach(() => {
        editorState = EditorState.createWithContent(ContentState.createFromText(''));
        onChangeCalled = false;
        onChange = () => {
            onChangeCalled = true;
        };
    });

    afterEach(() => {
        delete window[EDITOR_COPY_METADATA];
        delete window[EDITOR_GLOBAL_REFS];
    });

    it('returns not-handled when there is no copy metadata', () => {
        expect(pasteContentFromOpenEditor(text, editorState, destEditorKey, onChange, [])).toBe('not-handled');
    });

    it('returns not-handled when the content hash does not match', () => {
        window[EDITOR_COPY_METADATA] = {editorKey: srcEditorKey, contentHash: hashString('something else')};

        expect(pasteContentFromOpenEditor(text, editorState, destEditorKey, onChange, [])).toBe('not-handled');
    });

    it('returns not-handled when source and destination are the same editor', () => {
        window[EDITOR_COPY_METADATA] = {editorKey: destEditorKey, contentHash: hashString(text)};

        expect(pasteContentFromOpenEditor(text, editorState, destEditorKey, onChange, [])).toBe('not-handled');
    });

    it('returns not-handled when the source editor is not registered in this window', () => {
        window[EDITOR_COPY_METADATA] = {editorKey: srcEditorKey, contentHash: hashString(text)};
        window[EDITOR_GLOBAL_REFS] = {};

        expect(pasteContentFromOpenEditor(text, editorState, destEditorKey, onChange, [])).toBe('not-handled');
    });

    it('returns not-handled when the source editor has no internal clipboard', () => {
        window[EDITOR_COPY_METADATA] = {editorKey: srcEditorKey, contentHash: hashString(text)};
        window[EDITOR_GLOBAL_REFS] = {[srcEditorKey]: {getClipboard: () => null}};

        expect(pasteContentFromOpenEditor(text, editorState, destEditorKey, onChange, [])).toBe('not-handled');
    });

    it('returns handled and calls onChange when source is a valid same-window editor', () => {
        const block = new ContentBlock({key: 'b1', text: 'clipboard content', type: 'unstyled'});
        const mockEditor = {getClipboard: () => List([block])};

        window[EDITOR_COPY_METADATA] = {editorKey: srcEditorKey, contentHash: hashString(text)};
        window[EDITOR_GLOBAL_REFS] = {[srcEditorKey]: mockEditor};

        const result = pasteContentFromOpenEditor(text, editorState, destEditorKey, onChange, []);

        expect(result).toBe('handled');
        expect(onChangeCalled).toBe(true);
    });

    it('preserves custom tag inline styles from the source editor internal clipboard', () => {
        // Simulates same-window paste where the source editor has a custom tag style applied.
        // The internal clipboard path must preserve these styles intact; an HTML round-trip
        // would lose them because the CSS fingerprint is not in the inlineStyleRanges.
        let resultEditorState: EditorState | null = null;
        const styledChar = CharacterMetadata.create({style: OrderedSet(['EDITOR_TAG_PEOPLE'])});
        const block = new ContentBlock({
            key: 'b1',
            text: 'tagged text',
            type: 'unstyled',
            characterList: List(Array(11).fill(styledChar)),
        });
        const mockEditor = {getClipboard: () => List([block])};

        window[EDITOR_COPY_METADATA] = {editorKey: srcEditorKey, contentHash: hashString(text)};
        window[EDITOR_GLOBAL_REFS] = {[srcEditorKey]: mockEditor};

        pasteContentFromOpenEditor(
            text, editorState, destEditorKey,
            (s) => { resultEditorState = s; },
            ['EDITOR_TAG_PEOPLE'],
        );

        const pastedBlock = resultEditorState.getCurrentContent().getBlocksAsArray()
            .find((b) => b.getText() === 'tagged text');

        expect(pastedBlock).toBeDefined();
        expect(pastedBlock.getInlineStyleAt(0).has('EDITOR_TAG_PEOPLE')).toBe(true);
    });
});

describe('handlePastedText with editor3 block markup', () => {
    const html = '<p>Before</p><div class="multi-line-quote"><p>Quoted</p></div>';

    function getAtomicEntityTypes(contentState: ContentState): Array<string> {
        return contentState.getBlocksAsArray()
            .filter((block) => block.getType() === 'atomic')
            .map((block) => contentState.getEntity(block.getEntityAt(0)).getType());
    }

    function paste(editorFormat: Array<string>, suggestingMode = false, pastedHtml = html): ContentState {
        let pasted: ContentState | null = null;

        spyOn(ng, 'get').and.returnValue({identity: {_id: 'user-1'}});

        handlePastedText.call(
            {
                editorKey: 'paste-target',
                props: {
                    editorState: EditorState.createEmpty(),
                    editorFormat,
                    suggestingMode,
                    onChange: (editorState: EditorState) => {
                        pasted = editorState.getCurrentContent();
                    },
                    onPasteFromSuggestingMode: (content: ContentState) => {
                        pasted = content;
                    },
                },
            },
            'Before\nQuoted',
            pastedHtml,
        );

        return pasted;
    }

    it('makes a multi-line quote in a field that allows it', () => {
        expect(getAtomicEntityTypes(paste(['multi-line quote']))).toEqual([CustomEditor3Entity.MULTI_LINE_QUOTE]);
    });

    it('keeps the quote as text in a field that does not allow it', () => {
        const contentState = paste(['bold']);

        expect(getAtomicEntityTypes(contentState)).toEqual([]);
        expect(contentState.getPlainText('|')).toContain('Quoted');
    });

    it('keeps the description of an embed that only holds media, which pasting removes', () => {
        const embedHtml = editor3StateToHtml(createBlockAndContent(CustomEditor3Entity.EMBED, {
            data: {html: '<img src="https://example.com/picture.jpg" alt="">'},
            description: 'Caption',
        }).contentState);
        const contentState = paste(['embed'], false, embedHtml);

        expect(embedHtml).toContain('<div class="embed-block"><img');
        expect(getAtomicEntityTypes(contentState)).toEqual([]);
        expect(contentState.getPlainText('|')).toContain('Caption');
    });

    it('keeps the quote as text in a field that does not allow it in suggesting mode', () => {
        const contentState = paste(['bold'], true);

        expect(getAtomicEntityTypes(contentState)).toEqual([]);
        expect(contentState.getPlainText('|')).toBe('Before|Quoted');
    });
});
