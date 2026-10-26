/**
 * The application theme a user can pick. `system` follows the operating system's
 * light or dark appearance, including changes made while Superdesk is open.
 */
export type IUiThemePreference = 'light-ui' | 'dark-ui' | 'system';

export const DEFAULT_UI_THEME: IUiThemePreference = 'light-ui';

const darkSchemeQuery = '(prefers-color-scheme: dark)';

let currentPreference: IUiThemePreference | null = null;
let listeningToSystem = false;

function resolveTheme(preference: IUiThemePreference): string {
    if (preference === 'system') {
        return window.matchMedia(darkSchemeQuery).matches ? 'dark-ui' : 'light-ui';
    }

    return preference;
}

function applyTheme() {
    if (currentPreference != null) {
        document.body.setAttribute('data-theme', resolveTheme(currentPreference));
    }
}

/**
 * Sets `data-theme` on body from the user's preference. Every place that changes
 * the application theme goes through here, so a `system` preference keeps following
 * the operating system until another theme is picked.
 */
export function applyUiTheme(preference: IUiThemePreference) {
    currentPreference = preference;
    applyTheme();

    if (!listeningToSystem) {
        listeningToSystem = true;

        window.matchMedia(darkSchemeQuery).addEventListener('change', () => {
            if (currentPreference === 'system') {
                applyTheme();
            }
        });
    }
}
