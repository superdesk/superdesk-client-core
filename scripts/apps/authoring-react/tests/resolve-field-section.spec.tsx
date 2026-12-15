import {resolveFieldSection} from 'apps/authoring-react/data-layer';

describe('resolveFieldSection (content profile field placement)', () => {
    it('keeps an explicit header section', () => {
        expect(resolveFieldSection('header', 'slugline')).toBe('header');
    });

    it('keeps an explicit content section', () => {
        expect(resolveFieldSection('content', 'body_html')).toBe('content');
    });

    it('places a field with no section where angular does (media items have no profile sections)', () => {
        expect(resolveFieldSection(undefined, 'slugline')).toBe('header');
        expect(resolveFieldSection(undefined, 'ednote')).toBe('header');
        expect(resolveFieldSection(undefined, 'headline')).toBe('content');
        expect(resolveFieldSection(undefined, 'description_text')).toBe('content');
    });

    it('defaults an unrecognised section to content and warns', () => {
        const warn = spyOn(console, 'warn');

        expect(resolveFieldSection('sidebar', 'genre')).toBe('content');
        expect(warn).toHaveBeenCalled();
    });
});
