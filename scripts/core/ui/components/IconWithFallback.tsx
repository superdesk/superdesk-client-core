import React from 'react';
import {Icon, IconV2, getSpriteIcon, getLegacyIconSize} from 'superdesk-ui-framework/react';
import type {IIconV2Props} from 'superdesk-ui-framework/react';

interface IProps {
    name: string;
    size?: IIconV2Props['size'];
    ariaLabel?: string;
    className?: string;
}

/**
 * Renders `name` from the SVG sprite, falling back to the icon font when the sprite has no
 * equivalent. Registered for angular templates as `<sd-icon>`.
 *
 * Templates that reach for `<sd-icon-v2>` have to pick the renderer themselves — a two-branch
 * `ng-if` on `getSpriteIcon(...)` plus a `getSpriteIcon` on the scope — and a branch left out
 * renders nothing at all rather than failing. Deciding here keeps that out of the markup, and
 * means the icon font disappears from templates as names gain sprite equivalents.
 *
 * Names arrive from the database (`IContentProfile.icon`) and from extensions, so the fallback
 * cannot go away with a code change alone.
 */
export const IconWithFallback: React.FunctionComponent<IProps> = ({name, size, ariaLabel, className}) => {
    const spriteName = getSpriteIcon(name);

    if (spriteName != null) {
        return <IconV2 name={spriteName} size={size} ariaLabel={ariaLabel} className={className} />;
    }

    // LEGACY_ICON_FONT_FALLBACK: icon name has no sprite equivalent
    return <Icon name={name} size={getLegacyIconSize(size ?? 'small')} className={className} />;
};
