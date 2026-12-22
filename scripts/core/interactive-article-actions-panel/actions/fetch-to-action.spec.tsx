import {IArticle, IDesk, IStage} from 'superdesk-api';
import {OrderedMap} from 'immutable';
import {sdApi} from 'api';
import {canFetchToDestination, FetchToAction} from './fetch-to-action';

const destination = {type: 'desk', desk: 'desk1', stage: 'stage1'} as const;

describe('canFetchToDestination', () => {
    it('allows fetching to a visible stage', () => {
        spyOn(sdApi.desks, 'getDeskStages').and.returnValue(
            OrderedMap({stage1: {_id: 'stage1', is_visible: true} as IStage}),
        );
        spyOn(sdApi.desks, 'getCurrentUserDesks').and.returnValue([]);

        expect(canFetchToDestination(destination)).toBe(true);
    });

    it('falls back to desk membership when the stage can not be resolved', () => {
        spyOn(sdApi.desks, 'getDeskStages').and.returnValue(OrderedMap());
        spyOn(sdApi.desks, 'getCurrentUserDesks').and.returnValue([{_id: 'desk1'} as IDesk]);

        expect(canFetchToDestination(destination)).toBe(true);
    });

    it('does not allow fetching with no stage selected, even on a desk the user is a member of', () => {
        spyOn(sdApi.desks, 'getDeskStages').and.returnValue(OrderedMap());
        spyOn(sdApi.desks, 'getCurrentUserDesks').and.returnValue([{_id: 'desk1'} as IDesk]);

        expect(canFetchToDestination({type: 'desk', desk: 'desk1', stage: null})).toBe(false);
    });

    it('does not allow fetching when the stage can not be resolved and the user is not a member', () => {
        spyOn(sdApi.desks, 'getDeskStages').and.returnValue(OrderedMap());
        spyOn(sdApi.desks, 'getCurrentUserDesks').and.returnValue([{_id: 'another-desk'} as IDesk]);

        expect(canFetchToDestination(destination)).toBe(false);
    });
});

describe('FetchToAction', () => {
    it('preselects the current desk even when the last Send to went to another desk', () => {
        spyOn(sdApi.preferences, 'get').and.callFake((key) => {
            if (key === 'destination:active') {
                return {type: 'desk', desk: 'education', stage: 'education-incoming'};
            }

            return null;
        });
        spyOn(sdApi.desks, 'getCurrentDeskId').and.returnValue('finance');
        spyOn(sdApi.desks, 'getAllDesks').and.returnValue(OrderedMap({
            education: {_id: 'education'} as IDesk,
            finance: {_id: 'finance'} as IDesk,
        }));
        spyOn(sdApi.desks, 'getDeskStages').and.callFake((deskId) => OrderedMap({
            [`${deskId}-incoming`]: {_id: `${deskId}-incoming`, default_incoming: true} as IStage,
        }));

        const action = new FetchToAction({
            items: [{_id: 'item1'} as IArticle],
            closeFetchToView: () => undefined,
            handleUnsavedChanges: (items) => Promise.resolve(items),
            children: () => null,
        });

        expect(action.state.selectedDestination).toEqual({
            type: 'desk',
            desk: 'finance',
            stage: 'finance-incoming',
        });
    });
});
