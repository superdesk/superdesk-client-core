import _ from 'lodash';
import {isPublished} from 'apps/archive/utils';
import {assertNever} from 'core/helpers/typescript-helpers';
import {AuthoringWorkspaceService} from 'apps/authoring/authoring/services/AuthoringWorkspaceService';
import ng from 'core/services/ng';
import {IArticle, IBaseRestApiResponse} from 'superdesk-api';
import {gettext} from 'core/utils';

HistoryController.$inject = [
    '$scope',
    'desks',
    'api',
    'highlightsService',
    '$q',
    'archiveService',
    'authoringWorkspace',
];

export type PublishType = 'publish' | 'kill' | 'correct' | 'takedown' | 'resend' | 'unpublish';

export function isPublishType(x: unknown): x is PublishType {
    return x === 'publish'
        || x === 'kill'
        || x === 'correct'
        || x === 'takedown'
        || x === 'resend'
        || x === 'unpublish';
}

/**
 * @ngdoc method
 * @name HistoryController#processVersion
 * @param {object} version - a version of a story
 * @description parses the version object
 */
const processVersion = (version) => ({
    version: version._current_version,
    displayName: version.creator,
    isPublished: isPublished(version, false),
    operation: version.operation,
    item_id: version._id,
});

/**
 * @ngdoc method
 * @name HistoryController#processLegalHistoryItem
 * @param {object} h - a legal history item of a story
 * @description parses the legal history item object
 */
const processLegalHistoryItem = (h) => {
    h.displayName = h.user_id ? h.user_id : 'System';
    h.desk = _.get(h, 'update.task.desk');
    h.stage = _.get(h, 'update.task.stage');
    h.isPublished = ['publish', 'correct', 'kill', 'resend', 'takedown'].includes(h.operation);
    h.fieldsUpdated = h.update ? Object.keys(h.update).join(', ') : null;
    h.aiDescription = getAIDescription(h.ai);
};

/**
 * @ngdoc method
 * @name HistoryController#processHistoryItem
 * @param {object} h - a history item of a story
 * @description parses the history item object
 */
const processHistoryItem = (h) => {
    const desks = ng.get('desks');

    let historyDesk = _.get(h, 'update.task.desk');
    let historyStage = _.get(h, 'update.task.stage');

    h.displayName = h.user_id ? desks.userLookup[h.user_id].display_name : 'System';
    h.desk = historyDesk ? desks.deskLookup[historyDesk].name : null;
    h.stage = historyStage ? desks.stageLookup[historyStage].name : null;
    h.isPublished = ['publish', 'correct', 'kill', 'resend', 'takedown'].includes(h.operation);
    h.fieldsUpdated = h.update ? Object.keys(h.update).join(', ') : null;
    h.aiDescription = getAIDescription(h.ai);
};

/**
 * @ngdoc method
 * @name HistoryController#getHistory
 * @param {object} item - story
 * @description creates the queries for getting history items
 */
const getHistory = (item) => {
    const api = ng.get('api');

    const criteria = {
        where: {item_id: item._id},
        max_results: 200,
        sort: '[(\'_created\', 1)]',
    };

    if (item._type === 'legal_archive') {
        return api.query('legal_archive_history', criteria)
            .then((historyItems) => {
                historyItems._items.map(processLegalHistoryItem);
                return historyItems._items;
            });
    }

    return api.query('archive_history', criteria)
        .then((historyItems) => {
            historyItems._items.map(processHistoryItem);
            return historyItems._items;
        });
};

/** Set by the server when AI made or was used for the change */
export interface IHistoryAI {
    kind: 'agent_edit' | 'action_run';
    event_id?: string | null;

    /** Where the AI use came from: the AI widget in authoring, the MCP server or another API client */
    source?: 'authoring' | 'mcp' | 'api' | null;

    // agent edits, and an AI answer reported through an agent
    agent?: string | null;
    tool?: string | null;
    client?: string | null;

    // agent edits: the model driving the agent; AI answers: the model that wrote the answer
    model?: string | null;

    // AI answers
    action_name?: string | null;
    outcome?: string | null;
    user_action?: string | null;
}

export function getAISourceLabel(source: IHistoryAI['source']): string | null {
    switch (source) {
        case 'authoring':
            return gettext('UI');
        case 'mcp':
            return gettext('MCP');
        case 'api':
            return gettext('API');
        default:
            return null;
    }
}

/**
 * A line saying how AI took part in a history entry, `null` when it did not. Always in the same order,
 * leaving out what is not known: what was done, the model, where it came from (and which app), e.g.
 * "AI: Headline ideas · gpt-4o-mini · via MCP (Claude Desktop)".
 */
export function getAIDescription(ai: IHistoryAI | null | undefined): string | null {
    if (ai == null || (ai.kind !== 'action_run' && ai.agent == null)) {
        return null;
    }

    const what = ai.kind === 'action_run'
        ? ai.action_name ?? gettext('AI action')
        : ai.tool ?? ai.agent;
    const source = getAISourceLabel(ai.source);
    let via: string | null = null;

    if (source != null) {
        via = ai.client
            ? gettext('via {{source}} ({{client}})', {source, client: ai.client})
            : gettext('via {{source}}', {source});
    } else if (ai.client) {
        via = gettext('via {{client}}', {client: ai.client});
    }

    return [gettext('AI: {{what}}', {what}), ai.model, via].filter((part) => part).join(' · ');
}

export interface IHistoryItem extends IBaseRestApiResponse {
    item_id?: string;
    operation?: string;
    ai?: IHistoryAI | null;
    aiDescription?: string | null;
    desk?: string; // desk display name
    stage?: string; // stage display name
    displayName?: string; // user display name
    fieldsUpdated?: string;
    version?: number;
    update?: {
        operation?: string;
        duplicate_id?: string;
        highlight_id?: string;
        linked_to?: string;
        rewrite_of?: string;
        rewritten_by?: string;
        highlight_name?: string;
        state?: any;
        desk_id: string;
    };
}

export function getHistoryItems(item: IArticle): Promise<Array<IHistoryItem>> {
    let historyItemsResult = [];
    const archiveService = ng.get('archiveService');
    const desks = ng.get('desks');

    return new Promise((resolve, reject) => {
        getHistory(item)
            .then((historyItems) => {
                let historyVersion = historyItems.length && historyItems[0].version || 200;

                const waitForVersions = new Promise<void>((resolveVersions) => {
                    if (!historyItems.length || historyItems[0].version > 1) {
                        // no or partial history so get versions
                        archiveService.getVersions(item, desks, 'operations').then((versions) => {
                            let processedVersions = versions.map(processVersion);

                            // use versions where version number is less than the history
                            historyItemsResult = _.filter(processedVersions, (v) => v.version < historyVersion);

                            // if there's any history items then merge them
                            if (historyItems.length) {
                                historyItemsResult = historyItemsResult.concat(historyItems);
                            }

                            resolveVersions();
                        });
                    } else {
                        historyItemsResult = historyItems;
                        resolveVersions();
                    }
                });

                waitForVersions.then(() => {
                    // Filter out item_lock and item_unlock history entries
                    if (historyItemsResult && historyItemsResult.length > 0) {
                        historyItemsResult = historyItemsResult.filter(
                            (entry) => !entry.operation || ['item_lock', 'item_unlock'].indexOf(entry.operation) < 0,
                        );
                    }

                    resolve(historyItemsResult);
                });
            })
            .catch(() => {
                reject(null);
            });
    });
}

export function getOperationLabel(operation: PublishType, state: string): string {
    switch (operation) {
        case 'publish':
            return state === 'scheduled' ? gettext('Scheduled by') : gettext('Published by');
        case 'correct':
            return gettext('Corrected by');
        case 'kill':
            return gettext('Killed by');
        case 'takedown':
            return gettext('Recalled by');
        case 'resend':
            return gettext('Resent by');
        case 'unpublish':
            return gettext('Unpublished by');
        default:
            assertNever(operation);
    }
}

/**
 * @ngdoc controller
 * @module superdesk.apps.authoring.versioning.history
 * @name HistoryController
 * @requires $scope
 * @requires desks
 * @requires api
 * @requires highlightsService
 * @requires $q
 * @requires archiveService
 * @requires authoringWorkspace
 * @description Retrieves the history items for a given story,
 * merges with versions if need be.
 */
export function HistoryController(
    $scope,
    desks,
    api,
    highlightsService,
    $q,
    archiveService,
    authoringWorkspace: AuthoringWorkspaceService,
) {
    $scope.highlightsById = {};
    $scope.historyItems = null;

    // add to scope so it can be mocked in unit tests
    $scope.getHistoryItems = getHistoryItems;

    /**
     * @ngdoc method
     * @name HistoryController#fetchHistory
     * @description locates history items for the story. If history items do not exist or
     * they don't start from version 1 then uses versions to fill the gap
     */
    const fetchHistory = () => {
        initializeServices().then(() => {
            $scope.getHistoryItems($scope.item).then((result) => {
                $scope.historyItems = result;
                $scope.$applyAsync();
            });
        });
    };

    /**
     * @ngdoc method
     * @name HistoryController#open
     * @param {string} id - story id.
     * @description Opens the story by given id in view mode
     */
    $scope.open = (id) => {
        authoringWorkspace.edit({_id: id}, 'view');
    };

    /**
     * @ngdoc method
     * @name HistoryController#initializeServices
     * @description initializes the desks and hightlight services
     */
    const initializeServices = () => {
        let promises = [];

        promises.push(desks.initialize().then(() => {
            $scope.deskLookup = desks.deskLookup;
        }));

        promises.push(highlightsService.get().then((result) => {
            $scope.highlightsById = {};

            result._items.forEach((item) => {
                $scope.highlightsById[item._id] = item;
            });
        }));

        return $q.all(promises);
    };

    $scope.$watchGroup(['item._id', 'item._latest_version'], fetchHistory);

    $scope.getOperationLabel = getOperationLabel;
}
