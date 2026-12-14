/* eslint-disable complexity */
import {
    EditorState,
    convertFromRaw,
    ContentState,
    RawDraftContentState,
} from 'draft-js';
import {createStore, Store} from 'redux';
import {pick, get, debounce} from 'lodash';
import {sanitizeHtmlContent} from 'core/helpers/sanitize-html-input';
import {
    PopupTypes,
    setAbbreviations,
    EditorLimit,
} from '../actions';
import {
    fieldsMetaKeys,
    getFieldMetadata,
    FIELD_KEY_SEPARATOR,
} from '../helpers/fieldsMeta';
import {getContentStateFromHtml, getMediaAssociations} from '../html/from-html';
import {getAnnotationsFromContentState, getAnnotationsFromItem} from '../helpers/editor3CustomData';
import {
    initializeHighlights,
    prepareHighlightsForExport,
} from '../helpers/highlights';
import {removeInlineStyles} from '../helpers/removeFormat';
import reducers from '../reducers';
import {LinkDecorator} from '../components/links/LinkDecorator';
import {
    getSpellcheckingDecorator,
    ISpellcheckWarningsByBlock,
} from '../components/spellchecker/SpellcheckerDecorator';
import {appConfig} from 'appConfig';
import {
    customEditorTags,
    formattingOptionsUnsafeToParseFromHTML,
} from 'apps/workspace/content/components/get-content-profiles-form-config';
import {RICH_FORMATTING_OPTION, IArticle} from 'superdesk-api';
import {
    CharacterLimitUiBehavior,
    DEFAULT_UI_FOR_EDITOR_LIMIT,
} from 'apps/authoring/authoring/components/CharacterCountConfigButton';
import {getMiddlewares} from 'core/redux-utils';
import {getTextLimitHighlightDecorator} from '../components/text-length-overflow-decorator';
import {ThinSpaceDecorator} from '../components/thin-spaces/ThinSpaceDecorator';
import {CompositeDecoratorCustom} from './composite-decorator-custom';
import {IAcceptSuggestion} from '../components/spellchecker/SpellcheckerContextMenu';
import {IActiveCell} from '../components/tables/TableBlock';
import {is} from 'immutable';

export const ignoreInternalAnnotationFields = (annotations) =>
    annotations.map((annotation) => pick(annotation, ['id', 'type', 'body']));

interface IProps {
    editorState?: RawDraftContentState;
    language?: any;
    debounce?: any;
    onChange?: any;
    readOnly?: any;
    singleLine?: any;
    plainText?: any;
    tabindex?: any;
    showTitle?: any;
    editorFormat?: Array<RICH_FORMATTING_OPTION>;
    item?: any;
    svc?: any;
    trim?: any;
    value?: any;
    limitBehavior?: CharacterLimitUiBehavior;
    limit?: number;
    softLimit?: number;
    showFloatingCount?: boolean;
}

export interface IEditorStore {
    editorState: EditorState;
    searchTerm: { pattern: string; index: number; caseSensitive: boolean };
    popup: { type: any; data?: any };
    readOnly: boolean;
    locked: boolean;
    showToolbar: any;
    singleLine?: boolean;
    plainText: boolean;
    tabindex: any;
    showTitle: any;
    activeCell?: IActiveCell;
    editorFormat: Array<RICH_FORMATTING_OPTION>;
    onChangeValue: any;
    item: any;
    spellchecking: {
        language: string;
        enabled: boolean;
        inProgress: boolean;
        warningsByBlock: ISpellcheckWarningsByBlock;
    };
    suggestingMode: any;
    invisibles: any;
    svc: any;
    abbreviations: any;
    loading: boolean;
    limitConfig?: EditorLimit;
    softLimitConfig?: number;
    showFloatingCount?: boolean;
}

let editor3Stores = [];

interface IDecoratorStateCache {
    invisibles: boolean | undefined;
}

// Cache for tracking decorator state changes across calls.
// This allows us to detect when configuration changes i.e invisibles toggle on/off
// and trigger decorator reapplication only when actually needed.
// Currently tracks invisibles, but can be extended for other decorator dependencies in the future
let decoratorStateCache: IDecoratorStateCache = {
    invisibles: undefined,
};

interface IOptions {
    spellchecker?: {
        acceptSuggestion: IAcceptSuggestion,
        enabled?: boolean,
        language?: string,
        warnings?: ISpellcheckWarningsByBlock,
    };
    limitConfig?: EditorLimit,
    softLimitConfig?: number,
    invisibles?: boolean;
    editorState?: {
        current: EditorState,
        next: EditorState
    }
}

export const getDecorators = (options: IOptions) => {
    const {limitConfig, softLimitConfig, spellchecker, editorState, invisibles} = options;

    // improve performance by not replacing decorators when possible.
    let mustReApplyDecorators = false;

    const decorators: Array<{strategy: any, component: any}> = [LinkDecorator];
    const invisiblesChanged = decoratorStateCache.invisibles !== invisibles;

    if (invisibles === true) {
        // When invisbile is toggled on, add ThinSpaceDecorator and force reapplication
        mustReApplyDecorators = true;
        decorators.push(ThinSpaceDecorator);
    } else if (invisiblesChanged) {
        // When invisibles is toggled off, we must reapply decorators
        // to remove the ThinSpaceDecorator that was previously added in the editor
        mustReApplyDecorators = true;
    }

    if (
        spellchecker != null
        && spellchecker.enabled === true
        && spellchecker.warnings != null
        && spellchecker.language != null
    ) {
        mustReApplyDecorators = true;

        decorators.push(
            getSpellcheckingDecorator(spellchecker.language, spellchecker.warnings, spellchecker.acceptSuggestion),
        );
    }

    const isHardHighlight = limitConfig?.ui === 'highlight' && typeof limitConfig?.chars === 'number';
    const isSoftHighlight = typeof softLimitConfig === 'number';

    if (isHardHighlight || isSoftHighlight) {
        mustReApplyDecorators = true;

        decorators.push(
            getTextLimitHighlightDecorator(
                limitConfig?.chars,
                softLimitConfig,
            ),
        );
    }

    // Update cache with current invisibles state for next comparison
    decoratorStateCache.invisibles = invisibles;

    if (hasLinkCountChanged(editorState)) {
        mustReApplyDecorators = true;
    }

    return {
        decorator: new CompositeDecoratorCustom(decorators),
        mustReApplyDecorators,
    };
};

/**
 * @param spellcheck ng service or null
 */
export function getInitialSpellcheckerData(spellcheck, language: string): IEditorStore['spellchecking'] {
    const spellcheckerDisabledInConfig = appConfig.features?.useTansaProofing === true;

    if (spellcheck != null) {
        if (!spellcheckerDisabledInConfig) {
            spellcheck.setLanguage(language);
        }
    }

    return {
        language: language,
        enabled:
            !spellcheckerDisabledInConfig &&
            spellcheck != null,
        inProgress: false,
        warningsByBlock: {},
    };
}

export function initializeSpellchecker(dispatch, spellcheck): Promise<void> {
    return new Promise<void>((resolve) => {
        if (spellcheck != null) {
            Promise.all([
                spellcheck.getAbbreviationsDict(),

                // after we have the dictionary, force update the editor to highlight typos
                // if another action is dispatched, `dispatch(forceUpdate())` isn't needed
                spellcheck.getDict(),
            ]).then((res) => {
                const [abbreviations] = res;

                dispatch(setAbbreviations(abbreviations || {}));

                setTimeout(() => {
                    resolve();
                });
            });
        }
    });
}

/**
 * @name createEditorStore
 * @description Returns a new redux store.
 * @param {Object} props The properties of the editor (for Angular, the controller instance).
 * @param {Boolean=} isReact True if the store is created for a React component.
 * @returns {Object} Redux store.
 */
export default function createEditorStore(
    props: IProps,
    spellcheck,
    isReact = false,
): Store<IEditorStore> {
    const content = getInitialContent(props);

    const onChangeValue = isReact
        ? props.onChange
        : debounce(onChange.bind(props), props.debounce);

    const limitConfig: EditorLimit | null = !props.limit
        ? null
        : {
            ui: props.limitBehavior || DEFAULT_UI_FOR_EDITOR_LIMIT,
            chars: props.limit,
        };

    const softLimitConfig: number | null = !props.softLimit
        ? null
        : props.softLimit;

    let editorState = EditorState.createWithContent(
        content,
        getDecorators({
            spellchecker: {acceptSuggestion: 'store-based'},
            limitConfig,
            softLimitConfig,
            invisibles: false,
        }).decorator,
    );

    const store: Store<IEditorStore> = createStore<IEditorStore, any, any, any>(
        reducers,
        {
            editorState,
            searchTerm: {pattern: '', index: -1, caseSensitive: false},
            popup: {type: PopupTypes.Hidden},
            readOnly: props.readOnly,
            locked: false, // when true, main editor is disabled (ie. when editing sub-components like tables or images)
            showToolbar: (props.editorFormat || []).length > 0,
            singleLine: props.singleLine,
            plainText: props.plainText,
            tabindex: props.tabindex,
            showTitle: props.showTitle,
            activeCell: null, // currently focused table cell
            editorFormat: props.editorFormat || [],
            onChangeValue: onChangeValue,
            item: props.item,
            spellchecking: getInitialSpellcheckerData(spellcheck, props.language),
            suggestingMode: false,
            invisibles: false,
            svc: props.svc,
            abbreviations: {},
            loading: false,
            limitConfig,
            softLimitConfig,
            showFloatingCount: props.showFloatingCount === true,
        },
        getMiddlewares(),
    );

    initializeSpellchecker(store.dispatch, spellcheck);

    editor3Stores.push(store);

    return store;
}

export function getStores() {
    return editor3Stores;
}

export function unsetStore() {
    return editor3Stores = [];
}

export function getAnnotationsForField(item: IArticle, fieldId: string) {
    return ignoreInternalAnnotationFields(
        getAnnotationsFromItem(item, fieldId),
    );
}

export function getAnnotationsForStorage(contentState: ContentState) {
    return ignoreInternalAnnotationFields(
        getAnnotationsFromContentState(contentState),
    );
}

/**
 * Generate item annotations field
 *
 * @param {Object} item
 */
export function generateAnnotations(item) {
    item.annotations = ignoreInternalAnnotationFields(
        getAnnotationsFromItem(item, 'body_html'),
    );
}

export function prepareEditor3StateForExport(contentState: ContentState): ContentState {
    const decorativeStyles = ['HIGHLIGHT', 'HIGHLIGHT_STRONG'];
    const contentStateCleaned = removeInlineStyles(
        contentState,
        decorativeStyles,
    );

    return prepareHighlightsForExport(
        EditorState.createWithContent(contentStateCleaned),
    ).getCurrentContent();
}

// `this` points to Editor3Directive
export function onChange() {
    // call on change with scope updated
    this.$rootScope.$applyAsync(() => {
        this.onChange();
    });
}

/**
 * @name getInitialContent
 * @param {Object} props Controller hosting the editor
 * @description Gets the initial content state of the editor based on available information.
 * If an editor state is available as saved in the DB, we use that, otherwise we attempt to
 * use available HTML. If none are available, an empty ContentState is created.
 */
export function getInitialContent(props): ContentState {
    // support standalone instance of editor3 which is not connected to item field
    if (props.editorState != null) {
        var contentState = convertFromRaw(
            props.editorState instanceof Array
                ? props.editorState[0]
                : props.editorState,
        );

        return initializeHighlights(
            EditorState.createWithContent(contentState),
        ).getCurrentContent();
    }

    const customTagStyles = new Set(customEditorTags.map(({editor3Style}) => editor3Style));

    const hasUnsafeFormattingOptions = props.editorFormat != null && props.editorFormat.some(
        (option: RICH_FORMATTING_OPTION) => {
            return formattingOptionsUnsafeToParseFromHTML.includes(option) || customTagStyles.has(option);
        },
    );

    /**
     * To avoid synchronization issues between html/plaintext values and draftjs object,
     * draftjs object is only used when there are formatting options enabled that can't be parsed from HTML.
     */
    if (hasUnsafeFormattingOptions) {
        const draftjsRawState = getFieldMetadata(
            props.item,
            props.pathToValue,
            fieldsMetaKeys.draftjsState,
        );

        if (draftjsRawState != null) {
            let initialContent = convertFromRaw(draftjsRawState);

            return initializeHighlights(
                EditorState.createWithContent(initialContent),
            ).getCurrentContent();
        }
    }

    const value =
        props.value ||
        get(props.item, props.pathToValue.replace(FIELD_KEY_SEPARATOR, '.'));

    if (value != null && value !== '') {
        if (props.plainText === true) { // no formatting, just plain text
            return ContentState.createFromText(value);
        }

        if (props.singleLine === true) {
            // can have inline tags, but should be treated as single line (ie. no paragraphs)
            return getContentStateFromHtml(sanitizeHtmlContent(value));
        }

        // we have only HTML (possibly legacy editor2 or ingested item)
        return getContentStateFromHtml(value, getMediaAssociations(props.pathToValue, props.item.associations));
    }

    return ContentState.createFromText('');
}

/**
 * Sync editor embeds in item.associations
 */
export function syncAssociations(item: IArticle, rawState: RawDraftContentState): void {
    const associations = Object.assign({}, item.associations);

    Object.keys(associations).forEach((key) => {
        if (key.startsWith('editor_')) {
            associations[key] = null;
        }
    });

    Object.keys(rawState.entityMap).forEach((key) => {
        associations['editor_' + key] = get(
            rawState.entityMap[key],
            'data.media',
        );
    });

    item.associations = associations;
}

const getEditorLinkEntitiesCount = (contentState: ContentState) => {
    let count = 0;

    contentState.getBlockMap().forEach((block) => {
        block.findEntityRanges(
            (char) => {
                const entityKey = char.getEntity();

                return entityKey !== null && contentState.getEntity(entityKey).getType() === 'LINK';
            },
            () => {
                count += 1;
            },
        );
    });
    return count;
};

const hasLinkCountChanged = (editorState: IOptions['editorState']) => {
    const {current, next} = editorState ?? {};

    if (!current || !next || is(current, next)) {
        return false;
    }

    const currentLinkCount = getEditorLinkEntitiesCount(current.getCurrentContent());
    const nextLinkCount = getEditorLinkEntitiesCount(next.getCurrentContent());

    return currentLinkCount !== nextLinkCount;
};