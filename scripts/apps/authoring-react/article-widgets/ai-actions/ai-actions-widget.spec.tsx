import React from 'react';
import {mount} from 'enzyme';
import type {IArticle, IArticleSideWidgetComponentType} from 'superdesk-api';
import {sdApi} from 'api';
import ng from 'core/services/ng';
import {notify} from 'core/notify/notify';
import {closedIntentionally} from 'apps/authoring/widgets/widgets';
import {WidgetStatePersistenceHOC, widgetState} from '../../widget-persistance-hoc';
import {AIActionsWidget} from './ai-actions-widget';
import {getAIActionsWidget} from './index';
import type {IAIActionsWidgetState, IAvailableAIAction} from './interfaces';

const PICTURE = {_id: 'picture', type: 'picture', description_text: 'A pineapple', alt_text: 'Yellow'};
const NEW_PICTURE = {_id: 'new-picture', type: 'picture', description_text: 'A pear'};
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

/** The widget outside authoring-react, as authoring-angular has it */
function getWidget(latest: IArticle = getArticle()): AIActionsWidget {
    return new AIActionsWidget({
        article: getArticle(),
        getLatestArticle: () => latest,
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
