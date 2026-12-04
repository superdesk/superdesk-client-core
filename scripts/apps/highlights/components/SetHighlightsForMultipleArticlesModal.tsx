import React from 'react';
import {getArticleLabel, gettext} from 'core/utils';
import {connectServices} from 'core/helpers/ReactRenderAsync';
import {IDesk, IArticle} from 'superdesk-api';
import {getHighlightsLabel, IHighlight} from '../services/HighlightsService';
import {Modal} from 'superdesk-ui-framework/react/components/Modal';
import {Button, ButtonGroup, CheckGroup, Checkbox} from 'superdesk-ui-framework/react';
import {notify} from 'core/notify/notify';

interface IProps {
    closeModal(): void;
    highlightsService?: any;
}

interface IState {
    selectedHighlights: Array<string>;
    highlightsForDesk?: Array<IHighlight>;
}

export function getModalForMultipleHighlights(articles: Array<IArticle>, deskId: IDesk['_id']) {
    class SetHighlightsForMultipleArticlesModalComponent extends React.Component<IProps, IState> {
        constructor(props: IProps) {
            super(props);

            this.state = {
                selectedHighlights: [],
            };

            this.toggleHighlight = this.toggleHighlight.bind(this);
            this.markHighlights = this.markHighlights.bind(this);
        }

        componentDidMount() {
            this.props.highlightsService.get(deskId).then((res) => {
                this.setState({
                    highlightsForDesk: res._items,
                });
            });
        }

        markHighlights() {
            var promises = Promise.resolve();

            articles.forEach((article) => {
                this.state.selectedHighlights.forEach((highlightId) => {
                    if (article.highlights == null || article.highlights.includes(highlightId) === false) {
                        promises.then(() => this.props.highlightsService.markItem(highlightId, article));
                    } else {
                        notify.error(gettext(
                            'Article {{slug}} is already marked for this highlight',
                            {slug: getArticleLabel(article)},
                        ));
                    }
                });
            });

            promises.then(() => {
                this.props.closeModal();
            });
        }

        toggleHighlight(highlightId: string, selected: boolean) {
            this.setState(({selectedHighlights}) => ({
                selectedHighlights: selected
                    ? selectedHighlights.concat(highlightId)
                    : selectedHighlights.filter((id) => id !== highlightId),
            }));
        }

        render() {
            if (this.state.highlightsForDesk == null) {
                return null;
            }

            return (
                <Modal
                    visible
                    size="small"
                    position="top"
                    onHide={this.props.closeModal}
                    headerTemplate={gettext('Set highlights')}
                    footerTemplate={
                        (
                            <ButtonGroup align="end">
                                <Button
                                    type="default"
                                    text={gettext('Cancel')}
                                    onClick={this.props.closeModal}
                                />
                                <Button
                                    type="primary"
                                    text={gettext('Confirm')}
                                    disabled={this.state.selectedHighlights.length < 1}
                                    onClick={this.markHighlights}
                                    data-test-id="confirm"
                                />
                            </ButtonGroup>
                        )
                    }
                    data-test-id="multiple-highlights-select"
                >
                    {
                        this.state.highlightsForDesk.length < 1
                            ? <div>{gettext('No available highlights')}</div>
                            : (
                                <CheckGroup orientation="vertical" data-test-id="input-select-multiple">
                                    {
                                        this.state.highlightsForDesk.map((highlight) => (
                                            <Checkbox
                                                key={highlight._id}
                                                label={{text: getHighlightsLabel(highlight)}}
                                                checked={this.state.selectedHighlights.includes(highlight._id)}
                                                onChange={(selected) => {
                                                    this.toggleHighlight(highlight._id, selected);
                                                }}
                                            />
                                        ))
                                    }
                                </CheckGroup>
                            )
                    }
                </Modal>
            );
        }
    }

    return connectServices(SetHighlightsForMultipleArticlesModalComponent, ['highlightsService']);
}
