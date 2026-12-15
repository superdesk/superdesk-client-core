import React from 'react';
import {shallow} from 'enzyme';
import {Map} from 'immutable';
import {IArticle, IArticleSideWidget, IExposedFromAuthoring} from 'superdesk-api';
import {extensions} from 'appConfig';
import {AuthoringIntegrationWrapperSidebar} from '../authoring-integration-wrapper-sidebar';

const EXTENSION_ID = 'side-widget-badges-spec';

const flushPromises = () => new Promise<void>((resolve) => setTimeout(resolve));
const waitForDebounce = () => new Promise<void>((resolve) => setTimeout(resolve, 350));

function widget(overrides: Partial<IArticleSideWidget>): IArticleSideWidget {
    return {
        _id: 'widget',
        label: 'Widget',
        icon: 'info',
        order: 1,
        component: () => null,
        ...overrides,
    } as IArticleSideWidget;
}

describe('authoring-react side widget badges', () => {
    const item = {_id: 'item-1', _etag: 'etag-1'} as IArticle;

    function options(overrides: Partial<IExposedFromAuthoring<IArticle>>): IExposedFromAuthoring<IArticle> {
        return {item, fieldsData: Map({headline: 'a'}), ...overrides} as IExposedFromAuthoring<IArticle>;
    }

    function render(widgets: Array<IArticleSideWidget>) {
        extensions[EXTENSION_ID] = {
            activationResult: {contributions: {authoringSideWidgets: widgets}},
        } as any;

        return shallow<AuthoringIntegrationWrapperSidebar>(
            <AuthoringIntegrationWrapperSidebar
                options={options({})}
                sideWidget={null}
                readOnly
                setSideWidget={() => undefined}
            />,
        );
    }

    beforeEach(() => {
        spyOn(
            AuthoringIntegrationWrapperSidebar.prototype,
            'getLockedWidgetIds',
        ).and.returnValue([]);
    });

    afterEach(() => {
        delete extensions[EXTENSION_ID];
    });

    it('asks only the widgets that opted in while the user is editing', async () => {
        const server = jasmine.createSpy('server').and.returnValue(Promise.resolve('1'));
        const live = jasmine.createSpy('live').and.returnValues(Promise.resolve('1'), Promise.resolve('2'));
        const wrapper = render([
            widget({_id: 'server', getBadge: server}),
            widget({_id: 'live', getBadge: live, refreshBadgeWhileEditing: true}),
        ]);

        await flushPromises();
        wrapper.setProps({options: options({fieldsData: Map({headline: 'ab'})})});
        await waitForDebounce();

        expect(server).toHaveBeenCalledTimes(1);
        expect(live).toHaveBeenCalledTimes(2);
        expect(wrapper.state('badges')).toEqual(jasmine.objectContaining({server: '1', live: '2'}));
    });

    it('asks every widget again after a save', async () => {
        const server = jasmine.createSpy('server').and.returnValues(Promise.resolve('1'), Promise.resolve('3'));
        const wrapper = render([widget({_id: 'server', getBadge: server})]);

        await flushPromises();
        wrapper.setProps({options: options({item: {...item, _etag: 'etag-2'}})});
        await flushPromises();

        expect(wrapper.state('badges')).toEqual(jasmine.objectContaining({server: '3'}));
    });

    it('keeps the other badges when one widget fails', async () => {
        const wrapper = render([
            widget({_id: 'failing', getBadge: () => Promise.reject(new Error('not found'))}),
            widget({_id: 'working', getBadge: () => Promise.resolve('4')}),
        ]);

        await flushPromises();

        expect(wrapper.state('badges')).toEqual(jasmine.objectContaining({failing: null, working: '4'}));
    });
});
