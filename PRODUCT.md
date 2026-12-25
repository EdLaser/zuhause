# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

The web app (`apps/web`) comes first. iOS and Android apps are planned later as
native shells around the web app's static build, so they remain `web` for design
purposes. This file is shared by every app in the monorepo; an app may add its
own PRODUCT.md for app-specific overrides.

## Users

Private households: renters and owners planning their own home. Typical
situations are moving into a new apartment, refurnishing a room, or checking
whether a piece of furniture fits before buying it. They are not professional
planners and usually work from a tape measure, a floor plan from the landlord or
estate agent, and product pages of furniture shops.

## Product Purpose

zuhause lets people plan the furniture and layout of their real home: map out the
apartment, try out arrangements, see where new pieces fit, and preview how
different looks and styles work in their own rooms. Success means a user can
answer "does this fit, and does it work here?" with confidence before they buy,
carry or move anything.

## Positioning

All four of these are core, and together they define the product:

- **Exact fit checks.** Everything is measured in real millimetres. The product
  says clearly whether a piece fits inside a room, collides with another piece,
  or blocks a path, instead of leaving it to eyeballing.
- **Shop-agnostic furniture.** Users mix real products from any shop (added by
  link) with pieces they measured themselves. No single retailer's catalog.
- **Your real apartment.** Fast, accurate capture of the user's actual floor plan,
  by drawing it in an editor or scanning an existing floor plan, rather than
  generic room templates.
- **Style exploration.** Comparing looks, materials and styles inside the user's
  own rooms is a main reason to use the product, not an add-on.

## Operating Context

- Used at home, often while measuring with a tape measure or holding a floor plan
  printout, and while browsing furniture shops in another tab.
- Planning happens over days or weeks around a move or a purchase; projects are
  saved and revisited.
- Input sources: hand measurements, landlord or estate-agent floor plans (image
  or PDF), and shop product pages.

## Capabilities and Constraints

- Delivery order: 2D floor plan editor first, 3D view (three.js) after that.
- Rooms: drawn in an editor that maps out the apartment; scanning or importing a
  floor plan must also be possible.
- Furniture: entered by dimensions (width × depth × height) or imported from a
  shop link.
- Data is stored in a backend database (projects with their plans), not only on
  the device.
- Units: metric. Internally integer millimetres; the UI shows centimetres for
  furniture and metres for rooms.
- Language: German first (UI copy, German-speaking market), English added later.
  The current scaffold copy is English and is expected to move to German.
- Terminology: a **project** is one home being planned; a **plan** holds its
  **rooms** and **furniture** (**pieces**).
- Accounts: a project belongs to one person, who shares it by link, to view or to plan together.
- Accounts are by invitation only; an admin sends the links.
- Undecided: how shop data is extracted, and how floor
  plan scans are recognised.

## Brand Commitments

- Name: **zuhause** (German for "at home"), written in lowercase.

## Evidence on Hand

None yet: no users, testimonials, screenshots, partner shops or usage data. Do
not invent any of these.

## Product Principles

1. **Measurements are the truth.** Never round away a problem; if something does
   not fit, say so plainly and show where.
2. **The user's real home, not a template.** Capturing the actual apartment must
   be fast enough that people do it instead of approximating.
3. **Any furniture, from anywhere.** Treat shop products and self-measured pieces
   as equals.
4. **Decide with confidence.** Every feature should help answer "does it fit, and
   does it work here?" before money or effort is spent.
