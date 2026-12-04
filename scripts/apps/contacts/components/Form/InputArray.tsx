import React from 'react';
import classNames from 'classnames';
import {gettext} from 'core/utils';
import {FormLabel, IconV2, Tooltip} from 'superdesk-ui-framework/react';

interface IProps<T> {
    value: Array<T>;

    // Shown as a blank row while the list is empty; never written to the contact until edited.
    defaultValue: T;
    isEmpty(row: T): boolean;

    // Header labels, one per column the row renders. Rows hide their own labels.
    columns: Array<string>;
    variant: 'email' | 'number';
    addButtonText: string;
    readOnly: boolean;

    // An error about the list as a whole, rather than one row.
    message?: string;
    onAdd(): void;
    onRemove(index: number): void;
    renderRow(row: T, index: number): React.ReactNode;
}

/**
 * A list of rows on one grid, so the columns line up across rows and under a single header.
 * Always shows at least one row; removing the last row leaves an empty one in its place.
 */
export class InputArray<T> extends React.PureComponent<IProps<T>> {
    private keys: Array<number> = [];
    private nextKey = 0;
    private container: HTMLDivElement | null = null;
    private focusLastRow = false;

    constructor(props: IProps<T>) {
        super(props);

        this.add = this.add.bind(this);
    }

    componentDidUpdate() {
        if (this.focusLastRow && this.container != null) {
            this.focusLastRow = false;

            const rows = this.container.querySelectorAll('.contact-rows__row');
            const control = rows[rows.length - 1]?.querySelector<HTMLElement>('input, select');

            control?.focus();
        }
    }

    // Keys follow rows through removals, so a row's own state stays with it.
    private getKeys(length: number): Array<number> {
        while (this.keys.length < length) {
            this.keys.push(this.nextKey++);
        }

        this.keys.length = length;

        return this.keys;
    }

    private add() {
        this.focusLastRow = true;
        this.props.onAdd();
    }

    private remove(index: number) {
        this.keys.splice(index, 1);
        this.props.onRemove(index);
    }

    render() {
        const {
            value, defaultValue, isEmpty, columns, variant, addButtonText, readOnly, message, renderRow,
        } = this.props;

        const isPlaceholder = value.length < 1;
        const rows = isPlaceholder ? [defaultValue] : value;
        const keys = this.getKeys(rows.length);
        const canAdd = !isPlaceholder && !isEmpty(value[value.length - 1]);

        return (
            <div className="contact-rows__wrapper mb-2">
                <div
                    className={classNames('contact-rows', `contact-rows--${variant}`, {
                        'contact-rows--read-only': readOnly,
                    })}
                    ref={(node) => this.container = node}
                >
                    <div className="contact-rows__row contact-rows__header" aria-hidden="true">
                        {columns.map((column) => (
                            <FormLabel key={column} text={column} title={column} noMinWidth />
                        ))}
                        {!readOnly && <span />}
                    </div>

                    {readOnly && isPlaceholder && (
                        <span className="contact-rows__none">{gettext('None')}</span>
                    )}

                    {!(readOnly && isPlaceholder) && rows.map((row, index) => (
                        <div key={keys[index]} className="contact-rows__row">
                            {renderRow(row, index)}

                            {!readOnly && (
                                <Tooltip text={isPlaceholder ? null : gettext('Remove')}>
                                    {/* type="button" keeps Enter in a text field from triggering it */}
                                    <button
                                        type="button"
                                        className={classNames('icn-btn icn-btn--outline contact-rows__remove', {
                                            'icn-btn--disabled': isPlaceholder,
                                        })}
                                        aria-label={gettext('Remove')}
                                        disabled={isPlaceholder}
                                        onClick={() => this.remove(index)}
                                    >
                                        <IconV2 name="trash-2" size="small-medium" />
                                    </button>
                                </Tooltip>
                            )}
                        </div>
                    ))}
                </div>

                {message && (
                    <p className="contact-rows__message">{message}</p>
                )}

                {!readOnly && (
                    <button
                        type="button"
                        className="btn btn--hollow contact-rows__add"
                        disabled={!canAdd}
                        onClick={this.add}
                    >
                        <IconV2 name="plus" size="small" />
                        {addButtonText}
                    </button>
                )}
            </div>
        );
    }
}
