/* eslint-disable react/no-multi-comp */

import React from 'react';
import {IArticleSideWidget, IExtensionActivationResult, IArticle, IArticleSideWidgetComponentType} from 'superdesk-api';
import {gettext} from 'core/utils';
import {InlineCommentsWidget} from '../generic-widgets/inline-comments';

const INLINE_COMMENTS_WIDGET_ID = 'inline-comments';

// Can't call `gettext` in the top level
const getLabel = () => gettext('Inline comments');

class InlineCommentsWidgetWrapper extends React.PureComponent<IArticleSideWidgetComponentType> {
    render() {
        return (
            <InlineCommentsWidget<IArticle>
                widgetId={INLINE_COMMENTS_WIDGET_ID}
                entityId={this.props.article._id}
                readOnly={this.props.readOnly}
                contentProfile={this.props.contentProfile}
                fieldsData={this.props.fieldsData}
                authoringStorage={this.props.authoringStorage}
                fieldsAdapter={this.props.fieldsAdapter}
                storageAdapter={this.props.storageAdapter}
                onFieldsDataChange={this.props.onFieldsDataChange}
                handleUnsavedChanges={this.props.handleUnsavedChanges}
            />
        );
    }
}

export function getInlineCommentsWidget() {
    const metadataWidget: IArticleSideWidget = {
        _id: INLINE_COMMENTS_WIDGET_ID,
        label: getLabel(),
        order: 9,
        icon: 'comments',
        component: InlineCommentsWidgetWrapper,
        isAllowed: (item) => item._type !== 'legal_archive',
    };

    return metadataWidget;
}
