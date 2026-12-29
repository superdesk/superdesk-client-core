import {Map} from 'immutable';
import {IArticle, IPropsAuthoring} from 'superdesk-api';
import {AuthoringReact} from '../authoring-react';

describe('authoring-react autosave', () => {
    it('keeps what changed while the autosave request was pending', () => {
        let finishAutosave: ((autosaved: IArticle) => void) | null = null;

        const item = {_id: 'spec-item'} as IArticle;
        const saved = Map<string, unknown>({priority: 6, urgency: 3});

        const authoring = new AuthoringReact<IArticle>({
            itemId: 'spec-item',
            fieldsAdapter: {},
            authoringStorage: {
                isLockedInCurrentSession: () => true,
                autosave: {
                    schedule: (_getItem, callback) => {
                        finishAutosave = callback;
                    },
                },
            },
        } as unknown as IPropsAuthoring<IArticle>);

        // assigned instead of rendered, which would drag in the whole authoring frame
        const internals = authoring as any;

        internals.state = {
            initialized: true,
            loading: false,
            itemOriginal: item,
            itemWithChanges: item,
            itemAutosaved: null,
            fieldsDataOriginal: saved,
            fieldsDataWithChanges: saved,
        };
        internals.setState = (next) => {
            internals.state = next;
        };

        const before = internals.state;

        authoring.handleFieldChange('priority', 1);
        authoring.componentDidUpdate(null, before);
        authoring.handleFieldChange('urgency', 1);

        const autosaved = {_id: 'spec-item', _etag: 'autosaved'} as IArticle;

        finishAutosave(autosaved);

        expect(internals.state.fieldsDataWithChanges.toJS()).toEqual({priority: 1, urgency: 1});
        expect(internals.state.itemAutosaved).toBe(autosaved);
    });
});
