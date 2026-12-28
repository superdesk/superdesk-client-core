import {IArticle, IDesk, IStage} from 'superdesk-api';
import {OrderedMap} from 'immutable';
import {sdApi} from 'api';
import {getInitialDestination} from './get-initial-destination';

const desks = OrderedMap<string, IDesk>({
    education: {_id: 'education'} as IDesk,
    finance: {_id: 'finance'} as IDesk,
});

const stages: {[deskId: string]: OrderedMap<string, IStage>} = {
    education: OrderedMap({'education-incoming': {_id: 'education-incoming', default_incoming: true} as IStage}),
    finance: OrderedMap({
        'finance-working': {_id: 'finance-working', working_stage: true} as IStage,
        'finance-incoming': {_id: 'finance-incoming', default_incoming: true} as IStage,
    }),
};

const items: Array<IArticle> = [{_id: 'item1'} as IArticle];

describe('getInitialDestination', () => {
    let lastDestination;

    beforeEach(() => {
        lastDestination = {type: 'desk', desk: 'education', stage: 'education-incoming'};

        spyOn(sdApi.preferences, 'get').and.callFake((key) => key === 'destination:active' ? lastDestination : null);
        spyOn(sdApi.desks, 'getCurrentDeskId').and.returnValue('finance');
        spyOn(sdApi.desks, 'getDeskStages').and.callFake((deskId) => stages[deskId] ?? OrderedMap());
    });

    it('uses the last destination by default', () => {
        expect(getInitialDestination(items, false, desks)).toEqual({
            type: 'desk',
            desk: 'education',
            stage: 'education-incoming',
        });
    });

    it('uses the current desk over the last destination when asked to', () => {
        expect(getInitialDestination(items, false, desks, {preferCurrentDesk: true})).toEqual({
            type: 'desk',
            desk: 'finance',
            stage: 'finance-incoming',
        });
    });

    describe('when the last destination was a stage of the current desk', () => {
        beforeEach(() => {
            lastDestination = {type: 'desk', desk: 'finance', stage: 'finance-working'};
        });

        it('keeps the last stage by default', () => {
            expect(getInitialDestination(items, false, desks)).toEqual({
                type: 'desk',
                desk: 'finance',
                stage: 'finance-working',
            });
        });

        it('uses the incoming stage when asked to prefer the current desk', () => {
            expect(getInitialDestination(items, false, desks, {preferCurrentDesk: true})).toEqual({
                type: 'desk',
                desk: 'finance',
                stage: 'finance-incoming',
            });
        });
    });
});
