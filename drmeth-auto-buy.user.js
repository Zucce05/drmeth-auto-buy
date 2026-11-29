// ==UserScript==
// @name         Dr. Meth Auto-Buy
// @namespace    drmeth-auto-buy
// @version      1.2.2
// @description  Buys affordable hires and upgrades and optionally speeds up dealer sales in Dr. Meth.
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
    const buyToggleId = 'drmeth-auto-buy-toggle';
    const checkIntervalMs = 1_000;
    const fastCheckIntervalMs = 100;
    const masterDealerBatchSize = 50_000;
    const extraSalesPerCheck = 99;

    if (!document.getElementById('BUY1') || document.getElementById(buyToggleId)) return;

    let buyPaused = localStorage.getItem(buyStorageKey) === '1';
    let sellEnabled = localStorage.getItem(sellStorageKey) === '1';
    const controls = document.createElement('div');
    controls.style.cssText = [
        'position:fixed', 'right:12px', 'bottom:12px', 'z-index:1000', 'display:flex', 'gap:6px',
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

    function updateToggles() {
        buyToggle.textContent = buyPaused ? 'Auto-buy: Paused' : 'Auto-buy: On';
        sellToggle.textContent = sellEnabled ? 'Auto-sell: On' : 'Auto-sell: Off';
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
    updateToggles();
    controls.append(buyToggle, sellToggle);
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
        if (buyPaused || !game.people?.[0] || typeof game.buyp !== 'function') return;

        const [, , cost, , achievements] = game.people[0];
        if (!(game.cnt > cost && game.accomps >= achievements)) return;
        if (findAffordableOneTimeHire()) return;

        // Call the same purchase handler as the Master Dealer button for each hire.
        for (let count = 0; count < masterDealerBatchSize && game.cnt > cost; count++) {
            game.buyp(0);
        }
    }

    function sellGrams() {
        if (!sellEnabled || game.loaded !== 1 || typeof game.deal !== 'function') return;
        if (!(game.houses?.[1]?.[3] > 0 && game.cooked > 0)) return;
        if (game.people?.[1]?.[3] > 0 && Number(game.paused) === 1) return;

        // Each call runs one regular dealer sale without advancing production or other timers.
        for (let count = 0; count < extraSalesPerCheck && game.cooked > 0; count++) {
            game.deal();
        }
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
        findAffordableOneTimeHire()?.click();
        buyUpgrade();
    }, checkIntervalMs);
    window.setInterval(() => {
        sellGrams();
        buyMasterDealers();
    }, fastCheckIntervalMs);
})();
