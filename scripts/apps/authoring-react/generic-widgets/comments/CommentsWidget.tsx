/* eslint-disable react/no-multi-comp */

import React from 'react';
import {IUser, IDesk, IRestApiResponse, IGenericSidebarComponentProps, IComment} from 'superdesk-api';
import {httpRequestJsonLocal} from 'core/helpers/network';
import {gettext} from 'core/utils';
import {AuthoringWidgetHeading} from 'apps/dashboard/widget-heading';
import {AuthoringWidgetLayout} from 'apps/dashboard/widget-layout';
import {
    Button,
    EmptyState,
    Loader,
    NoResults,
    Checkbox,
    BoxedList,
    IconV2,
} from 'superdesk-ui-framework/react';
import {store} from 'core/data';
import {UserAvatar} from 'apps/users/components/UserAvatar';
import {Spacer} from 'core/ui/components/Spacer';
import {MentionsInput, Mention} from 'react-mentions';
import mentionsStyle from './mention.style';
import './comments-widget.scss';
import {Comment} from './Comment';
import {IDeskSuggestion, IUserSuggestion, IUserSuggestionData} from './interfaces';
import {COMMENTS_WIDGET_GENERIC_ID} from '.';

// Can't call `gettext` in the top level
const getLabel = () => gettext('Comments');

interface IProps<T> extends IGenericSidebarComponentProps<T> {
    /**
     * The id the widget is registered under, when a wrapper registers it under its own. The heading
     * matches it against the pinned widget to tell whether it is pinned.
     */
    widgetId?: string;
    getComments: () => Promise<Array<IComment>>;
    addComment(comment: string): Promise<void>;
}

interface IState {
    comments: Array<IComment> | null;
    failedToLoad?: boolean;
    newCommentMessage: string;
    saveOnEnter: boolean;
    users: { [key: string]: IUser };
    mentionInputDataUsers: Array<{ id: string, display: string }>;
    mentionInputDataDesks: Array<{ id: string, display: string }>;
}

function renderSuggestion(item: IDeskSuggestion | IUserSuggestion, search, highlightedDisplay) {
    return (
        <React.Fragment>
            {item.type === 'desk'
                ? <IconV2 name="square-check-big" />
                : <UserAvatar user={item.user} size="small" />
            }
            <span data-test-id="mention-suggestion">{highlightedDisplay}</span>
        </React.Fragment>
    );
}

class CommentsWidget<T> extends React.PureComponent<IProps<T>, IState> {
    constructor(props: IProps<T>) {
        super(props);

        this.state = this.props.initialState ?? {
            comments: null,
            newCommentMessage: '',
            saveOnEnter: false,
            users: {},
            mentionInputDataUsers: [],
            mentionInputDataDesks: [],
        };
    }

    componentDidMount() {
        if (this.props.initialState?.comments != null) {
            return;
        }

        Promise.all([
            this.loadDeskSuggestions(),
            this.loadUsers(),
            this.loadComments(),
        ])
            .then(([deskSuggestions, userSuggestionsData, comments]) => {
                this.setState({
                    mentionInputDataDesks: deskSuggestions,
                    users: userSuggestionsData.users,
                    mentionInputDataUsers: userSuggestionsData.mentionInputDataUsers,
                    comments: comments,
                });
            })
            .catch(() => {
                this.setState({failedToLoad: true});
            });
    }

    loadDeskSuggestions = (): Promise<Array<IDeskSuggestion>> => {
        return httpRequestJsonLocal<IRestApiResponse<IDesk>>({
            method: 'GET',
            path: '/desks',
        }).then(
            (response) => response._items.map(
                (desk) => ({id: desk.name.replace(/\s/gm, '_'), display: desk.name, type: 'desk'}),
            ),

            // comments stay usable without desk suggestions
            () => [],
        );
    };

    loadUsers = (): Promise<IUserSuggestionData> => {
        return new Promise((resolve) => {
            const users = store.getState().entities.users;
            const mentionInputDataUsers: Array<IUserSuggestion> = [];

            for (const key in users) {
                mentionInputDataUsers.push(
                    {id: users[key].username, display: users[key].display_name, type: 'user', user: users[key]},
                );
            }

            resolve({users: users, mentionInputDataUsers: mentionInputDataUsers});
        });
    };

    loadComments = (): Promise<Array<IComment>> => {
        return this.props.getComments();
    };

    reload = (): void => {
        this.loadComments()
            .then((comments) => {
                this.setState({comments});
            });
    };

    save = (): void => {
        if (!this.state.newCommentMessage.length) {
            return;
        }

        const userRegex = /'@\[[^\]\[]*\]\(user\:([^\)\(]*)\)\'/gm;
        const deskRegex = /'@\[[^\]\[]*\]\(desk\:([^\)\(]*)\)\'/gm;
        let newCommentMessage = this.state.newCommentMessage;

        newCommentMessage = newCommentMessage.replace(userRegex, '@$1');
        newCommentMessage = newCommentMessage.replace(deskRegex, '#$1');

        this.props.addComment(newCommentMessage).then(() => {
            this.setState({newCommentMessage: ''});
            this.reload();
        });
    };

    handleCommentInputKeyDown = (event): void => {
        if (!this.state.saveOnEnter || event.key !== 'Enter' || event.shiftKey) {
            return;
        }
        this.save();
    };

    render() {
        const hasComments = this.state.comments?.length > 0;

        // until the comments load, so the empty state does not flash first
        const widgetBody: JSX.Element = this.state.comments == null ? (
            this.state.failedToLoad
                ? (
                    <div data-test-id="comments-load-error">
                        <NoResults text={gettext('Comments could not be loaded.')} />
                    </div>
                )
                : <Loader overlay />
        ) : (
            <BoxedList>
                {
                    this.state.comments.map((comment, i) =>
                        (<Comment key={i} comment={comment} users={this.state.users} />),
                    )
                }
            </BoxedList>
        );

        const widgetFooter: JSX.Element = (
            <Spacer v gap="8" >
                <MentionsInput
                    value={this.state.newCommentMessage}
                    onChange={(ev, newValue) => {
                        this.setState({newCommentMessage: newValue});
                    }}
                    className="comment-input"
                    style={mentionsStyle.input}
                    markup="'@[__display__](__type__:__id__)'"
                    // Keep the trigger in the field: `@user`, `#desk`. Display only, the markup
                    // that `save` reads is unchanged.
                    displayTransform={(_id: string, display: string, type: string) =>
                        (type === 'desk' ? '#' : '@') + display
                    }
                    placeholder={gettext('Type your comment...')}
                    onKeyDown={this.handleCommentInputKeyDown}
                >
                    <Mention
                        data={this.state.mentionInputDataUsers}
                        trigger="@"
                        type="user"
                        className="comment-input__mention"
                        appendSpaceOnAdd
                        renderSuggestion={renderSuggestion}
                    />

                    <Mention
                        data={this.state.mentionInputDataDesks}
                        trigger="#"
                        type="desk"
                        className="comment-input__mention"
                        appendSpaceOnAdd
                        renderSuggestion={renderSuggestion}
                    />
                </MentionsInput>

                <Spacer h gap="4" justifyContent="space-between" noGrow>
                    <Checkbox
                        checked={this.state.saveOnEnter}
                        label={{text: 'post on "Enter"'}}
                        onChange={(value) => {
                            this.setState({saveOnEnter: value});
                        }}
                    />

                    <Button
                        text={gettext('Post')}
                        tooltip={gettext('Post')}
                        iconV2="send-horizontal"
                        iconOnly
                        type="primary"
                        onClick={this.save}
                        disabled={(this.state.newCommentMessage ?? '').length < 1}
                    />
                </Spacer>
            </Spacer>
        );

        return (
            <AuthoringWidgetLayout
                bodyClassName="authoring-widget__body"
                footerClassName="authoring-widget__footer"
                header={(
                    <AuthoringWidgetHeading
                        widgetId={this.props.widgetId ?? COMMENTS_WIDGET_GENERIC_ID}
                        widgetName={getLabel()}
                        editMode={false}
                    />
                )}
                body={widgetBody}
                empty={this.state.comments == null || hasComments ? undefined : (
                    <EmptyState
                        title={gettext('No comments have been posted')}
                        illustration="3"
                    />
                )}
                footer={widgetFooter}
            />
        );
    }
}

export default CommentsWidget;
