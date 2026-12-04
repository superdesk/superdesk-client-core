describe('sd-icon-v2 and sd-icon', () => {
    beforeEach(window.module('superdesk.core.ui'));

    let $compile;
    let $rootScope;

    beforeEach(inject((_$compile_, _$rootScope_) => {
        $compile = _$compile_;
        $rootScope = _$rootScope_;
    }));

    function render(template: string, scope = $rootScope.$new()): HTMLElement {
        const element = $compile(template)(scope);

        scope.$digest();

        return element[0];
    }

    describe('sd-icon-v2', () => {
        it('renders a sprite symbol at the requested size, hidden from assistive technology', () => {
            const svg = render('<sd-icon-v2 name="\'search\'" size="\'medium\'"></sd-icon-v2>').querySelector('svg');

            expect(svg.getAttribute('class')).toBe('sd-icon-v2');
            expect(svg.getAttribute('width')).toBe('24');
            expect(svg.getAttribute('aria-hidden')).toBe('true');
            expect(svg.querySelector('use').getAttribute('href')).toBe('#icon-search');
        });

        it('defaults to the small size and takes an accessible name', () => {
            const svg = render('<sd-icon-v2 name="\'sun\'" aria-label="\'Light\'"></sd-icon-v2>').querySelector('svg');

            expect(svg.getAttribute('width')).toBe('16');
            expect(svg.getAttribute('aria-label')).toBe('Light');
            expect(svg.hasAttribute('aria-hidden')).toBe(false);
        });

        it('puts class-name on the icon, since the element itself has no box', () => {
            const element = render('<sd-icon-v2 name="\'x\'" class-name="\'helper\'"></sd-icon-v2>');

            expect(element.querySelector('svg').getAttribute('class')).toBe('sd-icon-v2 helper');
        });

        it('re-renders when a bound name changes', () => {
            const scope = $rootScope.$new();

            scope.icon = 'panel-right';

            const element = render('<sd-icon-v2 name="icon"></sd-icon-v2>', scope);

            scope.icon = 'panel-right-close';
            scope.$digest();

            expect(element.querySelectorAll('svg').length).toBe(1);
            expect(element.querySelector('use').getAttribute('href')).toBe('#icon-panel-right-close');
        });
    });

    describe('sd-icon', () => {
        it('resolves a legacy name onto its sprite symbol, with or without the icon- prefix', () => {
            expect(render('<sd-icon name="\'close-small\'"></sd-icon>').querySelector('use').getAttribute('href'))
                .toBe('#icon-x');
            expect(render('<sd-icon name="\'icon-close-small\'"></sd-icon>').querySelector('use').getAttribute('href'))
                .toBe('#icon-x');
        });

        it('takes a class list, using the first class as the icon and the rest as classes', () => {
            const svg = render('<sd-icon name="\'icon-close-small icon--blue\'"></sd-icon>').querySelector('svg');

            expect(svg.querySelector('use').getAttribute('href')).toBe('#icon-x');
            expect(svg.getAttribute('class')).toBe('sd-icon-v2 icon--blue');
        });

        it('falls back to the icon font for a name the sprite lacks, keeping its class name', () => {
            const element = render('<sd-icon name="\'icon-not-in-the-sprite\'" class-name="\'extra\'"></sd-icon>');
            const icon = element.querySelector('i');

            expect(element.querySelector('svg')).toBeNull();
            expect(icon.className).toBe('extra icon-not-in-the-sprite');
        });

        it('uses the big icon font for sizes above small-medium', () => {
            const element = render('<sd-icon name="\'not-in-the-sprite\'" size="\'medium\'"></sd-icon>');

            expect(element.querySelector('i').className).toBe('big-icon--not-in-the-sprite');
        });
    });
});
