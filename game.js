/* Scoundrel – browser implementation
 *
 * Game state model, deck setup, Fisher–Yates shuffle, room logic,
 * card resolution, rendering, and localStorage persistence.
 */

(() => {
  const MAX_HEALTH = 20;
  const STORAGE_CURRENT = "scoundrel-current";
  const STORAGE_SEED = "scoundrel-seed";

  /** @typedef {{suit:string, rank:string, value:number, type:'monster'|'weapon'|'potion'}} Card */

  /** @typedef {{
   *  health:number,
   *  maxHealth:number,
   *  deck:Card[],
   *  room:Card[],
   *  carryCard:Card|null,
   *  turn:number,
   *  weapon:{value:number|null,lastDefeated:number|null,stack:number},
   *  potionUsedThisRoom:boolean,
   *  hasActedThisRoom:boolean,
   *  lastActionAvoid:boolean,
   *  resolvedThisRoom:number,
   *  gameOver:boolean,
   *  log:{type:string,message:string,timestamp:number}[]
   * }} GameState
   */

  /** DOM references */
  const els = {
    healthBarFill: document.getElementById("health-bar-fill"),
    healthText: document.getElementById("health-text"),
    weaponValue: document.getElementById("weapon-value"),
    weaponMeta: document.getElementById("weapon-meta"),
    turnCounter: document.getElementById("turn-counter"),
    deckCount: document.getElementById("deck-count"),
    roomCount: document.getElementById("room-count"),
    roomGrid: document.getElementById("room-grid"),
    roomHint: document.getElementById("room-hint"),
    log: document.getElementById("log"),
    btnNewGame: document.getElementById("btn-new-game"),
    btnRestart: document.getElementById("btn-restart"),
    btnAvoid: document.getElementById("btn-avoid"),
    btnHelp: document.getElementById("btn-help"),
    endModal: document.getElementById("endgame-modal"),
    endMessage: document.getElementById("endgame-message"),
    endScore: document.getElementById("endgame-score"),
    endNew: document.getElementById("endgame-new"),
    endClose: document.getElementById("endgame-close"),
    helpModal: document.getElementById("help-modal"),
    helpClose: document.getElementById("help-close"),
    helpOk: document.getElementById("help-ok"),
  };

  /** @type {GameState} */
  let state;

  /* ---------- Utility ---------- */

  function now() {
    return Date.now();
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function saveCurrent() {
    try {
      localStorage.setItem(STORAGE_CURRENT, JSON.stringify(state));
    } catch {
      // ignore
    }
  }

  function saveSeed() {
    try {
      localStorage.setItem(STORAGE_SEED, JSON.stringify(state));
    } catch {
      // ignore
    }
  }

  function loadCurrent() {
    try {
      const raw = localStorage.getItem(STORAGE_CURRENT);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function loadSeed() {
    try {
      const raw = localStorage.getItem(STORAGE_SEED);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  /* ---------- Deck & shuffle ---------- */

  function createDeck() {
    const suits = ["♣", "♠", "♥", "♦"];
    const ranks = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

    /** @type {Card[]} */
    const full = [];

    for (const suit of suits) {
      for (const rank of ranks) {
        full.push({
          suit,
          rank,
          value: rankToValue(rank),
          type: "monster", // placeholder
        });
      }
    }

    // Filter according to rules
    /** @type {Card[]} */
    const filtered = [];

    for (const card of full) {
      const isRed = card.suit === "♥" || card.suit === "♦";
      const isFace = ["J", "Q", "K"].includes(card.rank);
      const isAce = card.rank === "A";

      if (isRed && (isFace || isAce)) {
        continue; // remove red faces and red aces
      }

      // classify
      if (card.suit === "♣" || card.suit === "♠") {
        card.type = "monster";
      } else if (card.suit === "♦") {
        card.type = "weapon";
      } else if (card.suit === "♥") {
        card.type = "potion";
      }

      // Only keep 2–10 for weapons/potions
      if ((card.type === "weapon" || card.type === "potion") && (card.value < 2 || card.value > 10)) {
        continue;
      }

      filtered.push(card);
    }

    return filtered;
  }

  function rankToValue(rank) {
    if (rank === "A") return 14;
    if (rank === "K") return 13;
    if (rank === "Q") return 12;
    if (rank === "J") return 11;
    return parseInt(rank, 10);
  }

  // Fisher–Yates shuffle
  function shuffle(deck) {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  }

  /* ---------- Game setup ---------- */

  function newGame() {
    const deck = createDeck();
    shuffle(deck);

    state = {
      health: MAX_HEALTH,
      maxHealth: MAX_HEALTH,
      deck,
      room: [],
      carryCard: null,
      turn: 1,
      weapon: { value: null, lastDefeated: null, stack: 0 },
      potionUsedThisRoom: false,
      hasActedThisRoom: false,
      lastActionAvoid: false,
      resolvedThisRoom: 0,
      gameOver: false,
      log: [],
    };

    logInfo("New game started. The dungeon awaits.");
    drawRoom();
    saveSeed();
    saveCurrent();
    renderAll();
  }

  function restartFromSeed() {
    const seed = loadSeed();
    if (!seed) {
      newGame();
      return;
    }
    state = seed;
    logInfo("Run restarted from the beginning.");
    saveCurrent();
    renderAll();
  }

  function restoreOrNew() {
    const saved = loadCurrent();
    if (saved && !saved.gameOver) {
      state = saved;
      logInfo("Restored your previous run.");
      renderAll();
    } else if (saved && saved.gameOver) {
      state = saved;
      renderAll();
      showEndModal();
    } else {
      newGame();
    }
  }

  /* ---------- Logging ---------- */

  function logEntry(type, message) {
    state.log.push({ type, message, timestamp: now() });
    // keep last ~80 entries
    if (state.log.length > 80) {
      state.log.splice(0, state.log.length - 80);
    }
    renderLog();
  }

  function logInfo(msg) {
    logEntry("info", msg);
  }

  function logWeapon(msg) {
    logEntry("weapon", msg);
  }

  function logHeal(msg) {
    logEntry("heal", msg);
  }

  function logDamage(msg) {
    logEntry("damage", msg);
  }

  /* ---------- Room & turn ---------- */

  function drawRoom() {
    state.room = [];
    state.resolvedThisRoom = 0;
    state.potionUsedThisRoom = false;
    state.hasActedThisRoom = false;

    if (state.carryCard) {
      state.room.push(state.carryCard);
      state.carryCard = null;
    }

    while (state.room.length < 4 && state.deck.length > 0) {
      state.room.push(state.deck.shift());
    }

    // If no cards at all, game is over (win)
    if (state.room.length === 0 && state.deck.length === 0) {
      endGame(true);
      return;
    }

    renderRoom();
    updateHUD();
  }

  function canAvoidRoom() {
    if (state.gameOver) return false;
    if (state.room.length !== 4) return false;
    if (state.hasActedThisRoom) return false;
    if (state.lastActionAvoid) return false;
    return true;
  }

  function avoidRoom() {
    if (!canAvoidRoom()) return;
    // Put all 4 cards on bottom of deck in order
    for (const card of state.room) {
      state.deck.push(card);
    }
    state.room = [];
    state.carryCard = null;
    state.turn += 1;
    state.lastActionAvoid = true;
    state.resolvedThisRoom = 0;
    state.potionUsedThisRoom = false;
    state.hasActedThisRoom = false;

    logInfo("You avoided the room. The dungeon shifts...");
    drawRoom();
    saveCurrent();
    renderAll();
  }

  function onCardChosen(index) {
    if (state.gameOver) return;
    const card = state.room[index];
    if (!card) return;
    if (state.resolvedThisRoom >= 3) return;

    state.hasActedThisRoom = true;

    // Once you act, you may avoid again next room
    state.lastActionAvoid = false;

    resolveCard(card);
    state.resolvedThisRoom += 1;

    // Mark card as resolved by replacing with a shallow copy with flag
    state.room[index] = { ...card, _resolved: true };

    if (state.health <= 0) {
      endGame(false);
      saveCurrent();
      renderAll();
      return;
    }

    if (state.resolvedThisRoom >= 3) {
      // Carry the remaining card (the one without _resolved)
      const remaining = state.room.find((c) => !c._resolved);
      state.carryCard = remaining || null;

      // Remove resolved flags
      state.room = [];
      state.turn += 1;
      drawRoom();
    }

    saveCurrent();
    renderAll();
  }

  /* ---------- Card resolution ---------- */

  function resolveCard(card) {
    if (card.type === "weapon") {
      equipWeapon(card);
    } else if (card.type === "potion") {
      usePotion(card);
    } else if (card.type === "monster") {
      fightMonster(card);
    }
  }

  function equipWeapon(card) {
    state.weapon = {
      value: card.value,
      lastDefeated: null, // history reset
      stack: 0,
    };
    logWeapon(`Equipped ♦${card.value}. Weapon history reset.`);
  }

  function usePotion(card) {
    if (state.potionUsedThisRoom) {
      // Potion restriction: only first potion per room heals.
      logInfo(`Discarded extra potion ♥${card.value} (only one potion per room has effect).`);
      return;
    }
    state.potionUsedThisRoom = true;
    const before = state.health;
    state.health = Math.min(state.maxHealth, state.health + card.value);
    const healed = state.health - before;
    if (healed > 0) {
      logHeal(`Drank potion ♥${card.value}, healed ${healed} health.`);
    } else {
      logInfo(`Potion ♥${card.value} had no effect (already at max health).`);
    }
  }

  /**
   * Non-increasing weapon rule example (worked in comments):
   *
   * Suppose you have weapon ♦7.
   * 1) You fight a monster value 10.
   *    Damage = 10 - 7 = 3. You take 3 damage, but the monster is defeated.
   *    lastDefeated becomes 10.
   * 2) Next you fight a monster value 9.
   *    9 <= lastDefeated (10), so you may use the weapon.
   *    Damage = 9 - 7 = 2.
   *    lastDefeated becomes 9.
   * 3) If you then try to fight a monster value 11:
   *    11 > lastDefeated (9), so the weapon cannot be used.
   *    You must fight bare-handed and take full 11 damage.
   */
  function fightMonster(card) {
    const monsterValue = card.value;
    let damage = monsterValue;

    const weaponValue = state.weapon.value;
    const lastDefeated = state.weapon.lastDefeated;

    let usedWeapon = false;

    if (weaponValue != null) {
      const canUseWeapon = lastDefeated == null || monsterValue <= lastDefeated;
      if (canUseWeapon) {
        usedWeapon = true;
        damage = Math.max(0, monsterValue - weaponValue);
        // Monster is defeated regardless of damage taken
        state.weapon.lastDefeated = monsterValue;
        state.weapon.stack += 1;
        logWeapon(
          `Used weapon ♦${weaponValue} on monster ${card.suit}${monsterValue}. ` +
            `Last defeated value is now ${monsterValue}.`
        );
      } else {
        // Weapon cannot be used due to non-increasing rule
        logInfo(
          `Weapon cannot be used on ${card.suit}${monsterValue} (value exceeds last defeated ${lastDefeated}).`
        );
      }
    }

    if (!usedWeapon) {
      // bare-handed
      damage = monsterValue;
    }

    if (damage > 0) {
      state.health -= damage;
      logDamage(
        `Took ${damage} damage from monster ${card.suit}${monsterValue}${
          usedWeapon ? " (after weapon)" : ""
        }.`
      );
    } else {
      logInfo(`Defeated monster ${card.suit}${monsterValue} without taking damage.`);
    }
  }

  /* ---------- End game & scoring ---------- */

  function endGame(won) {
    state.gameOver = true;

    if (won) {
      logInfo("You cleared the dungeon. Victory!");
    } else {
      logDamage("Your health dropped to 0. You fall in the dungeon.");
    }

    const score = computeScore(won);
    const msg = won ? "You survived the dungeon!" : "You were defeated.";
    const scoreText = won
      ? `Score: ${score} (remaining health)`
      : `Score: ${score} (negative sum of remaining monsters)`;

    state.log.push({
      type: "info",
      message: `${msg} ${scoreText}`,
      timestamp: now(),
    });

    renderLog();
    showEndModal();
  }

  function computeScore(won) {
    if (won) {
      return state.health;
    }
    // Loss: negative sum of remaining monster values in deck + room + carry
    let sum = 0;
    const all = [...state.deck, ...state.room];
    if (state.carryCard) all.push(state.carryCard);
    for (const card of all) {
      if (card.type === "monster") {
        sum += card.value;
      }
    }
    return -sum;
  }

  /* ---------- Rendering ---------- */

  function renderAll() {
    updateHUD();
    renderRoom();
    renderLog();
    updateAvoidButton();
  }

  function updateHUD() {
    const pct = state.health / state.maxHealth;
    const clamped = Math.max(0, Math.min(1, pct));
    els.healthBarFill.style.transform = `scaleX(${clamped})`;
    els.healthText.textContent = `${Math.max(0, state.health)} / ${state.maxHealth}`;

    if (state.weapon.value == null) {
      els.weaponValue.textContent = "—";
      els.weaponMeta.textContent = "No weapon";
    } else {
      els.weaponValue.textContent = `♦${state.weapon.value}`;
      if (state.weapon.lastDefeated == null) {
        els.weaponMeta.textContent = "No monsters defeated yet";
      } else {
        els.weaponMeta.textContent = `Last defeated: ${state.weapon.lastDefeated} (${state.weapon.stack} total)`;
      }
    }

    els.turnCounter.textContent = String(state.turn);
    els.deckCount.textContent = String(state.deck.length);
    els.roomCount.textContent = String(state.room.length);
    updateAvoidButton();
  }

  function updateAvoidButton() {
    const can = canAvoidRoom();
    els.btnAvoid.setAttribute("aria-disabled", can ? "false" : "true");
    els.btnAvoid.disabled = !can;
  }

  function renderRoom() {
    const grid = els.roomGrid;
    grid.innerHTML = "";

    state.room.forEach((card, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "card";
      btn.setAttribute("data-index", String(index));
      btn.setAttribute("aria-label", describeCard(card));
      btn.disabled = state.gameOver || !!card._resolved || state.resolvedThisRoom >= 3;

      if (card._resolved) {
        btn.classList.add("resolved");
      }

      if (!card._resolved && state.room.length === 4 && state.resolvedThisRoom === 0 && index === 0 && state.carryCard) {
        // This case is rare; carry card is usually not in room when 4 cards drawn.
        btn.classList.add("carry");
      }

      // If this is the card that will be carried (when 3 resolved), highlight
      if (!card._resolved && state.resolvedThisRoom === 2 && state.room.length === 4) {
        btn.classList.add("carry");
      }

      if (card.type === "monster") btn.classList.add("monster");
      if (card.type === "weapon") btn.classList.add("weapon");
      if (card.type === "potion") btn.classList.add("potion");

      const inner = document.createElement("div");
      inner.className = "card-inner";

      const header = document.createElement("div");
      header.className = "card-header";

      const rank = document.createElement("span");
      rank.className = "card-rank";
      rank.textContent = card.rank;

      const suit = document.createElement("span");
      suit.className = "card-suit";
      suit.textContent = card.suit;

      header.append(rank, suit);

      const type = document.createElement("div");
      type.className = "card-type";
      type.textContent =
        card.type === "monster"
          ? "Monster"
          : card.type === "weapon"
          ? "Weapon"
          : "Potion";

      const footer = document.createElement("div");
      footer.className = "card-footer";

      if (card.type === "monster") {
        footer.textContent = `Value ${card.value}`;
      } else if (card.type === "weapon") {
        footer.textContent = `Weapon value ${card.value}`;
      } else {
        footer.textContent = `Heal ${card.value}`;
      }

      inner.append(header, type, footer);
      btn.appendChild(inner);

      // Flip animation class
      requestAnimationFrame(() => {
        btn.classList.add("revealed");
      });

      btn.addEventListener("click", () => onCardChosen(index));
      btn.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onCardChosen(index);
        }
      });

      grid.appendChild(btn);
    });

    if (state.gameOver) {
      els.roomHint.textContent = "Game over.";
    } else if (state.resolvedThisRoom === 0) {
      els.roomHint.textContent =
        "Choose 3 of the 4 cards to face. The 4th will carry to the next room.";
    } else {
      els.roomHint.textContent = `You have resolved ${state.resolvedThisRoom} of 3 cards in this room.`;
    }
  }

  function describeCard(card) {
    const base =
      card.type === "monster"
        ? `Monster ${card.suit} ${card.value}`
        : card.type === "weapon"
        ? `Weapon ♦ ${card.value}`
        : `Potion ♥ ${card.value}`;
    return base;
  }

  function renderLog() {
    const container = els.log;
    container.innerHTML = "";
    const entries = state.log.slice().reverse(); // newest first

    for (const entry of entries) {
      const div = document.createElement("div");
      div.className = `log-entry ${entry.type}`;

      const time = document.createElement("span");
      time.className = "time";
      const date = new Date(entry.timestamp);
      time.textContent = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      const msg = document.createElement("span");
      msg.textContent = entry.message;

      div.append(time, msg);
      container.appendChild(div);
    }

    // Scroll to top (newest)
    container.scrollTop = 0;
  }

  /* ---------- Modals ---------- */

  function showEndModal() {
    els.endModal.hidden = false;
    const won = state.health > 0 && state.deck.length === 0 && state.room.length === 0;
    const score = computeScore(won);
    els.endMessage.textContent = won ? "You survived the dungeon!" : "You were defeated in the depths.";
    els.endScore.textContent = won
      ? `Final score: ${score} (remaining health)`
      : `Final score: ${score} (negative sum of remaining monsters)`;
    els.endModal.querySelector(".modal").focus?.();
  }

  function hideEndModal() {
    els.endModal.hidden = true;
  }

  function showHelpModal() {
    els.helpModal.hidden = false;
    els.helpModal.querySelector(".modal").focus?.();
  }

  function hideHelpModal() {
    els.helpModal.hidden = true;
  }

  /* ---------- Event wiring ---------- */

  function wireEvents() {
    els.btnNewGame.addEventListener("click", () => {
      newGame();
    });

    els.btnRestart.addEventListener("click", () => {
      restartFromSeed();
    });

    els.btnAvoid.addEventListener("click", () => {
      avoidRoom();
    });

    els.btnHelp.addEventListener("click", () => {
      showHelpModal();
    });

    els.endNew.addEventListener("click", () => {
      hideEndModal();
      newGame();
    });

    els.endClose.addEventListener("click", () => {
      hideEndModal();
    });

    els.helpClose.addEventListener("click", () => {
      hideHelpModal();
    });

    els.helpOk.addEventListener("click", () => {
      hideHelpModal();
    });

    // Close modals with Escape
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!els.helpModal.hidden) hideHelpModal();
        if (!els.endModal.hidden) hideEndModal();
      }
    });
  }

  /* ---------- Init ---------- */

  function init() {
    wireEvents();
    restoreOrNew();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
