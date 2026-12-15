import React from 'react';
import {mount, ReactWrapper} from 'enzyme';
import type {IEditorComponentProps} from 'superdesk-api';
import ng from 'core/services/ng';
import type {IAIActionType, IAIUserAction} from 'apps/ai-studio/interfaces';
import type {IAIFieldView, IAvailableAIAction} from '../interfaces';
import {AIFieldsModal, IAIFieldsModalProps} from './fields-modal';

const ORIGINAL = {headline: 'Council meets', body_html: '<p>The council met.</p>'};

function getAction(userActions: Array<IAIUserAction>, actionType: IAIActionType = 'rewrite'): IAvailableAIAction {
    return {
        _id: `${actionType}-1`,
        name: actionType,
        action_type: actionType,
        input_fields: ['headline', 'body_html'],
        output_field: 'headline',
        user_actions: userActions,
    };
}

interface IRequest {
    method: string;
    url: string;
    body: any;
}

/** Answers runs with `answers` in turn. A run with `refresh_fields` answers only those, as the server does. */
function fakeServer(answers: Array<{[fieldId: string]: string}>): Array<IRequest> {
    const requests: Array<IRequest> = [];
    let runs = 0;

    spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));
    spyOn(window, 'fetch').and.callFake((url: string, init: RequestInit) => {
        const body = init.body == null ? null : JSON.parse(init.body as string);

        requests.push({method: init.method, url, body});

        if (init.method === 'POST') {
            const texts = answers[runs];
            const names: Array<string> = body.refresh_fields ?? Object.keys(texts);
            const fields = {};

            names.forEach((name) => {
                fields[name] = {text: texts[name], over_limit: false};
            });

            runs += 1;

            return Promise.resolve(new Response(JSON.stringify({
                fields,
                event_id: `event-${runs}`,
                model: 'm',
                provider: 'p',
            })));
        }

        return Promise.resolve(new Response('', {status: 200}));
    });

    return requests;
}

function getOutcomes(requests: Array<IRequest>): Array<string> {
    return requests
        .filter(({method}) => method === 'PATCH')
        .map(({url, body}) => `${url.split('/').pop()} ${JSON.stringify(body)}`);
}

function flush(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 20));
}

/** Shows its value as text */
class FakeEditor extends React.PureComponent<IEditorComponentProps<unknown, unknown, unknown>> {
    render() {
        const Container = this.props.container;

        return <Container>{this.props.value as string}</Container>;
    }
}

function getFieldView(fieldId: string, text: string): IAIFieldView {
    return {
        field: {id: fieldId, name: fieldId, fieldType: 'editor3', fieldConfig: {}},
        value: new DOMParser().parseFromString(text, 'text/html').body.textContent,
        language: 'en',
        uiTheme: undefined,
        editor: FakeEditor,
    };
}

const byTestId = (wrapper: ReactWrapper, id: string) => wrapper.find(`[data-test-id="${id}"]`).hostNodes();

function getAnswerText(wrapper: ReactWrapper, fieldId: string): string {
    return byTestId(wrapper, 'ai-actions-field')
        .filter(`[data-test-value="${fieldId}"]`)
        .find('[data-test-id="ai-actions-field-answer-text"]')
        .hostNodes()
        .text();
}

describe('ai actions widget: side by side modal', () => {
    let wrapper: ReactWrapper | null = null;

    function render(props: Partial<IAIFieldsModalProps> = {}): Promise<ReactWrapper> {
        wrapper = mount(
            <AIFieldsModal
                action={getAction(['apply', 'copy', 'create_article', 'create_update'])}
                itemId="item-1"
                original={ORIGINAL}
                applicableFields={['headline', 'body_html']}
                readOnly={false}
                canCreateUpdate
                getFieldView={getFieldView}
                onApply={jasmine.createSpy('onApply')}
                onCreateArticle={jasmine.createSpy('onCreateArticle').and.returnValue(Promise.resolve())}
                onCreateUpdate={jasmine.createSpy('onCreateUpdate').and.returnValue(Promise.resolve())}
                onCopy={jasmine.createSpy('onCopy')}
                closeModal={jasmine.createSpy('closeModal')}
                {...props}
            />,
        );

        return flush().then(() => {
            wrapper.update();

            return wrapper;
        });
    }

    afterEach(() => {
        wrapper?.unmount();
        wrapper = null;
    });

    it('runs on open with the original fields and shows each answer next to its original', async () => {
        const requests = fakeServer([{headline: 'Council met', body_html: '<p>It met.</p>'}]);
        const modal = await render();

        expect(requests[0].body).toEqual({item_id: 'item-1', fields: ORIGINAL, source: 'authoring'});

        const headline = byTestId(modal, 'ai-actions-field').filter('[data-test-value="headline"]');

        const original = headline.find('[data-test-id="ai-actions-field-original"]').hostNodes();

        expect(original.text()).toContain('Council meets');
        expect(getAnswerText(modal, 'headline')).toBe('Council met');
        expect(getAnswerText(modal, 'body_html')).toBe('It met.');
    });

    it('keeps the footer actions disabled until the answer is in', async () => {
        spyOn(ng, 'getService').and.returnValue(Promise.resolve({token: 'token'}));
        spyOn(window, 'fetch').and.returnValue(new Promise<Response>(() => undefined));

        const modal = await render();

        expect(byTestId(modal, 'ai-actions-fields-apply').prop('disabled')).toBe(true);
        expect(byTestId(modal, 'ai-actions-fields-create-article').prop('disabled')).toBe(true);
        expect(byTestId(modal, 'ai-actions-fields-create-update').prop('disabled')).toBe(true);
    });

    it('shows no field for an input field without text, but still sends its empty value', async () => {
        const original = {...ORIGINAL, abstract: '<p> </p>', teaser: ''};
        const requests = fakeServer([{headline: 'H', body_html: '<p>B</p>'}]);
        const modal = await render({original});

        expect(requests[0].body.fields).toEqual(original);

        // once in the original column, once in the AI one
        expect(byTestId(modal, 'ai-actions-field').map((field) => field.prop('data-test-value')))
            .toEqual(['headline', 'body_html', 'headline', 'body_html']);
    });

    it('offers the footer actions and the copy button the action allows, and always Cancel', async () => {
        fakeServer([{headline: 'H', body_html: '<p>B</p>'}, {headline: 'H', body_html: '<p>B</p>'}]);

        const all = await render();

        expect(byTestId(all, 'ai-actions-fields-cancel').exists()).toBe(true);
        expect(byTestId(all, 'ai-actions-fields-apply').prop('disabled')).toBeFalsy();
        expect(byTestId(all, 'ai-actions-fields-create-article').prop('disabled')).toBeFalsy();
        expect(byTestId(all, 'ai-actions-fields-create-update').prop('disabled')).toBeFalsy();
        expect(byTestId(all, 'ai-actions-field-copy').length).toBe(2);
        all.unmount();

        const none = await render({action: getAction([])});

        expect(byTestId(none, 'ai-actions-fields-cancel').exists()).toBe(true);
        expect(byTestId(none, 'ai-actions-fields-apply').exists()).toBe(false);
        expect(byTestId(none, 'ai-actions-fields-create-article').exists()).toBe(false);
        expect(byTestId(none, 'ai-actions-fields-create-update').exists()).toBe(false);
        expect(byTestId(none, 'ai-actions-field-copy').exists()).toBe(false);
    });

    it('leaves Create update out when no update can be made of the item', async () => {
        fakeServer([{headline: 'H', body_html: '<p>B</p>'}]);

        const modal = await render({canCreateUpdate: false});

        expect(byTestId(modal, 'ai-actions-fields-create-article').exists()).toBe(true);
        expect(byTestId(modal, 'ai-actions-fields-create-update').exists()).toBe(false);
    });

    it('disables Apply while the item is read-only', async () => {
        fakeServer([{headline: 'H', body_html: '<p>B</p>'}]);

        const modal = await render({readOnly: true});

        expect(byTestId(modal, 'ai-actions-fields-apply').prop('disabled')).toBe(true);
    });

    it('runs one field again with `refresh_fields` and replaces only that field', async () => {
        const requests = fakeServer([
            {headline: 'First headline', body_html: '<p>First body</p>'},
            {headline: 'Second headline', body_html: '<p>Second body</p>'},
        ]);
        const modal = await render();

        byTestId(modal, 'ai-actions-field')
            .filter('[data-test-value="headline"]')
            .find('[data-test-id="ai-actions-field-refresh"] button')
            .simulate('click');
        await flush();
        modal.update();

        expect(requests[1].body).toEqual({
            item_id: 'item-1',
            fields: ORIGINAL,
            source: 'authoring',
            refresh_fields: ['headline'],
        });
        expect(getAnswerText(modal, 'headline')).toBe('Second headline');
        expect(getAnswerText(modal, 'body_html')).toBe('First body');
    });

    it('reports every answer of the modal as discarded on Cancel', async () => {
        const requests = fakeServer([
            {headline: 'First headline', body_html: '<p>First body</p>'},
            {headline: 'Second headline', body_html: '<p>Second body</p>'},
        ]);
        const closeModal = jasmine.createSpy('closeModal');
        const onApply = jasmine.createSpy('onApply');
        const modal = await render({closeModal, onApply});

        byTestId(modal, 'ai-actions-field')
            .filter('[data-test-value="body_html"]')
            .find('[data-test-id="ai-actions-field-refresh"] button')
            .simulate('click');
        await flush();
        modal.update();

        byTestId(modal, 'ai-actions-fields-cancel').simulate('click');
        await flush();

        expect(getOutcomes(requests)).toEqual([
            'event-1 {"outcome":"discarded"}',
            'event-2 {"outcome":"discarded"}',
        ]);
        expect(onApply).not.toHaveBeenCalled();
        expect(closeModal).toHaveBeenCalledTimes(1);
    });

    it('applies the answers of the fields in the profile at once and reports them as accepted', async () => {
        const requests = fakeServer([{headline: 'New headline', body_html: '<p>New body</p>'}]);
        const closeModal = jasmine.createSpy('closeModal');
        const onApply = jasmine.createSpy('onApply');
        const modal = await render({closeModal, onApply, applicableFields: ['headline']});

        byTestId(modal, 'ai-actions-fields-apply').simulate('click');
        await flush();

        expect(onApply.calls.allArgs()).toEqual([[{headline: 'New headline'}]]);
        expect(getOutcomes(requests)).toEqual(['event-1 {"outcome":"accepted"}']);
        expect(closeModal).toHaveBeenCalledTimes(1);
    });

    it('makes an article of every answer, then reports it as accepted and closes', async () => {
        const requests = fakeServer([{headline: 'New headline', body_html: '<p>New body</p>'}]);
        const closeModal = jasmine.createSpy('closeModal');
        const onCreateArticle = jasmine.createSpy('onCreateArticle').and.returnValue(Promise.resolve());
        const modal = await render({closeModal, onCreateArticle, applicableFields: ['headline']});

        byTestId(modal, 'ai-actions-fields-create-article').simulate('click');
        await flush();

        expect(onCreateArticle.calls.allArgs())
            .toEqual([[{headline: 'New headline', body_html: '<p>New body</p>'}]]);
        expect(getOutcomes(requests)).toEqual(['event-1 {"outcome":"accepted"}']);
        expect(closeModal).toHaveBeenCalledTimes(1);
    });

    it('stays open and reports nothing when the article could not be made', async () => {
        const requests = fakeServer([{headline: 'New headline', body_html: '<p>New body</p>'}]);
        const closeModal = jasmine.createSpy('closeModal');
        const onCreateArticle = jasmine.createSpy('onCreateArticle').and.callFake(() => Promise.reject(new Error()));
        const modal = await render({closeModal, onCreateArticle});

        byTestId(modal, 'ai-actions-fields-create-article').simulate('click');
        await flush();
        modal.update();

        expect(getOutcomes(requests)).toEqual([]);
        expect(closeModal).not.toHaveBeenCalled();
        expect(byTestId(modal, 'ai-actions-fields-create-article').prop('disabled')).toBeFalsy();
    });
});
