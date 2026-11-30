// ==UserScript==
// @name         Dr. Meth Auto-Buy
// @namespace    drmeth-auto-buy
// @version      1.5.0
// @description  Automates hires, upgrades, dealer sales, Star production, and purity in Dr. Meth.
// @match        https://drmeth.com/game/index
// @match        https://drmeth.com/game/index.html
// @run-at       document-idle
// @grant        unsafeWindow
// ==/UserScript==

(() => {
    'use strict';

    const game = unsafeWindow;
    const buyStorageKey = 'drmeth-auto-buy-paused';
    const sellStorageKey = 'drmeth-auto-sell-enabled';
    const starsStorageKey = 'drmeth-auto-stars-enabled';
    const purityStorageKey = 'drmeth-auto-purity-enabled';
    const buyToggleId = 'drmeth-auto-buy-toggle';
    const checkIntervalMs = 1_000;
    const fastCheckIntervalMs = 100;
    const masterDealerBatchSize = 50_000;
    const extraSalesPerCheck = 99;
    const balanceCheckIntervalMs = 15 * 60 * 1_000;
    const coresPerBatch = 500;
    const starLocation = 11;
    const superChemist = 3;
    const cookLocations = [2, 3, 4, 5, 6, 7, 8, 9, 10, starLocation, 13, 14];
    const starsModes = ['Off', 'Balance', 'Max'];

    if (!document.getElementById('BUY1') || document.getElementById(buyToggleId)) return;

    let buyPaused = localStorage.getItem(buyStorageKey) === '1';
    let sellEnabled = localStorage.getItem(sellStorageKey) === '1';
    let starsMode = starsModes[Number(localStorage.getItem(starsStorageKey))] ?? 'Off';
    let purityEnabled = localStorage.getItem(purityStorageKey) === '1';
    let nextBalanceCheck = 0;
    const controls = document.createElement('div');
    controls.style.cssText = [
        'position:fixed', 'right:12px', 'bottom:12px', 'z-index:1000', 'display:flex', 'gap:6px',
        'flex-wrap:wrap', 'justify-content:flex-end', 'max-width:calc(100% - 24px)',
    ].join(';');

    function createToggle(id) {
        const button = document.createElement('button');
        button.id = id;
        button.type = 'button';
        button.style.cssText = [
            'padding:6px 10px', 'font:13px system-ui', 'cursor:pointer',
            'color:#fff', 'background:#222', 'border:1px solid #888', 'border-radius:4px',
        ].join(';');
        return button;
    }

    const buyToggle = createToggle(buyToggleId);
    const sellToggle = createToggle('drmeth-auto-sell-toggle');
    const starsToggle = createToggle('drmeth-auto-stars-toggle');
    const purityToggle = createToggle('drmeth-auto-purity-toggle');
    starsToggle.title = 'Click to cycle Off, Balance (15 minutes), and Max (every tick). Max pauses Auto-buy hires.';
    purityToggle.title = 'Times purity clicks and hires the Super Chemist when unlocked and affordable.';

    function updateToggles() {
        buyToggle.textContent = buyPaused ? 'Auto-buy: Paused' : 'Auto-buy: On';
        sellToggle.textContent = sellEnabled ? 'Auto-sell: On' : 'Auto-sell: Off';
        starsToggle.textContent = `Auto-stars: ${starsMode}`;
        purityToggle.textContent = purityEnabled ? 'Auto-purity: On' : 'Auto-purity: Off';
    }

    buyToggle.addEventListener('click', () => {
        buyPaused = !buyPaused;
        localStorage.setItem(buyStorageKey, buyPaused ? '1' : '0');
        updateToggles();
    });
    sellToggle.addEventListener('click', () => {
        sellEnabled = !sellEnabled;
        localStorage.setItem(sellStorageKey, sellEnabled ? '1' : '0');
        updateToggles();
    });
    starsToggle.addEventListener('click', () => {
        const nextMode = (starsModes.indexOf(starsMode) + 1) % starsModes.length;
        starsMode = starsModes[nextMode];
        nextBalanceCheck = 0;
        localStorage.setItem(starsStorageKey, String(nextMode));
        updateToggles();
    });
    purityToggle.addEventListener('click', () => {
        purityEnabled = !purityEnabled;
        localStorage.setItem(purityStorageKey, purityEnabled ? '1' : '0');
        updateToggles();
    });
    updateToggles();
    controls.append(buyToggle, sellToggle, starsToggle, purityToggle);
    document.body.append(controls);

    function findAffordableOneTimeHire() {
        for (let index = 1; index < game.people.length; index++) {
            const [, , cost, owned, achievements] = game.people[index];
            if (game.cnt > cost && game.accomps >= achievements && owned < 1) {
                const button = document.getElementById(`OPTB${index + 1}`);
                if (button) return button;
            }
        }

        return null;
    }

    function buyMasterDealers() {
        if (buyPaused || starsMode === 'Max' || !game.people?.[0] || typeof game.buyp !== 'function') return;

        const [, , cost, , achievements] = game.people[0];
        if (!(game.cnt > cost && game.accomps >= achievements)) return;
        if (findAffordableOneTimeHire()) return;

        // Call the same purchase handler as the Master Dealer button for each hire.
        for (let count = 0; count < masterDealerBatchSize && game.cnt > cost; count++) {
            game.buyp(0);
        }
    }

    function dealerSalesPaused() {
        return game.people?.[1]?.[3] > 0 && Number(game.paused) === 1;
    }

    function raisePurity() {
        if (!purityEnabled || game.loaded !== 1) return;
        const chemist = game.people?.[superChemist];
        if (!chemist) return;

        const [, , cost, owned, achievements] = chemist;
        if (owned < 1) {
            if (game.cnt > cost && game.accomps >= achievements && typeof game.buyp === 'function') {
                game.buyp(superChemist);
            }
            return;
        }

        // The game clears this flag after a hit. An early click would reset the combo.
        if (Number(game.comboclick) === 1 && typeof game.clicked === 'function') game.clicked(3);
    }

    function sellGrams() {
        if (!sellEnabled || game.loaded !== 1 || typeof game.deal !== 'function') return;
        if (!(game.houses?.[1]?.[3] > 0 && game.cooked > 0)) return;
        if (dealerSalesPaused()) return;

        // Each call runs one regular dealer sale without advancing production or other timers.
        for (let count = 0; count < extraSalesPerCheck && game.cooked > 0; count++) {
            game.deal();
        }
    }

    function buyStarsAndCores() {
        if (starsMode === 'Off' || game.loaded !== 1) return;
        const star = game.houses?.[starLocation];
        if (!star || typeof game.buyh !== 'function' || typeof game.buy !== 'function') return;

        let shortfall = Infinity;
        if (starsMode === 'Balance') {
            const now = Date.now();
            if (now < nextBalanceCheck) return;
            nextBalanceCheck = now + balanceCheckIntervalMs;
            if (dealerSalesPaused() || typeof game.workers !== 'function') return;

            // Production and dealer demand share the same grams-per-worker factor in the game.
            // Compare the normal cook rate with full dealer demand, even if inventory is empty.
            const upgrades = game.upgrades;
            const dealBonus = upgrades[2][3] + 2 * upgrades[10][3] + 3 * upgrades[12][3] +
                upgrades[8][3] + upgrades[9][3];
            const salesPerTick = sellEnabled ? 1 + extraSalesPerCheck : 1;
            const demand = game.workers(1) * (1 + dealBonus / 10) * salesPerTick;
            if (!(demand > 0)) return;

            const production = cookLocations.reduce((total, location) => total + game.workers(location), 0);
            shortfall = demand - production;
        }

        let starRow = game.houseorder.findIndex(location => Number(location) === starLocation) + 1;
        const starCost = game.pcosts[starLocation];
        const coreCost = star[9];

        for (let purchased = 0; purchased < coresPerBatch; purchased++) {
            if (shortfall < 0 || !(game.cnt >= coreCost)) return;
            if (star[3] >= star[1] * star[4]) {
                if (!starRow && game.houseorder.length >= 5) return;
                if (!(game.cnt > starCost && game.cnt - starCost >= coreCost)) return;

                const previousStars = star[1];
                game.buyh(starLocation);
                if (!(star[1] > previousStars)) return;
                if (!starRow) starRow = game.houseorder.length;
            }

            // Worker purchases use the Star row (one-based), not its location ID.
            if (!starRow) return;
            const previousCores = star[3];
            game.buy(starRow);
            if (!(star[3] > previousCores)) return;
            shortfall -= (star[3] - previousCores) * star[11];
        }

        // Let a large Balance purchase continue on the next fast tick until the shortfall is filled.
        if (starsMode === 'Balance' && shortfall >= 0) nextBalanceCheck = 0;
    }

    function buyUpgrade() {
        let candidate = null;

        for (const [index, [, cost, odds, owned, requiredFeeds]] of game.upgrades.entries()) {
            if (Number(owned) !== 0 || game.cooked < cost || game.cfed < requiredFeeds) continue;
            if (index >= 12 && Number(game.joelock) !== 1) continue;

            const buttonId = index < 12 ? `OPTC${index + 1}` : `OPTE${index - 11}`;
            const button = document.getElementById(buttonId);
            if (!button) continue;

            candidate ??= button;
            // The game compares odds strictly against an integer roll from 1 to 100.
            if (odds > 100) {
                candidate = button;
                break;
            }
        }

        candidate?.click();
    }

    window.setInterval(() => {
        if (buyPaused || !Array.isArray(game.people) || !Array.isArray(game.upgrades)) return;
        if (starsMode !== 'Max') findAffordableOneTimeHire()?.click();
        buyUpgrade();
    }, checkIntervalMs);
    window.setInterval(() => {
        sellGrams();
        raisePurity();
        buyStarsAndCores();
        buyMasterDealers();
    }, fastCheckIntervalMs);
})();
