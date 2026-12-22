import React from 'react';
import {mount, ReactWrapper} from 'enzyme';
import type {IEditorComponentProps} from 'superdesk-api';
import ng from 'core/services/ng';
import type {IAIActionType, IAIUserAction} from 'apps/ai-studio/interfaces';
import type {IAIFieldView, IAIMediaTexts, IAvailableAIAction} from '../interfaces';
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

/**
 * Answers runs with `answers` in turn. As the server does, a run with `refresh_fields` answers only
 * those, and the media texts only when the body is among them.
 */
function fakeServer(
    answers: Array<{[fieldId: string]: string}>,
    mediaTexts: Array<IAIMediaTexts | undefined> = [],
): Array<IRequest> {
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

            const associations = names.includes('body_html') ? mediaTexts[runs] : undefined;

            runs += 1;

            return Promise.resolve(new Response(JSON.stringify({
                fields,
                ...(associations == null ? {} : {associations}),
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
                action={getAction(['apply', 'copy', 'create_article', 'create_update', 'create_duplicate'])}
                itemId="item-1"
                original={ORIGINAL}
                applicableFields={['headline', 'body_html']}
                readOnly={false}
                canCreateUpdate
                canCreateDuplicate
                getFieldView={getFieldView}
                onApply={jasmine.createSpy('onApply')}
                onCreateArticle={jasmine.createSpy('onCreateArticle').and.returnValue(Promise.resolve())}
                onCreateUpdate={jasmine.createSpy('onCreateUpdate').and.returnValue(Promise.resolve())}
                onCreateDuplicate={jasmine.createSpy('onCreateDuplicate').and.returnValue(Promise.resolve())}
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
        expect(byTestId(modal, 'ai-actions-fields-create-duplicate').prop('disabled')).toBe(true);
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
        expect(byTestId(all, 'ai-actions-fields-create-duplicate').prop('disabled')).toBeFalsy();
        expect(byTestId(all, 'ai-actions-field-copy').length).toBe(2);
        all.unmount();

        const none = await render({action: getAction([])});

        expect(byTestId(none, 'ai-actions-fields-cancel').exists()).toBe(true);
        expect(byTestId(none, 'ai-actions-fields-apply').exists()).toBe(false);
        expect(byTestId(none, 'ai-actions-fields-create-article').exists()).toBe(false);
        expect(byTestId(none, 'ai-actions-fields-create-update').exists()).toBe(false);
        expect(byTestId(none, 'ai-actions-fields-create-duplicate').exists()).toBe(false);
        expect(byTestId(none, 'ai-actions-field-copy').exists()).toBe(false);
    });

    it('leaves Create update out when no update can be made of the item', async () => {
        fakeServer([{headline: 'H', body_html: '<p>B</p>'}]);

        const modal = await render({canCreateUpdate: false});

        expect(byTestId(modal, 'ai-actions-fields-create-article').exists()).toBe(true);
        expect(byTestId(modal, 'ai-actions-fields-create-update').exists()).toBe(false);
    });

    it('leaves Create duplicate out when the item can not be duplicated', async () => {
        fakeServer([{headline: 'H', body_html: '<p>B</p>'}]);

        const modal = await render({canCreateDuplicate: false});

        expect(byTestId(modal, 'ai-actions-fields-create-update').exists()).toBe(true);
        expect(byTestId(modal, 'ai-actions-fields-create-duplicate').exists()).toBe(false);
    });

    it('makes a duplicate of every answer, then reports it as accepted and closes', async () => {
        const requests = fakeServer([{headline: 'H', body_html: '<p>B</p>'}]);
        const onCreateDuplicate = jasmine.createSpy('onCreateDuplicate').and.returnValue(Promise.resolve());
        const closeModal = jasmine.createSpy('closeModal');
        const modal = await render({onCreateDuplicate, closeModal});

        byTestId(modal, 'ai-actions-fields-create-duplicate').simulate('click');
        await flush();

        expect(onCreateDuplicate).toHaveBeenCalledWith({headline: 'H', body_html: '<p>B</p>'});
        expect(closeModal).toHaveBeenCalled();
        expect(getOutcomes(requests)).toEqual(['event-1 {"outcome":"accepted"}']);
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

        expect(onApply.calls.allArgs()).toEqual([[{headline: 'New headline'}, {}]]);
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
            .toEqual([[{headline: 'New headline', body_html: '<p>New body</p>'}, {}, null]]);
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

    describe('translation', () => {
        const LANGUAGES = [
            {qcode: 'en', name: 'English'},
            {qcode: 'fr', name: 'Français'},
            {qcode: 'de', name: 'Deutsch'},
        ];
        const FRENCH = {headline: 'Le conseil', body_html: '<p>Le conseil.</p>'};
        const GERMAN = {headline: 'Der Rat', body_html: '<p>Der Rat.</p>'};

        function renderTranslation(props: Partial<IAIFieldsModalProps> = {}): Promise<ReactWrapper> {
            return render({
                action: getAction(['apply', 'copy', 'create_article'], 'translation'),
                languages: LANGUAGES,
                originalLanguage: {qcode: 'en', name: 'English'},
                ...props,
            });
        }

        async function translate(modal: ReactWrapper, language: string): Promise<void> {
            await chooseLanguage(modal, language);
            byTestId(modal, 'ai-actions-fields-translate').simulate('click');
            await flush();
            modal.update();
        }

        // The menu closes on a click on the document, which a simulated click is not
        function openLanguages(modal: ReactWrapper): ReactWrapper {
            const toggle = byTestId(modal, 'ai-actions-fields-language').find('button.dropdown__toggle');

            if (toggle.prop('aria-expanded') !== true) {
                toggle.simulate('click');
                modal.update();
            }

            return modal.find('button[role="menuitem"]');
        }

        async function chooseLanguage(modal: ReactWrapper, language: string): Promise<void> {
            const {name} = LANGUAGES.find(({qcode}) => qcode === language);

            openLanguages(modal).filterWhere((item) => item.text() === name).simulate('click');
            await flush();
            modal.update();
        }

        async function refreshField(modal: ReactWrapper, fieldId: string): Promise<void> {
            byTestId(modal, 'ai-actions-field')
                .filter(`[data-test-value="${fieldId}"]`)
                .find('[data-test-id="ai-actions-field-refresh"] button')
                .simulate('click');
            await flush();
            modal.update();
        }

        it('shows the original language and offers the languages to translate into', async () => {
            fakeServer([]);

            const modal = await renderTranslation();

            expect(byTestId(modal, 'ai-actions-fields-original-language').text()).toBe('Original: English');
            expect(byTestId(modal, 'ai-actions-fields-language').text()).toBe('To: Choose a language');
            expect(openLanguages(modal).map((item) => item.text())).toEqual(['English', 'Français', 'Deutsch']);
        });

        it('applies a translation into the item\'s own language, but makes no article of it', async () => {
            fakeServer([FRENCH, FRENCH]);

            const modal = await renderTranslation();

            await translate(modal, 'en');

            expect(byTestId(modal, 'ai-actions-fields-apply').prop('disabled')).toBeFalsy();
            expect(byTestId(modal, 'ai-actions-fields-create-article').prop('disabled')).toBe(true);

            await translate(modal, 'fr');

            expect(byTestId(modal, 'ai-actions-fields-create-article').prop('disabled')).toBeFalsy();
        });

        it('runs nothing on open, and only once a language is chosen sends it with Translate', async () => {
            const requests = fakeServer([FRENCH]);
            const modal = await renderTranslation();

            expect(requests).toEqual([]);
            expect(byTestId(modal, 'ai-actions-field-empty').length).toBe(2);
            expect(byTestId(modal, 'ai-actions-fields-translate').prop('disabled')).toBe(true);
            expect(byTestId(modal, 'ai-actions-fields-apply').prop('disabled')).toBe(true);

            await translate(modal, 'fr');

            expect(byTestId(modal, 'ai-actions-field-empty').exists()).toBe(false);

            expect(requests.map(({body}) => body)).toEqual([
                {item_id: 'item-1', fields: ORIGINAL, source: 'authoring', language: 'fr'},
            ]);
            expect(getAnswerText(modal, 'headline')).toBe('Le conseil');
            expect(byTestId(modal, 'ai-actions-fields-apply').prop('disabled')).toBeFalsy();
        });

        it('translates all fields again into another language, reporting the replaced answers discarded', async () => {
            const requests = fakeServer([FRENCH, GERMAN]);
            const onApply = jasmine.createSpy('onApply');
            const modal = await renderTranslation({onApply});

            await translate(modal, 'fr');
            await translate(modal, 'de');

            expect(requests[1].body)
                .toEqual({item_id: 'item-1', fields: ORIGINAL, source: 'authoring', language: 'de'});
            expect(getAnswerText(modal, 'headline')).toBe('Der Rat');
            expect(getAnswerText(modal, 'body_html')).toBe('Der Rat.');

            byTestId(modal, 'ai-actions-fields-apply').simulate('click');
            await flush();

            expect(onApply.calls.allArgs()).toEqual([[GERMAN, {}]]);
            expect(getOutcomes(requests).sort()).toEqual([
                'event-1 {"outcome":"discarded"}',
                'event-2 {"outcome":"accepted"}',
            ]);
        });

        it('runs a field again with `refresh_fields` in the language of the answers shown', async () => {
            const requests = fakeServer([FRENCH, {headline: 'Le conseil se réunit'}]);
            const modal = await renderTranslation();

            await translate(modal, 'fr');
            await chooseLanguage(modal, 'de');

            expect(byTestId(modal, 'ai-actions-fields-language').text()).toBe('To: Deutsch');

            await refreshField(modal, 'headline');

            expect(requests[1].body).toEqual({
                item_id: 'item-1',
                fields: ORIGINAL,
                source: 'authoring',
                language: 'fr',
                refresh_fields: ['headline'],
            });
            expect(getAnswerText(modal, 'headline')).toBe('Le conseil se réunit');
        });

        it('keeps the translated media texts and merges in those of the body run again', async () => {
            const requests = fakeServer(
                [FRENCH, {headline: 'Le conseil se réunit'}, {body_html: '<p>Le conseil, encore.</p>'}],
                [
                    {
                        editor_0: {description_text: 'Un ananas', alt_text: 'Un ananas jaune'},
                        editor_1: {alt_text: 'Une poire'},
                    },
                    undefined,
                    {editor_0: {description_text: 'Un ananas mûr', alt_text: 'Un ananas mûr et jaune'}},
                ],
            );
            const onApply = jasmine.createSpy('onApply');
            const getView = jasmine.createSpy('getFieldView').and.callFake(getFieldView);
            const modal = await renderTranslation({onApply, getFieldView: getView});

            await translate(modal, 'fr');
            await refreshField(modal, 'headline');
            await refreshField(modal, 'body_html');

            expect(requests.length).toBe(3);

            // the body shown is loaded with the media texts Apply gets
            expect(getView.calls.mostRecent().args).toEqual([
                'body_html',
                '<p>Le conseil, encore.</p>',
                {
                    editor_0: {description_text: 'Un ananas mûr', alt_text: 'Un ananas mûr et jaune'},
                    editor_1: {alt_text: 'Une poire'},
                },
            ]);

            byTestId(modal, 'ai-actions-fields-apply').simulate('click');
            await flush();

            expect(onApply.calls.allArgs()).toEqual([[
                {headline: 'Le conseil se réunit', body_html: '<p>Le conseil, encore.</p>'},
                {
                    editor_0: {description_text: 'Un ananas mûr', alt_text: 'Un ananas mûr et jaune'},
                    editor_1: {alt_text: 'Une poire'},
                },
            ]]);
        });

        it('makes an article of the translation with its language and media texts', async () => {
            const mediaTexts = {editor_0: {description_text: 'Un ananas'}};

            fakeServer([FRENCH], [mediaTexts]);

            const onCreateArticle = jasmine.createSpy('onCreateArticle').and.returnValue(Promise.resolve());
            const modal = await renderTranslation({onCreateArticle});

            await translate(modal, 'fr');
            byTestId(modal, 'ai-actions-fields-create-article').simulate('click');
            await flush();

            expect(onCreateArticle.calls.allArgs()).toEqual([[FRENCH, mediaTexts, 'fr']]);
        });
    });
});
