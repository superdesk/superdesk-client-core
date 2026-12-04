import React from 'react';
import {closeActionsMenu} from '../helpers';
import {gettext} from 'core/utils';
import ng from 'core/services/ng';
import {IArticle, IDesk} from 'superdesk-api';
import {IconV2} from 'superdesk-ui-framework/react';

interface IProps {
    item: IArticle;
    markedDesksById: any;
}

/**
 * @ngdoc React
 * @module superdesk.apps.search
 * @name MarkedDesksList
 * @param {Object} item story to be marked
 * @param {Object} markedDesksById the dict of deskId and desk object
 * @description Creates a list of desks that is used for marking a story for a desk
 */
export class MarkedDesksList extends React.Component<IProps> {
    static propTypes: any;
    static defaultProps: any;

    timeout: any;
    $timeout: any;
    desks: any;

    constructor(props) {
        super(props);

        this.removeMarkedDesk = this.removeMarkedDesk.bind(this);
        this.stopTimeout = this.stopTimeout.bind(this);
        this.close = this.close.bind(this);
        this.closeMenu = this.closeMenu.bind(this);

        this.$timeout = ng.get('$timeout');
        this.desks = ng.get('desks');
    }

    removeMarkedDesk(desk) {
        const {desks} = this;

        return function(event) {
            event.stopPropagation();
            desks.markItem(desk._id, this.props.item);
            this.closeMenu();
        }.bind(this);
    }

    componentDidMount() {
        this.timeout = null;
    }

    componentWillUnmount() {
        this.stopTimeout();
    }

    closeMenu() {
        closeActionsMenu(this.props.item._id);
    }

    stopTimeout() {
        const {$timeout} = this;

        this.timeout = $timeout.cancel(this.timeout);
    }

    close() {
        const {$timeout} = this;

        this.timeout = $timeout(this.closeMenu, 2000, false);
    }

    render() {
        const {desks} = this;
        const markedDesksById = this.props.markedDesksById || {};

        return (
            <ul
                className="dropdown dropdown__menu highlights-list-menu open"
                onMouseEnter={this.stopTimeout}
                onMouseLeave={this.close}
                data-test-id="marked-desk-list"
            >
                <li key="item-marked-label">
                    <div className="dropdown__menu-label">{gettext('Marked For')}
                        <button className="dropdown__menu-close" onClick={this.closeMenu}>
                            <IconV2 name="x" className="icon--white" />
                        </button>
                    </div>
                </li>
                {
                    this.props.item.marked_desks.map(({desk_id}) => {
                        const desk: IDesk = markedDesksById[desk_id];

                        if (desk == null) {
                            return null;
                        }

                        return (
                            <li key={desk._id}>
                                {desk.name}
                                {
                                    desks.hasMarkItemPrivilege()
                                        ? (
                                            <button
                                                className="btn btn--small btn--hollow btn--primary btn--ui-dark"
                                                onClick={this.removeMarkedDesk(desk)}
                                            >
                                                {gettext('REMOVE')}
                                            </button>
                                        )
                                        : null
                                }
                            </li>
                        );
                    })
                }
            </ul>
        );
    }
}
