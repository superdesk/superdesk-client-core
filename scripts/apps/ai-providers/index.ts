angular.module('superdesk.apps.ai-providers', [])
    .config(['$routeProvider', ($routeProvider) => {
        // Old links to the settings page still exist
        $routeProvider.when('/settings/ai-providers', {redirectTo: '/ai-studio/providers'});
    }]);
