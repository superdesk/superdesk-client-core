import React from 'react';
import {mount} from 'enzyme';
import {convertToRaw} from 'draft-js';
import {Map, OrderedMap} from 'immutable';
import type {IArticle, IArticleSideWidgetComponentType} from 'superdesk-api';
import {sdApi} from 'api';
import {authoringReactViewEnabled, setAuthoringReact} from 'appConfig';
import ng from 'core/services/ng';
import {notify} from 'core/notify/notify';
import {addInternalEventListener} from 'core/internal-events';
import {closedIntentionally} from 'apps/authoring/widgets/widgets';
import {getContentStateFromStoredStringEditor3} from '../../field-adapters';
import {body_html as bodyAdapter} from '../../field-adapters/body_html';
import {WidgetStatePersistenceHOC, widgetState} from '../../widget-persistance-hoc';
import {AIActionsWidget} from './ai-actions-widget';
import {getArticleWithValues} from './helpers';
import {getAIActionsWidget} from './index';
import type {IAIActionsWidgetState, IAvailableAIAction} from './interfaces';

const PICTURE = {_id: 'picture', type: 'picture', description_text: 'A pineapple', alt_text: 'Yellow'};
const NEW_PICTURE = {_id: 'new-picture', type: 'picture', description_text: 'A pear'};
const MEDIA_TEXTS = {editor_0: {description_text: 'Un ananas', alt_text: 'Jaune'}};
const VALUES = {headline: 'Le conseil', body_html: '<p>Le conseil.</p>'};

function getArticle(): IArticle {
    return {
        _id: 'original',
        guid: 'original',
        language: 'en',
        headline: 'Council meets',
        body_html: '<p>The council met.</p>',
        associations: {editor_0: PICTURE},
        fields_meta: {body_html: {draftjsState: ['b']}},
    } as unknown as IArticle;
}

function getSavedArticle(): IArticle {
    return {...getArticle(), _current_version: 2};
}

/** With `handleUnsavedChanges` null the widget is as authoring-angular has it */
function getWidget(
    latest: IArticle = getArticle(),
    handleUnsavedChanges: (() => Promise<IArticle>) | null = () => Promise.resolve(getSavedArticle()),
): AIActionsWidget {
    return new AIActionsWidget({
        article: getArticle(),
        getLatestArticle: () => latest,
        handleUnsavedChanges: handleUnsavedChanges ?? undefined,
    } as unknown as IArticleSideWidgetComponentType);
}

function flush(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

/** An unsaved picture added above the saved one moves the saved one from `editor_0` to `editor_1` */
function getLatestArticle(): IArticle {
    return {
        ...getArticle(),
        body_html: '<p>Edited, unsaved.</p>',
        associations: {editor_0: NEW_PICTURE, editor_1: PICTURE},
    } as unknown as IArticle;
}

describe('ai actions widget: copies of the article', () => {
    let calls: Array<Array<unknown>>;

    beforeEach(() => {
        calls = [];

        // The server copies the saved article, so its media keys are the saved body's
        spyOn(sdApi.article, 'get').and.callFake((id) => {
            calls.push(['get', id]);

            return Promise.resolve({
                _id: id,
                associations: {editor_0: PICTURE},
                fields_meta: {body_html: {draftjsState: ['b']}},
            } as unknown as IArticle);
        });
        spyOn(sdApi.article, 'patchThrowing').and.callFake((item, patch) => {
            calls.push(['patch', item._id, patch]);

            return Promise.resolve();
        });
        spyOn(sdApi.navigation, 'currentPathStartsWith').and.returnValue(true);
        spyOn(ng, 'get').and.returnValue({
            edit: (item: IArticle, mode: string) => calls.push(['open', item._id, mode]),
        });
    });

    it('translates the saved article, patches the copy with the values and media texts, then opens it', async () => {
        spyOn(sdApi.article, 'translate').and.callFake((item, language) => {
            calls.push(['translate', item._id, language]);

            return Promise.resolve({_id: 'translation'} as IArticle);
        });

        const mediaTexts = {editor_1: {description_text: 'Un ananas', alt_text: 'Jaune'}};

        await getWidget(getLatestArticle())['createArticle'](VALUES, mediaTexts, 'fr');
        await flush();

        expect(calls).toEqual([
            ['translate', 'original', 'fr'],
            ['get', 'translation'],
            ['patch', 'translation', {
                ...VALUES,
                fields_meta: {},
                associations: {
                    editor_0: NEW_PICTURE,
                    editor_1: {...PICTURE, description_text: 'Un ananas', alt_text: 'Jaune'},
                },
            }],
            ['open', 'translation', 'edit'],
        ]);
    });

    it('creates an update of the saved article, patches it with values and latest media, then opens it', async () => {
        spyOn(sdApi.article, 'createUpdate').and.callFake((item) => {
            calls.push(['createUpdate', item._id]);

            return Promise.resolve({_id: 'update'} as IArticle);
        });

        await getWidget(getLatestArticle())['createUpdate'](VALUES);
        await flush();

        expect(calls).toEqual([
            ['createUpdate', 'original'],
            ['get', 'update'],
            ['patch', 'update', {
                ...VALUES,
                fields_meta: {},
                associations: {editor_0: NEW_PICTURE, editor_1: PICTURE},
            }],
            ['open', 'update', 'edit'],
        ]);
    });

    it('still opens the update, and says so, when the values could not be added to it', async () => {
        spyOn(sdApi.article, 'createUpdate').and.returnValue(Promise.resolve({_id: 'update'} as IArticle));
        (sdApi.article.patchThrowing as jasmine.Spy).and.callFake(() => Promise.reject(new Error('412')));
        spyOn(notify, 'error');

        await getWidget()['createUpdate'](VALUES);
        await flush();

        expect(notify.error)
            .toHaveBeenCalledWith('The update was created, but the AI version could not be added to it.');
        expect(calls.filter(([name]) => name === 'open')).toEqual([['open', 'update', 'edit']]);
    });

    it('duplicates the saved article, patches the copy with values and latest media, then opens it', async () => {
        spyOn(sdApi.article, 'duplicateItem').and.callFake((item) => {
            calls.push(['duplicate', item._id, item._current_version]);

            return Promise.resolve('duplicate');
        });

        await getWidget(getLatestArticle())['createDuplicate'](VALUES);
        await flush();

        expect(calls).toEqual([
            ['duplicate', 'original', 2],
            ['get', 'duplicate'],
            ['patch', 'duplicate', {
                ...VALUES,
                fields_meta: {},
                associations: {editor_0: NEW_PICTURE, editor_1: PICTURE},
            }],
            ['open', 'duplicate', 'edit'],
        ]);
    });

    it('says so and opens nothing when the article could not be duplicated', async () => {
        spyOn(sdApi.article, 'duplicateItem').and.returnValue(Promise.reject(new Error('403')));
        spyOn(notify, 'error');

        const outcome = await getWidget()['createDuplicate'](VALUES).then(() => 'created', () => 'rejected');

        expect(outcome).toBe('rejected');
        expect(notify.error).toHaveBeenCalledWith('The duplicate could not be created.');
        expect(calls).toEqual([]);
    });

    it('creates no duplicate when the user does not save the article', async () => {
        spyOn(sdApi.article, 'duplicateItem');

        const outcome = await getWidget(getLatestArticle(), () => Promise.reject())['createDuplicate'](VALUES)
            .then(() => 'created', () => 'rejected');

        expect(outcome).toBe('rejected');
        expect(sdApi.article.duplicateItem).not.toHaveBeenCalled();
    });

    it('saves the article before translating it and creating an update of it', async () => {
        spyOn(sdApi.article, 'translate').and.callFake((item) => {
            calls.push(['translate', item._current_version]);

            return Promise.resolve({_id: 'translation'} as IArticle);
        });
        spyOn(sdApi.article, 'createUpdate').and.callFake((item) => {
            calls.push(['createUpdate', item._current_version]);

            return Promise.resolve({_id: 'update'} as IArticle);
        });

        const widget = getWidget(getLatestArticle(), () => {
            calls.push(['save']);

            return Promise.resolve(getSavedArticle());
        });

        await widget['createArticle'](VALUES, MEDIA_TEXTS, 'fr');
        await widget['createUpdate'](VALUES);
        await flush();

        expect(calls.filter(([name]) => name !== 'get' && name !== 'patch' && name !== 'open')).toEqual([
            ['save'],
            ['translate', 2],
            ['save'],
            ['createUpdate', 2],
        ]);
    });

    it('creates nothing when the user does not save the article', async () => {
        spyOn(sdApi.article, 'translate');
        spyOn(sdApi.article, 'createUpdate');

        const widget = getWidget(getLatestArticle(), () => Promise.reject());
        const outcomes = await Promise.all([
            widget['createArticle'](VALUES, MEDIA_TEXTS, 'fr').then(() => 'created', () => 'rejected'),
            widget['createUpdate'](VALUES).then(() => 'created', () => 'rejected'),
        ]);

        expect(outcomes).toEqual(['rejected', 'rejected']);
        expect(sdApi.article.translate).not.toHaveBeenCalled();
        expect(sdApi.article.createUpdate).not.toHaveBeenCalled();
    });

    it('creates nothing from a new article that was never saved', async () => {
        spyOn(sdApi.article, 'translate');
        spyOn(notify, 'error');

        const widget = getWidget(getLatestArticle(), () => Promise.resolve({...getArticle(), _current_version: 0}));
        const outcome = await widget['createArticle'](VALUES, MEDIA_TEXTS, 'fr')
            .then(() => 'created', () => 'rejected');

        expect(outcome).toBe('rejected');
        expect(notify.error).toHaveBeenCalledWith('Save the article first.');
        expect(sdApi.article.translate).not.toHaveBeenCalled();
    });

    it('asks authoring-angular to save the article first', async () => {
        spyOn(sdApi.article, 'translate').and.returnValue(Promise.resolve({_id: 'translation'} as IArticle));

        let saved: IArticle | null = getSavedArticle();
        const removeListener = addInternalEventListener('saveAuthoringChangesFirst', (event) => {
            calls.push(['save', event.detail.itemId]);
            event.detail.onDone(saved);
        });

        try {
            await getWidget(getLatestArticle(), null)['createArticle'](VALUES, MEDIA_TEXTS, 'fr');

            saved = null;
            const outcome = await getWidget(getLatestArticle(), null)['createArticle'](VALUES, MEDIA_TEXTS, 'fr')
                .then(() => 'created', () => 'rejected');

            expect(outcome).toBe('rejected');
        } finally {
            removeListener();
        }

        expect(calls.filter(([name]) => name === 'save')).toEqual([['save', 'original'], ['save', 'original']]);
        expect(sdApi.article.translate).toHaveBeenCalledTimes(1);
    });

    it('patches and opens nothing when the server answers with the article itself', async () => {
        spyOn(sdApi.article, 'translate').and.returnValue(Promise.resolve({_id: 'original'} as IArticle));

        let rejected = false;

        await getWidget()['createArticle'](VALUES, MEDIA_TEXTS, 'en').catch(() => {
            rejected = true;
        });
        await flush();

        expect(rejected).toBe(true);
        expect(calls).toEqual([]);
    });

    it('loads a new body into authoring-react from the article with its media translated', () => {
        const loaded: Array<IArticle> = [];
        const onFieldsDataChange = jasmine.createSpy('onFieldsDataChange');
        const enabled = authoringReactViewEnabled;
        const widget = new AIActionsWidget({
            article: getArticle(),
            getLatestArticle: getArticle,
            contentProfile: {
                header: OrderedMap(),
                content: OrderedMap([['body_html', {id: 'body_html', fieldType: 'stored-as-is', fieldConfig: {}}]]),
            },
            fieldsData: Map(),
            onFieldsDataChange,
            fieldsAdapter: {
                body_html: {
                    retrieveStoredValue: (article: IArticle) => {
                        loaded.push(article);

                        return article.body_html;
                    },
                },
            },
        } as unknown as IArticleSideWidgetComponentType);

        setAuthoringReact(true);

        try {
            widget['applyToEditor']({body_html: '<p>Le conseil.</p>'}, MEDIA_TEXTS);
        } finally {
            setAuthoringReact(enabled);
        }

        expect(loaded.length).toBe(1);
        expect(loaded[0].associations.editor_0).toEqual(
            {...PICTURE, description_text: 'Un ananas', alt_text: 'Jaune'} as unknown as IArticle,
        );
        expect(loaded[0].fields_meta?.body_html).toBeUndefined();
        expect(onFieldsDataChange.calls.mostRecent().args[0].toJS()).toEqual({body_html: '<p>Le conseil.</p>'});
    });

    it('overwrites the associations before the body in authoring-angular', () => {
        const keys: Array<string> = [];
        const removeListener = addInternalEventListener('dangerouslyOverwriteAuthoringField', (event) => {
            keys.push(event.detail.field.key);
        });

        getWidget()['applyToEditor'](VALUES, MEDIA_TEXTS);
        removeListener();

        expect(keys).toEqual(['associations', 'headline', 'body_html']);
    });
});

describe('ai actions widget: translated body in authoring-react', () => {
    const picture = {...PICTURE, renditions: {original: {href: 'https://example.com/pineapple.jpg'}}};
    const translatedBody = `<p>Le conseil.</p>
<!-- EMBED START Image {id: "editor_0"} -->
<figure>
    <img src="https://example.com/pineapple.jpg" alt="Jaune" />
    <figcaption>Un ananas</figcaption>
</figure>
<!-- EMBED END Image {id: "editor_0"} -->
`;

    it('loads the body as authoring does and saves it with the translated caption and alt text of its picture', () => {
        // Saving builds an editor store, which goes without a spellchecker
        spyOn(ng, 'get').and.callFake((name: string) => {
            if (name === 'spellcheck') {
                return null;
            }

            throw new Error(`Unexpected service requested: ${name}`);
        });

        const saved = {...getArticle(), associations: {editor_0: picture}} as unknown as IArticle;
        const config = {editorFormat: []};
        const loading = getArticleWithValues(saved, {body_html: translatedBody}, MEDIA_TEXTS);

        // How authoring loads a body without saved editor state
        const rawContentState = convertToRaw(
            getContentStateFromStoredStringEditor3(loading.body_html, config, loading.associations),
        );
        const stored = bodyAdapter.storeValue({rawContentState}, saved, config, false);

        expect(Object.values(stored.associations)).toEqual([
            {...picture, description_text: 'Un ananas', alt_text: 'Jaune'},
        ] as Array<IArticle>);
        expect(stored.body_html).toContain('<figcaption>Un ananas</figcaption>');
    });
});

describe('ai actions widget: remounting', () => {
    const action: IAvailableAIAction = {
        _id: 'summary-1',
        name: 'Summary',
        action_type: 'summary',
        input_fields: ['body_html'],
        output_field: 'abstract',
        user_actions: ['apply'],
    };
    const answer = {
        suggestions: [{text: 'The council met.', over_limit: false}],
        event_id: 'event-1',
        model: 'm',
        provider: 'p',
    };
    let wasClosedIntentionally: boolean;

    beforeEach(() => {
        wasClosedIntentionally = closedIntentionally.value;
        spyOn(sdApi.vocabularies, 'getCustomFieldVocabularies').and.returnValue([]);
        spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));
        spyOn(window, 'fetch').and.callFake(() => Promise.resolve(new Response(JSON.stringify(answer))));
    });

    afterEach(() => {
        closedIntentionally.value = wasClosedIntentionally;
        delete widgetState[getAIActionsWidget()._id];
    });

    it('runs the open action again on mount and leaves its answer with the host on unmount', async () => {
        const Widget = getAIActionsWidget().component;
        const initialState: IAIActionsWidgetState = {
            available: {status: 'ready', actions: [action]},
            activeActionId: action._id,
            runs: {},
        };
        const props = {
            article: getArticle(),
            getLatestArticle: getArticle,
            readOnly: false,
        } as unknown as IArticleSideWidgetComponentType;

        // the host keeps the state only while this is set
        closedIntentionally.value = true;

        const host = mount(
            <WidgetStatePersistenceHOC sideWidgetId={getAIActionsWidget()._id}>
                {(widgetRef) => <Widget ref={widgetRef} {...props} initialState={initialState} />}
            </WidgetStatePersistenceHOC>,
        );

        await new Promise((resolve) => setTimeout(resolve, 20));
        host.unmount();

        expect(widgetState[getAIActionsWidget()._id]).toEqual({
            ...initialState,
            runs: {[action._id]: {status: 'done', result: answer, appliedIndex: null}},
        });
    });
});

describe('ai actions widget: what is reported about a suggestion', () => {
    const ACTION = {
        _id: 'headlines',
        name: 'Headline ideas',
        action_type: 'suggestion',
        input_fields: ['body_html'],
        output_field: 'headline',
        user_actions: ['apply', 'copy'],
    } as unknown as IAvailableAIAction;

    let reports: Array<unknown>;
    let widget: AIActionsWidget;

    beforeEach(() => {
        reports = [];
        spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));
        spyOn(window, 'fetch').and.callFake((url: string, init: RequestInit) => {
            if (init.method === 'PATCH') {
                reports.push(JSON.parse(init.body as string));
            }

            return Promise.resolve(new Response('', {status: 200}));
        });
        spyOn(navigator.clipboard, 'writeText').and.returnValue(Promise.resolve());
        spyOn(notify, 'success');

        widget = getWidget();

        // Not mounted: state changes are applied at once, and the editor is left out
        const anyWidget = widget as any;

        anyWidget.setState = (update) => {
            const changes = typeof update === 'function' ? update(anyWidget.state) : update;

            anyWidget.state = {...anyWidget.state, ...changes};
        };
        anyWidget.applyToEditor = () => undefined;
        anyWidget.getFieldLabel = () => 'Headline';
        anyWidget.state = {
            ...anyWidget.state,
            runs: {
                headlines: {
                    status: 'done',
                    appliedIndex: null,
                    result: {
                        event_id: 'event-1',
                        model: 'm',
                        provider: 'p',
                        suggestions: [{text: 'One', over_limit: false}, {text: 'Two', over_limit: false}],
                    },
                },
            },
        };
    });

    it('reports a copy as an answer that was used, with its position, once', async () => {
        (widget as any).copySuggestion(ACTION, 'One', 0);
        await flush();
        (widget as any).copySuggestion(ACTION, 'One', 0);
        await flush();

        expect(reports).toEqual([{outcome: 'accepted', applied_index: 0, user_action: 'copy'}]);
    });

    it('does not report a copied answer as discarded when the action runs again', async () => {
        (widget as any).copySuggestion(ACTION, 'One', 0);
        await flush();

        (widget as any).reportDiscarded((widget as any).state.runs.headlines);
        await flush();

        expect(reports).toEqual([{outcome: 'accepted', applied_index: 0, user_action: 'copy'}]);
    });

    it('reports an answer applied twice, as a double click does, once', async () => {
        (widget as any).apply(ACTION, 1);
        (widget as any).apply(ACTION, 1);
        await flush();

        expect(reports).toEqual([{outcome: 'accepted', applied_index: 1, user_action: 'apply'}]);
    });
});
