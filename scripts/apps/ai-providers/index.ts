angular.module('superdesk.apps.ai-providers', [])
    .config(['$routeProvider', ($routeProvider) => {
        // The providers moved from the settings to AI Studio, and links to the old page still exist
        $routeProvider.when('/settings/ai-providers', {redirectTo: '/ai-studio/providers'});
    }]);
