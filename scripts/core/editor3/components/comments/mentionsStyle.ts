export default ({
    input: {
        margin: 0,

        control: {
            backgroundColor: 'var(--sd-colour-bg__searchbar)',
            fontWeight: 'normal',
            borderRadius: 'var(--radius-sm)',
            width: '100%',
            margin: 0,
        },

        input: {
            margin: 0,
        },

        '&singleLine': {
            input: {
                height: '100%',
            },
            control: {
                padding: '4px 0',
            },
        },

        '&multiLine': {
            control: {
                border: '1px solid var(--color-line-light)',
            },

            highlighter: {
                padding: '6px',
                overflowY: 'hidden',
                minHeight: '3.2rem',
            },

            input: {
                padding: '6px',
                overflowY: 'scroll',
                outline: 0,
                border: 0,
                minHeight: '3.2rem',
            },
        },

        suggestions: {
            list: {
                backgroundColor: 'var(--menu-color-bg)',
                border: 'var(--menu-shadow)',
                borderRadius: 'var(--radius-sm)',
            },

            item: {
                padding: '5px 15px',
                borderBottom: '1px solid var(--color-line-x-light)',

                '&focused': {
                    backgroundColor: 'var(--color-interactive-translucent-subtle)',
                },
            },
        },
    },

    mention: {
        backgroundColor: 'var(--color-interactive-translucent-strong)',
    },
});
