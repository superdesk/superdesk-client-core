import React from 'react';
import {uniq} from 'lodash';
import {
    IArticle,
    IExtensionActivationResult,
    IRestApiResponse,
    IDesk,
    IStage,
    IArticleSideWidgetComponentType,
} from 'superdesk-api';
import {gettext, getArticleLabel} from 'core/utils';
import {httpRequestJsonLocal} from 'core/helpers/network';
import {TimeElem} from 'apps/search/components';
import {store} from 'core/data';
import {StatusInfo} from 'apps/search/components/fields/state';
import {
    Button,
    ToggleBox,
    BoxedList,
    BoxedListItem,
    BoxedListContentRow,
} from 'superdesk-ui-framework/react';
import {notNullOrUndefined} from 'core/helpers/typescript-helpers';
import {Map} from 'immutable';
import {sdApi} from 'api';
import {dispatchInternalEvent} from 'core/internal-events';
import {omitFields} from '../../data-layer';
import {compareAuthoringEntities} from '../../compare-articles/compare-articles';
import {previewAuthoringEntity} from '../../preview-article-modal';
import {getArticleAdapter} from '../../article-adapter';
import {SelectFilterable} from 'core/ui/components/select-filterable';
import {isNewArticleVersion} from './is-new-article-version';

const loadingState: IState = {
    versions: 'loading',
    desks: Map(),
    stages: Map(),
    selectedForComparison: {from: null, to: null},
};

interface IState {
    versions: Array<IArticle> | 'loading';
    desks: Map<string, IDesk>;
    stages: Map<string, IStage>;
    selectedForComparison?: {from: IArticle; to: IArticle};
}

export class VersionsTab extends React.PureComponent<IArticleSideWidgetComponentType, IState> {
    constructor(props: IArticleSideWidgetComponentType) {
        super(props);

        this.state = loadingState;

        this.initialize = this.initialize.bind(this);
        this.revert = this.revert.bind(this);
        this.compareVersions = this.compareVersions.bind(this);
    }

    initialize() {
        Promise.all([
            httpRequestJsonLocal<IRestApiResponse<IArticle>>({
                method: 'GET',
                path: `/archive/${this.props.article._id}?version=all`,
            }),
            getArticleAdapter(),
        ]).then(([res, adapter]) => {
            const items = res._items.map((item) => adapter.toAuthoringReact(item));
            const itemsReversed = items.reverse();

            const deskIds = uniq(items.map((item) => item.task?.desk).filter(notNullOrUndefined));
            const stageIds = uniq(items.map((item) => item.task?.stage).filter(notNullOrUndefined));

            return Promise.all([
                httpRequestJsonLocal<IRestApiResponse<IDesk>>({
                    method: 'GET',
                    path: '/desks',
                    urlParams: {$in: deskIds}},
                ),
                httpRequestJsonLocal<IRestApiResponse<IStage>>({
                    method: 'GET',
                    path: '/stages',
                    urlParams: {$in: stageIds}},
                ),
            ]).then(([resDesks, resStages]) => {
                this.setState({
                    versions: itemsReversed,
                    desks: Map(resDesks._items.map((item) => [item._id, item])),
                    stages: Map(resStages._items.map((item) => [item._id, item])),
                    selectedForComparison: {
                        // an item with a single version has nothing to compare it against
                        from: itemsReversed[1] ?? null,
                        to: itemsReversed[0] ?? null,
                    },
                });
            });
        });
    }

    revert(version: IArticle) {
        this.props.handleUnsavedChanges().then(({_id, _etag}) => {
            httpRequestJsonLocal<IArticle>({
                method: 'PATCH',
                path: `/archive/${_id}`,
                payload: omitFields(version, true),
                headers: {
                    'If-Match': _etag,
                },
            }).then(() => {
                dispatchInternalEvent('dangerouslyForceReloadAuthoring', undefined);

                this.setState(loadingState);

                this.initialize();
            });
        });
    }

    compareVersions() {
        const {from, to} = this.state.selectedForComparison;

        compareAuthoringEntities({
            item1: {
                label: gettext('version {{n}}', {n: from._current_version}),
                entity: from,
            },
            item2: {
                label: gettext('version {{n}}', {n: to._current_version}),
                entity: to,
            },
            getLanguage: () => '',
            authoringStorage: this.props.authoringStorage,
            fieldsAdapter: this.props.fieldsAdapter,
            storageAdapter: this.props.storageAdapter,
        });
    }

    componentDidMount() {
        this.initialize();
    }

    componentDidUpdate(prevProps: IArticleSideWidgetComponentType) {
        if (isNewArticleVersion(prevProps.article, this.props.article)) {
            this.initialize();
        }
    }

    render() {
        if (this.state.versions === 'loading') {
            return null;
        }

        const {versions, desks, stages, selectedForComparison} = this.state;
        const {readOnly, contentProfile, fieldsData} = this.props;

        const userEntities =
            store.getState().entities.users;

        return (
            <div className="d-flex flex-col gap-1">
                <ToggleBox
                    variant="simple"
                    title={gettext('Compare versions')}
                    className="mb-1"
                    circledChevron
                    initiallyOpen
                    margin="none"
                >
                    <div className="d-flex items-center gap-1">
                        <div className="flex-1">
                            <SelectFilterable
                                items={versions}
                                value={this.state.selectedForComparison.from}
                                onChange={(val) => {
                                    this.setState({
                                        selectedForComparison: {
                                            ...this.state.selectedForComparison,
                                            from: val,
                                        },
                                    });
                                }}
                                getLabel={(item) => gettext('version: {{n}}', {n: item._current_version})}
                                required
                            />
                        </div>

                        <div className="flex-1">
                            <SelectFilterable
                                items={versions}
                                value={this.state.selectedForComparison.to}
                                onChange={(val) => {
                                    this.setState({
                                        selectedForComparison: {
                                            ...this.state.selectedForComparison,
                                            to: val,
                                        },
                                    });
                                }}
                                getLabel={(item) => gettext('version: {{n}}', {n: item._current_version})}
                                required
                            />
                        </div>
                    </div>

                    <div className="d-flex justify-end my-1">
                        <Button
                            text={gettext('Compare')}
                            disabled={selectedForComparison?.from == null
                                || selectedForComparison?.to == null
                                || selectedForComparison.from === selectedForComparison.to
                            }
                            onClick={() => {
                                this.compareVersions();
                            }}
                            type="secondary"
                        />
                    </div>
                </ToggleBox>

                <BoxedList>
                    {
                        versions.map((item, i) => {
                            const canRevert = i !== 0 && !readOnly && !sdApi.article.isPublished(item);

                            return (
                                <BoxedListItem
                                    key={i}
                                    footer={(
                                        <div
                                            className="d-flex gap-0-5 ms-auto"
                                            data-test-id="article-version-actions"
                                            data-test-value={String(item._current_version)}
                                        >
                                            <Button
                                                text={gettext('Preview')}
                                                onClick={() => {
                                                    previewAuthoringEntity(
                                                        item,
                                                        contentProfile,
                                                        fieldsData,
                                                        gettext('version {{n}}', {n: item._current_version}),
                                                    );
                                                }}
                                                style="hollow"
                                                size="small"
                                            />

                                            {
                                                canRevert && (
                                                    <Button
                                                        text={gettext('Revert')}
                                                        onClick={() => {
                                                            this.revert(item);
                                                        }}
                                                        style="hollow"
                                                        size="small"
                                                    />
                                                )
                                            }
                                        </div>
                                    )}
                                >
                                    <BoxedListContentRow>
                                        <div className="d-flex flex-1 justify-between gap-1">
                                            <TimeElem date={item._created} />
                                            <span>
                                                {
                                                    gettext('by {{user}}', {
                                                        user: userEntities[item.version_creator].display_name,
                                                    })
                                                }
                                            </span>
                                        </div>
                                    </BoxedListContentRow>

                                    <BoxedListContentRow>
                                        <strong>{getArticleLabel(item)}</strong>
                                    </BoxedListContentRow>

                                    {
                                        item.task.desk != null && (
                                            <BoxedListContentRow>
                                                <div className="d-flex flex-1 justify-between gap-1">
                                                    <span>{desks.get(item.task.desk).name}</span>
                                                    <span>{stages.get(item.task.stage).name}</span>
                                                </div>
                                            </BoxedListContentRow>
                                        )
                                    }

                                    <BoxedListContentRow>
                                        <div className="d-flex flex-1 justify-between items-center gap-1">
                                            <span>{gettext('version: {{n}}', {n: item._current_version})}</span>
                                            <StatusInfo item={item} clickable={false} />
                                        </div>
                                    </BoxedListContentRow>
                                </BoxedListItem>
                            );
                        })
                    }
                </BoxedList>
            </div>
        );
    }
}
