# Pinned side widgets: opening another tab replaces the pinned widget and loses unsaved input

**Affects:** both authoring-react and the standard (Angular) authoring. Confirmed in each on a local dev stack.

## Expected behaviour

- A pinned widget stays visible in its column.
- Opening another side tab shows that widget as an overlay on top of the pinned one, the same way a tab opens when nothing is pinned.
- Closing the overlay returns to the pinned widget, still in the state it was left in.
- The pinned panel differs from the overlay only in look: no shadow and no rounded corners.

## Current behaviour

- Opening another tab while a widget is pinned does not open an overlay on top of it. The new widget takes the pinned widget's place, and the pinned widget is removed from the page.
- Anything not yet saved in the pinned widget is lost, for example a comment draft or search terms.
- Going back to the pinned tab shows the widget again, but empty.

**authoring-react:**
- The new widget opens in the pinned column itself.
- Input is also lost when switching between unpinned tabs.

**Standard authoring:**
- The new widget opens with overlay styling.
- The pinned widget is still not shown underneath it, and its input is lost the same way.

## Steps to reproduce

1. Open an article for editing.
2. Open the **Comments** side tab and pin it.
3. Type a comment, but don't post it.
4. Open another side tab: **Metadata** in authoring-react, **Info** in standard authoring.
   - The pinned Comments widget disappears.
5. Go back to **Comments**.
   - The draft is gone.

## Cause

**Only one side widget is ever rendered.**
- authoring-react: `getSidePanel` returns the active widget only, and authoring puts that single widget in either the pinned slot or the overlay slot. Showing a pinned widget and an overlay together needs `getSidePanel` to render a given widget. That's a change to the public extension API (`superdesk-api.d.ts`), with two implementations: the authoring wrapper and the broadcasting rundowns extension.
- Standard authoring: the widget panel template renders the active widget only. The pinned widget is rendered only while it is also the active one.

**Widget state isn't kept when switching.**
- A state-saving wrapper exists (`WidgetStatePersistenceHOC`, plus the Angular `WidgetReact` wrapper). It keeps a widget's state only when the shared `closedIntentionally` flag is set.
- authoring-react never sets that flag, so it discards the state on every switch.
- Standard authoring's Comments widget is an Angular template, so the React state wrapper doesn't apply to it.
- In both, the pinned widget is unmounted and its input is gone.

## Fix direction

- Render the pinned widget and the active widget separately, with the active one in the overlay slot when it differs from the pinned one. This keeps the pinned widget mounted, so its input survives.
- Separately, keep widget state across tab switches, and only discard it on an explicit close.
