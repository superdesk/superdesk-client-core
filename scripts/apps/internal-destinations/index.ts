import {reactToAngular1} from 'superdesk-ui-framework';
import {coreMenuGroups} from 'core/activity/activity';
import {gettext} from 'core/utils';
import {InternalDestinations} from './InternalDestinations';

// Takes the remainder of the page column beside the fixed-height .sd-page__header, rather
// than hardcoding that header's height. min-height keeps the list's own scrolling working.
const styles = 'display: flex; flex: 1; min-height: 0';

angular.module('superdesk.apps.internal-destinations', [])
    .component('sdInternalDestinations', reactToAngular1(InternalDestinations, [], [], styles))
    .config(['superdeskProvider', (superdeskProvider) => {
        superdeskProvider
            .activity('/settings/internal-destinations', {
                label: gettext('Internal Destinations'),
                template: require('./views/settings.html'),
                controllerAs: 'dest',
                category: superdeskProvider.MENU_SETTINGS,
                settings_menu_group: coreMenuGroups.CONTENT_FLOW,
                privileges: {internal_destinations: 1},
            });
    }]);
