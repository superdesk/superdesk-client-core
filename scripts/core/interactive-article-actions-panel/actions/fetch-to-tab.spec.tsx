import {IArticle, IDesk, IStage} from 'superdesk-api';
import {OrderedMap} from 'immutable';
import {sdApi} from 'api';
import {FetchToTab} from './fetch-to-tab';

describe('FetchToTab', () => {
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

        const tab = new FetchToTab({
            items: [{_id: 'item1'} as IArticle],
            closeFetchToView: () => undefined,
            markupV2: false,
            handleUnsavedChanges: (items) => Promise.resolve(items),
        });

        expect(tab.state.selectedDestination).toEqual({
            type: 'desk',
            desk: 'finance',
            stage: 'finance-incoming',
        });
    });
});
