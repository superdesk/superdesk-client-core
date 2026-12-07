import * as React from 'react';
import classNames from 'classnames';

interface IProps {
    children: React.ReactNode;
    left?: boolean;
    right?: boolean;
}

export class GridItemFooterBlock extends React.PureComponent<IProps> {
    render() {
        const classes = classNames(
            'sd-grid-item__footer-block',
            {
                'sd-grid-item__footer-block--left': this.props.left,
                'sd-grid-item__footer-block--right': this.props.right,
            },
        );

        return (
            <div className={classes}>
                {this.props.children}
            </div>
        );
    }
}
