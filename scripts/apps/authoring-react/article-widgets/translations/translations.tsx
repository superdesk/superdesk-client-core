import React from 'react';
import {RelativeDate} from 'core/datetime/relativeDate';
import {state as State} from 'apps/search/components/fields/state';
import {IArticleSideWidget, IArticleSideWidgetComponentType} from 'superdesk-api';
import {gettext} from 'core/utils';
import {openArticle} from 'core/get-superdesk-api-implementation';
import {AuthoringWidgetLayout} from 'apps/dashboard/widget-layout';
import {AuthoringWidgetHeading} from 'apps/dashboard/widget-heading';
import {Card} from 'core/ui/components/Card';
import {Spacer, SpacerBlock} from 'core/ui/components/Spacer';
import {Label} from 'superdesk-ui-framework';
import {EmptyState} from 'superdesk-ui-framework/react';
import {TranslationsBody} from './TranslationsBody';
import {TRANSLATIONS_WIDGET_ID} from './constants';

const getLabel = () => gettext('Translations');

class Translations extends React.Component<IArticleSideWidgetComponentType> {
    render() {
        return (
            <AuthoringWidgetLayout
                bodyClassName="authoring-widget__body"
                header={(
                    <AuthoringWidgetHeading
                        widgetId={TRANSLATIONS_WIDGET_ID}
                        widgetName={getLabel()}
                        editMode={false}
                    />
                )}
                body={(
                    <TranslationsBody
                        initialState={this.props.initialState}
                        item={this.props.article}
                        emptyTemplate={() => (
                            <EmptyState
                                title={gettext('There are no translations')}
                                size="small"
                            />
                        )}
                        wrapperTemplate={
                            ({children}) => (
                                <Spacer v gap="16" justifyContent="start" data-test-id="translations-widget">
                                    {children}
                                </Spacer>
                            )
                        }
                        translationTemplate={({translation, getTranslatedFromLanguage}) => (
                            <Card key={translation._id}>
                                <div
                                    onClick={() => openArticle(translation._id, 'edit')}
                                    data-test-id="translation-item"
                                    data-test-value={translation.language}
                                >
                                    <div>
                                        <Spacer h gap="4" justifyContent="space-between" noWrap>
                                            <span className="label">{translation.language}</span>
                                            <span className="sd-overflow-ellipsis sd-list-item--element-grow">
                                                {translation.headline}
                                            </span>
                                            <span style={{whiteSpace: 'nowrap'}}>
                                                <RelativeDate datetime={translation.versioncreated} />
                                            </span>
                                        </Spacer>
                                        <SpacerBlock v gap="8" />
                                        <Spacer h gap="4" justifyContent="space-between" noWrap>
                                            <div>
                                                {
                                                    translation.translated_from == null
                                                        ? (
                                                            <Label
                                                                style="hollow"
                                                                color="blue--400"
                                                                text={gettext('Original')}
                                                            />
                                                        )
                                                        : (
                                                            <div className="flex-row sibling-spacer-4">
                                                                <span>{gettext('Translated from')}</span>
                                                                <Label
                                                                    text={getTranslatedFromLanguage()}
                                                                    style="hollow"
                                                                    color="yellow-600"
                                                                />
                                                            </div>
                                                        )
                                                }
                                            </div>
                                            <div>
                                                <State
                                                    item={translation}
                                                />
                                            </div>
                                        </Spacer>
                                    </div>
                                </div>
                            </Card>
                        )}
                    />
                )}
            />
        );
    }
}

export function getTranslationsWidget() {
    const metadataWidget: IArticleSideWidget = {
        _id: TRANSLATIONS_WIDGET_ID,
        label: getLabel(),
        order: 7,
        icon: 'web',
        component: Translations,
    };

    return metadataWidget;
}
