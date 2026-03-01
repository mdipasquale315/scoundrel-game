# Scoundrel – Solo Card Dungeon (Web Version)

A polished, browser-based implementation of the solo card game **Scoundrel**.  
Built with vanilla HTML, CSS, and JavaScript as a mobile‑first, accessible portfolio project.

---

## Game overview

You delve into a dungeon represented by a modified 52‑card deck.  
You manage:

- **Health**: starts at 20 (max 20)
- **Weapons**: ♦ 2–10
- **Potions**: ♥ 2–10

Your goal is to **survive** until the dungeon deck is cleared.  
You **win** if you clear the deck. You **lose** if your health reaches 0.

Your final score:

- **Win** → score = remaining health
- **Loss** → score = negative sum of all remaining monster values in the deck and room

---

## Deck construction

Start from a standard 52‑card deck.

Remove:

- Jokers (if present)
- Red face cards: J/Q/K ♥♦
- Red Aces: A♥, A♦

Remaining 44 cards:

- **26 Monsters** – all ♣ and ♠  
  Values: 2–10, J=11, Q=12, K=13, A=14
- **9 Weapons** – ♦ 2–10
- **9 Potions** – ♥ 2–10

The deck is shuffled using a Fisher–Yates shuffle.

---

## Gameplay

### Room & turn structure

At the start of each turn:

1. Draw cards until **4 cards are visible**.  
2. These 4 cards form the **Room**.

You must choose to either:

- **Avoid the Room**
- **Face the Room**

### Avoiding a room

- Put **all 4 cards** on the **bottom of the deck in order**.
- You **cannot avoid two rooms in a row**.
- You can only avoid **before resolving any card** in the current room.

### Facing a room

- Choose and resolve **3 of the 4 cards** in any order.
- The **4th card** is carried forward as the **first card of the next room**.

---

## Card types & resolution

### Weapons (♦)

- When chosen, you **equip** the weapon immediately.
- It **replaces** your old weapon and discards its monster stack.
- The weapon’s **history resets** (see non‑increasing rule below).

### Potions (♥)

- Heal by the card’s value, up to a **maximum of 20 health**.
- Only **one potion per room** has effect.
- Additional potions in the same room are **discarded without effect**.

### Monsters (♣ / ♠)

- **Bare‑handed**: you take damage equal to the monster’s full value.
- **With a weapon**:
  - Damage = `monster value − weapon value` (minimum 0).
  - The monster is **defeated** even if you take damage.
  - The monster is stacked on the weapon and updates the weapon’s **last defeated value**.

---

## Non‑increasing weapon rule

A weapon can only be used against monsters whose value is **less than or equal to** the last monster it defeated.

- When you first equip a weapon, its history is empty, so it can be used against **any monster**.
- After defeating a monster of value `X`, the weapon’s **last defeated value** becomes `X`.
- You may then use the weapon only on monsters with value `≤ X`.

**Example:**

1. You equip **♦7**.
2. You fight a monster of value **10**:
   - Damage = 10 − 7 = 3 → you take 3 damage.
   - Monster is defeated; last defeated value = 10.
3. You fight a monster of value **9**:
   - 9 ≤ 10 → weapon allowed.
   - Damage = 9 − 7 = 2.
   - last defeated value = 9.
4. You try to fight a monster of value **11**:
   - 11 > 9 → weapon **cannot** be used.
   - You must fight bare‑handed and take 11 damage.

---

## Ending & scoring

The game ends immediately when:

- Your **health ≤ 0** → **loss**
- The **deck is empty** and no cards remain in the room → **win**

Scoring:

- **Win**: score = remaining health
- **Loss**: score = `0 − (sum of remaining monster values in deck + room + carry card)`

The end‑game modal shows your outcome and final score.

---

## Controls & UI

### HUD (top)

- **Health meter** with animated bar and numeric value.
- **Equipped weapon panel** showing:
  - Weapon value (♦N) or “—”
  - Last defeated monster value and stack count.
- **Turn counter**
- **Deck count**
- **Room count**
- **Buttons**:
  - **New Game** – start a fresh run with a new shuffled deck.
  - **Restart Run** – restart from the beginning of the current run (same deck order).
  - **Avoid Room** – avoid the current room (when allowed).
  - **Help / Rules** – open the rules modal.

### Room (center)

- 4 cards laid out in a responsive grid.
- Cards are visually distinct:
  - Monsters, weapons, and potions each have their own color treatment.
- Flip‑in animation on reveal (respects `prefers-reduced-motion`).
- Clear hint text about how many cards you’ve resolved in the current room.

### Action log (bottom)

- Scrollable log of events.
- Categorized entries:
  - Info
  - Weapon events
  - Healing
  - Damage
- Implemented as an **ARIA live region** for screen readers.

---

## Accessibility

- Fully keyboard operable:
  - Tab / Shift+Tab to move between controls and cards.
  - Enter / Space to activate a focused card or button.
- Visible focus styles using a high‑contrast focus ring.
- Log uses `aria-live="polite"` for incremental updates.
- Modals use `role="dialog"` and `aria-modal="true"`.
- Animations respect `prefers-reduced-motion` and are minimized when enabled.

---

## Persistence & restart

Game state is persisted in `localStorage`:

- `scoundrel-current` – the current in‑progress run.
- `scoundrel-seed` – the initial state of the current run (for **Restart Run**).

On page load:

- If a non‑finished run exists, it is restored.
- If a finished run exists, it is shown with the end‑game modal.
- Otherwise, a new game is started.

---

## File structure

- `index.html`  
  Main HTML structure: HUD, room grid, log, modals, and controls.

- `styles.css`  
  Visual design, responsive layout, card styling, HUD, animations, and accessibility styles.

- `game.js`  
  All game logic:
  - Deck creation and Fisher–Yates shuffle
  - Game state model
  - Room drawing and avoid/face logic
  - Card resolution (monsters, weapons, potions)
  - Non‑increasing weapon rule
  - Potion restriction
  - Carry‑forward room logic
  - End‑game detection and scoring
  - LocalStorage persistence
  - Rendering of HUD, room, and log

---

## How to run

1. Download or clone this project.
2. Open `index.html` in any modern browser (no build step or server required).
3. Play using mouse, touch, or keyboard.

Enjoy exploring the dungeon—and seeing how much health you can keep when you reach the end.