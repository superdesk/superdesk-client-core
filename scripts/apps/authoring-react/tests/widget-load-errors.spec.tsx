import React from 'react';
import {shallow, ShallowWrapper} from 'enzyme';
import {IArticle, IComment} from 'superdesk-api';
import {BoxedList, Loader} from 'superdesk-ui-framework/react';
import {sdApi} from 'api';
import ng from 'core/services/ng';
import {AuthoringWidgetLayout} from 'apps/dashboard/widget-layout';
import CommentsWidget from '../generic-widgets/comments/CommentsWidget';
import {getMacrosWidget} from '../macros/macros';
import {getPackagesWidget} from '../packages';

const MacrosWidget = getMacrosWidget().component as React.ComponentType<any>;
const PackagesWidget = getPackagesWidget().component as React.ComponentType<any>;
const Comments = CommentsWidget as React.ComponentType<any>;

const comment = {_id: 'comment-1', text: 'hello'} as IComment;

function getBody(wrapper: ShallowWrapper): ShallowWrapper {
    return shallow(<div>{wrapper.find(AuthoringWidgetLayout).prop('body')}</div>);
}

function hasTestId(body: ShallowWrapper, testId: string): boolean {
    return body.find(`[data-test-id="${testId}"]`).length === 1;
}

async function settle(wrapper: ShallowWrapper): Promise<ShallowWrapper> {
    await new Promise((resolve) => setTimeout(resolve, 20));
    wrapper.update();

    return getBody(wrapper);
}

describe('authoring-react widgets whose data fails to load', () => {
    beforeEach(() => {
        spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));
        spyOn(sdApi.desks, 'getCurrentDeskId').and.returnValue('desk-1');
        spyOn(window, 'fetch').and.callFake(() => Promise.resolve(new Response('{}', {status: 500})));
    });

    it('macros show an error instead of loading forever', async () => {
        const wrapper = shallow(<MacrosWidget article={{} as IArticle} />);

        expect(getBody(wrapper).find(Loader).length).toBe(1);

        const body = await settle(wrapper);

        expect(hasTestId(body, 'macros-load-error')).toBe(true);
        expect(body.find(Loader).length).toBe(0);
    });

    it('packages show an error instead of loading forever', async () => {
        const wrapper = shallow(<PackagesWidget article={{} as IArticle} />);

        expect(getBody(wrapper).find(Loader).length).toBe(1);

        const body = await settle(wrapper);

        expect(hasTestId(body, 'packages-load-error')).toBe(true);
        expect(body.find(Loader).length).toBe(0);
    });

    it('comments show an error instead of loading forever', async () => {
        const wrapper = shallow(<Comments getComments={() => Promise.reject(new Error())} />);

        expect(getBody(wrapper).find(Loader).length).toBe(1);

        const body = await settle(wrapper);

        expect(hasTestId(body, 'comments-load-error')).toBe(true);
        expect(body.find(Loader).length).toBe(0);
    });

    it('comments still show when only the desk list fails', async () => {
        const body = await settle(shallow(<Comments getComments={() => Promise.resolve([comment])} />));

        expect(body.find(BoxedList).children().length).toBe(1);
        expect(hasTestId(body, 'comments-load-error')).toBe(false);
    });

    it('comments load again when the widget reopens after an error', async () => {
        const body = await settle(shallow(
            <Comments
                initialState={{comments: null, failedToLoad: true, newCommentMessage: 'draft', users: {}}}
                getComments={() => Promise.resolve([comment])}
            />,
        ));

        expect(body.find(BoxedList).children().length).toBe(1);
    });
});
