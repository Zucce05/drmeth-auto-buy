// ==UserScript==
// @name         Dr. Meth Auto-Buy
// @namespace    drmeth-auto-buy
// @version      1.1.0
// @description  Automatically buys affordable Hire and Upgrade options in Dr. Meth.
// @match        https://drmeth.com/game/index
// @match        https://drmeth.com/game/index.html
// @run-at       document-idle
// @grant        unsafeWindow
// ==/UserScript==

(() => {
    'use strict';

    const game = unsafeWindow;
    const storageKey = 'drmeth-auto-buy-paused';
    const toggleId = 'drmeth-auto-buy-toggle';
    const checkIntervalMs = 1_000;
    const masterDealerIntervalMs = 100;
    const masterDealerBatchSize = 500;

    if (!document.getElementById('BUY1') || document.getElementById(toggleId)) return;

    let paused = localStorage.getItem(storageKey) === '1';
    const toggle = document.createElement('button');
    toggle.id = toggleId;
    toggle.type = 'button';
    toggle.style.cssText = [
        'position:fixed', 'right:12px', 'bottom:12px', 'z-index:1000',
        'padding:6px 10px', 'font:13px system-ui', 'cursor:pointer',
        'color:#fff', 'background:#222', 'border:1px solid #888', 'border-radius:4px',
    ].join(';');

    function updateToggle() {
        toggle.textContent = paused ? 'Auto-buy: Paused' : 'Auto-buy: On';
    }

    toggle.addEventListener('click', () => {
        paused = !paused;
        localStorage.setItem(storageKey, paused ? '1' : '0');
        updateToggle();
    });
    updateToggle();
    document.body.append(toggle);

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
        if (paused || !game.people?.[0] || typeof game.buyp !== 'function') return;

        const [, , cost, , achievements] = game.people[0];
        if (!(game.cnt > cost && game.accomps >= achievements)) return;
        if (findAffordableOneTimeHire()) return;

        // Call the same purchase handler as the Master Dealer button for each hire.
        for (let count = 0; count < masterDealerBatchSize && game.cnt > cost; count++) {
            game.buyp(0);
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
        if (paused || !Array.isArray(game.people) || !Array.isArray(game.upgrades)) return;
        findAffordableOneTimeHire()?.click();
        buyUpgrade();
    }, checkIntervalMs);
    window.setInterval(buyMasterDealers, masterDealerIntervalMs);
})();
