import React from 'react';
import {RelativeDate} from 'core/datetime/relativeDate';
import {state as State} from 'apps/search/components/fields/state';
import {IArticleSideWidget, IArticleSideWidgetComponentType} from 'superdesk-api';
import {gettext} from 'core/utils';
import {openArticle} from 'core/get-superdesk-api-implementation';
import {AuthoringWidgetLayout} from 'apps/dashboard/widget-layout';
import {AuthoringWidgetHeading} from 'apps/dashboard/widget-heading';
import {Label} from 'superdesk-ui-framework';
import {EmptyState, BoxedList, BoxedListItem, BoxedListContentRow} from 'superdesk-ui-framework/react';
import {TranslationsBody} from './TranslationsBody';
import {TRANSLATIONS_WIDGET_ID} from './constants';

const getLabel = () => gettext('Translations');

interface IState {
    // null until TranslationsBody has loaded them
    hasTranslations: boolean | null;
}

class Translations extends React.Component<IArticleSideWidgetComponentType, IState> {
    constructor(props: IArticleSideWidgetComponentType) {
        super(props);

        this.state = {hasTranslations: null};
    }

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
                        onLoad={(translations) => {
                            this.setState({hasTranslations: translations.length > 0});
                        }}
                        wrapperTemplate={
                            ({children}) => (
                                <BoxedList density="comfortable" data-test-id="translations-widget">
                                    {children}
                                </BoxedList>
                            )
                        }
                        translationTemplate={({translation, getTranslatedFromLanguage}) => (
                            <BoxedListItem
                                key={translation._id}
                                clickable
                                onClick={() => openArticle(translation._id, 'edit')}
                                data-test-id="translation-item"
                                data-test-value={translation.language}
                            >
                                <BoxedListContentRow>
                                    <div className="d-flex flex-1 items-center justify-between gap-0-5">
                                        <span className="label">{translation.language}</span>
                                        <span className="sd-overflow-ellipsis sd-list-item--element-grow">
                                            {translation.headline}
                                        </span>
                                        <span className="text-nowrap">
                                            <RelativeDate datetime={translation.versioncreated} />
                                        </span>
                                    </div>
                                </BoxedListContentRow>

                                <BoxedListContentRow>
                                    <div className="d-flex flex-1 items-center justify-between gap-0-5">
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
                                                    <div className="d-flex items-center gap-0-5">
                                                        <span>{gettext('Translated from')}</span>
                                                        <Label
                                                            text={getTranslatedFromLanguage()}
                                                            style="hollow"
                                                            color="yellow-600"
                                                        />
                                                    </div>
                                                )
                                        }

                                        <State item={translation} />
                                    </div>
                                </BoxedListContentRow>
                            </BoxedListItem>
                        )}
                    />
                )}
                empty={this.state.hasTranslations === false ? (
                    <EmptyState
                        title={gettext('No translations yet')}
                        illustration="3"
                    />
                ) : undefined}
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
