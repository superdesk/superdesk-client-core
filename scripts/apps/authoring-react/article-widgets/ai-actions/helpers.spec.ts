import type {IArticle, IContentProfile} from 'superdesk-api';
import type {IAvailableAIAction} from './interfaces';
import {
    canRunActionsOn,
    getFieldPatch,
    getInputFields,
    groupActions,
    isOutputFieldAvailable,
    toStoredValue,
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

    it('patches built-in fields at the top level and custom fields under `extra`', () => {
        const article = {extra: {other: 'kept'}} as unknown as IArticle;

        expect(getFieldPatch(article, 'abstract', '<p>x</p>')).toEqual({abstract: '<p>x</p>'});
        expect(getFieldPatch(article, 'teaser', '<p>x</p>')).toEqual({extra: {other: 'kept', teaser: '<p>x</p>'}});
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
});
