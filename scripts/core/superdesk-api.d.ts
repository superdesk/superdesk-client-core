/* tslint:disable */

declare module 'superdesk-api' {
    // TYPESCRIPT TYPES

    type OrderedMap<K, V> = import('immutable').OrderedMap<K, V>;
    type GenericFormFieldType = import('../core/ui/components/generic-form/interfaces/form').GenericFormFieldType;
    type Paths<T> = import('@sourcefabric/common/dist/src/utils/index').Paths<T>;

    export interface DeepReadonlyArray<T> extends ReadonlyArray<DeepReadonly<T>> { };

    export type DeepReadonlyObject<T> = {
        readonly [P in keyof T]: DeepReadonly<T[P]>;
    }

    export type DeepReadonly<T> =
        T extends Function
        ? T
        : T extends Array<infer U>
        ? DeepReadonlyArray<U>
        : DeepReadonlyObject<T>;

    export type Omit<K, V> = Pick<K, Exclude<keyof K, V>>;

    export type IArrayKeyed<T> = Array<{key: string; value: T}>;

    export type ICallable = (...args: Array<any>) => any;

    export type Dictionary<K, V> = {[key: string]: V};

    // FORMATS
    export type ObjectId = string;


    // AUTHORING-REACT

    export interface IAuthoringFieldV2 {
        id: string;
        name: string;
        fieldType: string;
        fieldConfig: unknown & Partial<ICommonFieldConfig>;

        // the field's vocabulary `helper_text`, shown under the input
        helperText?: string;
    }

    export type IFieldsV2 = OrderedMap<string, IAuthoringFieldV2>;

    export interface IContentProfileV2 {
        id: string;
        name: string;
        header: IFieldsV2;
        content: IFieldsV2;
    }

    /**
     * in some cases e.g. autosave it is desirable to get an incomplete entity for performance reasons
     * by skipping derived data
     */
    export type IStoreValueIncomplete = boolean;

    export interface IFieldAdapter<T> {
        getFieldV2: (
            fieldEditor,
            fieldSchema,

            // If a field depends on another field being present in the editor
            // this function is used to check the presence of that dependency field
            fieldExists: (fieldId: string) => boolean
        ) => IAuthoringFieldV2;

        /**
         * Allows to customize where values are stored.
         *
         * By default, custom fields are stored in IArticle['extra'].
         * Some fields may require a different storing strategy.
         * For example, editor3 fields need to store `RawDraftContentState` in `IArticle['fields_meta']`
         * HTML or plaintext version of the data in another location, and possibly annotations in third location.
         */
        storeValue?(value: unknown, article: T, config: unknown, preferIncomplete: IStoreValueIncomplete): T;

        /**
         * If defined, {@link ICustomFieldType.retrieveStoredValue} will not be used
         */
        retrieveStoredValue?(item: T, authoringStorage: IAuthoringStorage<T>, config: unknown): unknown;

        /**
         * Must return a value in operational format.
         */
        onToggledOn?: ICustomFieldType<unknown, unknown, unknown, unknown>['onToggledOn'];
    }

    export type IFieldsAdapter<T> = {[key: string]: IFieldAdapter<T>};

    export interface IStorageAdapter<T> {
        storeValue(value: unknown, fieldId: string, entity: T, config: unknown, fieldType: string): T;
        retrieveStoredValue(item: T, fieldId: string, fieldType: string, config: unknown): unknown;
    }

    export interface IAuthoringAutoSave<T> {
        /**
         * Must reject or resolve with null if autosave doesn't have data on item
         */
        get(id: string): Promise<T>;

        delete(id: string, etag: string): Promise<void>;

        cancel(): void;

        /**
         * A function that returns the article is used to improve performance.
         * In order to get the latest article, data has to be serialized. Using a function
         * allows to only do it once after timeout passes, instead of on every character change.
         */
        schedule(getItem: () => T, callback: (autosaved: T) => void, currentAutosavedItem: T): void;

        /**
        * Immediately autosaves without a delay if there is anything to autosave.
        * Is meant to be used before unmounting the component.
        */
        flush(): Promise<void>;
    }

    /**
     * {@link AuthoringReact} component will use this interface
     * instead of making network calls directly.
     * Alternative implementation can be used
     * to enable offline support.
     */
    export interface IAuthoringStorage<T> {
        forceLock(entity: T): Promise<T>;
        isLockedInCurrentSession(item: T): boolean;
        getEntity(id: string): Promise<T>;
        saveEntity(current: T, original: T): Promise<T>;
        closeAuthoring(
            current: T,
            original: T,
            hasUnsavedChanges: boolean,
            cancelAutosave: () => Promise<void>,
            doClose: () => void,
        ): Promise<{cancelled: boolean}>;
        getContentProfile(item: T, fieldsAdapter: IFieldsAdapter<T>): Promise<IContentProfileV2>;
        getUserPreferences(): Promise<any>;
        autosave: IAuthoringAutoSave<T>;
    }

    export type IFieldsData = import('immutable').Map<string, unknown>;

    export type IAuthoringValidationErrors = {[fieldId: string]: string};

    /**
     * Check authoring-react.tsx for comments on individual methods.
     */
    export interface IExposedFromAuthoring<T> {
        item: T;
        sideWidget: string | null; // side widget id

        /**
         * Computes the latest entity from fields data. `item` property in
         * this interface holds a bit of an older version of the item.
         * It is expensive to compute it on every render, that's why
         * we are passing a function instead.
         */
        getLatestItem(options?: {preferIncomplete?: IStoreValueIncomplete}): T;
        toggleTheme: () => void;
        proofreadingEnabled: boolean;
        printPreview: () => void;
        configureTheme: () => void;
        toggleSideWidget(id: string | null): void;
        contentProfile: IContentProfileV2;
        fieldsData: IFieldsData;
        authoringStorage: IAuthoringStorage<T>;
        storageAdapter: IStorageAdapter<T>;
        fieldsAdapter: IFieldsAdapter<T>;
        hasUnsavedChanges(): boolean;
        handleUnsavedChanges(): Promise<T>;
        discardUnsavedChanges(): Promise<void>;
        handleFieldsDataChange(fieldsData: IFieldsData): void;
        onItemChange(item: T): void;
        save(): Promise<T>;
        initiateClosing(): void;
        keepChangesAndClose(): void;
        stealLock(): void;
        reinitialize(item: T, profile?: IContentProfileV2): void;
        getValidationErrors(): IAuthoringValidationErrors;
        setValidationErrors(validationErrors: IAuthoringValidationErrors): void;
        spellchecker: {
            enabled: boolean;
            setSpellcheckerStatus: (enabled: boolean) => void;
        }
    }

    export interface IAuthoringOptions<T> {
        readOnly: boolean;
        actions: Array<ITopBarWidget<T>>;

        /**
         * @deprecated Ignored. The authoring toolbars are framework `SubNav`s and take their
         * background from the theme.
         */
        toolbarBgColor?: React.CSSProperties['backgroundColor'];

        /**
         * Optional context values for inline toolbar widgets.
         * Used by components that need access to setFullWidth and fullWidth state.
         */
        inlineToolbarContext?: {
            setFullWidth?: (() => void) | null;
            fullWidth?: boolean;
        };
    }

    export interface ITopBarWidget<T> {
        component: React.ComponentType<{entity: T}>;
        availableOffline: boolean;
        priority: IDisplayPriority;
        group: 'start' | 'middle' | 'end';
        keyBindings?: IKeyBindings;
    }

    interface IPropsAuthoringFieldTemplate {
        field: IAuthoringFieldV2;
        input: React.ReactNode;
        validationError?: string;
        miniToolbar?: React.ReactNode;

        // a field relying on these, like a lockable one, can not be unlocked unless the template renders them
        labelActions?: React.ReactNode;
    }

    interface IPropsAuthoring<T> {
        itemId: string;

        /**
         * Used for listening for updates via web sockets.
         * An empty array may be passed if updates do not apply i.e. when an editing an item embedded inside another DB record
         */
        resourceNames: Array<string>;

        getLanguage(entity: T): string;
        onClose(): void;
        authoringStorage: IAuthoringStorage<T>;
        storageAdapter: IStorageAdapter<T>;
        fieldsAdapter: IFieldsAdapter<T>;
        getActions?(options: IExposedFromAuthoring<T>): Array<IAuthoringAction>; // three dots menu actions
        getInlineToolbarActions?(options: IExposedFromAuthoring<T>): IAuthoringOptions<T>;

        getAuthoringPrimaryToolbarWidgets?(options: IExposedFromAuthoring<T>): Array<ITopBarWidget<T>>;
        getSecondaryToolbarWidgets?: (exposed: IExposedFromAuthoring<T>) => Array<ITopBarWidget<T>>;

        onEditingStart?(item: T): void;
        onEditingEnd?(item: T): void;

        // positioned relatively; shown at the same time as getSidePanel
        // used for rendering icon buttons of available side widgets
        getSidebar?(options: IExposedFromAuthoring<T>, readOnly: boolean): JSX.Element | null;

        // positioned absolutely; shown at the same time as getSidebar
        // used for side widgets
        getSidePanel?(options: IExposedFromAuthoring<T>, readOnly: boolean): React.ReactNode;

        /**
         * Rendered outside the authoring frame, so it is bound by neither the frame's
         * geometry nor the side widget slots. Used for panels that overlay the editor
         * rather than sit beside it, such as send to / publish.
         */
        getOverlayPanel?(options: IExposedFromAuthoring<T>): React.ReactNode;


        headerToolbar?: (options: IExposedFromAuthoring<T>) => Array<ITopBarWidget<T>>;

        disableWidgetPinning?: boolean; // defaults to false

        getSidebarWidgetsCount(options: IExposedFromAuthoring<T>): number;

        sideWidget: null | {
            pinnedId?: string;
            activeId?: string;
        };

        fieldTemplate?: React.ComponentType<IPropsAuthoringFieldTemplate>;

        /**
         * `null` when there is no widget at that index, or when the one there can not be opened
         * for this item.
         */
        getSideWidgetIdAtIndex(item: T, index: number, readOnly: boolean): string | null;
        onSideWidgetChange(openWidget: IPropsAuthoring<T>['sideWidget']): void;

        // Runs before re-render.
        onFieldChange?(
            fieldId: string,
            fieldsData: IFieldsData,
            computeLatestEntity: IExposedFromAuthoring<T>['getLatestItem'],
        ): IFieldsData;

        /**
         * @default true
         *
         * Will perform validation and not allow to save the item unless validation passes.
         *
         * It is sometimes desirable to skip validation in order to allow users to move fast
         * and only validate before item changes state e.g. publishing of an article.
         */
        validateBeforeSaving?: boolean;

        headerCollapsed?: boolean; // initial value
        autoFocus?: boolean; // defaults to true; will focus first input

        /**
         * Added to the root element so a consumer can scope styles to its own editor.
         * The root is `display: contents`, so it only works as an ancestor in descendant selectors.
         */
        className?: string;

        /**
         * This method is only relevant if you're conditionally hiding this component
         * e.g. rendering inside a closed accordion
         *
         * `makeVisible` will only be called when it is necessary to perform a DOM related operation.
         * e.g. scrolling to a validation error
         */
        makeVisible?(): Promise<void>;
    }

    // AUTHORING-REACT FIELD TYPES - attachments

    export type IAttachmentsValueOperational = Array<{id: IAttachment['_id']}>;
    export type IAttachmentsValueStorage = IAttachmentsValueOperational;
    export type IAttachmentsUserPreferences = never;
    export type IAttachmentsConfig = ICommonFieldConfig;

    // AUTHORING-REACT FIELD TYPES - boolean
    export type IBooleanFieldValueOperational = boolean | null;
    export type IBooleanFieldValueStorage = IValueOperational;
    export type IBooleanFieldUserPreferences = never;

    // AUTHORING-REACT FIELD TYPES - plain text
    export type IPlainTextFieldValueOperational = string | null;
    export type IPlainTextFieldValueStorage = IValueOperational;
    export type IPlainTextFieldUserPreferences = never;
    export interface IPlainTextFieldConfig extends ICommonFieldConfig {
        maxLength?: number;

        // shows the value as read-only text until the user unlocks it
        lockable?: boolean;

        // an alternative way of setting the value. Rendered only while the field is editable
        helperComponent?: React.ComponentType<{
            onChange: (value: string | null) => void;
            readOnly: boolean;
        }>;
    }

    // AUTHORING-REACT FIELD TYPES - date

    export type IDateValueOperational = string;
    export type IDateValueStorage = IDateValueOperational;
    export type IDateUserPreferences = never;

    export interface IDateShortcut {
        label: string;
        value: number;
        term: 'days' | 'weeks' | 'months' | 'years';
    }

    export interface IDateFieldConfig extends ICommonFieldConfig {
        shortcuts?: Array<IDateShortcut>;
    }

    // AUTHORING-REACT FIELD TYPES - date

    export interface ILocated {
        /** dateline format - list of fields which should be used to identify the place */
        dateline: 'city' | 'city,state' | 'city,country' | 'city,state,country';

        city: string;
        state: string;
        country: string;

        city_code: string;
        state_code: string;
        country_code: string;

        /** timezone identifier, eg. Europe/Prague  */
        tz: string;

        /** scheme identifier */
        scheme: string;

        /** code for place in the scheme */
        code: string;

        /** geonames place data */
        place?: IGeoName;
    }

    export type IDatelineValueOperational = {
        date?: string;
        source?: string;
        located?: ILocated;
        text?: string;
    };
    export type IDatelineValueStorage = IDatelineValueOperational;
    export type IDatelineUserPreferences = never;
    export interface IDatelineFieldConfig extends ICommonFieldConfig {
        hideDate?: boolean;
    }

    // AUTHORING-REACT FIELD TYPES - time

    export type ITimeValueOperational = string; // ISO 8601, 13:59:01.123
    export type ITimeValueStorage = ITimeValueOperational;
    export interface ITimeFieldConfig extends ICommonFieldConfig {
        allowSeconds?: boolean;
    };
    export type ITimeUserPreferences = never;

    // AUTHORING-REACT FIELD TYPES - datetime

    export type IDateTimeValueOperational = Date | null;
    export type IDateTimeValueStorage = IDateTimeValueOperational;
    export interface IDateTimeFieldConfig extends ICommonFieldConfig {
        allowSeconds?: boolean;
        getTimeHeaderTemplate?: (
            value: Date | null,
            onChange: (nextValue: Date | null) => void,
        ) => React.ReactNode;
        getTimeFooterTemplate?: (
            value: Date | null,
            onChange: (nextValue: Date | null) => void,
        ) => React.ReactNode;
    };
    export type IDateTimeUserPreferences = never;

    // AUTHORING-REACT FIELD TYPES - tag input

    export type ITagInputValueOperational = Array<string> | null;
    export type ITagInputValueStorage = ITagInputValueOperational;
    export interface ITagInputFieldConfig extends ICommonFieldConfig { };
    export type ITagInputUserPreferences = never;

    // AUTHORING-REACT FIELD TYPES - duration

    export type IDurationValueOperational = number; // number of seconds
    export type IDurationValueStorage = IDurationValueOperational;
    export type IDurationFieldConfig = never;
    export type IDurationUserPreferences = never;

    // AUTHORING-REACT FIELD TYPES - dropdown

    export interface ITreeWithLookup<T> {
        nodes: Array<ITreeNode<T>>;
        lookup: {
            [id: string]: ITreeNode<T>;
        };
    }

    export type IDropdownValue = unknown;

    export interface IDropdownOption {
        id: string | number;
        label: string;
        parent?: IDropdownOption['id'];
        color?: string;

        /**
         * Short code for the coloured badge, with `label` written beside it as text. Set it for a
         * vocabulary whose items are codes with names ({qcode: 1, name: 'Urgent'}), so the name is
         * not swallowed by the badge. Left out, the badge carries the label.
         */
        badgeLabel?: string;
    }

    export interface IDropdownConfigVocabulary extends ICommonFieldConfig {
        source: 'vocabulary';
        vocabularyId: IVocabulary['_id'];
        multiple: boolean;
        filter?(vocabulary: IVocabularyItem): boolean;
        canSelectBranchWithChildren?: boolean;
    }

    export interface IDropdownConfigRemoteSource extends ICommonFieldConfig {
        source: 'remote-source';
        searchOptions(
            searchTerm: string,
            language: string,
            callback: (result: ITreeWithLookup<unknown>) => void,
        ): void;
        getLabel(item: unknown): string;
        getId(item: unknown): string;
        canSelectBranchWithChildren?: boolean;
        optionTemplate?: React.ComponentType<{item: unknown}>;
        valueTemplate?: React.ComponentType<{item: unknown}>;
        multiple: boolean;
    }

    /**
     * Prioritize using IDropdownConfigManualSource/IDropdownConfigVocabulary/IDropdownConfigRemoteSource
     * if any of those can satisfy your use-case
     */
    export interface IDropdownTreeConfig extends ICommonFieldConfig {
        source: 'dropdown-tree';
        getItems(): ITreeWithLookup<unknown>;
        getLabel(item: unknown): string;
        getId(item: unknown): string;
        canSelectBranchWithChildren?: boolean;
        optionTemplate?: React.ComponentType<{item: unknown}>;
        valueTemplate?: React.ComponentType<{item: unknown}>;
        multiple: boolean;
    }

    export interface IDropdownConfigManualSource extends ICommonFieldConfig {
        source: 'manual-entry';
        type: 'text' | 'number';
        options: Array<IDropdownOption>;
        roundCorners: boolean;
        multiple: boolean;
        canSelectBranchWithChildren?: boolean;
    }

    export type IDropdownConfig =
        IDropdownConfigManualSource
        | IDropdownConfigVocabulary
        | IDropdownConfigRemoteSource
        | IDropdownTreeConfig;


    // AUTHORING-REACT FIELD TYPES - editor3

    export interface IEditor3ValueOperational {
        store: import('redux').Store<any>; // IEditorStore
        contentState: import('draft-js').ContentState;
    }

    export interface IEditor3ValueStorage {
        rawContentState: import('draft-js').RawDraftContentState;
    }

    export interface IEditor3Config extends ICommonFieldConfig {
        editorFormat?: Array<RICH_FORMATTING_OPTION>;
        minLength?: number;
        maxLength?: number;
        maxSoftLength?: number;
        showFloatingCount?: boolean;
        compact?: boolean; // smaller UI element
        singleLine?: boolean; // also limits to plain text
        cleanPastedHtml?: boolean;
        disallowedCharacters?: Array<string>;

        expandable?: {
            enabled: true;
            defaultValue: boolean;
            numberOfRowsWhenCollapsed: number;
        };

        // Users may configure predefined text
        // snippets to append to the field
        vocabularyId?: string;

        // read time, character count, word count; defaults to true
        showStatistics?: boolean;

        // allows having another component control the field value
        // e.g. picking from a custom vocabulary with predefined values
        helperComponent?: React.ComponentType<{
            onChange: (value: IEditor3ValueOperational) => void;
            language: string;
            readOnly: boolean;
        }>;

        /**
         * Value - field ID of editor3 field.
         *
         * When this field is toggled on, it will initialize with a value
         * copied from a field with ID specified in this config.
         *
         * Only plaintext value is copied to avoid target field containing
         * invalid formatting options that may be valid in source field.
         */
        copyFromFieldOnToggle?: string;
    }

    // AUTHORING-REACT FIELD TYPES - embed

    export interface IEmbedValueOperational {
        embed: string; // embed code
        description: string;
    }

    export type IEmbedValueStorage = IEmbedValueOperational;
    export type IEmbedUserPreferences = never;
    export type IEmbedConfig = ICommonFieldConfig;

    // AUTHORING-REACT FIELD TYPES - linked items

    interface ILinkedItem {
        id: IArticle['_id'];

        // type is only needed for compatibility with angular based authoring
        type: IArticle['type'];
    }

    export type ILinkedItemsValueOperational = Array<ILinkedItem>;
    export type ILinkedItemsValueStorage = ILinkedItemsValueOperational;
    export type ILinkedItemsUserPreferences = never;
    export type ILinkedItemsConfig = ICommonFieldConfig;

    // AUTHORING-REACT FIELD TYPES - packages

    export interface IPackageItem {
        type: IArticle['type'];
        headline: string;
        residRef: string;
        location: string;
        slugline: string;
        renditions: {};
        itemClass: string;

        // set by the server
        guid?: string;

        // qcode from the `package-story-labels` vocabulary
        label?: string | null;

        // set when the package is published, pins the version of the referenced item
        _current_version?: number;
    }

    export interface IPackageGroup {
        id: string; // `idRef` in the root group
        label?: string | null; // label of the root group's ref
        refs: Array<IPackageItem>;
    }

    // Groups referenced from the root group, in root order. The root group itself is not included.
    export type IPackageItemsValueOperational = Array<IPackageGroup>;
    export type IPackageItemsValueStorage = IPackageItemsValueOperational;
    export type IPackageItemsUserPreferences = never;
    export type IPackageItemsConfig = ICommonFieldConfig;

    // AUTHORING-REACT FIELD TYPES - media

    export type IMediaValueOperational = Array<IArticle>;
    export type IMediaValueStorage = IMediaValueOperational;
    export type IMediaUserPreferences = never;

    export interface IMediaConfig extends ICommonFieldConfig {
        maxItems?: number;
        allowPicture?: boolean;
        allowVideo?: boolean;
        allowAudio?: boolean;
        canRemoveItems?: boolean; // defaults to true
        showPictureCrops?: boolean;
        showTitleEditingInput?: boolean;
        showDescriptionEditingInput?: boolean; // defaults to true
        allowedWorkflows?: {
            inProgress?: boolean;
            published?: boolean;
        };

        /**
         * It's not a good config option because it is meant to be applied only in one case.
         * A cleaner solution would be to have 2 field types - media and media-original,
         * to reuse the code between them and make it possible to pass custom `onChange` function to each.
         * It'd take quite some time to do that and nicer interface would be the only benefit, so I'd rather
         * delay for the future when we have more similar use-cases.
         */
        __editingOriginal?: boolean;
    }

    // AUTHORING-REACT FIELD TYPES - urls

    export interface IUrlObject {
        url: string;
        description?: string;
    }

    export type IUrlsFieldValueOperational = Array<IUrlObject>;
    export type IUrlsFieldValueStorage = IUrlsFieldValueOperational;
    export type IUrlsFieldUserPreferences = never;
    export interface IUrlsFieldConfig extends ICommonFieldConfig {
        hideDescription?: boolean;
    }

    // EDITOR3

    export interface IEditor3Output {
        stringValue: string; // HTML or plain text (depending on config)
        annotations: Array<any>;
    }



    // EXTENSIONS

    export type onSpikeMiddlewareResult = {warnings?: Array<{text: string}>};
    export type onPublishMiddlewareResult = {warnings?: Array<{text: string}>};

    /**
     * float number 0 < x < 1. Larger the number, closer the component will be rendered to its side.
     * for example, if we had a list with 'start' positioned items with the following priorities [0.1, 0.2, 0.3]
     * we could add an item so it's the first in the list by setting priority to be less than 0.1, for example, 0.05.
     * to insert an item between 0.2 and 0.3 we could set its priority to 0.25
     * See [[sortByDisplayPriority]] for debug information.
     */
    export type IDisplayPriority = number;

    /**
     * EXAMPLE: `{'ctrl+shift+s': () => save()}`
     */
    export interface IKeyBindings {
        [key: string]: () => void;
    }

    export interface IAuthoringActionGroup {
        id: string;
        label?: string;      // header text; omit => separator-only (current behavior)
        priority?: number;   // group order across the menu
    }

    export interface IAuthoringAction {
        groupId?: string;
        group?: IAuthoringActionGroup;
        priority?: IDisplayPriority;
        icon?: string;
        label: string;
        onTrigger(): void;
        keyBindings?: IKeyBindings;
    }

    export interface IContactPhoneNumber {
        number?: string;
        usage?: string;
        public?: boolean;
    }

    export interface IContactType {
        qcode?: string;
        name?: string;
        assignable?: boolean;
    }

    export interface IContact {
        _id: string;
        is_active?: boolean;
        public?: boolean;
        organisation?: string;
        first_name?: string;
        last_name?: string;
        honorific?: string;
        job_title?: string;
        mobile?: Array<IContactPhoneNumber>;
        contact_phone?: Array<IContactPhoneNumber>;
        fax?: Array<string>;
        contact_email?: Array<string>;
        twitter?: string;
        facebook?: string;
        instagram?: string;
        website?: string;
        contact_address?: Array<string>;
        locality?: string;
        city?: string;
        contact_state?: {
            name?: string,
            qcode?: string,
        };
        postcode?: string;
        country?: {
            name?: string,
            qcode?: string,
        };
        notes?: string;
        contact_type?: string;
        _updated?: string;
    }

    export interface IArticleActionBulk {
        priority?: IDisplayPriority;
        label: string;
        icon: string;
        group?: {label: string, icon: string};
        onTrigger(): void;
    }

    export interface IMonitoringFilter {
        label: string;
        query: {[key: string]: any};
        displayOptions?: {
            ignoreMatchesInSavedSearchMonitoringGroups?: boolean;
        };
    }

    export interface IPersonalSpaceSection {
        label: string;
        id: string,
        query: {[key: string]: any};
    }

    export interface IAuthoringWidgetLayoutProps {
        header?: JSX.Element;
        body: JSX.Element;
        footer?: JSX.Element;

        /**
         * Shown instead of `body` when set, filling the widget's content area and centred in it.
         * For an `EmptyState` where nothing exists yet; a search with no results keeps its
         * `NoResults` in the body, under the search field.
         */
        empty?: JSX.Element;

        /**
         * Stretches the body to the full height of the content area, so a body-wide target (a
         * drop zone, say) covers the space below short content too.
         */
        bodyFill?: boolean;

        // only works react based authoring
        background?: 'base' | 'muted' | 'subdued'; // default is 'muted'
        bodyPadding?: 'none' | 'small' | 'medium'; // default is 'medium'

        /**
         * Class on the body container, for a widget whose body paints its own background: the
         * panel `background` would take the header with it.
         */
        bodyClassName?: string;

        /**
         * Class on the footer container. The framework paints no background there, so a widget
         * using `bodyClassName` needs this too or the footer shows the white panel through.
         */
        footerClassName?: string;
    }

    export interface IGenericSidebarComponentProps<T> {
        entityId: string;
        readOnly: boolean;
        initialState?: any;
        contentProfile: IContentProfileV2;
        fieldsData: OrderedMap<string, unknown>;
        authoringStorage: IAuthoringStorage<T>;
        fieldsAdapter: IFieldsAdapter<T>;
        storageAdapter: IStorageAdapter<T>;

        onFieldsDataChange(fieldsData?: OrderedMap<string, unknown>): void;

        /**
         * Will prompt user to save changes. The promise will get rejected if user cancels saving.
         */
        handleUnsavedChanges(): Promise<T>;
    }

    export interface IGenericSideWidget<T> {
        _id: string; // required for configuring widget visibility in content profile
        label: string;
        order: number; // Integer. // NICE-TO-HAVE: manage order in the UI instead of here
        icon: string;
        component: React.ComponentType<IGenericSidebarComponentProps<T>>;
        isAllowed: (entity: T) => boolean;
    }

    export interface ISideWidgetConfigurationProps<TConfiguration> {
        configuration: TConfiguration;
        onChange(configuration: TConfiguration): void;
    }

    /**
     * Declaring this on a side widget puts a settings button in the widget header. The button opens
     * `component` in a modal; saving it hands the new configuration to `onSave` and re-renders the
     * widget with it.
     */
    export interface ISideWidgetConfiguration<TConfiguration> {
        component: React.ComponentType<ISideWidgetConfigurationProps<TConfiguration>>;

        /**
         * Used until the user saves the panel for the first time. Return the persisted
         * configuration here to have it survive a reload.
         */
        getInitialConfiguration(): TConfiguration;

        /**
         * Persist the configuration here. Nothing else stores it.
         */
        onSave?(configuration: TConfiguration): void;
    }

    export interface IArticleSideWidgetComponentType<TConfiguration = any> {
        article: IArticle;

        getLatestArticle: IExposedFromAuthoring<IArticle>['getLatestItem'];

        initialState?: any;

        /**
         * Current value of the configuration the widget declares. Absent when it declares none.
         */
        configuration?: TConfiguration;

        // other props below are specific to authoring-react implementation

        readOnly: boolean;
        contentProfile?: IContentProfileV2;
        fieldsData?: OrderedMap<string, unknown>;
        authoringStorage: IAuthoringStorage<IArticle>;
        fieldsAdapter: IFieldsAdapter<IArticle>;
        storageAdapter: IStorageAdapter<IArticle>;

        onItemChange?(article: IArticle): void;
        onFieldsDataChange?(fieldsData?: OrderedMap<string, unknown>): void;
        /**
         * Will prompt user to save changes. The promise will get rejected if user cancels saving.
         */
        handleUnsavedChanges(): Promise<IArticle>;
    }

    export interface IArticleSideWidget<TConfiguration = any> {
        _id: string; // required for configuring widget visibility in content profile
        label: string;
        order: number; // Integer. // NICE-TO-HAVE: manage order in the UI instead of here
        icon: string;
        component: React.ComponentClass<IArticleSideWidgetComponentType<TConfiguration>>;
        isAllowed?(article: IArticle): boolean; // enables limiting widgets depending on article data

        configuration?: ISideWidgetConfiguration<TConfiguration>;

        /**
         * The widget can not be opened while the item is read-only, or while it sits on a
         * read-only stage.
         */
        needEditable?: boolean;

        /**
         * The widget can not be opened while the item is locked by someone else and the user can
         * not unlock it, or while it sits on a read-only stage.
         */
        needUnlock?: boolean;

        /**
         * Button type/color for the widget sidebar button.
         * Requires superdesk-ui-framework support for ISideBarTab.buttonType
         */
        buttonType?: 'default' | 'primary' | 'highlight' | 'success' | 'warning' | 'alert';

        /**
         * Up to 2 symbols.
         *
         * authoring-react asks when the item is opened and after each save. `fieldsData` holds
         * the values of fields in the content profile, which reach `item` only on save. Angular
         * authoring asks once and passes no `fieldsData`.
         */
        getBadge?: (item: IArticle, fieldsData?: IFieldsData) => Promise<string | null>;

        /**
         * Also asks `getBadge` again while the user is editing, after each pause in typing. Only
         * set it when the badge depends on unsaved changes and needs no server request.
         * Only works in authoring-react.
         */
        refreshBadgeWhileEditing?: boolean;
    }

    export type IComment = {
        _id: string;
        text: string;
        item: string;
        user?: IUser;
        mentioned_users?: {[key: string]: IUser['_id']};
        mentioned_desks?: {[key: string]: IDesk['_id']};
        _updated?: string;
        _created: string;
    };

    export interface AuthoringHeaderItem {
        _id: string;
        label: string;
        order: number;
        component: React.ComponentType<{article: IArticle}>;
    }

    export interface IIngestRule<ExtraAttributes = {}> {
        name: string;
        handler: string;
        filter?: any;
        actions: A & {
            fetch?: Array<F>;
            publish?: Array<P>;
            exit?: boolean;
            preserve_desk?: boolean;
            extra?: ExtraAttributes;
        };
        schedule?: {
            day_of_week: Array<'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN'>;
            hour_of_day_from?: string;
            hour_of_day_to?: string;
            time_zone?: string;
            _allDay: boolean;
        };
    }

    export interface IIngestRuleHandler extends IBaseRestApiResponse {
        name: string;
        supported_actions: {
            fetch_to_desk: boolean;
            publish_from_desk: boolean;
        };
        supported_configs: {
            exit: boolean;
            preserve_desk: boolean;
        };
        default_values: IIngestRule;
    }

    export interface IIngestRuleHandlerEditorProps<ExtraAttributes = {}> {
        rule: IIngestRule<ExtraAttributes>;
        updateRule(rule: IIngestRule<ExtraAttributes>): void;
    }

    export interface IIngestRuleHandlerPreviewProps<ExtraAttributes = {}> {
        rule: IIngestRule<ExtraAttributes>;
    }

    export interface IIngestRuleHandlerExtension {
        editor?: React.ComponentType<IIngestRuleHandlerEditorProps>;
        preview?: React.ComponentType<IIngestRuleHandlerPreviewProps>;
    }

    /**
     * @deprecated This interface is deprecated and will be removed in future versions. Use IMultiChannelNotification
     */
    interface IEmailNotification {
        type: 'email';
    }

    /**
     * @deprecated This interface is deprecated and will be removed in future versions. Use IMultiChannelNotification
     */
    interface IDesktopNotification {
        type: 'desktop';
        label: string;
        handler: (notification: any) => {
            body: string;
            actions: Array<{label: string; onClick: () => void;}>;
        };
    }

    interface IMultiChannelNotification {
        name: string;
        handler?: (notification: any) => {
            body: string;
            actions: Array<{label: string; onClick: () => void;}>;
        };
    }

    export interface IUserProfileSection {
        id: string;
        label: string;
        priority: IDisplayPriority;
        component: React.ComponentType<{
            user: IUser;
            onSave(user: IUser): Promise<IUser>;
        }>;
    }

    export interface IExtensionActivationResult {
        contributions?: {
            globalMenuHorizontal?: Array<React.ComponentType>;
            editor3?: {
                annotationInputTabs?: Array<IEditor3AnnotationInputTab>;
            }
            articleListItemWidgets?: Array<ITopBarWidget<IArticle>['component']>;
            articleGridItemWidgets?: Array<ITopBarWidget<IArticle>['component']>;

            /**
             * First toolbar of authoring panel
             */
            authoringTopbarWidgets?: Array<ITopBarWidget<IArticle>>;

            /**
             * Second toolbar of authoring panel
             */
            authoringTopbar2Widgets?: Array<ITopBarWidget<IArticle>>;

            authoringSideWidgets?: Array<IArticleSideWidget>;

            /**
             * @deprecated
             * use customFieldTypes
             */
            authoringHeaderComponents?: Array<AuthoringHeaderItem>;

            getAuthoringActions?(
                article: IArticle,
                contentProfile: IContentProfileV2,
                fieldsData: import('immutable').Map<string, unknown>,
            ): Array<IAuthoringAction>;

            mediaActions?: Array<React.ComponentType<{article: IArticle}>>;
            pages?: Array<IPage>;

            /**
             * Sections for editing user profile.
             */
            getUserProfileSections?: (user: IUser) => Array<IUserProfileSection>;


            /**
             * Use it to warn instance administrators about missing/incorrect configuration
             */
            getInstanceConfigurationIssues?(): Promise<Array<{message: string}>>;

            workspaceMenuItems?: Array<IWorkspaceMenuItem>;
            customFieldTypes?: Array<ICustomFieldType>;
            notifications?: {
                [id: string]: IDesktopNotification | IEmailNotification | IMultiChannelNotification;
            };
            entities?: {
                article?: {
                    getActions?(article: IArticle): Array<IAuthoringAction>;
                    getActionsBulk?(articles: Array<IArticle>): Promise<Array<IArticleActionBulk>>;
                    onPatchBefore?(id: IArticle['_id'], patch: Partial<IArticle>, dangerousOptions?: IDangerousArticlePatchingOptions,): Promise<Partial<IArticle>>; // can alter patch(immutably), can cancel patching
                    onSpike?(item: IArticle): Promise<onSpikeMiddlewareResult>;
                    onSpikeMultiple?(items: Array<IArticle>): Promise<onSpikeMiddlewareResult>;
                    onPublish?(item: IArticle): Promise<onPublishMiddlewareResult>;
                    onRewriteAfter?(item: IArticle): Promise<IArticle>;
                    onSendBefore?(items: Array<IArticle>, desk: IDesk): Promise<void>;
                    onTranslateAfter?(original: IArticle, translation: IArticle): void;
                };
                ingest?: {
                    ruleHandlers?: {[key: string]: IIngestRuleHandlerExtension};
                };
            };
            /**
             * Runs once per uploaded file, before editing, using server-extracted IPTC metadata.
             * Hooks run sequentially on the mapped article, including the upload parent.
             */
            iptcMapping?(data: Partial<IPTCMetadata>, item: Partial<IArticle>, parent?: IArticle): Promise<Partial<IArticle>>;
            searchPanelWidgets?: Array<React.ComponentType<ISearchPanelWidgetProps<unknown>>>;
            authoring?: {
                /**
                 * Updates can be intercepted and modified. Return value will be used to compute a patch.
                 *
                 * Example: onUpdateBefore = (current, next) => ({...next, priority: next.headline.includes('important') ? 10 : 1})
                */
                onUpdateBefore?(current: IArticle, next: IArticle): Promise<IArticle>;

                /** Called after the update. */
                onUpdateAfter?(previous: IArticle, current: IArticle): void;

                onCloseAfter?(item: IArticle): void;
            };
            monitoring?: {
                listFiltersConfig?: Array<IMonitoringListFilter>;
                getFilteringButtons?(deskId: string): Array<IMonitoringFilter>;
            };
            personalSpace?: {
                getSections?(): Array<IPersonalSpaceSection>;
            };

            /**
             * Extra vertical sections may be added to the publishing panel.
             */
            publishingSections?: Array<{component: React.ComponentType<{item: IArticle}>}>;
        }
    }

    export type IMonitoringListOperator = 'AND' | 'OR';

    export interface IMonitoringListFilterBase {
        fieldId: string;
        label: string;
        getOptions: () => Array<{id: string; label: string;}>;
    }

    interface IMonitoringListSingle extends IMonitoringListFilterBase {
        selectMultiple: false;
    }

    interface IMonitoringListMultiple extends IMonitoringListFilterBase {
        selectMultiple: true;
        operator: IMonitoringListOperator;
    }

    export type IMonitoringListFilter = IMonitoringListSingle | IMonitoringListMultiple;

    export type ISearchPanelWidgetProps<T> = {
        provider: string;
        params: T;
        setParams: (params: Partial<T>) => void;
    };

    export type IExtension = DeepReadonly<{
        activate: (superdesk: ISuperdesk) => Promise<IExtensionActivationResult>;
        exposes?: {[key: string]: any};
    }>;

    export type IExtensionObject = {
        extension: IExtension;
        activationResult: IExtensionActivationResult;
        configuration: {[key: string]: {}};
    };

    export interface IExtensionModule {
        default: IExtension;
    };

    export type IExtensions = {[key: string]: IExtensionObject};

    export type ISideMenuItem = DeepReadonly<{
        label: string;
        url: string;
    }>;



    // ENTITIES

    export interface IAuthor {
        // !!! _id is optional. It will not be present in ingested items.
        _id?: [string, string]; // user id, role

        name: string;
        scheme: any | null;
        user: IUser;
        role?: string;
        parent?: string;
        sub_label?: string;
        private?: boolean; //Author wants to be publicly visible or hidden [SDBELGA-605]
    }

    // Keep in sync with `scripts/apps/search/interfaces.ts`
    // To use as a value, use enum inside 'scripts/apps/search/interfaces.ts'
    export enum ITEM_STATE {
        /**
         * ROOT STATE
         * DRAFT is the first state for manually created items. Drafts can only be autosaved.
         * When a draft is saved manually, the state switches to IN_PROGRESS.
         */
        DRAFT = 'draft',

        /**
         * READ-ONLY, ROOT STATE
         * Ingested item in ingest collection, not production.
         * The only action that can be performed on ingested items is to fetch them.
         * After fetching, state switches to FETCHED.
         */
        INGESTED = 'ingested',

        /**
         * Item manually fetched from ingest to desk.
         * Similar to ROUTED, except that fetching is manual and routing is automatic.
         * Same actions are available as for items that are IN_PROGRESS
         */
        FETCHED = 'fetched', // becomes IN_PROGRESS when you start editing it

        /**
         * Automatically ingested to desk.
         * Similar to FETCHED, except that routing is automatic and fetching is manual.
         * Same actions are available as for items that are IN_PROGRESS
         */
        ROUTED = 'routed',

        /**
         * Item is sent to a desk.
         * Same actions are available as for items that are IN_PROGRESS
         * becomes IN_PROGRESS when a change is saved
         */
        SUBMITTED = 'submitted',

        /**
         * Main workflow state.
         */
        IN_PROGRESS = 'in_progress',

        /**
         * Removed from a desk.
         * The only action that can be performed on SPIKED items is to un-spike.
         * SPIKED items may also be removed by the system after a certain period of time.
         */
        SPIKED = 'spiked',

        /**
         * Published.
         *
         * update - creates a copy -> IN_PROGRESS
         * correct - creates a new item with state CORRECTED, can only publish correction, can't get it back to workflow
         * takedown -> RECALLED
         * kill -> KILLED
         * unpublish -> UNPUBLISHED will go in workflow and become IN_PROGRESS when edited
         *
         */
        PUBLISHED = 'published',

        /**
         * Scheduled for publishing. Always displayed in output stage.
         * The only available action is to de-schedule. Item will then become IN_PROGRESS.
         * Unless de-scheduled, the item will become PUBLISHED at set date.
         */
        SCHEDULED = 'scheduled',

        /**
         * Correction is published.
         * Will only be displayed in output stage
         * Same actions are available as for items that are PUBLISHED
         */
        CORRECTED = 'corrected',

        /**
         * Only available when correction workflow is enabled.
         * BEING_CORRECTED state will be set for a formerly published item which is in the output.
         * The original item will remain in the output.
         * A new item will be created on a stage with status CORRECTION.
        */
        BEING_CORRECTED = 'being_corrected',

        /**
         * Only available when correction workflow is enabled.
         * Item with state CORRECTION will be displayed on a stage.
         * The original item that is being corrected will remain in the output with state BEING_CORRECTED.
         * When published, becomes CORRECTED.
        */
        CORRECTION = 'correction',

        /**
         * FINAL STATE
         * No actions are available.
         */
        KILLED = 'killed',

        /**
         * FINAL STATE
         * No actions are available.
         */
        RECALLED = 'recalled',

        /**
         * When unpublished, item goes back to workflow and will become IN_PROGRESS if changed and saved.
         */
        UNPUBLISHED = 'unpublished',
    }

    export interface IRelatedArticle {
        _id: IArticle['_id'];
        type: IArticle['type'];
        order: number,
    }

    export interface IRendition {
        href: string;
        mimetype: string;

        /** media storage id, set when item is stored in superdesk */
        media?: string;

        // picture and video only
        width?: number;
        height?: number;

        // video id, set when item is stored in video server
        video_editor_id?: string;
    };

    export interface ILockInfo {
        _lock: boolean;

        // write-only, used to update `_lock`
        _lock_action?: 'unlock' | 'lock' | 'force-lock'

        _lock_session?: string;
        _lock_expiry?: string;
        _lock_time?: string;
        _lock_user?: IUser['_id'];
    }

    export interface IPropsLockInfoHttp<T extends ILockInfo> {
        entity: T;

        /**
         * Relative path; will be used for unlocking
         */
        endpoint: string;
    }



    export interface IPropsLockInfoCanUnlock<T extends ILockInfo> {
        allowUnlocking: true;
        entity: T;
        forceUnlock: () => void;
    }

    export interface IPropsLockInfoReadOnly<T extends ILockInfo> {
        allowUnlocking: false;
        entity: T;
    }

    export type IPropsLockInfo<T extends ILockInfo> = IPropsLockInfoReadOnly<T> | IPropsLockInfoCanUnlock<T>;

    export interface IHighlight extends IBaseRestApiResponse {
        name: string;
        auto_insert: string;
        desks: Array<IDesk['_id']>;
        groups: Array<string>;
    }

    export type IHighlightResponse = IRestApiResponse<IHighlight>;
    export interface ITranslation extends IBaseRestApiResponse {
        label: string;
        language: string;
        source: boolean;
        destination: boolean;
    }

    export interface IArticleFormatter extends IBaseRestApiResponse {
        name: string;
    }

    export interface IArticle extends IBaseRestApiResponse {
        _id: string;
        _current_version: number;
        _type?: 'ingest' | 'archive' | 'archived' | 'published' | 'archived' | 'legal_archive' | 'externalsource' | string;
        uri?: string; // uri is external id which stays when image is fetched from provider/ingest
        guid: string;
        family_id: string;
        translated_from?: string;
        translation_id?: string; // if C is translated from B which is translated from A, all will have the same translation_id
        translations?: Array<IArticle['_id']>; // direct translations only, not all items with same translation_id
        usageterms?: any;
        keywords?: any;
        language: any;
        slugline: string;
        genre: Array<{qcode: string; name: string}>;
        anpa_take_key?: any;

        place: Array<ISubject>;
        object?: Array<ISubject>;
        person?: Array<ISubject>;
        organisation?: Array<ISubject>;
        event?: Array<ISubject>;

        priority?: any;
        urgency: any;
        anpa_category?: any;
        subject?: Array<ISubject>;
        company_codes?: Array<any>;
        ednote?: string;
        authors?: Array<IAuthor>;
        headline: string;
        sms?: string;
        abstract?: string;
        attachments?: Array<{attachment: string}>;
        byline: string;
        dateline?: {
            day?: string;
            date?: string;
            source?: string;
            located?: {
                dateline?: string;
                city?: string;
                city_code?: string;
                state_code?: string;
                country?: string;
                country_code?: string;
                tz?: string;
                state?: string;
            };
            text?: string;
        };
        body_html?: string;
        footer?: string;
        firstcreated: any;
        versioncreated: any;
        body_footer?: string;
        is_spiked?: any;
        expiry: any;
        copyrightholder?: string;
        copyrightnotice?: string;
        sign_off: string;
        feature_media?: any;
        description_text?: string;

        associations?: {
            'featuremedia'?: IArticle;

            // IArticle is used for media galleries and IRelatedArticle for linking articles.
            [id: string]: IArticle | IRelatedArticle;
        };
        type:
        | 'text'
        | 'picture'
        | 'video'
        | 'audio'
        | 'preformatted'
        | 'graphic'
        | 'composite';
        firstpublished?: string;
        linked_in_packages?: Array<{
            package: string;
            package_type: string; // deprecated
        }>;
        gone?: any;
        lock_action: any;
        lock_user: any;
        lock_session: any;
        rewritten_by?: IArticle['_id'];
        rewrite_of?: IArticle['_id'];
        /** item whose metadata was associated with this one via the related items widget */
        related_to?: IArticle['_id'];
        profile: string;
        word_count?: number;
        lines_count?: number;
        version_creator: string;
        state: ITEM_STATE;
        /** Internal embargoed datetime. */
        embargo?: string;
        /** Ingested embargoed datetime. */
        embargoed?: string;
        /** Ingested embargoed info. */
        embargoed_text?: string;
        signal?: Array<{
            name?: string;
            qcode: string;
        }>;
        broadcast?: {
            master_id?: any; // original story this broadcast version was created from
            status?: any;
        };
        flags: {
            marked_archived_only?: boolean;
            marked_for_legal?: boolean;
            marked_for_not_publication?: boolean;
            marked_for_sms?: boolean;
        };
        source: string;
        /** correction counter, is reset on rewrite */
        correction_sequence?: number;
        /** rewrite counter */
        rewrite_sequence?: number;
        fetch_endpoint?: any;
        task_id?: any;
        ingest_provider?: any;
        archive_item?: IArticle;
        item_id?: string; // id of corresponding item in 'published' collection
        marked_desks?: Array<{
            date_marked: string;
            desk_id: IDesk['_id'];
            user_marked: IUser['_id'];
        }>;

        highlights?: Array<string>;
        highlight?: any;
        sms_message?: string;

        // storage for custom fields created by users
        extra?: {[key: string]: any};

        task: {
            desk?: IDesk['_id'];
            stage?: IStage['_id'];
            user?: IUser['_id'];
        };

        // might be only used for client-side state
        created?: any;
        archived?: any;

        unique_name: any;
        pubstatus: any;
        schedule_settings?: {
            time_zone?: string;
            utc_embargo?: any
            utc_publish_schedule?: any
        };
        format: any;
        fields_meta?: {
            [key: string]: {
                draftjsState?: [import('draft-js').RawDraftContentState];
                annotations?: Array<any>;
            }
        };
        version: any;
        template: ITemplate['_id'];
        original_creator: string;
        unique_id: any;
        operation: any;
        lock_time: string;
        force_unlock?: boolean;
        order?: number;
        _status: any;
        _fetchable?: boolean;
        last_published_version?: any;
        publish_schedule?: string; // Stores local time. Timezone is stored in schedule_settings.time_zone

        /**
         * Wrapper for different renditions of non-textual content of the news object
         *
         * There can be multiple renditions for single item with different sizes/mimetypes.
         *
         * Picture renditions used in UI are generated automatically by Superdesk:
         * - **thumbnail** - used in lists
         * - **viewImage** - used in sidebar preview
         * - **baseImage** - used in media editor, full screen preview
         *
         * Video items can also provide **thumbnail** and **viewImage** renditions which will be
         * then used in list/preview. If there is **viewImage** it will use it for grid view/preview,
         * **thumbnail** will be used as poster when video is being loaded. When there is no **viewImage**
         * it will use **thumbnail** for both.
         */
        renditions?: {
            /** Original binary uploaded by user. */
            original?: IRendition;

            /**
             * Image rendition up to 220x120, used in lists.
             *
             * Could be bigger picture for video items, it's used as poster there.
             */
            thumbnail?: IRendition;

            /** Image rendition up to 640x640, used in preview/grid view. */
            viewImage?: IRendition;

            /** Image rendition up to 1400x1400, used for full screen preview. */
            baseImage?: IRendition;

            /** Other renditions, could be custom, video, audio etc. */
            [key: string]: IRendition;
        };

        // media fields
        alt_text?: any;

        // planning extension
        assignment_id?: string;
        event_id?: any;

        // markForUser extension
        marked_for_user?: string | null;

        // remove when SDESK-4343 is done.
        selected?: any;

        es_highlight?: any;

        used?: boolean;
        used_count?: number;
        used_updated?: string;

        target_subscribers?: Array<{_id: string; name: string}>;
        target_regions?: Array<{name: string; qcode: string; allow: boolean}>;
        target_types?: Array<{name: string; qcode: string; allow: boolean}>;

        // write-only on the client. Copy of body_html annotations. Original is in fields_meta['body_html']
        annotations?: Array<{id: number; type: string; body: string}>;

        // holds info on packages
        groups?: Array<any>;

        creditline?: string;
        original_source?: string;
        ingest_provider_sequence?: string;
        expiry?: string;
        archive_description?: string;
        original_id?: string;
        originalCreator?: string;
        versioncreator?: string;
        archive_description?: string;
        rewritten_by?: string;

        // other fields which don't exist in the database, don't belong to this entity and should be removed
        error?: any;
        _editable?: any;
        actioning?: {
            archive?: boolean;
            externalsource: boolean;
            archiveContent?: boolean;
        };
        _autosave?: any;
        _autosaved?: any;
        _locked?: boolean;
        search_provider?: string;
    }

    export interface IDangerousArticlePatchingOptions {
        // When this option is set, an HTTP request will be sent immediately
        // even if the article is locked and is being edited.
        // Data received from the server will overwrite values edited by a user in case of a conflict.
        patchDirectlyAndOverwriteAuthoringValues?: boolean;
    }

    export interface IPublishedArticle extends IArticle {

        /** id in published collection, different for each correction */
        item_id: string;

        /** item copy in archive collection, always the latest version of the item */
        archive_item: IArticle;
    }

    export interface IPublishedArticle extends IArticle {

        /** id in published collection, different for each correction */
        item_id: string;

        /** item copy in archive collection, always the latest version of the item */
        archive_item: IArticle;
    }

    export enum PUBLISH_QUEUE_STATE {
        ROUTING = "routing",
        PENDING = "pending",
        IN_PROGRESS = "in-progress",
        RETRYING = "retrying",
        SUCCESS = "success",
        CANCELED = "canceled",
        ERROR = "error",
        FAILED = "failed",
    }

    export interface IPublishQueueItem extends IBaseRestApiResponse {
        item_id: IArticle['_id'];
        publishing_action: string;

        item_version: IArticle['version'];
        formatted_item: string;

        state: PUBLISH_QUEUE_STATE;
        item_encoding?: string;
        encoded_item_id?: ObjectId | string;

        subscriber_id: ObjectId;
        codes?: Array<string>;

        published_in_package?: string;
        published_seq_num?: number;

        publish_schedule?: string;
        unique_name?: string;
        content_type?: string;
        headline?: string;

        transmit_started_at?: string;
        completed_at?: string;
        error_message?: string;

        moved_to_legal: boolean;
        retry_attempt?: number;
        next_retry_attempt_at?: string;
        ingest_provider?: ObjectId;
        associated_items?: Array<string>;
        priority?: boolean;
        is_content_api?: boolean

        destination?: {
            _id?: string;
            name: string;
            format: string;
            delivery_type: string;
            preview_endpoint_url?: string;
            config?: {
                resource_url?: string;
            }
        };
    }

    export interface IUserPrivileges {
        [privilege: string]: 1 | 0;
    }

    export interface IUserRole extends IBaseRestApiResponse {
        _id: string;
        name: string;
        privileges?: IUserPrivileges;
        author_role: string;
        editor_role: string;
    }

    export interface IMonitoringGroup {
        _id: string;
        type: 'search'
        | 'stage'
        | 'scheduledDeskOutput'
        | 'deskOutput'
        | 'personal'
        | 'sentDeskOutput'
        | 'spike'
        | 'spike-personal';
        max_items?: number;
        header?: string;
    }

    export interface IDesk extends IBaseRestApiResponse {
        name: string;
        description?: string;
        members: Array<{user: IUser['_id']}>;
        incoming_stage: IStage['_id'];
        working_stage: IStage['_id'];
        content_expiry?: number;
        source: string;
        monitoring_settings?: Array<IMonitoringGroup>;
        desk_type: 'authoring' | 'production';
        desk_metadata?: {[key: string]: any};
        content_profiles: {[key: IContentProfile['_id']]: any};
        desk_language?: string;
        monitoring_default_view?: string;
        default_content_profile: string;
        default_content_template: string;
        slack_channel_name?: string;
        preferred_cv_items: {[key: string]: any};
        preserve_published_content: boolean;
        sams_settings?: {
            allowed_sets?: Array<string>;
        };
        send_to_desk_not_allowed?: boolean;
    }

    export interface IStage extends IBaseRestApiResponse {
        name: string;
        description: string;
        working_stage: boolean;
        default_incoming: boolean;
        task_status: 'todo' | 'in_progress' | 'done';
        desk_order: number;
        desk: IDesk['_id'];
        content_expiry: number;
        is_visible: boolean; // public - other users can see content or send articles to that stage
        local_readonly: boolean; // content is readonly - even for stage owners
        incoming_macro: string;
        outgoing_macro: string;
        onstage_macro: string;
    }

    export interface IUser extends IBaseRestApiResponse {
        session_preferences?: {[key: string]: any};
        _id: string;
        username: string;
        password: string;
        password_changed_on: string;
        first_name?: string; // not mandatory, empty when user is created programatically
        last_name?: string; // not mandatory, empty when user is created programatically
        display_name: string;
        email: string;
        phone: string;
        job_title: string;
        biography: string;
        facebook: string;
        instagram: string;
        twitter: string;
        jid: string;
        language: string;
        user_info: {};
        picture_url: string;
        avatar: string;
        avatar_renditions: {};
        role?: IUserRole['_id'];
        privileges: IUserPrivileges;
        dateline_source?: string;
        user_type: 'user' | 'administrator';
        is_support: boolean;
        is_author: boolean;
        is_active: boolean;
        is_enabled: boolean;
        needs_activation: boolean;
        desk: IDesk;
        sign_off: string;
        byline: string;
        invisible_stages: Array<any>;
        slack_username: string;
        slack_user_id: string;
        user_preferences: {
            notifications: {
                [key: string]: {
                    email: boolean;
                    desktop: boolean;
                };
            };
        };
        last_activity_at?: string;
    }

    export interface IVocabularyTag {
        text: string;
    }

    export interface IVocabularyItem {
        name: string;
        qcode: string;
        color?: string;
        is_active?: boolean;

        /**
         * `service` field enables dependent fields when selecting values from vocabularies in authoring.
         * Dependent fields mean that available values for one field depend on a value of another field.
         * The main field is anpa_category and it doesn't have `service` property.
         * Items in other vocabularies may specify which `anpa_category` needs to be selected
         * in order for certain vocabulary items to be selectable.
         * For example, if a vocabulary item has `service: {"arts": 1}`, it will only be available for selection
         * if authoring field with ID `anpa_category` has item with qcode "arts" selected.
         */
        service?: {
            [qcode: string]: 1;
        };

        parent?: string;
        translations?: {
            name?: {
                [key: string]: string;
            }
        };

        // vocabularies can have dynamic schema, thus field names can't be known statically
        [key: string]: any;
    }

    interface IVocabularyEditorBlock extends IVocabularyStandard {
        field_type: 'editor-block';
        field_options?: {
            formatting_options?: Array<string>;
            template?: [import('draft-js').RawDraftContentState];
        };
    }

    export interface IVocabularyRelatedContent extends IVocabularyStandard {
        field_type: 'related_content';
        field_options?: {
            allowed_types?: {
                picture?: boolean;
                audio?: boolean;
                video?: boolean;
            };
            only_allow_external_providers?: boolean;
            allowed_workflows?: {
                in_progress?: boolean;
                published?: boolean;
            };
            multiple_items?: {enabled: boolean; max_items: number};
        };
    }

    interface IVocabularyText extends IVocabularyStandard {
        field_type: 'text';
        field_options?: {
            single?: boolean;
        }
    }

    export interface IVocabularyMedia extends IVocabularyStandard {
        field_type: 'media';
        field_options?: {
            allowed_types?: {
                picture?: boolean;
                audio?: boolean;
                video?: boolean;
            };
            allowed_workflows?: {
                in_progress?: boolean;
                published?: boolean;
            };
            multiple_items?: {enabled: boolean; max_items: number};
        };
    }

    interface IVocabularyDate extends IVocabularyStandard {
        field_type: 'date';
    }

    interface IVocabularyEmbed extends IVocabularyStandard {
        field_type: 'embed';
    }

    interface IVocabularyUrls extends IVocabularyStandard {
        field_type: 'urls';
    }

    interface IVocabularyCustom extends IVocabularyStandard {
        field_type: 'custom';
    }

    export type IVocabulary =
        IVocabularyEditorBlock
        | IVocabularyRelatedContent
        | IVocabularyText
        | IVocabularyMedia
        | IVocabularyDate
        | IVocabularyEmbed
        | IVocabularyUrls
        | IVocabularyCustom;

    interface IVocabularyStandard extends IBaseRestApiResponse {
        _deleted: boolean;
        display_name: string;
        helper_text?: string;
        popup_width?: number;
        type: string;
        items: Array<IVocabularyItem>;
        single_value?: boolean;
        schema_field?: string;
        dependent?: boolean;
        service: {
            [key: string]: any;
        };
        priority?: number;
        unique_field: string;
        translations?: {
            display_name: {
                [key: string]: string;
            };
        };
        field_type: null;
        schema: {};
        custom_field_type?: string;
        custom_field_config?: {[key: string]: any};
        date_shortcuts?: Array<{value: number; term: string; label: string}>;
        init_version?: number;
        preffered_items?: boolean;
        tags?: Array<IVocabularyTag>;
        disable_entire_category_selection?: boolean;
        selection_type?: 'single selection' | 'multi selection' | 'do not show';
    }

    export type IArticleField = {
        single?: boolean;
        preview?: boolean;
    } & IVocabulary;

    export type IContentProfileEditorConfig = {
        [key: string]: {
            single?: boolean;
            enabled?: boolean;
            order: number;
            field_name?: string;
            section?: 'header' | 'content';
            editor3?: boolean; // only for body_html
            required?: boolean;
            readonly?: boolean;
            sdWidth?: 'full' | 'half' | 'third' | 'quarter';
            minlength?: number;
            maxlength?: number;
            hideDate?: boolean;
            preview?: boolean;
            cleanPastedHTML?: boolean;
            validate_characters?: boolean;
            formatOptions?: Array<string>;
            showCrops?: boolean;
            imageTitle?: boolean;
            sourceField?: string;
            showFloatingCount?: boolean;
        }
    };

    export enum IContentProfileType {
        text = 'text',
        image = 'image',
        audio = 'audio',
        video = 'video',
        package = 'package',
    }

    export interface IContentProfile extends IBaseRestApiResponse {
        type: keyof typeof IContentProfileType;
        icon?: string;
        label: string;
        description: string;
        schema: Object;
        editor: IContentProfileEditorConfig;
        embeddable: boolean;
        widgets_config: Array<{widget_id: string; is_displayed: boolean}>;
        priority: number;
        enabled: boolean;
        is_used: boolean;
        created_by: IUser['_id'];
        updated_by: IUser['_id'];
    }

    export interface IMedia {
        _id: string;
        md5: string;
        name: string;
        filename: string;
        content_type: string;
        length: number;
    }

    export interface IAttachment extends IBaseRestApiResponse {
        title: string;
        mimetype: string;
        filename: string;
        description: string;
        media: string | IMedia;
        internal: boolean;
    }


    export interface ISubjectCode {
        name: string;
        qcode: string;
        parent?: string;
    }

    // PAGE

    /**
     * `enabled` means that monitoring hiding functionality will not work,because we're on a custom page.
     * When we leave custom page, we have to set `enabled` to false to make it work again with monitoring.
     * `allowed` (to make it full width) means that an arrow will appear when hovering a menu item to switch to full width.
     * For example, if a custom page doesn't have a side panel open at the moment, it will be enabled, but not allowed.
     * If a side panel is opened, it becomes `allowed` to make that panel full width.
     */
    export type IFullWidthPageCapabilityConfiguration = {enabled: false} | {enabled: true; allowed: false} | {enabled: true; allowed: true; onToggle: (fullWidth: boolean) => void};

    export type IPage = DeepReadonly<{
        title: string;
        url: string;
        component: React.ComponentType<{setupFullWidthCapability: (config: IFullWidthPageCapabilityConfiguration) => void}>;
        priority?: number;

        /**
         * Controls whether top menu is shown when the page is open.
         * Does NOT add a link to the page to the top menu.
         */
        showTopMenu?: boolean;

        /**
         * Controls whether side menu is shown when the page is open.
         * Does NOT add a link to the page to the side menu.
         */
        showSideMenu?: boolean;

        /**
         * Controls whether a link to the page is added to the main menu.
         */
        addToMainMenu?: boolean; // defaults to true

        /**
         * Controls whether a link to the page is added to the side menu.
         */
        addToSideMenu?: {
            icon: string;
            order: number;
            keyBinding?: string;
        };
    }>;

    export type IWorkspaceMenuItem = DeepReadonly<{
        href: string;
        icon: string;
        label: string;
        order?: number;
        shortcut?: string;
    }>;


    // SUPERDESK QUERY FORMAT

    export type IComparisonOptions =
        {$eq: any}
        | {$ne: any}
        | {$gt: any}
        | {$gte: any}
        | {$lt: any}
        | {$lte: any}
        | {$in: any}
        | {$exists: any} // not null
        | {$notExists: any} // is null
        | {$stringContains: any}; // options for the future

    export type IComparison = {[field: string]: IComparisonOptions};
    export type IAndOperator = {$and: Array<IComparison | ILogicalOperator>};
    export type IOrOperator = {$or: Array<IComparison | ILogicalOperator>};
    export type ILogicalOperator = IAndOperator | IOrOperator;
    export type ISortDirection = 'asc' | 'desc';
    export type ISortOptions = Array<{[field: string]: ISortDirection}>;

    /**
     * Universal query format that works with both - Elasticsearch and pyeve endpoints
     */
    export interface ISuperdeskQuery {
        filter: ILogicalOperator | IComparison;
        fullTextSearch?: string;
        sort: ISortOptions;
        page: number;
        max_results: number;
    }

    export interface ISuperdeskQueryWithoutPaging {
        endpoint: string,
        filter: ILogicalOperator;
        fullTextSearch?: string;
        sort: ISortOptions;
    }


    /**
     * Collection name and a function that resolves to an ID string need to be provided.
     */
    export type JoinInstructions<IEntity, IEntitiesToJoin> = {
        [Property in keyof IEntitiesToJoin]: {
            endpoint: string | ((entity: IEntity) => string);
            getId: (entity: IEntity) => string;
        };
    };

    export interface IVirtualListQueryBase {
        endpoint: string;
        filter?: ILogicalOperator | undefined;
        fullTextSearch?: string; // only works with elastic endpoints
        sort: Array<{[field: string]: 'asc' | 'desc'}>;
    }

    export interface IVirtualListQueryWithJoins<T, IToJoin> extends IVirtualListQueryBase {
        join: JoinInstructions<T, IToJoin>;
    }

    type IsNeverType<T> = [T] extends [never] ? true : false; // TODO: move to superdesk-common

    export interface IPropsVirtualListFromQuery<T extends IBaseRestApiResponse, IToJoin extends {[key: string]: any}> {
        width: number;
        height: number;
        query: IsNeverType<IToJoin> extends true ? IVirtualListQueryBase : IVirtualListQueryWithJoins<T, IToJoin>;
        itemTemplate: React.ComponentType<{entity: T; joined: Partial<IToJoin>}>;
        noItemsTemplate: React.ComponentType;
    }

    export interface IPropsSelectFromRemote<T> {
        label?: string;
        endpoint: string | null;
        sort: Array<[keyof T, 'asc' | 'desc']>;
        value?: string | null; // ID
        onChange(value: string | null): void;
        itemTemplate: React.ComponentType<{entity: T}>;
        required?: boolean;
        readOnly?: boolean;
        validationError?: string | null | undefined;
        noGrow?: boolean; // if true, will not expand to 100% of parent element
    }



    // REST API

    export interface IHttpRequestOptions {
        method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
        url: string; // absolute url
        payload?: {};
        headers?: {[key: string]: any};
        urlParams?: {[key: string]: any};

        abortSignal?: AbortSignal;
    }

    export interface IHttpRequestOptionsLocal extends Omit<IHttpRequestOptions, 'url'> {
        path: string; // relative to application server
    }

    export interface IHttpRequestJsonOptionsLocal extends IHttpRequestOptionsLocal {
        // JSON not available with DELETE method
        method: 'GET' | 'POST' | 'PATCH' | 'PUT';
    }


    export interface IBaseRestApiResponse {
        _created: string;
        _updated: string;
        _etag: string;
        _links: {
            parent?: any;
            collection?: any;
            self?: any;
        };
        _id: string;
        _status?: string;
        _current_version?: number;
        _latest_version?: number;
    }

    export interface IRestApiLink {
        title: string;
        href: string;
    }

    // Eve properties
    export interface IRestApiResponse<T> {
        _items: Array<T & IBaseRestApiResponse>;
        _links: {
            last?: IRestApiLink;
            parent: IRestApiLink;
            next?: IRestApiLink;
            self: IRestApiLink;
            prev?: IRestApiLink;
        };
        _meta: {
            max_results: number;
            page: number;
            total: number;
        };
    }

    export interface IPatchResponseExtraFields {
        _status: string;
    }

    export interface IQueryElasticParameters {
        endpoint: string;
        page: {
            from: number;
            size: number;
        };
        sort: Array<{[field: string]: 'asc' | 'desc'}>;

        // can use deep references like {'a.b.c': []}
        filterValues: {[fieldName: string]: Array<string>};

        // can use deep references like {'a.b.c': []}
        // generates must_not statements
        filterValuesNegative?: {[fieldName: string]: Array<string>};

        aggregations: boolean;
    }

    interface IElasticSearchAggregationResult {
        buckets: Array<{key: string; doc_count: number}>;
        doc_count_error_upper_bound: number;
        sum_other_doc_count: number;
    }

    export type IArticleQuery = Omit<IQueryElasticParameters, 'endpoint'>;

    interface IArticleQueryResult extends IRestApiResponse<IArticle> {
        _aggregations: {
            category?: IElasticSearchAggregationResult;
            desk?: IElasticSearchAggregationResult;
            genre?: IElasticSearchAggregationResult;
            legal?: IElasticSearchAggregationResult;
            priority?: IElasticSearchAggregationResult;
            sms?: IElasticSearchAggregationResult;
            source?: IElasticSearchAggregationResult;
            type?: IElasticSearchAggregationResult;
            urgency?: IElasticSearchAggregationResult;
        };
    }



    // GENERIC FORM

    export interface IPropsGenericFormContainer<T> {
        page: IGenericListPageComponent<T>;
    }

    export interface IPropsGenericFormItemComponent<T> {
        item: T;
        index: number;
        page: IGenericListPageComponent<T>;
        inEditMode: boolean;
        inPreviewMode: boolean;
        getId(item: T): string;
    }

    export interface IPropsGenericForm<T, P> {
        getFormConfig(item?: Partial<T>): IFormGroup;
        defaultSortOption: ISortOption;
        additionalSortOptions?: Array<{label: string; field: string;}>;
        groupBy?: Array<{condition: (item: T) => boolean; label: string; emptyState?: string}>;
        additionalProps?: P; // allows passing props which will be available in container and item components
        defaultFilters?: Partial<T>;
        ItemComponent: React.ComponentType<IPropsGenericFormItemComponent<T> & {additionalProps?: P}>;
        ItemsContainerComponent?: React.ComponentType<IPropsGenericFormContainer<T> & {additionalProps?: P}>;

        // Triggered everywhere before closing, in preview and create/edit forms
        // Useful if you'd like to prevent accidental closing of the form.
        beforeClose?: (item: T) => Promise<boolean>;
        getId(item: T): string;

        // Allows initializing a new item with some fields already filled.
        getNewItemTemplate?(page: IGenericListPageComponent<T>): Partial<T>;

        getNoItemsPlaceholder?(page: IGenericListPageComponent<T>): JSX.Element;

        refreshOnEvents?: Array<string>;

        fieldForSearch?: IFormField<T>; // must be present in formConfig
        disallowCreatingNewItem?: true;
        disallowFiltering?: true;
        disallowSorting?: true;
        hideItemsCount?: true;

        /**
         * Dynamic schema is supported in order to display additional fields depending on values of current fields.
         * All fields are removed which aren't present in the schema at the time of saving.
         * In some cases it is desirable to maintain a field even if it is not in the schema.
        */
        hiddenFields?: Array<string>;

        labelForItemSaveButton?: string;

        // styles
        contentMargin?: number;
        toolbarFlushTop?: true; // drops the toolbar's top margin, for pages where it sits directly under a header
    }

    interface IFormFieldBase<T extends object> {
        type: GenericFormFieldType;

        required?: boolean;

        // custom components for some fields might not require a label or want include a custom one
        label?: string;

        field: Paths<T>;

        // can be used to pass read-only fields or display specific flags
        // component theme, variant or initial state could be set using this
        component_parameters?: {[key: string]: any};

        // default value for the field when creating new items
        defaultValue?: any;
    }

    export interface IFormFieldAlert<T> extends IFormFieldBase<T> {
        type: GenericFormFieldType.alert;
        value: string;
    }

    export type IFormField<T> = IFormAlertFieldAlert<T> | IFormFieldBase<T>;

    export interface IFormGroupCollapsible {
        label: string;
        openByDefault: boolean;
    }

    export interface IFormGroup<T extends object> {
        direction: 'vertical' | 'horizontal';
        type: 'inline' | IFormGroupCollapsible;
        form: Array<IFormField<T> | IFormGroup<T>>;
    }

    export interface IPropsGenericArrayListPage<T extends object, P> extends IPropsGenericForm<T, P> {
        value: Array<T>;
        onChange(value: Array<T>): void;

        newItemIndex?: number;
    }

    // CRUD MANAGER

    export type ICrudManagerFilters = {[fieldName: string]: any};

    export interface ISortOption {
        field: string;
        direction: 'ascending' | 'descending';
    }

    export interface ICrudManagerData<T extends object> {
        _items: Array<T>;
        _meta: {
            max_results: number;
            page: number;
            total: number;
        };
    }

    export interface ICrudManagerState<Entity> extends ICrudManagerData<Entity> {
        activeFilters: ICrudManagerFilters;
        activeSortOption?: ISortOption;
    }

    export interface ICrudManagerMethods<Entity extends object> {
        read(
            page: number,
            sort: ISortOption,
            filterValues?: ICrudManagerFilters,
        ): Promise<ICrudManagerData<Entity>>;
        update(currentItem: Entity, item: Entity): Promise<Entity>;
        create(item: Entity): Promise<Entity>;
        delete(item: Entity): Promise<void>;
        refresh(): Promise<ICrudManagerData<Entity>>;
        sort(nextSortOption: ISortOption): Promise<ICrudManagerData<Entity>>;
        removeFilter(fieldName: string): Promise<ICrudManagerData<Entity>>;
        goToPage(nextPage: number): Promise<ICrudManagerData<Entity>>;
    }


    export interface ICrudManager<Entity> extends ICrudManagerState<Entity>, ICrudManagerMethods<Entity> {
        // allow exposing it as one interface for consumer components
    }



    // REACT COMPONENTS

    export interface IConfigurableUiComponents {
        UserAvatar?: React.ComponentType<{user: Partial<IUser>}>;

        /**
         * // IMPROVE: it would be better to provide this as a `ICustomFieldType` from an extension
         * and write an upgrade script for it to be used where needed.
         * If there's an issue with colliding IDs, we could add a property in `ICustomFieldType`
         * that would allow replacing a field with specified ID.
         */
        AuthoringAttachmentsWidget?: React.ComponentType<IAttachmentsWidgetProps>;
        AuthoringAttachmentsDiffView?: React.ComponentType<{attachmentsPrevious: Array<IAttachment>; attachmentsCurrent: Array<IAttachment>}>;
    }

    export interface IConfigurableAlgorithms {
        countLines?(plainText: string, lineLength: number): number;
        editor3?: {
            customBlocks?: {
                getAdditionalWrapperAttributes?(customBlockVocabulary: IVocabulary, html: string): Array<{name: string; value: string}>;
            };
        }
    }

    export interface IListItemProps {
        onClick?(): void;
        onDoubleClick?(): void;
        className?: string;
        inactive?: boolean;
        noHover?: boolean;
        noShadow?: boolean;
        noBackground?: boolean;
        fullWidth?: boolean;
        'data-test-id'?: string;
    }

    export interface IPropsDateTime {
        dateTime: string;
        tooltip?: (dateLong: string, dateShort: string) => string;
    }

    export interface IPropsCard {
        width?: import('react').CSSProperties['width'];
        background?: import('react').CSSProperties['background'];
        padding?: import('react').CSSProperties['padding'];
        borderRadius?: import('react').CSSProperties['borderRadius'];
        heading?: React.ReactNode;
    }

    export interface IPropsListItemColumn {
        ellipsisAndGrow?: boolean;
        grow?: boolean;
        noBorder?: boolean;
        noPadding?: boolean;
        justifyContent?: string;
        bold?: boolean;
        title?: string;
    }

    export interface IPropsListItemRow {
        justifyContent?: string;
    }

    export interface IPropsWidgetHeading {
        widgetName: string;
        editMode: boolean;
        widgetId: string;

        // will only work for authoring-react
        customContent?: JSX.Element;

        /**
         * Pass `false` from a widget whose configuration is only meaningful in some of its states,
         * to hide the settings control in the others. Ignored when the widget declares no
         * configuration. Defaults to `true`.
         */
        configurable?: boolean;
    }

    export interface IGridComponentProps {
        columns: number;
        boxed?: boolean;
        children: React.ReactNodeArray;
    }

    export interface IAlertComponentProps {
        type: 'info' | 'warning' | 'error';
        message: string;
        title?: string;

        /** actions will be rendered as small icon-buttons on the right */
        actions?: Array<{
            label: string;
            onClick(): void;
            icon?: string;
        }>;
        size?: 'small';
        hollow?: boolean;
    }

    export interface IFigureComponentProps {
        caption: string;
        onRemove?: () => void;
        children?: React.ReactNode;
    }

    export interface IDropZoneComponentProps {
        label?: string;
        className?: string;
        multiple?: boolean;
        onDrop: (event: DragEvent) => void;
        canDrop: (event?: DragEvent) => boolean;

        onFileSelect?: (files: Array<File>) => void;
        fileAccept?: string;

        disabled?: boolean;
    }

    export interface IPropsVocabularySelect {
        label: {
            text: string;
            hidden?: boolean;
            position?: 'top' | 'left'; // defaults to top
        },
        getOptions(): Array<IVocabularyItem>;
        value: Array<IVocabularyItem['qcode']>;
        onChange(value: Array<IVocabularyItem['qcode']>): void;
        multiple?: boolean; // defaults to false
        selectBranchWithChildren?: boolean;
        disabled?: boolean;
        fullWidth: boolean;
        inputWrapper?: React.ComponentProps<typeof import('superdesk-ui-framework').InputWrapper>['inputWrapper'];
        'data-test-id'?: string;
    }

    export interface IGenericListPageComponent<T> {
        openPreview(id: string): void;
        startEditing(id: string): void;
        closePreview(): void;
        setFiltersVisibility(nextValue: boolean): void;
        handleFilterFieldChange(field: string, nextValue: any, callback): void;
        openNewItemForm(initialValues?: {[key: string]: any}): void;
        closeNewItemForm(): void;
        deleteItem(item: T): void;
        getActiveFilters(): Partial<T>;
        removeFilter(fieldName: string): void;
        getItemsCount(): number;
        itemIsBeingEdited(): boolean;
        itemIsBeingCreated(): boolean;
    }

    export interface IPropsSelectUser {
        onSelect(user: IUser): void;
        selectedUserId?: string;
        disabled?: boolean;
        autoFocus?: boolean;
        horizontalSpacing?: boolean;
        valueTemplate?: React.ComponentType<{option: IUser}>;
        clearable: boolean;
        deskId?: string;
        inlineLabel?: boolean;
        labelHidden?: boolean;
        displayStatus?: boolean;
    }

    export interface IDropdownTreeGroup<T> {
        render(): JSX.Element | null;
        items: Array<T | IDropdownTreeGroup<T>>;
    }

    export interface IPropsDropdownTree<T> {
        groups: Array<IDropdownTreeGroup<T>>;
        getToggleElement(isOpen: boolean, onClick: () => void): JSX.Element;
        renderItem(key: string, item: T, closeDropdown: () => void): JSX.Element;
        wrapperStyles?: React.CSSProperties;
        'data-test-id'?: string;
    }

    export interface ISpacingProps {
        margin?: number;
        marginBlockStart?: number;
        marginInlineEnd?: number;
        marginBlockEnd?: number;
        padding?: number;
        paddingBlockStart?: number;
        paddingInlineEnd?: number;
        paddingBlockEnd?: number;
    }

    interface IPropsBadge extends ISpacingProps {
        type: 'default' | 'primary' | 'success' | 'warning' | 'alert' | 'highlight' | 'light';
        square?: boolean;
    }

    export interface IPropsActionButton {
        'aria-label': string;
        onClick(event: React.MouseEvent): void;
    }

    export interface IPropsIcon {
        className: string;
        size?: number;
    }

    export interface IPropsIconBig {
        name: string;
    }

    export interface ISpacerBlock {
        h?: boolean; // horizontal
        v?: boolean; // vertical
        gap: '4' | '8' | '16' | '32' | '64';
    }

    export interface IPropsSpacerInlineFlex {
        h?: boolean; // horizontal
        v?: boolean; // vertical
        gap: '4' | '8' | '16' | '32' | '64';
        gapSecondary?: '4' | '8' | '16' | '32' | '64';
        style?: React.CSSProperties;
    }

    export interface IPropsSpacer {
        h?: boolean; // horizontal
        v?: boolean; // vertical
        gap: '0' | '4' | '8' | '16' | '32' | '64';
        justifyContent?: 'start' | 'end' | 'center' | 'space-around' | 'space-between' | 'space-evenly' | 'stretch';
        alignItems?: 'start' | 'end' | 'center' | 'stretch';
        noGrow?: boolean;

        /**
         * Will not wrap children in div elements.
         * `noGrow` prop would then not be relevant.
         */
        noWrap?: boolean;

        style?: React.CSSProperties;

        children: Array<React.ReactNode>;

        'data-test-id'?: string;
        'data-test-value'?: string;
    }

    type ILiveQueryChildrenOptions<T> = {loading: true} | {loading: false; data: IRestApiResponse<T>};

    export interface ILiveQueryProps<T extends IBaseRestApiResponse> {
        resource: string;
        query: ISuperdeskQuery;
        children: (options: ILiveQueryChildrenOptions<T>) => React.ReactNode;
    }

    export interface ILiveResourcesProps {
        resources: Array<{resource: string, ids: Array<string>}>;
        children: (result: Array<IRestApiResponse<any>>) => JSX.Element;
    }

    export interface IAttachmentsWidgetProps {
        attachments: Array<IAttachment>;
        readOnly?: boolean;
        isWidget: boolean;
        addAttachments(attachments: Array<IAttachment>): void;
        removeAttachment(attachment: IAttachment): void;
        isUploadValid(files: Array<File>): boolean;

        /**
         * Attachments are stored in a separate DB collections.
         * Components implementing this interface are responsible for updating attachment resources.
         * This method is meant for signalling the fact that an attachment has been updated,
         * so parent component can then reload UI to reflect latest attachment data.
         */
        onAttachmentUpdated(attachment: IAttachment): void;
    }

    export interface IIgnoreCancelSaveProps {
        title: string;
        body: React.ReactNode;
        hideIgnore?: boolean;
        hideCancel?: boolean;
        hideSave?: boolean;
    }

    export type IIgnoreCancelSaveResponse = 'ignore' | 'cancel' | 'save';
    // HELPERS

    export interface ITreeNode<T> {
        value: T;
        parent?: ITreeNode<T>;
        children?: Array<ITreeNode<T>>;
    }

    // EDITOR3
    export interface IEditor3AnnotationInputTab {
        label: string;
        selectedByDefault(annotationText: string, mode: 'create' | 'edit'): Promise<boolean>;
        component: React.ComponentType<IPropsAnnotationInputComponent>;
        onAnnotationCreate(language: string, annotationText: string, definitionHtml: string): void;
    }

    export interface IPropsAnnotationInputComponent {
        annotationText: string;
        annotationInputComponent: React.ReactElement<any>;
        annotationTypeSelect: JSX.Element;
        mode: 'create' | 'edit';
        onCancel(): void;
        onApplyAnnotation(html: string): void;
    }

    export type FORMATTING_OPTION =
        'h1' |
        'h2' |
        'h3' |
        'h4' |
        'h5' |
        'h6' |
        'justifyLeft' |
        'justifyCenter' |
        'justifyRight' |
        'justifyFull' |
        'outdent' |
        'indent' |
        'unordered list' |
        'ordered list' |
        'pre' |
        'quote' |
        'media' |
        'link' |
        'superscript' |
        'subscript' |
        'strikethrough' |
        'underline' |
        'italic' |
        'bold' |
        'table' |
        'multi-line quote';

    export type PLAINTEXT_FORMATTING_OPTION = 'uppercase' | 'lowercase';

    export type KeyModifier = 'primary' | 'alt' | 'shift' | 'ctrl' | 'cmd';

    export interface IShortcutConfig {
        key: string;
        modifiers: Array<KeyModifier>;
    }

    export interface ICustomInlineStyle {
        id: string;
        type: 'inline-style';
        icon: string;
        label: string;
        borderColor: 'tag-color-1' | 'tag-color-2';
        tooltip?: string;
        shortcut?: IShortcutConfig;
    }

    export interface ICharacterInsertion {
        id: string;
        type: 'character-insertion';
        character: string;
        icon: string;
        label: string;
        tooltip?: string;
        shortcut?: IShortcutConfig;
    }

    export interface ICustomEditorFeatures {
        inlineStyles?: Array<ICustomInlineStyle>;
        characterInsertions?: Array<ICharacterInsertion>;
    }

    export type RICH_FORMATTING_OPTION =
        PLAINTEXT_FORMATTING_OPTION |
        'h1' |
        'h2' |
        'h3' |
        'h4' |
        'h5' |
        'h6' |
        'ordered list' |
        'unordered list' |
        'quote' |
        'media' |
        'link' |
        'embed' |
        'embed articles' |
        'underline' |
        'italic' |
        'bold' |
        'table' |
        'formatting marks' |
        'remove format' |
        'remove all format' |
        'annotation' |
        'comments' |
        'suggestions' |
        'pre' |
        'superscript' |
        'subscript' |
        'strikethrough' |
        'tab' |
        'tab as spaces' |
        'undo' |
        'redo' |
        'multi-line quote' |
        'custom blocks' |
        `EDITOR_TAG_${string}` |
        `INSERT_CHAR_${string}`;

    export interface IEditor3HtmlProps {
        value: string;
        onChange(value: string): void;
        readOnly: boolean;

        // If set, it will be used to make sure the toolbar is always
        // visible when scrolling. If not set, window object is used as reference.
        // Any valid jQuery selector will do.
        scrollContainer?: any;

        // Editor format options that are enabled and should be displayed
        // in the toolbar.
        editorFormat?: Array<RICH_FORMATTING_OPTION>;
    }

    export type IAuthoringField =
        {
            type: 'plain-text';
            id: string;
            value: string;
        }
        | {
            type: 'html';
            id: string;
            value: string;
        }
        | {
            type: 'subjects';
            id: string;
            value: Array<{name: string; qcode: string}>;
        }
        | {
            type: 'vocabulary-values';
            id: string;
            value: {
                vocabularyId: string;
                qcodes: Array<string>;
            };
        }
        | {
            type: 'urls';
            id: string;
            value: Array<{url: string; description: string}>;
        }
        | {
            type: 'media-gallery';
            id: string;
            value: Array<IArticle>;
        }
        | {
            type: 'related-articles';
            id: string;
            value: Array<IRelatedArticle>;
        }
        | {
            type: 'embed';
            id: string;
            value: {embed: string; description: string};
        }
        | {
            type: 'attachments';
            id: string;
            value: Array<{attachment: IAttachment['_id']}>;
        }
        | {
            type: 'custom';
            id: string;
            value: {item: IArticle; field: IVocabulary};
        };

    export interface IPreviewFieldTypeProps {
        field: IAuthoringField;
        language: string;
    }

    // DATA API

    export interface IDataRequestParams {
        method: 'GET' | 'POST';
        endpoint: string;
        data?: any;
        params?: any;
    }

    type IRequestFactory = () => IDataRequestParams;

    type IResponseHandler<T> = (res: IRestApiResponse<T>) => any;

    export type IAuthoringActionType =
        'view'
        | 'kill'
        | 'correct'
        | 'deschedule'
        | 'unlinkUpdate'
        | 'cancelCorrection'
        | 'export'
        | 'unspike'
        | 'mark_item_for_desks'
        | 'mark_item_for_highlight'
        | 'new_take'
        | 're_write'
        | 'save'
        | 'edit'
        | 'mark_item'
        | 'duplicate'
        | 'duplicateTo'
        | 'copy'
        | 'package_item'
        | 'multi_edit'
        | 'send'
        | 'create_broadcast'
        | 'add_to_current'
        | 'resend'
        | 'set_label'
        | 'publish'
        | 'unpublish'
        | 'takedown';

    export interface IDataProvider {
        update: () => void;
        stop: () => void;
    }

    export interface IListenTo {
        [resource: string]: {
            create?: true;
            delete?: true;
            update?: true | Array<string>;
        } | true;
    }

    export interface IAbortablePromise<T> {
        response: Promise<T>;
        abort(): void;
    }

    export interface IDataApi {
        findOne<T>(endpoint: string, id: string, cache?: boolean): Promise<T>;
        create<T>(endpoint: string, item: Partial<T>, urlParams?: Dictionary<string, any>): Promise<T>;
        query<T extends IBaseRestApiResponse>(
            endpoint: string,
            page: number,
            sortOption: ISortOption,
            filterValues: ICrudManagerFilters,
            max_results?: number,
            formatFiltersForServer?: (filters: ICrudManagerFilters) => ICrudManagerFilters,
        ): Promise<IRestApiResponse<T>>;
        queryRawJson<T>(endpoint, params?: Dictionary<string, any>): Promise<T>;
        queryRaw<T>(endpoint, params?: Dictionary<string, any>): Promise<Response>;
        abortableQueryRaw(endpoint, params?: Dictionary<string, any>): IAbortablePromise<Response>;
        patch<T extends IBaseRestApiResponse>(endpoint, current: T, next: Partial<T>): Promise<T>;
        patchRaw<T extends IBaseRestApiResponse>(endpoint, id: T['_id'], etag: T['_etag'], patch: Partial<T>): Promise<T>;
        delete<T extends IBaseRestApiResponse>(endpoint, item: T): Promise<void>;
        uploadFileWithProgress<T>(endpoint: string, data: FormData, onProgress?: (event: ProgressEvent) => void): Promise<T>;
        createProvider: <T extends IBaseRestApiResponse>(
            requestFactory: IRequestFactory,
            responseHandler: IResponseHandler<T>,
            listenTo?: IListenTo,
        ) => IDataProvider;
    }

    // EVENTS

    export interface IArticleUpdateEvent {
        user: string;
        items: {[itemId: string]: 1};
        desks: {[itemId: string]: 1};
        stages: {[itemId: string]: 1};
    }

    export interface IResourceUpdateEvent {
        fields: {[key: string]: 1};
        resource: string;
        _id: string;
    }

    export interface IResourceChange {
        changeType: 'created' | 'updated' | 'deleted';
        resource: string;
        itemId: string;
        fields?: {[key: string]: 1};
    }

    export interface IResourceCreatedEvent {
        resource: string;
        _id: string;
    }

    export interface IResourceDeletedEvent {
        resource: string;
        _id: string;
    }

    export interface IEvents {
        articleEditStart: IArticle;
        articleEditEnd: IArticle;

        articlePreviewStart: IArticle;
        articlePreviewEnd: IArticle;

        // Attachments
        attachmentsAdded: Array<IAttachment>;
        attachmentRemoved: IAttachment;
        attachmentUpdated: IAttachment;

        menuItemBadgeValueChange: {menuId: string; badgeValue: string};

        // Desks
        activeDeskChanged: {desk: IDesk['_id']; stage: IStage['_id'];}
    }

    export interface IWebsocketMessage<T> {
        event: string;
        extra: T;
        _created: string;
        _process: string;
    }

    export interface IPublicWebsocketMessages {
        'content:update': IWebsocketMessage<IArticleUpdateEvent>;
        'resource:created': IWebsocketMessage<IResourceCreatedEvent>;
        'resource:updated': IWebsocketMessage<IResourceUpdateEvent>;
        'resource:deleted': IWebsocketMessage<IResourceDeletedEvent>;
    }

    export interface INotifyMessageOptions {
        button?: {
            onClick(): void;
            label: string;
        }
    }

    export interface IElasticExistsQueryParams {
        field: string;
    }

    export interface IElasticExistsQuery {
        exists: IElasticExistsQueryParams;
    }

    export interface IElasticTermQueryParams {
        field: string;
        value: string;
        boost?: number; // Defaults to 1.0
    }

    export interface IElasticTermQuery {
        term: {[field: string]: Omit<IElasticTermQueryParams, 'field'>};
    }

    export interface IElasticTermsQueryParams {
        field: string;
        value: Array<string>;
        boost?: number; // Defaults to 1.0
    }

    export interface IElasticTermsQuery {
        terms: {
            [field: string]: IElasticTermsQuery['value'];
            boost?: IElasticTermsQuery['boost'];
        };
    }

    export interface IElasticMatchPhraseQueryParams {
        field: string;
        query: string;
        analyzer?: string; // Defaults to the default analyzer
    }

    export interface IElasticMatchPhraseQuery {
        match_phrase: {
            [field: string]: Omit<IElasticMatchPhraseQueryParams, 'field'>;
        }
    }

    export interface IElasticMatchQueryParams {
        field: string;
        query: string;
        analyzer?: string; // Defaults to default analyzer
        auto_generate_synonyms_phrase_query?: boolean; // Defaults to true
        fuzziness?: string;
        max_expansions?: number; // Defaults to 50
        prefix_length?: number; // Defaults to 0
        fuzzy_transpositions?: boolean; // Defaults to true
        fuzzy_rewrite?: string;
        lenient?: boolean; // Defaults to false
        operator?: 'OR' | 'AND'; // Defaults to `OR`
        minimum_should_match?: number | string;
        zero_terms_query?: 'none' | 'all'; // Defaults to `none`
    }

    export interface IElasticMatchQuery {
        match: {
            [field: string]: Omit<IElasticMatchQueryParams, 'field'>;
        };
    }

    export interface IElasticRangeQueryParams {
        field: string;
        gt?: string | number;
        gte?: string | number;
        lt?: string | number;
        lte?: string | number;
        format?: string;
        relation?: 'INTERSECTS' | 'CONTAINS' | 'WITHIN'; // Defaults to `INTERSECTS`
        time_zone?: string;
        boost?: number; // Defaults to 1.0
    }

    export interface IElasticRangeQuery {
        range: {
            [field: string]: Omit<IElasticRangeQueryParams, 'field'>;
        }
    }

    export interface IElasticQueryStringParams {
        query: string;
        default_field?: string;
        allow_leading_wildcard?: boolean; // Defaults to true
        analyze_wildcard?: boolean; // Defaults to false
        analyzer?: string; // Defaults to default analyzer
        auto_generate_synonyms_phrase_query?: boolean; // Defaults to true
        boost?: number; // Defaults to 1.0
        default_operator?: 'OR' | 'AND'; // Defaults to 'OR'
        enable_position_increments?: boolean; // Defaults to true
        fields?: Array<string>;
        fuzziness?: string;
        fuzzy_max_expansions?: number; // Defaults to 50
        fuzzy_prefix_length?: number; // Defaults to 0
        fuzzy_transpositions?: boolean; // Defaults to true
        lenient?: boolean; // Defaults to false
        max_determinized_states?: number; // Defaults to 10000
        minimum_should_match?: string;
        quote_analyzer?: string;
        phrase_slop?: number; // Defaults to 0
        quote_field_suffix?: string;
        rewrite?: string;
        time_zone?: string;
    }

    export interface IElasticQueryStringQuery {
        query_string: IElasticQueryStringParams;
    }

    export type IElasticQuery = IElasticExistsQuery |
        IElasticTermQuery |
        IElasticTermsQuery |
        IElasticMatchPhraseQuery |
        IElasticMatchQuery |
        IElasticRangeQuery |
        IElasticQueryStringQuery;


    export interface IElasticBoolQueryParams {
        must: Array<IElasticQuery>;
        must_not: Array<IElasticQuery>;
        filter?: Array<IElasticQuery>;
        should?: Array<IElasticQuery>;
        minimum_should_match?: string;
        boost?: number; // Defaults to 1.0
    }

    export interface IElasticBoolQuery {
        bool: IElasticBoolQueryParams;
    }

    export interface IRootElasticQuery {
        query: {
            bool: IElasticBoolQueryParams;
        };
        size?: number;
        from?: number;
    }

    export interface IElasticSearchApi {
        exists(params: IElasticExistsQueryParams): IElasticExistsQuery;
        term(params: IElasticTermQueryParams): IElasticTermQuery;
        terms(params: IElasticTermsQueryParams): IElasticTermsQuery;
        matchPhrase(params: IElasticMatchPhraseQueryParams): IElasticMatchPhraseQuery;
        match(params: IElasticMatchQueryParams): IElasticMatchQuery;
        range(params: IElasticRangeQueryParams): IElasticRangeQuery;
        queryString(params: IElasticQueryStringParams): IElasticQueryStringQuery;
        bool(params: IElasticBoolQueryParams): IElasticBoolQuery;
    }

    // Copied from 'superdesk-ui-framework/react/components/DatePicker.tsx
    // Otherwise we have to import it here, which causes issues with extensions
    export interface DatePickerLocaleSettings {
        firstDayOfWeek?: number;
        dayNames: string[];
        dayNamesShort: string[];
        dayNamesMin: string[];
        monthNames: string[];
        monthNamesShort: string[];
    }

    // APPLICATION API

    export interface IAttachmentsApi {
        byArticle(article: IArticle): Promise<Array<IAttachment>>;
        byId(id: IAttachment['_id']): Promise<IAttachment>;
        create(attachment: Partial<IAttachment>): Promise<IAttachment>;
        save(original: IAttachment, updates: Partial<IAttachment>): Promise<IAttachment>;
        delete(attachment: IAttachment): Promise<void>;
        upload(attachment: Partial<IAttachment>, file: File, onProgress?: (event: ProgressEvent) => void): Promise<IAttachment>;
        download(attachment: IAttachment): void;
        getMediaId(attachment: IAttachment): IMedia['_id'];
    }

    export interface IPatchingOptions {
        /**
         * If current value is `undefined` and next value is `null`,
         * treat it as equal.
         */
        undefinedEqNull: boolean;
    }

    export interface IOpenSideWidget {
        id: string;
        pinned?: boolean;
        initialState?: any;
    }

    export interface IPromptOptions {
        inputLabel: string;
        okButtonText?: string;
        cancelButtonText?: string;
    }

    export interface IAuthoringReact<T extends IBaseRestApiResponse> {
        fieldRefs: {[fieldId: string]: RefObject<HTMLDivElement> | null};
        setRef(ref: HTMLElement): void;
        setLoadingState(state: IStateLoaded<T>, loading: boolean): Promise<void>;
        initiateUnmounting(): Promise<void>;
        cancelAutosave(): Promise<void>;
        computeLatestEntity(options?: {preferIncomplete?: IStoreValueIncomplete}): T;
        handleFieldChange(fieldId: string, data: unknown): void;
        handleFieldsDataChange(fieldsData: Immutable.Map<string, unknown>): void;
        hasUnsavedChanges(): boolean;
        getVocabularyItems(vocabularyId: string): Array<IVocabularyItem>;
        handleUnsavedChanges(state: IStateLoaded<T>): Promise<T>;
        save(state: IStateLoaded<T>): Promise<T>;
        forceLock(state: IStateLoaded<T>): void;
        discardUnsavedChanges(state: IStateLoaded<T>): Promise<void>;
        initiateClosing(state: IStateLoaded<T>): void;
        setUserPreferences(val: IStateLoaded<T>['userPreferencesForFields']): void;
        toggleField(fieldId: string): void;
        updateItemWithChanges(state: IStateLoaded<T>, itemPartial: Partial<T>): IStateLoaded<T>;
        onItemChange(state: IStateLoaded<T>, itemWithChanges: T): void;
        reinitialize(state: IStateLoaded<T>, itemWithUpdates: T, newProfile?: IContentProfileV2): void;
        getExposed(): IExposedFromAuthoring<T>;
    }

    export type ISuperdesk = DeepReadonly<{
        dataApi: IDataApi,
        dataApiByEntity: {
            article: {
                query(parameters: IArticleQuery): Promise<IArticleQueryResult>;
            };
        };
        elasticsearch: IElasticSearchApi;
        httpRequestJsonLocal<T>(options: IHttpRequestJsonOptionsLocal): Promise<T>;
        httpRequestRawLocal<T>(options: IHttpRequestOptionsLocal): Promise<Response>;
        httpRequestVoidLocal(options: IHttpRequestOptionsLocal): Promise<void>;
        state: {
            articleInEditMode?: IArticle['_id'];
        };
        instance: {
            config: ISuperdeskGlobalConfig;
            authoringReactViewEnabled: boolean; // TAG: AUTHORING-ANGULAR
        };

        /** Retrieves configuration options passed when registering an extension. */
        getExtensionConfig(): {[key: string]: any};

        ui: {
            article: {
                view(id: IArticle['_id']): void;

                edit(
                    id: IArticle['_id'],
                    openSideWidget?: IOpenSideWidget,
                ): void;
                // This isn't implemented for all fields accepting images.
                addImage(field: string, image: IArticle): void;

                // itemId is passed for safety, changes would only apply if
                // the function is called when the given article is open in authoring.
                // TODO: Drop this function when authoring angular is removed; tag: authoringReactViewEnabled
                applyFieldChangesToEditor(itemId: IArticle['_id'], field: {key: string, value: valueof<IArticle>}): void;
                /**
                 * Programmatically triggers saving of an article in edit mode.
                 * Runs the same code as if "save" button was clicked manually.
                */
                save(): void;

                prepareExternalImageForDroppingToEditor(
                    event: DragEvent,
                    renditions: IArticle['renditions'],
                    additionalData?: Partial<IArticle>,
                ): void;
            };
            showModal: (Component: React.ComponentType<{closeModal(): void;}>, containerClass?: string) => Promise<void>;
            alert(message: string): Promise<void>;
            confirm(message: string, title?: string, primaryActionText?: string): Promise<boolean>;
            prompt(options: IPromptOptions): Promise<string>
            showIgnoreCancelSaveDialog(props: IIgnoreCancelSaveProps): Promise<IIgnoreCancelSaveResponse>;
            notify: {
                info(text: string, displayDuration?: number, options?: INotifyMessageOptions): void;
                success(text: string, displayDuration?: number, options?: INotifyMessageOptions): void;
                warning(text: string, displayDuration?: number, options?: INotifyMessageOptions): void;
                error(text: string, displayDuration?: number, options?: INotifyMessageOptions): void;
            },
            framework: {
                getLocaleForDatePicker(targetLocale?: string): DatePickerLocaleSettings;
            };
        };
        entities: {
            article: {
                translate(article: IArticle, language: string): Promise<IArticle>;
                get(articleId: IArticle['_id']): Promise<IArticle>;
                isLocked(article: IArticle): boolean; // returns true if locked by anyone, including the current user
                isLockedInCurrentSession(article: IArticle): boolean;
                isLockedInOtherSession(article: IArticle): boolean;
                isPersonal(article: IArticle): boolean;
                patch(
                    article: IArticle,
                    patch: Partial<IArticle>,
                    dangerousOptions?: IDangerousArticlePatchingOptions,
                ): Promise<void>;
                createNewWithData(data: Partial<IArticle>, contentProfileId: string): void;
                isArchived(article: IArticle): boolean;
                isPublished(article: IArticle): boolean;
                itemAction(article: IArticle): {[key in IAuthoringActionType]: boolean};
                getProjectedFieldsArticle(): Array<string>;
                getLabelNameResolver(): Promise<(fieldId: string) => string>;
                getSortedFields(
                    section: 'header' | 'content',
                    editor: any,
                    item: IArticle,
                    hideMedia: boolean,
                    customVocabularies: Array<IVocabulary>
                ): Array<IAuthoringField>;
                getSortedFieldsFiltered(
                    section: 'header' | 'content',
                    editor: any,
                    item: IArticle,
                    hideMedia: boolean,
                    customVocabularies: Array<IVocabulary>,
                    fieldsToExtract: Array<string>,
                ): {
                    allFields: Array<IAuthoringField>;
                    extractedFields: {[key: string]: IAuthoringField};
                };
            };
            contentProfile: {
                get(id: string): IContentProfile;
                getAll(): Array<IContentProfile>;
            };
            vocabulary: {
                getAll: () => OrderedMap<IVocabulary['_id'], IVocabulary>;
                getIptcSubjects(): Promise<Array<ISubject>>;
                getVocabulary(id: string): IVocabulary;
                getCustomFieldVocabularies(): Array<IVocabulary>;
                getLanguageVocabulary(): IVocabulary;
                isCustomVocabulary(vocabulary: IVocabulary): boolean;

                /**
                 * If language is not passed, it will default to user interface language
                 */
                getVocabularyItemNameTranslated(item: IVocabularyItem, language?: string): string;
            };
            desk: {
                getStagesOrdered(deskId: IDesk['_id']): Promise<Array<IStage>>;
                getActiveDeskId(): IDesk['_id'] | null;
                waitTilReady(): Promise<void>;
                getDeskById(id: IDesk['_id']): IDesk;
                getStageById(id: IStage['_id']): IStage;
            };
            attachment: IAttachmentsApi;
            users: {
                getAllUsers(): {[id: IUser['_id']]: IUser};
            };
            templates: {
                getUserTemplates(
                    pageToFetch: number,
                    pageSize: number,
                    type: string,
                    searchString?: string,
                    abortSignal?: AbortSignal,
                ): Promise<IRestApiResponse<ITemplate>>;
            };
        };
        helpers: {
            getArticleLabel(item: IArticle): string;
            assertNever(x: never): never;
            stripBaseRestApiFields<T extends IBaseRestApiResponse>(entity: T): Omit<T, keyof IBaseRestApiResponse>;
            fixPatchResponse<T extends IBaseRestApiResponse>(entity: T & {_status: string}): T;
            fixPatchRequest<T extends {}>(entity: T): T;
            filterUndefined<T>(values: Partial<T>): Partial<T>;
            filterKeys<T>(original: T, keys: Array<keyof T>): Partial<T>;
            stringToNumber(value?: string, radix?: number): number | undefined;
            numberToString(value?: number): string | undefined;
            notNullOrUndefined<T>(x: null | undefined | T): x is T;
            isNullOrUndefined<T>(x: null | undefined | T): x is null | undefined;
            nameof<T>(name: keyof T): string;
            tryLocking<T extends ILockInfo & IBaseRestApiResponse>(
                endpoint: string,
                entityId: string,
                force: boolean = false,
            ): Promise<{success: boolean; latestEntity: T}>;
            tryUnlocking<T extends ILockInfo & IBaseRestApiResponse>(
                endpoint: string,
                entityId: string,
            ): Promise<void>;
            editor3ToOperationalFormat(value: IEditor3ValueStorage, language: string): IEditor3ValueOperational;
            computeEditor3Output(
                rawContentState: import('draft-js').RawDraftContentState,
                config: IEditor3Config,
                language: string,
                plainTextInMultiLineMode?: boolean,
            ): IEditor3Output;
            getContentStateFromHtml(html: string): import('draft-js').ContentState;

            /**
             * @deprecated
             * use prepareSuperdeskQuery
             */
            superdeskToElasticQuery(q: ISuperdeskQuery): {q?: string, source: string};

            /**
             * endpoint must start with `/` e.g. '/archive'
             */
            prepareSuperdeskQuery(endpoint: string, query: ISuperdeskQuery): IHttpRequestOptionsLocal & {method: 'GET'};
        },
        components: {
            VocabularySelect: React.ComponentType<IPropsVocabularySelect>;
            UserHtmlSingleLine: React.ComponentType<{html: string}>;
            getGenericHttpEntityListPageComponent<T extends IBaseRestApiResponse, P>(
                resource: string,
                formConfig: IFormGroup,

                // If field path for a sorting option is nested,
                // an index in elastic has to be created beforehand for sorting to work
                defaultSortOption?: ISortOption,
                additionalProps?: P,
            ): React.ComponentType<IPropsGenericForm<T, P>>;
            getGenericArrayListPageComponent<T extends object, P>():
                React.ComponentType<IPropsGenericArrayListPage<T, P>>;
            connectCrudManagerHttp<Props, PropsToConnect, Entity extends IBaseRestApiResponse>(
                WrappedComponent: React.ComponentType<Props & PropsToConnect>,
                name: string,
                endpoint: string,
                defaultSortOption?: ISortOption,
                formatFiltersForServer?: (filters: ICrudManagerFilters) => ICrudManagerFilters,
            ): React.ComponentType<Props>;
            getVirtualListFromQuery<IEntity extends IBaseRestApiResponse, IEntitiesToJoin>(): React.ComponentType<IPropsVirtualListFromQuery<IEntity, IEntitiesToJoin>>;
            SelectFromEndpoint: React.ComponentClass<IPropsSelectFromRemote<any>>
            ListItem: React.ComponentType<IListItemProps>;
            ListItemColumn: React.ComponentType<IPropsListItemColumn>;
            ListItemRow: React.ComponentType<IPropsListItemRow>;
            ListItemActionsMenu: React.ComponentType;
            List: {
                Item: React.ComponentType<{onClick: any}>;
                Row: React.ComponentType;
                Column: React.ComponentType<{grow: boolean}>;
            },
            Grid: React.ComponentType<IGridComponentProps>;
            Alert: React.ComponentType<IAlertComponentProps>;
            Figure: React.ComponentType<IFigureComponentProps>;
            DropZone: React.ComponentType<IDropZoneComponentProps>;
            Badge: React.ComponentType<IPropsBadge>;
            MoreActionsButton: React.ComponentType<IPropsActionButton>;
            SelectUser: React.ComponentType<IPropsSelectUser>;
            UserAvatar: React.ComponentType<{userId: string}>;
            ArticleItemConcise: React.ComponentType<{article: IArticle}>;
            GroupLabel: React.ComponentType<ISpacingProps>;
            InputLabel: React.ComponentType<{text: string}>;
            Icon: React.ComponentType<IPropsIcon>;
            IconBig: React.ComponentType<IPropsIconBig>;
            TopMenuDropdownButton: React.ComponentType<{onClick: () => void; disabled?: boolean; active: boolean; pulsate?: boolean; 'data-test-id'?: string; tooltip?: string; className?: string}>;

            // TODO: move the component with all its dependencies to a separate project and use via npm package
            getAuthoringComponent: <T extends IBaseRestApiResponse>() => React.ComponentType<IPropsAuthoring<T>>;

            getLockInfoHttpComponent: <T>() => React.ComponentType<IPropsLockInfoHttp<T>>;
            getLockInfoComponent: <T>() => React.ComponentType<IPropsLockInfo<T>>;
            getDropdownTree: <T>() => React.ComponentType<IPropsDropdownTree<T>>;
            getLiveQueryHOC: <T extends IBaseRestApiResponse>() => React.ComponentType<ILiveQueryProps<T>>;
            WithLiveResources: React.ComponentType<ILiveResourcesProps>;
            Spacer: React.ComponentType<IPropsSpacer>;
            SpacerBlock: React.ComponentType<ISpacerBlock>;
            SpacerInlineFlex: React.ComponentType<IPropsSpacerInlineFlex>;
            Center: React.ComponentType;
            Editor3Html: React.ComponentType<IEditor3HtmlProps>;
            AuthoringWidgetHeading: React.ComponentType<IPropsWidgetHeading>;
            AuthoringWidgetLayout: React.ComponentType<IAuthoringWidgetLayoutProps>;
            DateTime: React.ComponentType<IPropsDateTime>;
            Card: React.ComponentType<IPropsCard>;
            showPopup(
                referenceElement: HTMLElement,
                placement: import('@popperjs/core').Placement,
                Component: React.ComponentType<{closePopup(): void}>,
                closeOnHoverEnd?: boolean,
                onClose?: () => void,
            ): {close: () => void};
            authoring: {
                PreviewFieldType: React.ComponentType<IPreviewFieldTypeProps>;
            };
        };
        authoringGeneric: {
            sideWidgets: {
                comments: <T>(
                    getComments: (entityId: string) => Promise<Array<IComment>>,
                    addComment: (entityId: string, text: string) => Promise<void>,
                    isAllowed: (entity: T) => boolean,
                ) => IGenericSideWidget<T>;
                inlineComments: IGenericSideWidget<T>;
            };
        };
        forms: {
            GenericFormFieldType: typeof GenericFormFieldType;
            generateFilterForServer(type: GenericFormFieldType, value: any): any;
            isIFormGroupCollapsible(x: "inline" | IFormGroupCollapsible): x is IFormGroupCollapsible;
            isIFormGroup<T>(x: IFormGroup<T> | IFormField<T>): x is IFormGroup<T>;
            isIFormField<T>(x: IFormGroup<T> | IFormField<T>): x is IFormField<T>;
            getFormFieldPreviewComponent(
                item: {
                    readonly [key: string]: any;
                },
                formFieldConfig: any,
                options: {showAsPlainText?: boolean} = {}
            ): JSX.Element;
        };
        localization: {
            gettext(message: string): string;
            gettext(message: string, params: {[placeholder: string]: string | number}): string;
            gettext(message: string, params: {[placeholder: string]: string | number | React.ComponentType | (() => JSX.Element)}): Array<JSX.Element>;

            gettextPlural(count: number, singular: string, plural: string): string;
            gettextPlural(count: number, singular: string, plural: string, params: {[key: string]: string | number}): string;
            gettextPlural(count: number, singular: string, plural: string, params: {[key: string]: string | number | React.ComponentType | (() => JSX.Element)}): Array<JSX.Element>;

            formatDate(date: Date | string | moment.Moment, options?: {timezoneId?: string; longFormat?: boolean}): string;
            formatDateTime(date: Date, timezoneId?: string): string;
            longFormatDateTime(date: Date | string, timezoneId?: string): string;
            getRelativeOrAbsoluteDateTime(
                datetimeString: string,
                format: string,
                relativeDuration?: number, // = 1
                relativeUnit?: string, // = 'days'
            ): string;
            locale: {
                code: string;
                firstDayOfWeek: number; // 0 - sunday
            };
        };
        privileges: {
            getOwnPrivileges(): Promise<IUserPrivileges>;
            hasPrivilege(privilege: string): boolean;
        };
        preferences: {
            get(key: string): Promise<any | null>;
            set(
                key: string,
                value: any,
            ): Promise<void>;
        };
        session: {
            getToken(): string;
            getCurrentUser(): Promise<IUser>;
            getSessionId(): String;
            getCurrentUserId(): String;
            getUniqueClientId(): string;
        };
        browser: {
            location: {
                getPage(): string;
                setPage(page: string);
                urlParams: {
                    // Strings
                    getString(field: string, defaultValue?: string): string | undefined;
                    setString(field: string, value?: string);

                    // Tags
                    getStringArray(field: string): Array<string> | undefined;
                    setStringArray(field: string, value: Array<string>): void;

                    // Numbers
                    getNumber(field: string, defaultValue?: number): number | undefined;
                    setNumber(field: string, value?: number);

                    // Booleans
                    getBoolean(field: string, defaultValue?: boolean): boolean | undefined;
                    setBoolean(field: string, value?: boolean);

                    // Dates
                    getDate(field: string, defaultValue?: Date): Date | undefined;
                    setDate(field: string, value?: Date);

                    // JSON
                    getJson<T = any>(field: string, defaultValue?: T): T | undefined;
                    setJson<T>(field: string, value?: T);
                };
            };
        };
        utilities: {
            CSS: {
                getClass(originalName: string): string;
                getId(originalName: string): string;
            };
            logger: {
                error(error: Error): void;
                warn(message: string, json: {[key: string]: any}): void;
            };
            dateToServerString(date: Date): string; // outputs a string for parsing by the server
            generatePatch<T>(a: Partial<T>, b: Partial<T>, options?: IPatchingOptions): Partial<T>;
            stripHtmlTags(htmlString: string): string;
            getLinesCount(plainText: string): number | null;

            /**
             * When throttled function is called more frequently than specified via `wait` param,
             * it stores the arrays in memory and after the wait times out
             * it then invokes the handler function with all stored values.
             */
            throttleAndCombineArray<T>(
                fn: IHandler<Array<T>>,
                wait: number,
                options?: import('lodash').ThrottleSettings,
            );

            querySelectorParent(
                element: HTMLElement,
                selector: string,
                options?: {
                    self: boolean; // will check the current element too if set to true
                },
            ): HTMLElement | null;

            arrayToTree<T>(
                itemsFlat: Array<T>,
                getId: (item: T) => string,
                getParentId: (item: T) => string | undefined | null,
            ): {result: Array<ITreeNode<T>>, errors: Array<T>};
            treeToArray<T>(tree: Array<ITreeNode<T>>): Array<T>;
            getTreeParents<T>(nodes: Array<ITreeNode<T>>): Array<ITreeNode<T>>;
            filterFlatTree<T>(
                options: {
                    itemsFlat: Array<T>;
                    filterFn: (item: T) => boolean;
                    getId: (item: T) => string;
                    getParentId: (item: T) => string | undefined | null;
                    includeParents: boolean;
                },
            ): Array<T>;

            buildTreeDictionary<T>(
                tree: Array<ITreeNode<T>>,
                getId: (node: ITreeNode<T>) => string,
            ): Dictionary<string, ITreeNode<T>>;

            getTreeLeafs<T>(tree: Array<ITreeNode<T>>): Array<ITreeNode<T>>;

            // generic method - works on all enabled endpoints
            isLockedInCurrentSession<T extends ILockInfo>(entity: T): boolean;
            isLockedInOtherSession<T extends ILockInfo>(entity: T): boolean;

            getTextColor(
                background: string, // HEX color
            ): 'black' | 'white';

            omitBaseApiResponse<T extends IBaseRestApiResponse>(item: T): Omit<T, keyof IBaseRestApiResponse>;
        };
        addWebsocketMessageListener<T extends string>(
            eventName: T,
            handler: (event: T extends keyof IPublicWebsocketMessages
                ? CustomEvent<IPublicWebsocketMessages[T]>
                : CustomEvent<IWebsocketMessage<any>>
            ) => void
        ): () => void; // returns a function to remove event listener
        addEventListener<T extends keyof IEvents>(eventName: T, fn: (arg: IEvents[T]) => void): void;
        removeEventListener<T extends keyof IEvents>(eventName: T, fn: (arg: IEvents[T]) => void): void;
        dispatchEvent<T extends keyof IEvents>(eventName: T, payload: IEvents[T]): void;
    }>;

    export interface IAuthorsFieldOptions {
        displayField: keyof IUser;
        includeRoles: Array<string>; // qcodes
    }

    // Use a union type to add more fields. Listing them explicitly here will help to get static typing in the instance config file.
    export type IListViewFieldWithOptions =
        {
            field: 'authors';
            options: IAuthorsFieldOptions;
        };


    export interface ISuperdeskGlobalConfig {

        // FROM SERVER
        default_language: string;
        disallowed_characters: Array<string>; // applies to slugline
        schema: any;
        editor: {
            vidible?: any;
            picture?: any;
        };
        feedback_url: any;
        override_ednote_for_corrections: any;
        override_ednote_template: any;
        default_genre: any;
        japanese_characters_per_minute: any;
        validator_media_metadata: any;
        publish_content_expiry_minutes: any;
        max_content_expiry_minutes?: number;
        high_priority_queue_enabled: any;
        attachments_max_size: any;
        attachments_max_files: any;
        ingest_expiry_minutes: any;
        content_expiry_minutes: any;
        xmpp_auth: any;
        saml_auth: any;
        google_auth: any;
        saml_label: any;
        oidc_auth: any;
        keycloak_config: any;

        /** Allow default target for links to be _blank. */
        linksBlankTarget?: boolean;

        /**
         * Enable autocomplete for supported text fields in authoring.
         * Values of published items are used for autocomplete suggestions.
         */
        archive_autocomplete: boolean;

        /** allow updates for items which aren't published yet */
        workflow_allow_multiple_updates: boolean;

        /** allow users who are not members of a desk to duplicate its content */
        workflow_allow_duplicate_non_members: boolean;

        /** allow users to copy from desk to personal space */
        workflow_allow_copy_to_personal: boolean;

        allow_updating_scheduled_items: boolean;

        corrections_workflow: boolean;

        default_timezone: string;

        /** allow setting default tab to open in authoring sidebar */
        authoring_actions_default_tab?: 'publish' | 'send_to';

        // TANSA SERVER CONFIG
        tansa?: {
            base_url: string;
            app_id: string;
            app_version: string;
            user_id: string;
            profile_id: number;
            license_key: string;
            profiles: {[language: string]: number};
        },

        // FROM CLIENT

        importApps: Array<string>; // paths are relative to client/dist

        server: {
            url: string;
            ws: any;
        };
        apps: any;
        defaultRoute: string;
        startingDay?: number | string | null;
        start_of_week?: number | string | null;
        features: {
            swimlane?: {
                defaultNumberOfColumns: number;
            };
            qumu?: boolean;
            editorAttachments?: boolean;
            editorInlineComments?: boolean;
            editorSuggestions?: boolean;

            // Use tansa spellchecker. If enabled, other spellcheckers will not be available.
            useTansaProofing?: boolean;

            editFeaturedImage?: any;
            validatePointOfInterestForImages?: any;
            autopopulateByline?: any;
            noPublishOnAuthoringDesk?: any;
            confirmMediaOnUpdate?: any;
            noMissingLink?: any;
            hideRoutedDesks?: any;

            /**
             * If set to false, a refresh icon will be displayed
             * instead of reloading the list automatically
             * when items are created/deleted
             */
            autorefreshContent?: boolean;

            elasticHighlight?: any;
            searchShortcut?: boolean;
            hideLiveSuggestions?: boolean;
            nestedItemsInOutputStage?: boolean;
            keepMetaTermsOpenedOnClick?: boolean;
            showCharacterLimit?: number;
            sendToPersonal?: boolean;
            publishFromPersonal?: boolean;
            customAuthoringTopbar?: {
                toDesk?: boolean;
                publish?: boolean;

                // Create an update of the item and close the item
                closeAndContinue?: boolean;

                // Publish the item and create an update
                publishAndContinue?: boolean;

                // Duplicate the item to specified desk and stage and continue working on the original
                sendAndDuplicate?: {
                    deskName: string;
                    stageName: string;
                    preserveEmbargoAndSchedule?: boolean;
                };
            },
            showPublishSchedule?: boolean
            hideCreatePackage?: boolean;
            confirmDueDate?: boolean;
        };
        auth: {
            google: boolean
        };
        ingest: {
            PROVIDER_DASHBOARD_DEFAULTS: {
                show_log_messages: boolean;
                show_ingest_count: boolean;
                show_time: boolean;
                log_messages: 'error';
                show_status: boolean;
            }
            DEFAULT_SCHEDULE: {
                minutes: number;
                seconds: number;
            }
            DEFAULT_IDLE_TIME: {
                hours: number;
                minutes: number;
            };
        };
        confirm_spike: boolean;
        search: {
            useDefaultTimezone: any;
        };
        search_cvs: any;
        view: {
            dateformat: string; // a combination of YYYY, MM, and DD with a custom separator e.g. 'MM/DD/YYYY'
            timeformat: string;

            // determines whether browser or server timezone is used for outputting date and time in user interface
            timezone?: 'browser' | 'server'; // defaults to browser
        };
        user: {
            sign_off_mapping?: string;
            username_pattern?: string;
        };
        infoRemovedFields: {};
        previewSubjectFilterKey: any;
        authoring?: {
            customEditorFeatures?: ICustomEditorFeatures;
            timeToRead?: boolean;
            lineLength?: number;
            preview?: {
                hideContentLabels: boolean;
            };

            /**
             * Widths, in px, that the monitoring/authoring splitter keeps.
             * A pinned side widget's own width comes from CSS and is measured, not configured.
             */
            layout?: {
                // narrowest the monitoring list can be dragged to. Defaults to 532.
                monitoringMinWidth?: number;

                // narrowest the article can be, not counting a pinned widget. Defaults to 730.
                authoringMinWidth?: number;

                /**
                 * How far the monitoring list narrows to make room for a pinned widget.
                 * 0 hides the monitoring list instead. Defaults to 200.
                 */
                monitoringMinWidthWhenPinned?: number;
            };

            panels?: {
                publish?: {
                    allowSeconds?: boolean;
                    publishSchedule?: boolean
                    publishingTarget?: boolean;
                }
                sendTo?: {
                    publishSchedule?: boolean;
                }
            }
        };
        ui: {
            /**
             * Can set embargo in publishing pane. Defaults to true;
             */
            publishEmbargo?: boolean;

            /**
             * Allows sending item to another desk before publishing.
             * The button is labeled "publish from".
             */
            sendAndPublish?: any;

            italicAbstract?: any;
            sendPublishSchedule?: boolean;

            /**
             * Can set embargo in "send to" pane. Defaults to false;
             */
            sendEmbargo?: boolean;

            sendDefaultStage?: 'working' | 'incoming';
            authoring?: {
                firstLine?: {
                    wordCount?: boolean;
                };
            };
        };
        list: {
            /** Fields to show in first/second lines of lists of articles in monitoring/search */
            firstLine?: Array<string | IListViewFieldWithOptions>;
            secondLine?: Array<string | IListViewFieldWithOptions>;

            compactView?: {
                firstLine?: Array<string | IListViewFieldWithOptions>,
                secondLine?: Array<string | IListViewFieldWithOptions>,
            };

            /**
             * If a more compact view is desired, the instance may be configured to only show one line.
             * `list.firstLine`, `list.secondLine` would then not be used.
             *
             * TO-REFACTOR: remove singleLine, singleLineView
             * use `list.firstLine` instead and set `list.secondLine` to be empty.
             */
            singleLine?: Array<string | IListViewFieldWithOptions>;
            singleLineView?: boolean;

            /**
             * Set fields to be displayed when there is limited horizontal space available.
             * e.g when all - monitoring, item preview and authoring are visible.
             *
             * NOTE: will only work if `singleLineView` is enabled.
             *
             * TO-REFACTOR: consider removing the requirement that `singleLine` be enabled for `narrowView` to work.
             * TO-REFACTOR: might no longer be relevant since preview now floats when all 3 are open.
             */
            narrowView?: Array<string | IListViewFieldWithOptions>;

            /**
             * Fields to show for related items.
             */
            relatedItems?: {
                firstLine: Array<string | IListViewFieldWithOptions>;
                secondLine: Array<string | IListViewFieldWithOptions>;
            };

            /**
             * Used for choosing whether `priority` or `urgency` would be displayed next to item type.
             *
             * TO-REFACTOR: Replace with a more generic configuration option.
             * Technically it renders an element over both lines. It's not doing anything priority specific.
             * List config should be improved to allow any number of elements spanning both lines and also
             * setting rendering location e.g. start/end and and order of fields.
             */
            priority?: Array<string>;
        };
        gridViewFields: Array<string>;
        gridViewFooterFields: {
            left: Array<string>;
            right: Array<string>;
        };
        swimlaneViewFields: any;
        item_profile: {
            change_profile: any;
        };
        model: {
            timeformat: string;
            dateformat: string;
        };
        monitoring: {
            scheduled: any;
        };
        defaultSearch: any;
        profile: any;
        profileLanguages: Array<any>;
        subscriptionLevel: any;
        workspace: any;
        activity: any;
        analytics: {
            piwik: {
                url: any;
            };
            ga: {
                id: any;
            };
        };
        longDateFormat: any;
        shortTimeFormat: any;
        shortDateFormat: any;
        shortWeekFormat: any;
        ArchivedDateFormat: any;
        ArchivedDateOnCalendarYear: any;
        iframely: {
            key: any;
        };
        raven: {
            dsn: any;
        };
        version: any;
        releaseDate: any;
        isTestEnvironment: any;
        environmentName: any;
        paths: {
            superdesk: any;
        };
        editor3: {
            browserSpellCheck: boolean;
        };
        pictures?: {
            minWidth?: number;
            minHeight?: number;
        }
        langOverride: {[langCode: string]: {[originalString: string]: string}};
        transmitter_types: Array<{
            type: string;
            name: string;
            config: any;
            template_url?: string;
        }>;

        userOnlineMinutes: number;

        spellchecking?: {
            // defaults to 'remember-user-preference'
            defaultRunningMode?: 'remember-user-preference' | 'initially-disabled';

            spellcheckersByLanguage?: {
                [languageCode: string]: {
                    // e.g. 'leuven_dutch'
                    spellcheckerId: string;

                    // defaults to 'remember-user-preference'
                    runningMode?: 'remember-user-preference' | 'initially-disabled';
                };
            };

            // toggles the spell checker on/off; defaults to Alt+S
            shortcut?: IShortcutConfig;
        }

        iMatricsFields: {
            entities: {
                [key: string]: {
                    name: string;
                    order: number;
                };
            },
            others: {
                [key: string]: {
                    name: string;
                    order: number;
                };
            }
        };

        media: {
            renditions: {
                [media_type: string]: {
                    [rendition_name: string]: {
                        width: number;
                        height: number;
                    };
                };
            };
        };
    }

    export interface ITemplate extends IBaseRestApiResponse {
        data: Partial<IArticle>;
        is_public: boolean;
        next_run?: any;
        schedule?: any;
        template_desks: Array<IDesk['_id']>;
        template_name: string;
        template_type: 'create' | 'kill' | string;
        user: IUser['_id'];
    }


    // CUSTOM FIELD TYPES

    export interface IEditorComponentContainerProps {
        /**
         * miniToolbar is meant for displaying a small amount of details like character count.
         * It's implemented as a separate prop, in order to allow flexible layout options.
         * (it will be rendered in different DOM locations depending if field is in header or content section)
         */
        miniToolbar?: JSX.Element;

        // small controls shown right after the field's label, like the sign off padlock
        labelActions?: JSX.Element;
    }

    export interface IEditorComponentProps<IValue, IConfig, IEditorPreferences> {
        /**
         * editorId is needed in order for certain actions to only be applied to
         * a particular editor in case many are present at once e.g. find and replace
         */
        editorId: string;

        /**
         * All editor components must return a container(or null) from a render method. (main content goes as props.children)
         * This is required to:
         *   - allow parent component to control the location of toolbar in the DOM
         *   - allows editors to hide an editor entirely in certain cases. (needed for anpa_category)
         */
        container: React.ComponentType<IEditorComponentContainerProps>;

        value: IValue;
        onChange: (value: IValue) => void;

        /**
         * authoring-react only.
         * Use this method sparingly. It is performance intensive.
         * It was added to make it possible to update data from outside authoring-react component.
         * The reason it is needed, is that authoring-react treats `fieldsData` as a source of truth
         * and when outside code sends updated `{item:T }` there is not other way for authoring-react
         * to apply it to `fieldsData`, but to re-initialize.
         */
        reinitialize(item: any): void;

        /**
         * authoring-react only.
         */
        computeLatestEntity(options?: {preferIncomplete?: IStoreValueIncomplete}): any;

        readOnly: boolean;
        language: string;
        config: IConfig;
        fieldId: string;

        fieldsData: IFieldsData;

        /**
         * Allow persisting editor-specific settings,
         * for example whether to highlight characters that exceed the limit or block further typing.
         */
        editorPreferences: IEditorPreferences | undefined;
        onEditorPreferencesChange(userPreferences: IEditorPreferences): void;

        /**
         * Returns a subset of vocabulary items that are available for use.
         * This is required to implement dependent fields.
         * At the moment, there are only dependent fields based on anpa_category.
         */
        getVocabularyItems(vocabularyId: string): Array<IVocabularyItem>;

        uiTheme?: {
            /** @deprecated Holds `var(--sd-editor-color-text-default)`; use the CSS variable directly. */
            textColor: string;

            /** @deprecated Holds `var(--sd-editor-color-surface-main)`; use the CSS variable directly. */
            backgroundColor: string;

            /** @deprecated Holds `var(--sd-editor-color-surface-subdued)`; use the CSS variable directly. */
            backgroundColorSecondary: string;

            fontSize: string;
            fontFamily: string;
        };
        item: any;
    }

    export interface ITemplateEditorComponentProps<IValue, IConfig> {
        language: string;
        value: IValue;
        setValue: (value: IValue) => void;
        readOnly: boolean;
        config: IConfig;
    }

    export interface IPreviewComponentProps<IValue, IConfig> {
        item: any;
        value: IValue;
        config: IConfig;
    }

    export interface IDifferenceComponentProps<IValue, IConfig> {
        config: IConfig;
        value1: IValue;
        value2: IValue;
    }

    export interface IAuthoringSectionTheme {
        /** @deprecated Holds `var(--sd-editor-color-surface-main)`; use the CSS variable directly. */
        backgroundColor: string;

        /**
         * Used where some UI components, for example toolbars, need to stand out from the background.
         * @deprecated Holds `var(--sd-editor-color-surface-subdued)`; use the CSS variable directly.
         */
        backgroundColorSecondary: string;

        /** @deprecated Holds `var(--sd-editor-color-text-default)`; use the CSS variable directly. */
        textColor: string;
        fontFamily: string;

        fieldTheme: {
            [fieldId: string]: {
                fontSize: string | undefined;
            };
        };
    }

    export interface ICommonFieldConfig {
        readOnly?: boolean;
        required?: boolean;
        allow_toggling?: boolean;
        width?: number; // percentage of row width
    }

    export interface IConfigComponentProps<IConfig extends ICommonFieldConfig> {
        config: IConfig | null;
        onChange(config: IConfig): void;
    }

    export interface ICustomFieldRuntimeData<IConfig, IUserPreferences> {
        language: string;
        config: IConfig;
        editorPreferences: IUserPreferences;
        fieldsData: Immutable.Map<string, unknown>;
    }

    export interface ICustomFieldType<IValueOperational, IValueStorage, IConfig, IUserPreferences> {
        id: string;
        label: string;

        editorComponent: React.ComponentClass<IEditorComponentProps<IValueOperational, IConfig, IUserPreferences>>;
        previewComponent: React.ComponentType<IPreviewComponentProps<IValueOperational, IConfig>>;

        /**
         * Field types should be made generic when possible.
         * Making field types generic means multiple fields of the same type can be enabled in the same editing view.
         * Generic fields will be available for adding to content profile via user interface (settings).
         */
        generic: boolean;

        /**
         * Must return `true` if not empty.
         */
        hasValue(valueOperational: IValueOperational): boolean;

        /**
         * Must return a value that will be considered empty by `hasValue` function.
         */
        getEmptyValue(config: IConfig, language: string): IValueOperational;

        /**
         * Returns an error message or `null` if value is valid.
         * Will only get called if `hasValue` returns true.
         */
        validate?(valueOperational: IValueOperational, fieldConfig: IConfig): string | null;

        /**
         * Enables initializing with a custom value when field visibility is toggled from "off" to "on".
         *
         * Also available in field adapters.
         */
        onToggledOn?(options: ICustomFieldRuntimeData<IConfig, IUserPreferences>): IValueOperational;

        configComponent?: React.ComponentType<IConfigComponentProps<IConfig>>;
        templateEditorComponent?: React.ComponentType<ITemplateEditorComponentProps<IValueOperational, IConfig>>;
        differenceComponent?: React.ComponentType<IDifferenceComponentProps<IValueOperational, IConfig>>;

        // may intercept template creation and return modified value
        onTemplateCreate?(value: any, config: IConfig): any;

        /**
         * Allows to use different formats for storage and operation.
         * For example, draft-js uses EditorState for operation, and RawDraftContentState for storage.
         */

        toStorageFormat?(valueOperational: IValueOperational, config: IConfig): IValueStorage;
        toOperationalFormat?(valueStorage: IValueStorage, config: IConfig, language: string): IValueOperational;

        /**
         * Allows custom fields to hook into extension points API.
         */
        contributions?: IExtensionActivationResult['contributions'];
    }


    // IPTC picture metadata

    export interface IPTCMetadata {
        // envelope
        Destination: string;
        ServiceIdentifier: string;
        ProductID: string;
        DateSent: string;
        TimeSent: string;

        // application
        ObjectName: string;
        EditStatus: string;
        Urgency: string;
        SubjectReference: string;
        Category: string;
        SupplementalCategories: string;
        Keywords: string | Array<string>;
        ContentLocationCode: string;
        ContentLocationName: string;
        ReleaseDate: string;
        ReleaseTime: string;
        ExpirationDate: string;
        ExpirationTime: string;
        SpecialInstructions: string;
        DateCreated: string;
        TimeCreated: string;
        'By-line': string;
        'By-lineTitle': string;
        City: string;
        'Sub-location': string;
        'Province-State': string;
        'Country-PrimaryLocationCode': string;
        'Country-PrimaryLocationName': string;
        OriginalTransmissionReference: string;
        Headline: string;
        Credit: string;
        Source: string;
        CopyrightNotice: string;
        Contact: string;
        'Caption-Abstract': string;
        'Writer-Editor': string;
        LanguageIdentifier: string;
    }

    export type XMPMetadata =
        | 'Destination'
        | 'ServiceIdentifier'
        | 'ProductID'
        | 'DateSent'
        | 'TimeSent'
        | 'Title'
        | 'EditStatus'
        | 'Urgency'
        | 'SubjectCode'
        | 'Category'
        | 'SupplementalCategories'
        | 'Subject'
        | 'LocationCode'
        | 'LocationName'
        | 'ReleaseDate'
        | 'ReleaseTime'
        | 'ExpirationDate'
        | 'ExpirationTime'
        | 'Instructions'
        | 'DateCreated'
        | 'Creator'
        | 'AuthorsPosition'
        | 'City'
        | 'Location'
        | 'State'
        | 'CountryCode'
        | 'Country'
        | 'TransmissionReference'
        | 'Headline'
        | 'Credit'
        | 'Source'
        | 'Rights'
        | 'CreatorContactInfo'
        | 'Description'
        | 'CaptionWriter'
        | 'Language';

    export interface ISubject {
        name: string;
        description?: string;
        qcode: string;
        scheme?: string;
        translations?: {};
        altids?: {[key: string]: string};
        aliases?: Array<string>;

        /** provider name, eg. imatrics */
        source?: string;

        /** original source of the data, eg. wikidata */
        original_source?: string;
        parent?: string;
    }
}
