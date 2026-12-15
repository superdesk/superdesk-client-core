import {getSpriteIcon, injectIconSprite} from 'superdesk-ui-framework/react';
import {gettext} from 'core/utils';
import {createSpriteIcon} from 'core/ui/icon-components';

export default angular.module('superdesk.core.directives.filetypeIcon', [])
/**
 * @ngdoc directive
 * @module superdesk.core.directives
 * @name sdFiletypeIcon
 *
 * @param {Object} item Item from ItemList provider.
 *
 * @description Renders the item type icon from the SVG sprite, the same as the `TypeIcon` React
 * component. A type with no sprite equivalent falls back to the `filetype-icon-*` font class.
 * The sprite icon keeps its `filetype-icon-*` class so the contextual rules that colour it still apply.
 */
    .directive('sdFiletypeIcon', [() => ({
        scope: {item: '='},
        link: function(scope, element: JQLite) {
            var oldClass = null;

            scope.$watch('item', (item) => {
                if (item != null) {
                    setIcon(item);
                } else {
                    oldClass = null;
                }
            });

            function setIcon(item) {
                const name = item.type === 'composite' && item.highlight ? 'highlight-pack' : item.type;
                const cls = 'filetype-icon-' + name;

                if (oldClass === cls) {
                    return;
                }

                const spriteName = getSpriteIcon(name);

                element.attr('title', gettext('Article Type: {{type}}', {type: item.type}));
                element.removeClass(oldClass);
                element.empty();

                if (spriteName != null) {
                    injectIconSprite();
                    element.append(createSpriteIcon(spriteName, {className: cls}));
                } else {
                    // LEGACY_ICON_FONT_FALLBACK: the type has no sprite equivalent
                    element.addClass(cls);
                }

                oldClass = cls;
            }
        },
    })]);
