import React from 'react';
import {gettext} from 'core/utils';
import {
    IArticle,
    IArticleSideWidget,
    IArticleSideWidgetComponentType,
    IRestApiResponse,
} from 'superdesk-api';
import {httpRequestJsonLocal} from 'core/helpers/network';
import {openArticle} from 'core/get-superdesk-api-implementation';
import {AuthoringWidgetHeading} from 'apps/dashboard/widget-heading';
import {AuthoringWidgetLayout} from 'apps/dashboard/widget-layout';
import {
    BoxedList,
    BoxedListItem,
    EmptyState,
    Icon,
    IconButton,
    Loader,
    NoResults,
    Text,
} from 'superdesk-ui-framework/react';
import {Spacer} from 'core/ui/components/Spacer';
import {DateTime} from 'core/ui/components/DateTime';

interface IState {
    packages: Array<IArticle> | null | 'no-packages' | 'failed-to-load';
}

const getLabel = () => gettext('Packages');

function openPackage(packageItem: IArticle): void {
    if (packageItem._type === 'published') {
        openArticle(packageItem._id, 'view');
    } else {
        openArticle(packageItem._id, 'edit');
    }
}

const PACKAGES_WIDGET_ID = 'packages';

class PackagesWidget extends React.Component<IArticleSideWidgetComponentType, IState> {
    constructor(props) {
        super(props);

        this.state = {
            packages: null,
        };
    }

    componentDidMount(): void {
        this.fetchPackages();
    }

    fetchPackages(): void {
        const filter: Array<string> = (this.props.article.linked_in_packages ?? []).map((x) => x.package);

        httpRequestJsonLocal<IRestApiResponse<IArticle>>({
            method: 'GET',
            path: '/search',
            urlParams: {
                repo: 'archive,published',
                source: {
                    'query': {
                        'filtered': {
                            'filter': {
                                'and': [{
                                    'terms': {'guid': filter},
                                }],
                            },
                        },
                    },
                    'sort': [{'versioncreated': 'desc'}],
                },
            },
        }).then((res) => {
            this.setState({
                packages: res._items.length > 0 ? res._items : 'no-packages',
            });
        }).catch(() => {
            this.setState({packages: 'failed-to-load'});
        });
    }

    renderBody(): JSX.Element {
        const {packages} = this.state;

        if (packages == null) {
            return <Loader overlay />;
        }

        if (packages === 'failed-to-load') {
            return (
                <div data-test-id="packages-load-error">
                    <NoResults text={gettext('Packages could not be loaded.')} />
                </div>
            );
        }

        if (packages === 'no-packages') {
            // the layout shows `empty` instead
            return <React.Fragment />;
        }

        return (
            <BoxedList>
                {
                    packages.map((packageItem) => (
                        <BoxedListItem key={packageItem._id}>
                            <Spacer h gap="16" noWrap data-test-id="packages-list-item">
                                <Icon name="package" size="big" />
                                <Spacer v gap="4">
                                    <DateTime dateTime={packageItem.versioncreated} />
                                    <Text>
                                        {packageItem.headline || packageItem.slugline}
                                    </Text>
                                </Spacer>
                                <IconButton
                                    ariaValue={gettext('Open package')}
                                    icon="pencil"
                                    onClick={() => openPackage(packageItem)}
                                />
                            </Spacer>
                        </BoxedListItem>
                    ))
                }
            </BoxedList>
        );
    }

    render(): JSX.Element {
        const {packages} = this.state;

        return (
            <AuthoringWidgetLayout
                bodyClassName="authoring-widget__body"
                header={(
                    <AuthoringWidgetHeading
                        widgetId={PACKAGES_WIDGET_ID}
                        widgetName={getLabel()}
                        editMode={false}
                    />
                )}
                body={this.renderBody()}
                empty={packages === 'no-packages' ? (
                    <EmptyState
                        title={gettext('Article is not linked to any packages')}
                        illustration="3"
                    />
                ) : undefined}
            />
        );
    }
}

export function getPackagesWidget() {
    const metadataWidget: IArticleSideWidget = {
        _id: PACKAGES_WIDGET_ID,
        label: getLabel(),
        order: 5,
        icon: 'package',
        component: PackagesWidget,
    };

    return metadataWidget;
}
