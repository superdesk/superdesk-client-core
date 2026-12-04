import React from 'react';
import classNames from 'classnames';
import {
    ListItemInfo,
    ContactTypeIcon,
    ContactInfo,
    ContactFooter,
} from 'apps/contacts/components';
import {IContact} from 'superdesk-api';

interface IProps {
    svc: Record<string, any>;
    scope: Record<string, any>;
    item: IContact;
    flags: Record<string, any>;
    view: string;
    onSelect: (item: any, event: React.MouseEvent<HTMLLIElement>) => void;
}

interface IState {
    hover: boolean;
}

export class Item extends React.Component<IProps, IState> {
    static propTypes: any;
    static defaultProps: any;

    svc: any;

    constructor(props) {
        super(props);

        this.state = {hover: false};
        this.select = this.select.bind(this);
        this.setHoverState = this.setHoverState.bind(this);
        this.unsetHoverState = this.unsetHoverState.bind(this);
    }

    shouldComponentUpdate(nextProps, nextState) {
        return nextProps.item !== this.props.item ||
            nextProps.view !== this.props.view ||
            nextProps.flags.selected !== this.props.flags.selected ||
            nextState !== this.state;
    }

    select(event) {
        this.props.onSelect(this.props.item, event);
    }

    setHoverState() {
        this.setState({hover: true});
    }

    unsetHoverState() {
        this.setState({hover: false});
    }

    render() {
        const {item, svc, flags, view, scope} = this.props;

        if (view !== 'photogrid') {
            return (
                <div
                    id={item._id}
                    className={classNames(
                        'sd-list-item shadow--z1 contacts-list-item',
                        {
                            'sd-list-item--selected': flags.selected,
                            'sd-list-item--inactive': !item.is_active,
                        },
                    )}
                    onMouseEnter={this.setHoverState}
                    onMouseLeave={this.unsetHoverState}
                    onClick={this.select}
                >
                    <div className="sd-list-item__column sd-list-item__column--no-border text-color-muted">
                        <ContactTypeIcon contact={item} />
                    </div>
                    <div className="sd-list-item__column sd-list-item__column--grow">
                        <ListItemInfo item={item} svc={svc} scope={scope} />
                    </div>
                </div>
            );
        }

        return (
            <li
                id={item._id}
                key={item._id}
                className={classNames(
                    'list-item-view',
                    {
                        active: flags.selected,
                        inactive: !item.is_active,
                    },
                )}
                onMouseEnter={this.setHoverState}
                onMouseLeave={this.unsetHoverState}
                onClick={this.select}
            >
                <div
                    className={classNames(
                        'sd-grid-item sd-grid-item--with-click',
                        {
                            selected: flags.selected,
                        },
                    )}
                >
                    <ContactInfo item={item} />
                    <ContactFooter item={item} />
                </div>
            </li>
        );
    }
}
