import React from 'react';
import classNames from 'classnames';
import {EDITOR_COLOR_THEMES, IEditorColorThemeKey, getEditorThemeLabel} from 'apps/authoring/authoring/editor-themes';

interface IPropsThemeSelector {
    value: IEditorColorThemeKey;
    onChange(value: IEditorColorThemeKey): void;
}

export class BackgroundColorSelector extends React.Component<IPropsThemeSelector> {
    render() {
        return (
            <div className="color-selector__list" role="radiogroup">
                {EDITOR_COLOR_THEMES.map((item) => {
                    const selected = this.props.value === item.key;
                    const swatchClasses = classNames('color-selector__swatch', {
                        'color-selector__swatch--selected': selected,
                    });

                    return (
                        <div key={item.key} className="d-flex flex-col items-center gap-0-5">
                            <div
                                className={swatchClasses}
                                role="radio"
                                aria-checked={selected}
                                aria-label={getEditorThemeLabel(item.key)}
                                data-test-id="theme-color"
                                data-test-value={item.key}
                            >
                                <span
                                    className={`color-selector__swatch-content sd-editor--theme-${item.key}`}
                                    data-theme={item.dataTheme}
                                    onClick={() => this.props.onChange(item.key)}
                                >
                                    a
                                </span>
                            </div>
                            <span className="text-xs text-color-muted text-center">
                                {getEditorThemeLabel(item.key)}
                            </span>
                        </div>
                    );
                })}
            </div>
        );
    }
}
