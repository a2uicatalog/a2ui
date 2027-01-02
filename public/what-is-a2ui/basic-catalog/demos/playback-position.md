# Playback position in the data model

Prototype: proposed to A2UI, not part of it. The proposal is https://github.com/a2ui-project/a2ui/issues/5057 and has not been accepted.

Two AudioPlayers show the same sound, each with a Slider and a read-out bound to `/playback/position`.

- **Current**, the released renderer: nothing about playback reaches the data model. The slider and read-out stay still, and the slider does not move the player.
- **Proposed**, the same renderer with one optional property, `position`: the slider and read-out follow the player, and the slider or an `updateDataModel` message moves it. It never starts playback.

An older renderer does not ignore the new property. Its catalog is strict, so it refuses the component.

Checked in Chromium only.

Page: https://a2uicatalog.ai/what-is-a2ui/basic-catalog/demos/playback-position/
