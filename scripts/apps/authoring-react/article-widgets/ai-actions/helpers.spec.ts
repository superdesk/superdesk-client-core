import type {IArticle, IContentProfile, IVocabularyItem} from 'superdesk-api';
import type {
    IAIActionsWidgetState,
    IAIFieldsResult,
    IAISuggestionsResult,
    IAvailableAIAction,
    IRunState,
} from './interfaces';
import {
    canRunActionsOn,
    getAngularFieldWrites,
    getArticleWithValues,
    getCopyPatch,
    getFieldsPatch,
    getInitialWidgetState,
    getInputFields,
    getLanguageName,
    getNewItemData,
    getStoredFieldsMetaKey,
    getStoredItemPatch,
    getTargetLanguages,
    groupActions,
    hasText,
    isOutputFieldAvailable,
    toStoredValue,
    withTranslatedMedia,
    withoutFieldsMeta,
} from './helpers';

function getAction(name: string, actionType: string): IAvailableAIAction {
    return {
        _id: name,
        name,
        action_type: actionType,
        input_fields: ['body_html'],
        output_field: 'headline',
        user_actions: ['apply', 'copy'],
    } as IAvailableAIAction;
}

describe('ai actions widget: helpers', () => {
    it('groups by type in a fixed type order and sorts by name inside a group, ignoring case', () => {
        const groups = groupActions([
            getAction('short summary', 'summary'),
            getAction('Slugline', 'suggestion'),
            getAction('Keywords', 'metadata'),
            getAction('Abstract', 'summary'),
            getAction('headline', 'suggestion'),
        ]);

        expect(groups.map(({actionType}) => actionType as string)).toEqual(['suggestion', 'summary', 'metadata']);
        expect(groups[0].actions.map(({name}) => name)).toEqual(['headline', 'Slugline']);
        expect(groups[1].actions.map(({name}) => name)).toEqual(['Abstract', 'short summary']);
    });

    it('takes input fields from the article, custom fields from `extra`, and skips empty ones', () => {
        const article = {
            headline: 'Title',
            body_html: '<p>Body</p>',
            extra: {teaser: '<p>Teaser</p>'},
        } as unknown as IArticle;

        expect(getInputFields(article, ['headline', 'body_html', 'teaser', 'abstract'])).toEqual({
            headline: 'Title',
            body_html: '<p>Body</p>',
            teaser: '<p>Teaser</p>',
        });
    });

    it('keeps answers as plain text for plain fields and makes escaped paragraphs for HTML fields', () => {
        expect(toStoredValue('headline', 'Profit <rises> & more')).toBe('Profit <rises> & more');
        expect(toStoredValue('abstract', 'First line\n\nSecond & last')).toBe(
            '<p>First line</p><p>Second &amp; last</p>',
        );
        expect(toStoredValue('teaser', 'A <b>')).toBe('<p>A &lt;b&gt;</p>');
    });

    it('patches built-in fields at the top level and every custom field under one `extra`', () => {
        const article = {extra: {other: 'kept'}} as unknown as IArticle;

        expect(getFieldsPatch(article, {abstract: '<p>x</p>'})).toEqual({abstract: '<p>x</p>'});
        expect(getFieldsPatch(article, {headline: 'H', teaser: '<p>x</p>', quote: '<p>q</p>'})).toEqual({
            headline: 'H',
            extra: {other: 'kept', teaser: '<p>x</p>', quote: '<p>q</p>'},
        });
    });

    it('offers actions only for items the server looks up in archive', () => {
        const item = (_type?: string) => ({_type} as unknown as IArticle);

        expect(canRunActionsOn(item('archive'))).toBe(true);
        expect(canRunActionsOn(item())).toBe(true);
        expect(canRunActionsOn(item('legal_archive'))).toBe(false);
        expect(canRunActionsOn(item('archived'))).toBe(false);
        expect(canRunActionsOn(item('externalsource'))).toBe(false);
    });

    it('treats the output field as available unless the known profile leaves it out', () => {
        const profile = {
            editor: {headline: {order: 1}, abstract: {order: 2, enabled: false}},
        } as unknown as IContentProfile;

        expect(isOutputFieldAvailable(profile, 'headline')).toBe(true);
        expect(isOutputFieldAvailable(profile, 'abstract')).toBe(false);
        expect(isOutputFieldAvailable(profile, 'description_text')).toBe(false);
        expect(isOutputFieldAvailable(null, 'description_text')).toBe(true);
    });

    it('keys stored editor state of custom fields with the `extra>` prefix', () => {
        expect(getStoredFieldsMetaKey('abstract')).toBe('abstract');
        expect(getStoredFieldsMetaKey('teaser')).toBe('extra>teaser');
    });

    it('drops only the saved editor state of the given fields', () => {
        const article = {
            fields_meta: {
                headline: {draftjsState: ['h']},
                body_html: {draftjsState: ['b']},
                'extra>teaser': {draftjsState: ['t']},
            },
        } as unknown as IArticle;

        const {fields_meta} = withoutFieldsMeta(article, ['extra>teaser', 'headline']);

        expect(Object.keys(fields_meta)).toEqual(['body_html']);
        expect(article.fields_meta['extra>teaser']).toBeDefined();
        expect(withoutFieldsMeta(article, ['abstract'])).toBe(article);
    });

    it('writes several fields in authoring-angular with one `extra` and one `fields_meta` overwrite', () => {
        const article = {
            extra: {other: 'kept'},
            fields_meta: {
                headline: {draftjsState: ['h']},
                abstract: {draftjsState: ['a']},
                'extra>teaser': {draftjsState: ['t']},
                'extra>quote': {draftjsState: ['q']},
            },
        } as unknown as IArticle;

        const writes = getAngularFieldWrites(article, {
            headline: 'H',
            teaser: '<p>T</p>',
            body_html: '<p>B</p>',
            quote: '<p>Q</p>',
        });

        expect(writes.map(({key}) => key)).toEqual(['fields_meta', 'headline', 'body_html', 'extra']);
        expect(Object.keys(writes[0].value)).toEqual(['headline', 'abstract']);
        expect(writes[3].value).toEqual({other: 'kept', teaser: '<p>T</p>', quote: '<p>Q</p>'});
        expect(getAngularFieldWrites(article, {headline: 'H'})).toEqual([{key: 'headline', value: 'H'}]);
    });

    it('patches a stored item without the saved editor state of the written fields only', () => {
        const item = {
            extra: {other: 'kept'},
            fields_meta: {
                headline: {draftjsState: ['h']},
                body_html: {draftjsState: ['b']},
                abstract: {draftjsState: ['a']},
                'extra>teaser': {draftjsState: ['t']},
            },
        } as unknown as IArticle;

        expect(getStoredItemPatch(item, {headline: 'H', body_html: '<p>B</p>', teaser: '<p>T</p>'})).toEqual({
            headline: 'H',
            body_html: '<p>B</p>',
            extra: {other: 'kept', teaser: '<p>T</p>'},
            fields_meta: {abstract: {draftjsState: ['a']}},
        } as unknown as Partial<IArticle>);
        expect(getStoredItemPatch({} as IArticle, {headline: 'H'})).toEqual({headline: 'H'});
    });

    it('makes a new item with the profile, metadata and media of the article and the given values', () => {
        const article = {
            _id: 'original',
            guid: 'original',
            type: 'text',
            profile: 'story',
            language: 'fr',
            headline: 'Old',
            slugline: 'council',
            body_html: '<p>Old</p><!-- EMBED START Image {id: "editor_0"} -->',
            abstract: '',
            subject: [{qcode: 'a'}],
            associations: {editor_0: {_id: 'image'}},
            extra: {teaser: '<p>Old teaser</p>'},
            fields_meta: {body_html: {draftjsState: ['b']}},
            task: {desk: 'sports'},
            rewrite_of: 'older',
        } as unknown as IArticle;
        const profile = {
            schema: {headline: {}, slugline: {}, body_html: {}, abstract: {}, subject: {}},
        } as unknown as IContentProfile;
        const values = {headline: 'New', body_html: '<p>New</p>', teaser: '<p>T</p>'};

        expect(getNewItemData(article, profile, values)).toEqual({
            type: 'text',
            profile: 'story',
            language: 'fr',
            headline: 'New',
            slugline: 'council',
            body_html: '<p>New</p>',
            subject: [{qcode: 'a'}],
            associations: {editor_0: {_id: 'image'}},
            extra: {teaser: '<p>T</p>'},
        } as unknown as Partial<IArticle>);
    });

    it('counts a value as text only when something is left once HTML is dropped', () => {
        expect(hasText('Council meets')).toBe(true);
        expect(hasText('<p>Council <b>meets</b></p>')).toBe(true);
        expect(hasText('')).toBe(false);
        expect(hasText('<p> </p><p><br></p>')).toBe(false);
    });

    it('restores the state the widget had before it was mounted again, without requests in flight', () => {
        const result: IAISuggestionsResult = {
            event_id: 'e1',
            model: 'm',
            provider: 'p',
            suggestions: [{text: 'a', over_limit: false}],
        };
        const action = getAction('Headline', 'suggestion');

        const restored = getInitialWidgetState({
            available: {status: 'ready', actions: [action]},
            activeActionId: 'Headline',
            runs: {
                done: {status: 'done', result, appliedIndex: 0},
                pending: {status: 'loading'},
            },
        });

        expect(restored.available).toEqual({status: 'ready', actions: [action]});
        expect(restored.activeActionId).toBe('Headline');
        expect(Object.keys(restored.runs)).toEqual(['done']);

        const fresh: IAIActionsWidgetState = {available: {status: 'loading'}, activeActionId: null, runs: {}};

        expect(getInitialWidgetState(undefined)).toEqual(fresh);
        expect(getInitialWidgetState(fresh).available).toEqual({status: 'loading'});
    });

    it('does not restore answers the widget can not show, such as the fields of a rewrite', () => {
        const fieldsResult: IAIFieldsResult = {
            event_id: 'e2',
            model: 'm',
            provider: 'p',
            fields: {headline: {text: 'H', over_limit: false}},
        };

        const restored = getInitialWidgetState({
            available: {status: 'ready', actions: []},
            activeActionId: null,
            runs: {
                rewrite: {status: 'done', result: fieldsResult, appliedIndex: null} as unknown as IRunState,
                failed: {status: 'error', message: 'No'},
            },
        });

        expect(Object.keys(restored.runs)).toEqual(['failed']);
    });

    describe('translated media texts', () => {
        const PICTURE = {_id: 'picture', type: 'picture', description_text: 'A pineapple', alt_text: 'Yellow'};
        const MEDIA_TEXTS = {
            editor_0: {description_text: 'Un ananas', alt_text: 'Jaune'},
            editor_9: {alt_text: 'Lost'},
        };
        const TRANSLATED = {...PICTURE, description_text: 'Un ananas', alt_text: 'Jaune'};

        function getArticle(): IArticle {
            return {
                _id: 'article',
                headline: 'Council meets',
                body_html: '<p>The council met.</p>',
                associations: {editor_0: PICTURE, featuremedia: {_id: 'feature'}},
                fields_meta: {headline: {draftjsState: ['h']}, body_html: {draftjsState: ['b']}},
            } as unknown as IArticle;
        }

        it('merges the texts into the media of their key, keeping the rest, and skips keys with no media', () => {
            expect(withTranslatedMedia(getArticle().associations, MEDIA_TEXTS)).toEqual({
                editor_0: TRANSLATED,
                featuremedia: {_id: 'feature'},
            } as unknown as IArticle['associations']);
            expect(withTranslatedMedia(undefined, MEDIA_TEXTS)).toEqual({});
        });

        it('loads a new body into the editors with its media translated, from the HTML and not the saved state', () => {
            const article = getArticleWithValues(getArticle(), {body_html: '<p>Le conseil.</p>'}, MEDIA_TEXTS);

            expect(article.body_html).toBe('<p>Le conseil.</p>');
            expect(article.associations.editor_0).toEqual(TRANSLATED as unknown as IArticle);
            expect(article.fields_meta)
                .toEqual({headline: {draftjsState: ['h']}} as unknown as IArticle['fields_meta']);
        });

        it('leaves the media alone when the body is not written', () => {
            const article = getArticleWithValues(getArticle(), {headline: 'Le conseil'}, MEDIA_TEXTS);

            expect(article.headline).toBe('Le conseil');
            expect(article.associations).toEqual(getArticle().associations);
        });

        it('overwrites the associations in authoring-angular before the body, and only with a new body', () => {
            const writes = getAngularFieldWrites(getArticle(), {headline: 'H', body_html: '<p>B</p>'}, MEDIA_TEXTS);

            expect(writes.map(({key}) => key)).toEqual(['associations', 'headline', 'body_html']);
            expect(writes[0].value).toEqual({editor_0: TRANSLATED, featuremedia: {_id: 'feature'}});
            expect(getAngularFieldWrites(getArticle(), {headline: 'H'}, MEDIA_TEXTS).map(({key}) => key))
                .toEqual(['headline']);
        });

        it('patches a translation with the values and the latest associations, its media translated', () => {
            const translation = {
                _id: 'translation',
                associations: {editor_0: PICTURE, editor_1: {_id: 'removed since'}, featuremedia: {_id: 'old'}},
                fields_meta: {headline: {draftjsState: ['h']}, body_html: {draftjsState: ['b']}},
            } as unknown as IArticle;
            const values = {headline: 'Le conseil', body_html: '<p>Le conseil.</p>'};

            expect(getCopyPatch(translation, getArticle(), values, MEDIA_TEXTS)).toEqual({
                headline: 'Le conseil',
                body_html: '<p>Le conseil.</p>',
                fields_meta: {},
                associations: {editor_0: TRANSLATED, editor_1: null, featuremedia: {_id: 'feature'}},
            } as unknown as Partial<IArticle>);
            expect(getCopyPatch(translation, getArticle(), {headline: 'Le conseil'}, MEDIA_TEXTS)).toEqual({
                headline: 'Le conseil',
                fields_meta: {body_html: {draftjsState: ['b']}},
            } as unknown as Partial<IArticle>);
        });
    });

    describe('languages', () => {
        const LANGUAGES = [
            {qcode: 'en', name: 'English'},
            {qcode: 'fr', name: 'Français'},
            {qcode: 'nl', name: 'Nederlands', is_active: false},
            {qcode: 'de', name: 'Deutsch'},
        ] as Array<IVocabularyItem>;

        it('offers the active languages, the article\'s own too', () => {
            expect(getTargetLanguages(LANGUAGES)).toEqual([
                {qcode: 'en', name: 'English'},
                {qcode: 'fr', name: 'Français'},
                {qcode: 'de', name: 'Deutsch'},
            ]);
        });

        it('names a language from the vocabulary, or by its code when it is not there', () => {
            expect(getLanguageName(LANGUAGES, 'fr')).toBe('Français');
            expect(getLanguageName(LANGUAGES, 'pt')).toBe('pt');
            expect(getLanguageName(LANGUAGES, undefined)).toBeNull();
        });
    });
});
