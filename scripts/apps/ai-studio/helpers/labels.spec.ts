import {i18n} from 'core/utils';
import {getInPlaceHints, getUserActionLabel} from './labels';

describe('ai studio: labels', () => {
    // The fallback for an unknown value reads the same in English, so only translation tells them apart
    beforeEach(() => {
        spyOn(i18n, 'gettext').and.callFake((text: string) => `[${text}]`);
    });

    it('translates the labels of the actions that create an article', () => {
        expect(getUserActionLabel('create_article')).toBe('[Create article]');
        expect(getUserActionLabel('create_update')).toBe('[Create update]');
        expect(getUserActionLabel('create_duplicate')).toBe('[Create duplicate]');
    });

    it('says how a rewrite and a translation write their answers', () => {
        expect(getInPlaceHints('rewrite').output).toBe('[Each input field is rewritten in place.]');
        expect(getInPlaceHints('translation').output).toBe('[Each input field is translated in place.]');
    });

    it('says a translation is never cut to the max. characters', () => {
        expect(getInPlaceHints('translation').maxCharacters).toContain('flagged, never cut');
        expect(getInPlaceHints('rewrite').maxCharacters).toContain('Limits the body only');
    });
});
