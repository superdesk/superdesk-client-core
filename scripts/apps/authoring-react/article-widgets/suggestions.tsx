/* eslint-disable react/no-multi-comp */

import React from 'react';
import {IArticleSideWidget, IUser, IEditor3ValueOperational, IArticleSideWidgetComponentType} from 'superdesk-api';
import {gettext} from 'core/utils';
import {AuthoringWidgetHeading} from 'apps/dashboard/widget-heading';
import {AuthoringWidgetLayout} from 'apps/dashboard/widget-layout';
import {
    EmptyState,
    Label,
    BoxedList,
    BoxedListItem,
    BoxedListContentRow,
} from 'superdesk-ui-framework/react';
import {getCustomEditor3Data} from 'core/editor3/helpers/editor3CustomData';
import {store} from 'core/data';
import {UserAvatar} from 'apps/users/components/UserAvatar';
import {TimeElem} from 'apps/search/components';
import {getLocalizedTypeText} from 'apps/authoring/track-changes/suggestions';

// Can't call `gettext` in the top level
const getLabel = () => gettext('Suggestions');
const SUGGESTIONS_WIDGET_ID = 'suggestions';

interface ISuggestion {
    resolutionInfo: {
        accepted: boolean;
        date: string;
        resolverUserId: IUser['_id'];
    };

    suggestionInfo: {
        author: IUser['_id'];
        date: string;
        selection: {}; // serialized SelectionState
        styleName: string;
        suggestionText: string;
        type: string;
        blockType?: string;
        link?: { // only for link suggestions
            href: string;
        }
    };

    suggestionText: string;
    oldText?: string; // used with replace suggestion
}

class Suggestion extends React.PureComponent<{suggestion: ISuggestion}> {
    render() {
        const {suggestionInfo, suggestionText, oldText, resolutionInfo} = this.props.suggestion;
        const suggestionAuthor =
            store.getState().entities.users[suggestionInfo.author];
        const suggestionResolver =
            store.getState().entities.users[resolutionInfo.resolverUserId];

        return (
            <BoxedListItem media={<UserAvatar user={suggestionAuthor} />}>
                <BoxedListContentRow>
                    <div className="d-flex flex-1 items-start justify-between gap-1">
                        <div>
                            <strong>{suggestionAuthor.display_name}</strong>:

                            <div>
                                <TimeElem date={suggestionInfo.date} />
                            </div>
                        </div>

                        {
                            resolutionInfo.accepted
                                ? (<Label text={gettext('Accepted')} type="success" />)
                                : (<Label text={gettext('Rejected')} type="alert" />)
                        }
                    </div>
                </BoxedListContentRow>

                <BoxedListContentRow>
                    {
                        suggestionInfo.type === 'REPLACE_SUGGESTION'
                            ? (
                                <span
                                    dangerouslySetInnerHTML={{
                                        __html: gettext(
                                            'Replace {{x}} with {{y}}',
                                            {
                                                x: `<strong>&quot;${oldText}&quot;</strong>`,
                                                y: `<strong>&quot;${suggestionText}&quot;</strong>`,
                                            },
                                        ),
                                    }}
                                />
                            )
                            : (
                                <strong>
                                    {
                                        getLocalizedTypeText(
                                            suggestionInfo.type,
                                            suggestionInfo.blockType,
                                        )
                                    }
                                    :&nbsp;

                                    <span>&quot;{suggestionText}&quot;</span>

                                    {
                                        suggestionInfo.type === 'ADD_LINK_SUGGESTION' && (
                                            <span>
                                                &nbsp;{suggestionInfo.link.href}
                                            </span>
                                        )
                                    }
                                </strong>
                            )
                    }
                </BoxedListContentRow>

                <BoxedListContentRow>
                    <div>
                        {
                            resolutionInfo.accepted
                                ? gettext('Accepted by {{user}}', {user: suggestionResolver.display_name})
                                : gettext('Rejected by {{user}}', {user: suggestionResolver.display_name})
                        }

                        &nbsp;

                        <TimeElem date={resolutionInfo.date} />
                    </div>
                </BoxedListContentRow>
            </BoxedListItem>
        );
    }
}

class SuggestionsWidget extends React.PureComponent<IArticleSideWidgetComponentType> {
    constructor(props: IArticleSideWidgetComponentType) {
        super(props);

        this.getEditor3Fields = this.getEditor3Fields.bind(this);
        this.getResolvedSuggestions = this.getResolvedSuggestions.bind(this);
    }

    getEditor3Fields() {
        const {contentProfile} = this.props;
        const allFields = contentProfile.header.merge(contentProfile.content);

        return allFields.filter((field) => field.fieldType === 'editor3').toArray();
    }

    getResolvedSuggestions() {
        const {fieldsData} = this.props;

        return this.getEditor3Fields().map((field) => {
            const value = fieldsData.get(field.id) as IEditor3ValueOperational;

            return {
                fieldId: field.id,
                suggestions: (getCustomEditor3Data(
                    value.contentState,
                    'RESOLVED_SUGGESTIONS_HISTORY',
                ) ?? []) as Array<ISuggestion>,
            };
        }).filter(({suggestions}) => suggestions.length > 0);
    }

    render() {
        const {contentProfile} = this.props;
        const allFields = contentProfile.header.merge(contentProfile.content);
        const resolvedSuggestions = this.getResolvedSuggestions();

        const widgetBody: JSX.Element = resolvedSuggestions.length > 0
            ? (
                <div>
                    {
                        resolvedSuggestions.map(({fieldId, suggestions}, i) => {
                            return (
                                <div key={i}>
                                    <div className="field-label--base mb-1">
                                        {allFields.get(fieldId).name}
                                    </div>

                                    <BoxedList>
                                        {
                                            suggestions.map((suggestion, j) => (
                                                <Suggestion
                                                    key={j}
                                                    suggestion={suggestion}
                                                />
                                            ))
                                        }
                                    </BoxedList>
                                </div>
                            );
                        })
                    }
                </div>
            )
            // the layout shows `empty` instead
            : <React.Fragment />;

        return (
            <AuthoringWidgetLayout
                bodyClassName="authoring-widget__body"
                header={(
                    <AuthoringWidgetHeading
                        widgetId={SUGGESTIONS_WIDGET_ID}
                        widgetName={getLabel()}
                        editMode={false}
                    />
                )}
                body={widgetBody}
                empty={resolvedSuggestions.length > 0 ? undefined : (
                    <EmptyState
                        title={gettext('There are no resolved suggestions')}
                        illustration="3"
                    />
                )}
            />
        );
    }
}

export function getSuggestionsWidget() {
    const metadataWidget: IArticleSideWidget = {
        _id: SUGGESTIONS_WIDGET_ID,
        label: getLabel(),
        order: 10,
        icon: 'suggestion',
        component: SuggestionsWidget,
        isAllowed: (item) => item._type !== 'legal_archive' && item._type !== 'archived',
    };

    return metadataWidget;
}
