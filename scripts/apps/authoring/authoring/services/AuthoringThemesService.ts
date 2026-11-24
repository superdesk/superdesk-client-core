import {
    EDITOR_COLOR_THEMES,
    EDITOR_FONTS,
    IEditorTheme,
    getEditorThemeDataTheme,
    normalizeEditorTheme,
} from '../editor-themes';

export var PREFERENCES_KEY = 'editor:theme';

AuthoringThemesService.$inject = ['preferencesService'];
export function AuthoringThemesService(preferencesService) {
    var service: any = {};

    service.availableThemes = {
        fonts: EDITOR_FONTS,
        colors: EDITOR_COLOR_THEMES,
        sizes: [
            {
                label: 'S',
                key: 'small',
            },
            {
                label: 'M',
                key: 'medium',
            },
            {
                label: 'L',
                key: 'large',
            },
        ],
    };

    service.getDataTheme = getEditorThemeDataTheme;

    service.get = function(key): Promise<IEditorTheme> {
        return preferencesService.get().then((result) => {
            const saved = result[PREFERENCES_KEY]?.[key];

            try {
                return normalizeEditorTheme(typeof saved === 'string' ? JSON.parse(saved) : saved);
            } catch (e) {
                return normalizeEditorTheme(null);
            }
        });
    };

    service.save = function(key: string, theme: IEditorTheme) {
        return preferencesService.get().then((result) => {
            result[PREFERENCES_KEY][key] = JSON.stringify(normalizeEditorTheme(theme));
            return preferencesService.update(result);
        });
    };

    service.saveBoth = function(payload: {default: IEditorTheme; proofreading: IEditorTheme}): Promise<any> {
        return preferencesService.get().then((result) => {
            result[PREFERENCES_KEY]['theme'] = JSON.stringify(normalizeEditorTheme(payload.default));
            result[PREFERENCES_KEY]['proofreadTheme'] = JSON.stringify(normalizeEditorTheme(payload.proofreading));
            return preferencesService.update(result);
        });
    };

    return service;
}
