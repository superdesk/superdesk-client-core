import React from 'react';
import {IArticle, IHighlight} from 'superdesk-api';
import {dispatchInternalEvent} from 'core/internal-events';
import {Button, IconButton, Text, SimpleList, SimpleListItem} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import {sdApi} from 'api';

interface IProps {
    article: IArticle;
    close(): void;
}

interface IStateLoading {
    initialized: false;
}

interface IStateLoaded {
    initialized: true;
    selectedHighlighIds: Array<IHighlight> | null;
}

type IState = IStateLoaded | IStateLoading;

export class HighlightsCardContent extends React.PureComponent<IProps, IState> {
    constructor(props: IProps) {
        super(props);

        this.state = {
            initialized: false,
        };

        this.unmarkHighlight = this.unmarkHighlight.bind(this);
    }

    unmarkHighlight(highlightId: string): void {
        if (this.state.initialized) {
            const filteredHighlights = this.state.selectedHighlighIds
                .filter(({_id}) => _id !== highlightId)
                .map(({_id}) => _id);

            sdApi.highlights.markItem(filteredHighlights, this.props.article._id).then(() => {
                dispatchInternalEvent('dangerouslyForceReloadAuthoring', undefined);
            });
        }
    }

    componentDidMount(): void {
        sdApi.highlights.fetchHighlights().then((res) => {
            this.setState({
                ...this.state,
                initialized: true,
                selectedHighlighIds: res._items
                    .filter((highlight) => this.props.article.highlights.includes(highlight._id)),
            });
        });
    }

    render(): React.ReactNode {
        const state = this.state;

        if (!state.initialized) {
            return null;
        }

        return (
            <div className="sd-popover">
                <div className="sd-popover__header">
                    <h4 className="sd-popover__title">{gettext('Marked for')}</h4>

                    <IconButton
                        className="sd-popover__close"
                        size="small"
                        onClick={this.props.close}
                        icon="close-small"
                        ariaValue={gettext('Close')}
                    />
                </div>

                <div className="sd-popover__content">
                    <SimpleList paddingBottom={false}>
                        {
                            state.selectedHighlighIds.map(({name, _id}) => (
                                <SimpleListItem key={_id} justify="space-between" gap="large">
                                    <Text size="small" color="subdued">{name}</Text>
                                    <Button
                                        size="small"
                                        style="hollow"
                                        type="primary"
                                        text={gettext('Remove')}
                                        onClick={() => this.unmarkHighlight(_id)}
                                    />
                                </SimpleListItem>
                            ))
                        }
                    </SimpleList>
                </div>
            </div>
        );
    }
}
