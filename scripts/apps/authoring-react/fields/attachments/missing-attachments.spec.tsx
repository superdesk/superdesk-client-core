import React from 'react';
import {shallow} from 'enzyme';
import {Button} from 'superdesk-ui-framework/react';
import {OrderedMap} from 'immutable';
import {IArticleSideWidgetComponentType, IAttachment, IRestApiResponse} from 'superdesk-api';
import {WithLiveResources} from 'core/with-resources';
import {AttachmentsList} from 'apps/authoring/attachments/AttachmentsList';
import {AuthoringWidgetLayout} from 'apps/dashboard/widget-layout';
import {AuthoringAttachmentsWidget} from './authoring-widget';
import {Editor} from './editor';
import {Preview} from './preview';
import {Difference} from './difference';

// what `WithLiveResources` passes when the article references an attachment that was deleted
const existing = {_id: 'a2', title: 'existing'} as IAttachment;
const response = {_items: [undefined, existing]} as unknown as IRestApiResponse<IAttachment>;
const value = [{id: 'a1'}, {id: 'a2'}];

function renderLoaded(element: JSX.Element, res = response): JSX.Element {
    const renderChildren = shallow(<div>{element}</div>).find(WithLiveResources).prop('children') as unknown as
        (responses: Array<IRestApiResponse<IAttachment>>) => JSX.Element;

    return renderChildren([res]);
}

function renderToElement(component: React.ComponentType<any>, props: {}): JSX.Element {
    return shallow(React.createElement(component, props)).getElement();
}

describe('attachments that no longer exist', () => {
    function renderWidget(
        attachments: Array<{id: string}>,
        res: IRestApiResponse<IAttachment>,
        extraProps: Partial<IArticleSideWidgetComponentType> = {},
    ) {
        const props = {
            fieldsData: OrderedMap<string, unknown>([['attachments', attachments]]),
            readOnly: true,
            ...extraProps,
        } as unknown as IArticleSideWidgetComponentType;
        const body = shallow(<AuthoringAttachmentsWidget {...props} />).find(AuthoringWidgetLayout).prop('body');

        return shallow(<div>{renderLoaded(body, res)}</div>);
    }

    it('are left out of the side widget, which says how many are missing', () => {
        const wrapper = renderWidget(value, response);

        expect(wrapper.find(AttachmentsList).prop('attachments')).toEqual([existing]);
        expect(wrapper.find('[data-test-id="missing-attachments"] p').text()).toBe('1 attached file no longer exists.');
    });

    it('are counted in the side widget when all of them are missing', () => {
        const wrapper = renderWidget(
            value,
            {_items: [undefined, undefined]} as unknown as IRestApiResponse<IAttachment>,
        );

        expect(wrapper.find(AttachmentsList).prop('attachments')).toEqual([]);
        expect(wrapper.find('[data-test-id="missing-attachments"] p').text())
            .toBe('2 attached files no longer exist.');
    });

    it('are not mentioned in the side widget when every attachment exists', () => {
        const wrapper = renderWidget([{id: 'a2'}], {_items: [existing]} as IRestApiResponse<IAttachment>);

        expect(wrapper.find('[data-test-id="missing-attachments"]').exists()).toBe(false);
    });

    it('can be removed from the article, which keeps the ones that exist', () => {
        const onFieldsDataChange = jasmine.createSpy('onFieldsDataChange');
        const wrapper = renderWidget(value, response, {readOnly: false, onFieldsDataChange});

        wrapper.find('[data-test-id="missing-attachments"]').find(Button).prop('onClick')(null);

        expect(onFieldsDataChange.calls.mostRecent().args[0].toJS()).toEqual({attachments: [{id: 'a2'}]});
    });

    it('can not be removed while the article is read-only', () => {
        const wrapper = renderWidget(value, response);

        expect(wrapper.find('[data-test-id="missing-attachments"]').find(Button).exists()).toBe(false);
    });

    it('are left out of the field', () => {
        const Container: React.ComponentType = ({children}) => <div>{children}</div>;
        const element = renderToElement(Editor, {value, container: Container, readOnly: true});

        expect(renderLoaded(element).props.attachments).toEqual([existing]);
    });

    it('are left out of the preview', () => {
        const element = renderToElement(Preview, {value});

        expect(renderLoaded(element).props.attachments).toEqual([existing]);
    });

    it('are left out of the version comparison', () => {
        const {props} = renderLoaded(renderToElement(Difference, {value1: value, value2: [{id: 'a1'}]}));

        expect(props.attachmentsPrevious).toEqual([existing]);
        expect(props.attachmentsCurrent).toEqual([]);
    });
});
