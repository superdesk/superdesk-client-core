import React from 'react';
import {IUser} from 'superdesk-api';
import {UserAvatar} from 'apps/users/components/UserAvatar';
import {gettext} from 'core/utils';
import {showPopup} from 'superdesk-ui-framework/react';

interface IProps {
    user: IUser;
    mentionName: string;
}

// How long the card stays after the pointer leaves the mention, so it can be reached across the gap.
const HOVER_CLOSE_DELAY_MS = 300;

class UserPopup extends React.PureComponent<IProps> {
    private popup: {close(): void} | null = null;
    private popupEl: HTMLDivElement | null = null;
    private closeTimer: number | null = null;

    constructor(props: IProps) {
        super(props);

        this.open = this.open.bind(this);
        this.close = this.close.bind(this);
    }

    componentWillUnmount() {
        this.close();
    }

    close() {
        if (this.closeTimer != null) {
            window.clearTimeout(this.closeTimer);
            this.closeTimer = null;
        }

        this.popup?.close();
    }

    open(referenceElement: HTMLElement) {
        if (this.popup != null) {
            return;
        }

        const {user} = this.props;

        this.popup = showPopup(
            referenceElement,
            'left-end',
            () => (
                // The framework popover surface, laid out in `users.scss`. Angular's
                // `UserPopupService` still uses `.user-popup`.
                <div
                    className="sd-popover user-popover"
                    ref={(el) => {
                        this.popupEl = el;
                    }}
                >
                    <UserAvatar user={user} size="large" />
                    <h4 className="sd-heading sd-text--sans sd-heading--h4 user-popover__name">
                        {user.display_name}
                    </h4>
                    <a className="text-link" href={'#/users/' + user._id}>{gettext('Go to profile')}</a>
                </div>
            ),
            true,
            () => {
                this.popup = null;
                this.popupEl = null;
            },
            (event) => {
                if (event.type !== 'mouseleave') {
                    return true;
                }

                // Leaving the mention or the card: close only if the pointer has not moved onto
                // the other one by the end of the delay.
                if (this.closeTimer != null) {
                    window.clearTimeout(this.closeTimer);
                }

                this.closeTimer = window.setTimeout(() => {
                    this.closeTimer = null;

                    if (!referenceElement.matches(':hover') && this.popupEl?.matches(':hover') !== true) {
                        this.close();
                    }
                }, HOVER_CLOSE_DELAY_MS);

                return false;
            },
        );
    }

    render() {
        return (
            <span
                className="user-link"
                onMouseEnter={(event) => {
                    this.open(event.currentTarget);
                }}
            >
                {this.props.mentionName}
            </span>
        );
    }
}

export default UserPopup;
