import {reactToAngular1} from 'superdesk-ui-framework';
import {gettext} from 'core/utils';
import {getAiStudioPagePath} from './components/ai-studio-tabs';
import {EditorialActionsPage} from './components/editorial-actions-page';
import {AiStudioProvidersPage} from './components/providers-page';

const AI_STUDIO_PATH = '/ai-studio';
const EDITORIAL_ACTIONS_PATH = getAiStudioPagePath('editorial-actions');

const styles = 'display: flex; height: 100%;';

angular.module('superdesk.apps.ai-studio', [])
    .component('sdAiStudioEditorialActions', reactToAngular1(EditorialActionsPage, [], [], styles))
    .component('sdAiStudioProviders', reactToAngular1(AiStudioProvidersPage, [], [], styles))
    .config(['superdeskProvider', '$routeProvider', (superdeskProvider, $routeProvider) => {
        // Each AI Studio page gets its own path under /ai-studio, which opens the first one
        $routeProvider.when(AI_STUDIO_PATH, {redirectTo: EDITORIAL_ACTIONS_PATH});

        superdeskProvider
            .activity(EDITORIAL_ACTIONS_PATH, {
                label: gettext('AI Studio'),
                template: require('./views/editorial-actions.html'),
                category: superdeskProvider.MENU_MAIN,
                // Keeps the menu entry active on every tab
                href: AI_STUDIO_PATH,
                adminTools: true,
                privileges: {ai_studio: 1},
            })
            .activity(getAiStudioPagePath('providers'), {
                label: gettext('AI Studio'),
                template: require('./views/providers.html'),
                privileges: {ai_studio: 1},
            });
    }]);
