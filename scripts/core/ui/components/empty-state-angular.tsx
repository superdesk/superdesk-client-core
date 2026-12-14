import React from 'react';
import {EmptyState} from 'superdesk-ui-framework/react';

interface IProps {
    heading: string;
    description?: string;
    illustration?: string;
    size?: 'small' | 'large';
}

/**
 * `EmptyState` for angular templates. The prop is called `heading` because browsers show a `title`
 * attribute as a tooltip, which here would be the raw angular expression.
 */
export class EmptyStateAngular extends React.PureComponent<IProps> {
    render() {
        const {heading, description, illustration, size} = this.props;

        return (
            <EmptyState
                title={heading}
                description={description}
                illustration={illustration}
                size={size}
            />
        );
    }
}
