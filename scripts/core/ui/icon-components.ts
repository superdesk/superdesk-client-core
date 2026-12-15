import {
    getLegacyIconName,
    getLegacyIconSize,
    getSpriteIcon,
    getSpriteIconPixels,
    injectIconSprite,
    isSpriteSymbol,
} from 'superdesk-ui-framework/react';
import type {IIconV2Props} from 'superdesk-ui-framework/react';
import './icon-components.scss';

/**
 * `<sd-icon-v2>` and `<sd-icon>` for angular templates.
 *
 * Plain angular components rather than `reactToAngular1` wrappers: the wrapper mounts a React root
 * per icon and renders it a tick later, which adds up across templates that repeat icons. These
 * write the same markup `IconV2` does, synchronously.
 *
 * The DOM is built node by node rather than as a string, because `<sd-icon>` names can come from
 * the database and from extensions.
 */

type ISpriteIconSize = NonNullable<IIconV2Props['size']>;

interface IIconBindings {
    name?: string;
    size?: ISpriteIconSize;
    ariaLabel?: string;
    className?: string;
}

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const warnedNames = new Set<string>();

// Same rule as `IconV2`: named when a label is given, otherwise hidden from assistive technology.
function setAccessibleName(element: Element, ariaLabel: string | undefined): void {
    if (ariaLabel != null) {
        element.setAttribute('aria-label', ariaLabel);
    } else {
        element.setAttribute('aria-hidden', 'true');
    }
}

export function createSpriteIcon(symbol: string, {size = 'small', ariaLabel, className}: IIconBindings): SVGSVGElement {
    const pixels = String(getSpriteIconPixels(size));
    const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
    const use = document.createElementNS(SVG_NAMESPACE, 'use');

    svg.setAttribute('class', className == null ? 'sd-icon-v2' : `sd-icon-v2 ${className}`);
    svg.setAttribute('width', pixels);
    svg.setAttribute('height', pixels);
    svg.setAttribute('focusable', 'false');
    setAccessibleName(svg, ariaLabel);
    use.setAttribute('href', `#icon-${symbol}`);
    svg.appendChild(use);

    return svg;
}

// LEGACY_ICON_FONT_FALLBACK: the name has no sprite equivalent
function createFontIcon(name: string, {size = 'small', ariaLabel, className}: IIconBindings): HTMLElement {
    const legacyName = getLegacyIconName(name);
    const iconClass = getLegacyIconSize(size) === 'big' ? `big-icon--${legacyName}` : `icon-${legacyName}`;
    const icon = document.createElement('i');

    icon.className = className == null ? iconClass : `${className} ${iconClass}`;
    setAccessibleName(icon, ariaLabel);

    return icon;
}

function warnMissingSymbol(name: string): void {
    if (warnedNames.has(name)) {
        return;
    }

    warnedNames.add(name);

    console.warn(
        `sd-icon-v2: the sprite has no "icon-${name}" symbol, so nothing will render. `
        + 'Use <sd-icon> for names that may need the icon font.',
    );
}

class IconV2Controller implements IIconBindings {
    static $inject = ['$element'];

    name?: string;
    size?: ISpriteIconSize;
    ariaLabel?: string;
    className?: string;

    private $element: JQLite;

    constructor($element: JQLite) {
        this.$element = $element;
    }

    $onChanges(): void {
        this.$element.empty();

        if (this.name == null || this.name === '') {
            return;
        }

        if (!isSpriteSymbol(this.name)) {
            warnMissingSymbol(this.name);
        }

        injectIconSprite();
        this.$element.append(createSpriteIcon(this.name, this));
    }
}

class IconController implements IIconBindings {
    static $inject = ['$element'];

    name?: string;
    size?: ISpriteIconSize;
    ariaLabel?: string;
    className?: string;

    private $element: JQLite;

    constructor($element: JQLite) {
        this.$element = $element;
    }

    $onChanges(): void {
        this.$element.empty();

        if (this.name == null || this.name.trim() === '') {
            return;
        }

        // A class list such as `icon-event icon--blue`: the first class names the icon, the rest style it.
        const [name, ...modifiers] = this.name.trim().split(/\s+/);
        const options: IIconBindings = {
            size: this.size,
            ariaLabel: this.ariaLabel,
            className: [this.className, ...modifiers].filter(Boolean).join(' ') || undefined,
        };
        const spriteName = getSpriteIcon(name);

        if (spriteName != null) {
            injectIconSprite();
            this.$element.append(createSpriteIcon(spriteName, options));
        } else {
            this.$element.append(createFontIcon(name, options));
        }
    }
}

/** Renders a sprite symbol id. Attributes are angular expressions: `name="'search'"`. */
export const iconV2Component: ng.IComponentOptions = {
    bindings: {name: '<', size: '<', ariaLabel: '<', className: '<'},
    controller: IconV2Controller,
};

/**
 * Renders any icon name — a sprite symbol, a legacy icon-font name, or one carrying the `icon-`
 * class prefix, or a class list such as `icon-event icon--blue` — from the sprite where it has an
 * equivalent and from the icon font where it does not.
 */
export const iconComponent: ng.IComponentOptions = {
    bindings: {name: '<', size: '<', ariaLabel: '<', className: '<'},
    controller: IconController,
};
