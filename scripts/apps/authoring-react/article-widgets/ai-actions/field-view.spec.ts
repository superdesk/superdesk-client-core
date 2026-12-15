import {OrderedMap} from 'immutable';
import {convertToRaw} from 'draft-js';
import type {IArticle, IEditor3Config, IEditor3ValueOperational, IVocabulary} from 'superdesk-api';
import {sdApi} from 'api';
import ng from 'core/services/ng';
import {testArticle} from 'test-data/test-article';
import {authoringStorageIArticle} from '../../data-layer';
import {getFieldsAdapter} from '../../field-adapters';
import {getFieldView} from './field-view';

function getParams(article: IArticle) {
    return {
        article,
        profile: null,
        fieldsAdapter: getFieldsAdapter(authoringStorageIArticle),
        authoringStorage: authoringStorageIArticle,
        label: 'Field label',
    };
}

function getEntityTypes(value: unknown): Array<string> {
    const raw = convertToRaw((value as IEditor3ValueOperational).contentState);

    return Object.values(raw.entityMap).map(({type}) => type);
}

describe('ai actions widget: fields loaded into their editors', () => {
    let vocabulariesOriginal: typeof sdApi.vocabularies;

    beforeEach(inject(($injector) => {
        ng.register($injector);
        vocabulariesOriginal = {...sdApi.vocabularies};

        Object.assign(sdApi.vocabularies, {
            getAll: () => OrderedMap<string, IVocabulary>(),
            getCustomFieldVocabularies: () => [],
            isSelectionVocabulary: () => false,
        });

        const get = ng.get.bind(ng);

        // no spellchecker: it would load dictionaries
        spyOn(ng, 'get').and.callFake((name: string) => name === 'spellcheck' ? null : get(name));
    }));

    afterEach(() => {
        Object.assign(sdApi.vocabularies, vocabulariesOriginal);
    });

    it('loads the headline as a single line field, with the given label and no statistics', () => {
        const view = getFieldView('headline', 'Council meets', getParams(testArticle));
        const config = view.field.fieldConfig as IEditor3Config;

        expect(view.field.name).toBe('Field label');
        expect(config.singleLine).toBe(true);
        expect(config.showStatistics).toBe(false);
        expect((view.value as IEditor3ValueOperational).contentState.getPlainText()).toBe('Council meets');
    });

    it('loads body HTML as the editor\'s own blocks, ignoring the saved editor state of the field', () => {
        const article: IArticle = {
            ...testArticle,
            fields_meta: {body_html: {draftjsState: [convertToRaw(
                (getFieldView('body_html', '<p>Saved</p>', getParams(testArticle)).value as IEditor3ValueOperational)
                    .contentState,
            )]}},
        };
        const html = '<p>Opening</p><table><tbody><tr><td>Rohan</td><td>12</td></tr></tbody></table>';
        const view = getFieldView('body_html', html, getParams(article));
        const text = (view.value as IEditor3ValueOperational).contentState.getPlainText();

        expect(text).toContain('Opening');
        expect(text).not.toContain('Saved');
        expect(getEntityTypes(view.value)).toEqual(['TABLE']);
    });

    it('parses the text of a field that has no adapter on its own', () => {
        const view = getFieldView('gone_field', '<p>First</p><p>Second</p>', getParams(testArticle));

        expect(view.field.name).toBe('Field label');
        expect((view.value as IEditor3ValueOperational).contentState.getBlocksAsArray().map((block) => block.getText()))
            .toEqual(['First', 'Second']);
    });
});
