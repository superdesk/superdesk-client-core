
// Only what has to be inline to beat the inline styles `react-mentions` sets itself. Everything
// else is in `comments-widget.scss`.
export default ({
    input: {
        margin: 0,

        // The library gives the highlighter a 1px transparent border and the textarea none, so
        // the mention chips sat 1px off the text. Both borders are zeroed.
        // The library leaves the highlighter's text transparent and shows the textarea's. Here
        // it is the other way round, so mentions can have their own colour: the textarea's text
        // is transparent in `comments-widget.scss`.
        highlighter: {
            border: 0,
            overflowY: 'hidden',
            color: 'inherit',

            // The library hides the plain text between mentions.
            substring: {
                visibility: 'visible',
            },
        },

        input: {
            margin: 0,
            overflow: 'hidden',
            outline: 0,
            border: 0,
        },

        // The library places the list at the caret with an inline `top`, on a white box. This
        // opens it upwards, just above the field, and leaves the surface to the list.
        suggestions: {
            top: 'auto',
            bottom: '100%',
            marginTop: 0,
            backgroundColor: 'transparent',

            // The library zeroes the list's padding.
            list: {
                paddingBlock: 'var(--menu-padding-block)',
            },
        },
    },
});
