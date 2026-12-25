---
name: zuhause
description: Plan your real apartment and know, in centimetres, whether a piece of furniture fits.
colors:
  dessau-yellow: "#f2c230"
  dessau-yellow-pressed: "#e5b421"
  bauhaus-blue: "#2c5aa0"
  plan-red: "#d8342a"
  concrete-grey: "#b9b9b4"
  drawing-ink: "#111111"
  ink-soft: "#4a4a47"
  render-white: "#f4f4f1"
  paper: "#ffffff"
  hairline: "#d6d6d1"
  block-side: "#cfcfca"
  block-top: "#e6e6e1"
  disabled-ink: "#8c8c88"
typography:
  display:
    fontFamily: "Baumans, Comfortaa, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0.01em"
  display-phone:
    fontFamily: "Baumans, Comfortaa, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Baumans, Comfortaa, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0.01em"
  verdict:
    fontFamily: "Baumans, Comfortaa, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0.01em"
  lead:
    fontFamily: "Comfortaa, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.4
  body:
    fontFamily: "Comfortaa, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.4
    fontFeature: "tnum"
  body-small:
    fontFamily: "Comfortaa, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: 1.4
    fontFeature: "tnum"
  section-label:
    fontFamily: "Comfortaa, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.08em"
  field-label:
    fontFamily: "Comfortaa, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  none: "0px"
spacing:
  hair: "4px"
  tight: "8px"
  base: "12px"
  section: "24px"
  toolbar-height: "64px"
  inspector-width: "400px"
components:
  button:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.drawing-ink}"
    typography: "{typography.body-small}"
    rounded: "{rounded.none}"
    padding: "8px 14px"
    height: "40px"
  button-hover:
    backgroundColor: "{colors.render-white}"
  button-active:
    backgroundColor: "{colors.block-top}"
  button-disabled:
    textColor: "{colors.disabled-ink}"
  button-primary:
    backgroundColor: "{colors.dessau-yellow}"
    textColor: "{colors.drawing-ink}"
    rounded: "{rounded.none}"
    padding: "8px 14px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.dessau-yellow-pressed}"
  button-ink:
    backgroundColor: "{colors.drawing-ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "8px 14px"
    height: "40px"
  tool-segment:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.drawing-ink}"
    typography: "{typography.body-small}"
    rounded: "{rounded.none}"
    padding: "0 18px"
    height: "40px"
  tool-segment-active:
    backgroundColor: "{colors.dessau-yellow}"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.drawing-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "7px 10px"
    height: "40px"
  verdict-misfit:
    backgroundColor: "{colors.drawing-ink}"
    textColor: "{colors.paper}"
    typography: "{typography.body-small}"
    rounded: "{rounded.none}"
    padding: "14px 16px"
  verdict-fit:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.drawing-ink}"
    rounded: "{rounded.none}"
    padding: "14px 16px"
  brand-block:
    backgroundColor: "{colors.drawing-ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "0 24px"
    height: "64px"
---

# Design System: zuhause

## Overview

**Creative North Star: "The Architect's Working Drawing"**

zuhause draws your own apartment the way a Bauhaus architect of the Dessau years would: on a white render ground with a hairline grid, rooms laid down as flat planes of primary colour, furniture standing in them as white blocks that carry their real height. Every line is ink. Every figure is a measurement you can trust. The drawing is the product; the interface around it is the drafting table's edge, ruled off in black.

The world answers one question at a time, in black and white: does this piece fit? When it does not, the answer is a black block with a yellow headline and the exact centimetres, never a red alarm, because red is a room. Colour describes space; ink describes state.

It rejects the category defaults of floor-plan tools: grey rooms with a blue selection halo, a property sheet of form fields, CAD's density of layers and line types, the soft rounded cards of a SaaS dashboard, a shop's product imagery, and anything toy-like or game-like.

**Key Characteristics:**

- Flat primary-colour room planes on a white render ground with a 10 cm hairline grid.
- Furniture as white blocks with grey side faces, extruded up and to the right by their height.
- Ink lines in two weights only (1px and 3px), square corners everywhere.
- Dessau Yellow marks exactly two things: the active tool and the primary action.
- State is shown by line form (solid, dashed, doubled, hatched), never by a warning colour.
- Every verdict carries its measurement.

## Colors

A Bauhaus primary triad plus concrete and ink, laid flat on a render-white ground; no gradients, no tints, no transparency on surfaces.

### Primary

- **Dessau Yellow** (#f2c230): the active tool segment, the primary action (Drehen 90°, Raum zeichnen), the verdict headline on black, selection highlight, focus ring, the first point of a room being drawn and the "neu" marker. Pressed and hover state is #e5b421. It is also the first room plane.

### Secondary

- **Bauhaus Blue** (#2c5aa0): the second room plane, and the underline colour of text links. Text on it is paper white.
- **Plan Red** (#d8342a): the third room plane and nothing else. Text on it is paper white.

### Neutral

- **Drawing Ink** (#111111): every line, all text, the brand block, the misfit verdict block, collision hatching and doubled outlines.
- **Soft Ink** (#4a4a47): secondary text such as areas, descriptions and the save state.
- **Concrete Grey** (#b9b9b4): the fourth room plane.
- **Render White** (#f4f4f1): the page and canvas ground, and the hover fill of controls.
- **Paper** (#ffffff): panels, toolbar, inputs, furniture block tops and the fifth room plane.
- **Hairline** (#d6d6d1): row dividers inside lists and tables. The canvas grid is ink at 7% opacity.
- **Block Side** (#cfcfca) and **Block Top** (#e6e6e1): the side faces of extruded furniture, and the pressed fill of buttons.

### Named Rules

**The Red Is a Room Rule.** Plan Red belongs to room planes only. Collisions, errors and invalid input are shown in ink: a doubled outline, 45° hatching, a heavier border. If a screen uses red to say "wrong", it is wrong.

**The Two Yellows Rule.** Yellow fills at most the active tool and one primary action per panel. A third yellow fill in the chrome dilutes the signal.

**The Plane Ink Rule.** Text and dimension lines drawn on a room take that plane's ink: drawing ink on yellow, grey and white; paper on blue and red.

## Typography

**Display Font:** Baumans (fallback Comfortaa, system-ui). One weight, a geometric 1920s display face, pinned by the user. It names things: the brand, page titles, the selected piece or room, the verdict headline.
**Body Font:** Comfortaa (variable 300–700, fallback system-ui). Rounded geometric sans, pinned by the user, used for everything else including all figures, with tabular numerals on by default.

Both are self-hosted woff2 files in `apps/web/app/assets/fonts/`.

### Hierarchy

- **Display** (Baumans 400, 3rem, line-height 1.15, tracking 0.01em): page titles such as "Deine Wohnungen".
- **Headline** (Baumans 400, 1.875rem): the selected piece or room in the inspector, the empty-plan start card.
- **Verdict** (Baumans 400, 1.5rem): "Passt" / "Passt so nicht", in Dessau Yellow on ink or ink on paper.
- **Brand** (Baumans 400, 1.625rem, tracking -0.01em): the "zuhause" mark in the black brand block.
- **Body** (Comfortaa 400, 1rem, line-height 1.4): inputs, paragraphs.
- **Body small** (Comfortaa 500, 0.9375rem): controls, lists, table rows, verdict findings.
- **Section label** (Comfortaa 600, 0.8125rem, uppercase, tracking 0.08em): sidebar section titles such as "MÖBEL · WOHNZIMMER" and "RÄUME". It titles a section; it never sits above another heading.
- **Field label** (Comfortaa 500, 0.8125rem): labels above inputs, field descriptions in Soft Ink.
- **Plan labels** (Comfortaa 600 at 1.0625rem for room names, 500 at 0.875rem for areas and dimensions): drawn in screen space so they keep their size at any zoom.

### Named Rules

**The Measured Figure Rule.** Lengths are shown in the unit people measure in: furniture in cm, walls in m with two decimals, rooms in m² with one, always with a German decimal comma and tabular numerals.

## Layout

The editor is a full-height grid: a 64px toolbar on a 3px ink rule, the canvas filling the left, and a 400px (25rem) inspector on the right behind a 3px ink rule. The inspector scrolls inside itself; the page never scrolls.

- **Inspector order:** selected piece or room, then the furniture table scoped to the focused room, then the rooms list, then the add-furniture form. The Möbel tool raises the add form to the top.
- **Spacing rhythm:** 4px inside field stacks, 8px between grouped controls, 12px between items in a section, 24px horizontal section padding (20px top, 24px bottom). Sections are divided by 1px ink rules.
- **Canvas overlays:** scale bar bottom-left, zoom group bottom-right, drawing hint top-left, all 24px from the edges. Fitting the plan keeps them clear (insets 56 top, 32 sides, 76 bottom).
- **Breakpoint 1130px:** the toolbar stays one row with shorter labels and tighter cells, the inspector takes at most 45% of the width, and the zoom group moves to the top, next to the view switch.
- **Phones (up to 760px wide, or under 500px high with a touch screen):** the plan is the screen. One 52px row on top holds the brand, the name with the save state below it, Rückgängig and Teilen; everything else is in the bar at the thumb (see Phone bar). Controls have 44px targets, the block drawing is hidden and the fit insets are 88 top (views, zoom and the top wall's length stay free), 12 sides, 36 bottom. After an undo "Wiederholen" appears above the bar. While a wall's length is typed and the keyboard is open, only the room (24px clear all round) and its lengths fill what the keyboard leaves; afterwards the plan stands where it was. Below 350px the zoom group takes two rows.

## Elevation & Depth

There are no shadows. The interface is flat paper ruled in ink, and the only depth in the product is the drawn depth of furniture: each block's top face is offset up and to the right by 10% of its real height in plan millimetres, with the visible side faces filled in Block Side grey.

**Shadow Vocabulary:**

- Focus ring (`0 0 0 3px #f2c230, 0 0 0 4px #111111`): keyboard focus on every control. It is the only `box-shadow` in the system.

### Named Rules

**The Drawn Depth Rule.** Height is drawn, never shaded. Depth comes from extrusion geometry on the plan, not from shadows, blur or gradients on the chrome.

**The Walls Over Blocks Rule.** Walls are painted above furniture, and each block's real footprint is outlined in ink above its extrusion, so the measured outline always reads.

## Shapes

Square corners everywhere (0px radius): buttons, inputs, panels, verdict blocks, chips and the start card. Borders are ink in two weights, 1px for controls and dividers and 3px for structural rules (toolbar base, inspector edge, fitting verdict, start card). Adjacent controls share borders, collapsed with -1px margins, so a group reads as one ruled strip.

State is expressed by line form:

- **Solid** for placed walls and settled pieces.
- **Dashed** for the wall still following the pointer and a piece being dragged.
- **Doubled** (a 5px ink stroke with a paper line inside) and **hatched** (45° ink lines at 9px screen spacing) for a piece that does not fit.
- **Weight** for structure: outer walls (stretches no other room shares) 6px, inner walls 1.5px, the selected room's walls 3.5px, the selected piece's top 3px.

## Components

### Buttons

Ruled paper cells, not pills.

- **Default:** paper fill, 1px ink border, Comfortaa 500 at 0.9375rem, 8px × 14px padding, 40px minimum height. Hover fills Render White, pressed fills Block Top, transition 150ms ease-out on the background only.
- **Primary:** Dessau Yellow fill; hover #e5b421. Used once per panel.
- **Ink:** Drawing Ink fill with paper text, for the submit of the add-furniture form.
- **Disabled:** text #8c8c88, border #a8a8a3. Inside a disabled fieldset the whole group drops to 45% opacity.

### Tool Segments

The toolbar's ToggleGroup: Auswählen, Raum zeichnen, Tür/Fenster, Möbel. Full-height cells of the bar itself, divided by 1px ink rules with no frame; the pressed tool (`aria-pressed="true"`) fills its whole cell in Dessau Yellow. Rückgängig and Wiederholen continue the same cells. Phones have no tools in the toolbar: the phone bar takes their place.

### Phone bar

A ruled bar along the bottom edge under a 3px ink rule. It changes with what is selected, never with where one is in the app.

- **Nothing selected:** four equal cells, each a word with a small fact below: Räume (total area), Möbel (count, or how many do not fit), Türen (Stil in 3D), Maße (Aus / Alle an). Räume and Möbel open a list that covers the plan, with its title and "Schließen"; picking something in it leads back to the plan.
- **Something selected:** a line with name, size and "Passt", closed with "Fertig", above one row of actions. A piece: Drehen, Größe, Farbe, Mehr. A room: Größe, Möbel, Name, Entfernen. A door: Größe, Anschlag, Seite, Entfernen. In 3D rooms and pieces also have Stil. A misfit turns the line into the ink verdict block with the reason and the way out.
- **Open part:** an action opens only its own few controls right above the bar (180ms rise, none with reduced motion), its cell turns Dessau Yellow, and the plan moves just far enough to keep the selection in sight. Choices to compare lie in one row that scrolls sideways. The scale bar gives way.
- **Finger on the plan:** a tap selects, a swipe moves the plan. Only the selected piece or door, or a wall at its grip, follows the finger. Tapping a wall's length opens its field, focused.
- **On its side:** name and actions share one row, and whatever opens stands beside the plan (20rem).
- **Template:** its panel keeps one height for all steps, so the template stays where it is while measuring.

### Inputs and Number Fields

- **Input:** paper, 1px ink border, square, 40px high, 7px × 10px padding. Placeholder #77776f.
- **Number field:** a stepper of three ruled cells (− value +), with steppers 28px wide and the value centred.
- **Centimetre field:** in the catalog's forms, a plain input without steppers that keeps a length to the millimetre as typed, with comma or point, and writes it with a comma. The up and down keys change it by 1 cm.
- **Invalid:** a 2px border plus faint 45° ink hatching, never a red border.
- **Checkbox:** a 20px square with a 1px ink frame; checked fills an inset ink square (3px paper gap), state by form, not colour.
- **Select:** the trigger looks like an input; the open list is as wide as its trigger, paper with a 1px ink frame, options divided by Hairline rules, the highlighted option on Render White, the chosen one in 600 weight.

### Verdict Block (signature)

The answer to "does it fit?".

- **Misfit:** a Drawing Ink block with a Baumans headline "Passt so nicht" in Dessau Yellow, followed by findings with measurements ("Überlappt 18 cm mit „Sessel“.") and one suggested fix ("Rück „Sofa“ 18 cm nach links.").
- **Fit:** paper with a 3px ink border and the headline "Passt" in ink.

Padding is 14px × 16px, and the block carries `role="status"`.

### Furniture Block (signature, on the plan)

A white top face over grey side faces, extruded up-right by height, with the real footprint outlined in ink on top. The selected piece gets a 3px top outline. A piece in collision gets black side faces, hatching and a doubled outline. A piece being dragged gets a dashed outline. Next to the selected piece, a width dimension line sits inside its own room, clear of other furniture, in the plane's ink; it is left out if no clear spot exists.

With a colour of its own, the top face takes it and the side faces a darker shade. While the piece does not fit, the top is mixed with paper so the hatching stays readable. Pieces without one stay white.

### Colour Field and Palettes

A ruled cell with a swatch, the hex code and "Ändern"; it unfolds the person's palettes, the suggestions, the browser's colour picker with a hex field, and "Wie das Material" to take the colour away. Swatches are ruled squares sharing borders; the chosen one has an ink frame with a paper line inside. No colour is an empty square struck through. Palettes are put together in a dialog. These colours belong to furniture, never to the interface.

### Room Plane (on the plan)

A flat fill from the plane sequence (Dessau Yellow, Bauhaus Blue, Plan Red, Concrete Grey, Paper), assigned in drawing order. A room keeps its colour when an earlier one is removed; the next new room takes the colour used least. Inner walls are 1.5px ink lines (3.5px when selected) and the apartment's outer walls 6px, all drawn above the furniture. The room's name and area are placed at the first spot clear of furniture and wall labels, or left out. The selected room shows its wall lengths just inside each wall, or in front of it where furniture leaves no space; without space there either, the length is left out. Each of its walls has a 10px paper grip with an ink frame, in the middle of its longest stretch without a door or window, and can be dragged; a mouse can take the wall anywhere, a finger only at the grip, so moving the plan never moves a wall; the wall whose length is being typed in the inspector carries a yellow line, and an ink two-headed arrow lies across the wall that will move. Where the room is no rectangle the grips grow to 18px and carry the numbers the inspector uses ("Wand 1"). When a dragged wall can go no further, the inspector says why, as it does for typed lengths. After a room is removed the inspector opens with what stays in the plan and "Raum zurückholen".

While drawing, "Ecke zurück | Abbrechen | Raum schließen" form one ruled strip below the hint, on phones along the bottom of the plan, which fills the screen meanwhile; closing is the primary action. A finger closes the room within 24px of the first corner, a mouse within 12px. On touch screens hints name no keys.

### Doors and Windows (on the plan)

Gaps in the wall, drawn in screen space so they stay legible at any zoom: a paper band across the wall, closed by ink lines. A window has three parallel lines; a door has its leaf (3px) and swing arc (1.25px) in the ink of the room it opens into; a doorway is the bare gap. Before placing, the symbol follows the pointer along the wall with a dashed outline. Selected, the band fills Dessau Yellow and the remaining wall is measured to the corners on both sides.

The tool "Tür, Fenster" raises a grid of common sizes; the chosen size turns ink. The inspector has width, height, sill ("Brüstung") and the distance to the corner, as one measures with a tape. A change that does not fit is refused with the reason in a 2px ink frame. Furniture in a door's swing gets the misfit verdict with its measurement ("Steht 13 cm im Schwenkbereich einer Tür.") and the status "Vor der Tür".

### Measurements (on the plan and in 3D)

"Maße", a ruled button next to the zoom group (a cell of the phone bar on phones), writes every wall length and every piece's size at once; pressed it turns ink. It is off by default, a view setting and not part of the plan. The room tour doesn't have it.

- **Walls:** set just inside the room in the plane's ink. Where furniture stands in the way, along the outside of the apartment in ink.
- **Furniture:** on the piece's own top face, running along its width: "220 × 95 × 85 cm", in two lines or without the height where space is short. Pieces too small for that carry it beside them, in the plane's ink.
- **In 3D:** small ruled labels, paper for furniture and ink for walls. What a wall hides has no label.
- Nothing is written over something else. When sizes are left out, a ruled note says how many and to zoom in.

### Inspector Sections and Tables

Sections are titled by a section label, with a meta value or text action aligned right ("Alle 7 zeigen", underlined).

The furniture table has four columns:

- a 12px chip (ink-filled when the piece has an issue);
- the name, as a button;
- the dimensions in tabular numerals;
- the status ("Passt", or "Überlappt" double-underlined), with a yellow "neu" tag until the row has been seen.

Rows are divided by Hairline rules.

### Toolbar and Brand Block

A 64px paper bar on a 3px ink rule. It holds, in order:

- the black brand block with "zuhause" in Baumans;
- the borderless project-name input (ellipsis when long);
- the tool segments;
- the history pair (Rückgängig / Wiederholen);
- the save state in Soft Ink, at the right.

On phones the bar is one row: brand, name with the save state below, Rückgängig, Teilen.

### Furniture Library

Common pieces in typical sizes as equal cells, four to a row, under the Möbel tool. Every cell draws its piece as a block at one shared scale, so a sofa and a stool compare by eye. Below the block are the name (0.75rem, 600, hyphenated) and the footprint in cm. Cells are paper ruled by 1px ink lines; hover fills Render White, and a click places the piece in the centre of the view. Cells are disabled until a room exists.

### Import Preview

The confirmation step of a shop import, framed by a 3px ink rule. It shows:

- the shop's product photo in a ruled square, or "Kein Bild";
- the name, the shop as a link, and "Ist das das richtige Möbel?";
- a hatched notice when values are missing or their order was assumed;
- editable fields for name, the three dimensions and the category, the same as in the catalog's other forms, with a small drawing that says which side is the width and which the depth.

Missing dimensions show the invalid hatch until filled. "Ins Zimmer stellen" (ink) and "Anderer Link" share one ruled strip. The photo loads with `referrerpolicy="no-referrer"`.

### Catalog Groups

The personal catalog sits above the standard sizes. A small two-cell switch, "Nach Shop | Nach Kategorie", groups it; its pressed half turns ink, so yellow stays with the active tool. Each group has a 0.875rem 600 heading with its count and a library grid at the same shared scale. Pieces measured by hand group as "Eigene Maße".

### App Header

The overview pages (Wohnungen, Katalog) share a 64px paper bar on a 3px ink rule. It holds the black brand block and the two places as full-height cells ruled by 1px ink lines. The current place is underlined 3px in ink, not filled yellow, because yellow marks tools and actions, not location.

The signed-in person's name is a cell at the right end and leads to the account page. Signed out, only the brand block remains. Below 380px the cells get narrower and their text 0.8125rem, so the name stays readable.

### Dialog

A paper sheet (max 512px) in a 3px ink frame over the page dimmed with ink at 45%. No shadow, no rounding. Display-face title, sections ruled by 1px ink lines, Schließen at the bottom right. Used for Teilen, the colour palettes and "In welche Wohnung?".

### App Icon

A house in heavy ink lines with a red roof, a yellow and a blue room, on Ground.

### Update Notice and Install Card

The update notice is a paper strip in a 3px ink frame at the bottom centre with "Aktualisieren" (ink) and "Später". The install card is a paper block with a 1px ink rule on Wohnungen (dismissible) and on the account page.

### People Page

For admins, laid out like Wohnungen: one ruled form with the page's yellow action, then open invitations and accounts as lists under 3px rules. "Senden" (ink) appears where the device can share, otherwise "Kopieren" takes its place.

### Shared Plan

Viewers see the editor without tools, forms and actions: the name with "von …" in the bar, "Nur ansehen" where the save state sits, dimensions as text.

### Conflict Card

When two people changed the same thing, a card like the empty-plan start card asks which state counts, and the save state reads "Nicht gespeichert".

### Catalog Page

Two columns, stacked below 1100px. The list comes first for the eye, the keyboard and on phones, where "Möbel hinzufügen" jumps to the form below it.

- **Left:** the catalog, with a count ("3 von 13" while searching), a search field, the order (newest, narrowest, widest, name), the Shop/Kategorie switch and grouped rows. The search takes words in any order, and dimensions.
- **Right, sticky:** "Hinzufügen", with a two-cell switch between the shop import and own measurements, so only one form shows at a time. "Daten holen" or "In den Katalog" is the page's one yellow action. The import preview confirms in ink. The category follows the name until chosen by hand.

Each row has:

- the piece's block in an 80px ruled square, at the page's shared scale;
- the shop photo, when there is one and it loads (not on phones);
- name, W × D × H, and in Soft Ink what the group heading does not already say: the category or the source, with a link to the shop;
- a ruled pair "Einplanen" above "Bearbeiten", as high as the block; on phones side by side across the full width below.

"Einplanen" asks in a dialog which apartment the piece goes into and opens the editor with it placed in the largest room, selected.

Editing opens an inline form framed by a 3px ink rule, with "Entfernen" set apart at its right end. Several can be open at once; Escape asks before it throws changes away. A removed piece leaves "Rückgängig" in its place, in the editor's catalog too, until the page is left. What was saved or failed is said where it happened: at the form, in the row, never at the top of the page.

On phones every control is at least 44px high.

### Plan Thumbnails

Rooms and whole plans drawn at one fixed scale everywhere (1 px = 12 cm), so they compare by size across views: each room in the sidebar's room list, each apartment in the project list (with its outer walls heavier). Rooms keep their plane colour from the plan.

### Empty-Plan Start Card

A paper card with a 3px ink border, centred on an empty canvas. It holds a Baumans headline ("Zeichne deinen ersten Raum."), the snapping rule in Soft Ink, and a ruled pair: a primary "Raum zeichnen" and "Grundriss hochladen".

### Floor Plan Template (on the plan)

A scanned plan lies under the rooms in greyscale, multiplied into the render ground so the grid shows through, at 60% opacity by default. Rooms stay opaque on top of it, so what is already drawn reads as finished and what is left shows in grey. Its state is drawn in line form: a dashed ink frame while the scale is still a guess, a solid frame while it is being moved, no frame once measured. The measured length is a 3px ink line between two yellow points; the segment still following the pointer is dashed.

### Template Panel

The sidebar section "Grundriss-Vorlage", raised to the top while a file is being confirmed or a template tool is active. In order:

- Upload: a preview in a ruled frame with the file name, "Ist das der richtige Grundriss, richtig herum?", ruled page and turn buttons, then "Als Vorlage nehmen" (primary) and "Abbrechen".
- The state in one line ("Maßstab gemessen" or "Maßstab noch nicht gemessen", with why it matters in Soft Ink).
- Three ruled tool cells, "Maßstab messen", "Räume erkennen" and "Verschieben"; the active one fills Dessau Yellow, as in the toolbar. Recognition is disabled until the scale is measured.
- After two points: a length form framed by a 3px ink rule, with the primary "Maßstab setzen".
- "Vorlage zeigen" and an opacity slider, then "Andere Vorlage" and "Vorlage entfernen".

The canvas hint (top-left, below the zoom group on phones) leads through each tool and reports each recognition with its area and how to take it back.

### 3D View

The plan stood upright, drawn in the same language: ink edges on every solid, walls cut as solid ink sections, render-white ground.

- **2D / 3D / Rundgang switch:** the small ruled switch, top-right on the canvas (top-left on phones); its pressed cell turns ink. "Schräg | Von oben | Augenhöhe" takes the scale bar's place, since perspective has no single scale.
- **Style "Zeichnung":** room planes in their exact colours and white blocks; height is shown by flat face tones, not light. It is the default.
- **Styles with materials** (Nordisch, Natur, Klassisch, Industrie) are the one place with light and soft shadows, because materials have to be judged. Material colours are the `--mat-*` properties in `main.css`; they belong to the scene and its swatches, never to the interface.
- **State** keeps its line form: a piece that does not fit is hatched with a 3px outline of its measured box, the selected piece has the 3px outline alone, the selected room a heavier floor line.
- **Style cells:** ruled cells with four flat swatches (floor, wall, seating, storage); the chosen cell turns ink.
- **Comparison:** two halves divided by a 3px ink rule, each captioned in a small ink block; stacked on phones.

### Room Tour

The same drawing from inside, at eye level: ink edges, closed rooms with a plain ceiling, render white behind windows and front doors.

- **Switch:** "Rundgang" is the third cell next to 2D and 3D. The zoom group ends in "Geradeaus" instead of "Einpassen".
- **Room name:** a small ink block top-left, like the comparison's captions.
- **Ways:** paper discs with a 2px ink rim lying on the floor. In a doorway the disc carries a small ruled sign with the next room's name. Hovered, both turn ink; yellow stays with tools and actions.
- **Person:** below the room name, a small ruled label with the body height ("170 cm groß") that opens its field. It adds "gebückt" when the ceiling is lower.
- **Joystick:** on touch screens a paper square with 1px axes and an ink handle, bottom-right. It never shows with a mouse alone.
- **Keys:** with a mouse, a small ruled note names the walking keys until they were used once.
- **Map:** the rooms in their plane colours on paper with a 1px ink frame, bottom-left. One's own position is an ink dot with a paper rim and a translucent ink wedge for the view; the current room has the 3px outline. Every room is a button.
- **No door:** a room without a way out says so in a small ruled note below its name, with "Tür einsetzen" and "Ausblenden".
- **Ways out of view:** the same signs at the left or right edge with an ink wedge pointing where to turn.
- **Phone:** the rooms fill the screen without the phone bar; it only comes up for a chosen piece.

### Slider

A ruled bar like the plan's scale bar: an 8px paper track with a 1px ink frame, filled in ink up to the value, and a square-cornered ink handle with a paper keyline.

## Do's and Don'ts

### Do

- **Do** fill rooms with the plane sequence (#f2c230, #2c5aa0, #d8342a, #b9b9b4, #ffffff) and set text on them in that plane's ink.
- **Do** keep every corner square (0px) and every line ink, at 1px or 3px.
- **Do** state a misfit as an ink block with a Dessau Yellow Baumans headline, an exact measurement, and one suggested fix.
- **Do** show state through line form: solid when settled, dashed while live, doubled and hatched when in conflict.
- **Do** keep German copy, metric units, a decimal comma and tabular numerals.
- **Do** use Baumans only for naming (brand, titles, selected item, verdict) and Comfortaa for everything else.
- **Do** style akaza-ui components in `apps/web/app/assets/css/main.css` through the tokens, never with inline colours.

### Don't

- **Don't** use red, or any warning colour, for errors, collisions or invalid input; red is a room.
- **Don't** add shadows, gradients, blur or rounded corners to the chrome; the focus ring is the only box-shadow.
- **Don't** put an eyebrow or kicker label above a heading.
- **Don't** use a blue selection halo, grey room fills or a property-sheet layout. Those are the category defaults this world rejects.
- **Don't** use Unicode glyphs or emoji as icons; name the action in words.
- **Don't** let labels, dimension lines or controls cross the walls they measure, or sit on furniture (a piece's own size on its own top is the exception); leave a label out rather than collide.
- **Don't** fill more than the active tool and one primary action with yellow in a view.
