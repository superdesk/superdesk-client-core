/**
 * Editor themes shared by Angular authoring and authoring-react.
 * Colours come from the framework: a theme key maps to the `sd-editor--theme-<key>` class,
 * which sets the `--sd-editor-colour__*` tokens.
 */

import {gettext} from 'core/utils';

export type IEditorColorThemeKey = 'default' | 'light' | 'dark' | 'blue' | 'turquoise' | 'military' | 'natural';
export type IEditorFontKey = 'sans' | 'serif' | 'mono';
export type IFontSizeOption = 'small' | 'medium' | 'large';

export interface IEditorTheme {
    theme: IEditorColorThemeKey;
    font: IEditorFontKey;
    headline: IFontSizeOption;
    abstract: IFontSizeOption;
    body: IFontSizeOption;
}

interface IEditorColorTheme {
    key: IEditorColorThemeKey;

    /**
     * Framework theme the editor's subtree uses, so components inside it match the editor's
     * light or dark background. `default` follows the application theme and sets none.
     */
    dataTheme?: 'light-ui' | 'dark-ui';
}

interface IEditorFont {
    key: IEditorFontKey;
    label: string;
    fontFamily: string;
}

export const EDITOR_COLOR_THEMES: Array<IEditorColorTheme> = [
    {key: 'default'},
    {key: 'light', dataTheme: 'light-ui'},
    {key: 'dark', dataTheme: 'dark-ui'},
    {key: 'blue', dataTheme: 'dark-ui'},
    {key: 'turquoise', dataTheme: 'light-ui'},
    {key: 'military', dataTheme: 'light-ui'},
    {key: 'natural', dataTheme: 'light-ui'},
];

export const EDITOR_FONTS: Array<IEditorFont> = [
    {key: 'sans', label: 'Sans-serif (Roboto)', fontFamily: '"Roboto", Helvetica, Arial, sans-serif'},
    {
        key: 'serif',
        label: 'Serif (Merriweather)',
        fontFamily: '"Merriweather", Georgia, "Times New Roman", Times, serif',
    },
    {key: 'mono', label: 'Monospace (Roboto Mono)', fontFamily: '"Roboto Mono", "Consolas", "monaco", monospace'},
];

export const DEFAULT_THEME: IEditorTheme = {
    font: 'sans',
    theme: 'default',
    headline: 'medium',
    abstract: 'medium',
    body: 'medium',
};

/**
 * authoring-react used to save the background colour instead of the theme key.
 */
const LEGACY_THEME_COLORS: {[color: string]: IEditorColorThemeKey} = {
    '#ffffff': 'default',
    '#1b1e19': 'dark',
    '#06356a': 'blue',
    '#00ced1': 'turquoise',
    '#959f60': 'military',
    '#efe9c5': 'natural',
};

const FONT_SIZES: Array<IFontSizeOption> = ['small', 'medium', 'large'];

function getFontSize(value: unknown, fallback: IFontSizeOption): IFontSizeOption {
    return FONT_SIZES.find((size) => size === value) ?? fallback;
}

/**
 * Reads a saved theme in either the current shape or the colour-based shape
 * authoring-react used to save, and fills in defaults for anything missing.
 */
export function normalizeEditorTheme(value: unknown): IEditorTheme {
    const saved: {[key: string]: unknown} = typeof value === 'object' && value != null ? {...value} : {};
    const savedTheme = typeof saved.theme === 'string' ? saved.theme : '';

    const theme: IEditorColorThemeKey =
        EDITOR_COLOR_THEMES.find(({key}) => key === savedTheme)?.key
        ?? LEGACY_THEME_COLORS[savedTheme.toLowerCase()]
        ?? DEFAULT_THEME.theme;

    const font: IEditorFontKey =
        EDITOR_FONTS.find(({key}) => key === saved.font)?.key
        ?? EDITOR_FONTS.find(({fontFamily}) => fontFamily === saved.fontFamily)?.key
        ?? DEFAULT_THEME.font;

    return {
        theme,
        font,
        headline: getFontSize(saved.headline, DEFAULT_THEME.headline),
        abstract: getFontSize(saved.abstract, DEFAULT_THEME.abstract),
        body: getFontSize(saved.body, DEFAULT_THEME.body),
    };
}

export function getEditorThemeLabel(theme: IEditorColorThemeKey): string {
    switch (theme) {
        case 'default':
            return gettext('Default');
        case 'light':
            return gettext('Light');
        case 'dark':
            return gettext('Dark');
        case 'blue':
            return gettext('Blue');
        case 'turquoise':
            return gettext('Turquoise');
        case 'military':
            return gettext('Military');
        case 'natural':
            return gettext('Natural');
    }
}

export function getEditorThemeDataTheme(theme: IEditorColorThemeKey): 'light-ui' | 'dark-ui' | undefined {
    return EDITOR_COLOR_THEMES.find(({key}) => key === theme)?.dataTheme;
}

export function getEditorFontFamily(font: IEditorFontKey): string {
    return (EDITOR_FONTS.find(({key}) => key === font) ?? EDITOR_FONTS[0]).fontFamily;
}
