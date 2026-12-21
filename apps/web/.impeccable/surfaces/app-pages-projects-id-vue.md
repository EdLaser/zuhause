---
version: 1
slug: "app-pages-projects-id-vue"
primary_target: "app/pages/projects/[id].vue"
related_targets: ["app/components/ProjectEditor.vue", "app/pages/index.vue"]
---

# Surface: floor plan editor

- **Scope:** `/projects/[id]`: the 2D floor plan editor (toolbar, plan canvas, inspector and lists). The project list `/` inherits the same world.
- **Mode:** Operate.
- **Audience and job:** private households at a desk (mouse/trackpad) and on site (tablet/phone, bright empty apartment). First session succeeds when they have drawn one real room and know whether one specific piece fits.
- **Must not feel like:** CAD software, a toy or game, a shop's sales tool, a generic SaaS app.
- **Constraints:** user-pinned fonts Baumans (headings) and Comfortaa (body); German UI copy; metric (cm for furniture, m/m² for rooms); components from akaza-ui (headless, all visuals ours); SVG plan; standard controls only.
- **Open decisions:** palette steps for furnished rooms at high furniture density; phone layout details beyond one-room-per-screen.

## Direction contract

**THESIS:** The editor is a Bauhaus architect's working drawing of your own apartment: rooms are flat primary-colour planes, furniture is white blocks that carry their real height, and the verdict is stated in black and white with its measurement. It refuses the category default of grey rooms, blue selection and a property form.

**OWN-WORLD:** Bauhaus render white #f4f4f1 ground with a 10 cm hairline grid; ink #111 for every line and the brand block; rooms as flat planes in yellow #f2c230, blue #2c5aa0, red #d8342a, grey #b9b9b4 and white; furniture as white blocks with grey side faces extruded up-right by height; type pinned by the user: Baumans for the brand and main headings (page titles, the selected piece's name, the verdict headline) and Comfortaa for all body text, labels and figures, both self-hosted; square corners, 1px and 3px black rules dividing toolbar segments and panels; yellow marks the active tool and primary action. Collisions are never red (red is a room): black doubled outline plus black hatching, verdict as a black block with a yellow headline.

**STORY:** The visitor sees their apartment as coloured rooms with m², picks or draws a room, adds a piece by its dimensions or a shop link, drags it in, and reads at once "Passt" or "Passt so nicht" with the exact centimetres and a suggested fix; they adjust until the list shows every row as "Passt".

**FIRST VIEWPORT:** 64px white top bar on a 3px black rule: black brand block, project name, segmented tools (Auswählen active in yellow, Raum zeichnen, Möbel, Rückgängig), save state right. Canvas fills the left with the plan centred, scale bar bottom-left, zoom group bottom-right. 400px inspector right behind a 3px rule: the selected piece's name, its axonometric block with height, a 3-cell dimension strip, source link, the black verdict block, a two-cell action strip (Drehen 90° in yellow), then the room's furniture table with fixed columns. Primary action: placing and moving furniture on the canvas; secondary: the add-furniture form.

**FORM:** Bauhaus axonometric drawing, position 4 of 7 in the re-rolled grounded list (user-pinned world: Bauhaus architecture); seed:4b54c71739025132 (re-roll 1). Raises: state by line form as well as colour (emission rail); one fixed scale across views (botanical folio); changed rows stay marked until seen (gate board); walls snap to 90°/45° (transit diagram); every verdict carries its measurement (monochrome marketing); equal-cell furniture library at one scale (event catalog).

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
