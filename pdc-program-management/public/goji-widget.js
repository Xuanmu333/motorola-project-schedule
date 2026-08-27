(function () {
  "use strict";

  if (window.__pdcGojiWidgetMounted) return;
  window.__pdcGojiWidgetMounted = true;

  var GOJI_URL = "https://goji.mot.com/chat";
  var STYLE_ID = "pdc-goji-widget-styles";

  if (!document.getElementById(STYLE_ID)) {
    var style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .pdc-goji-widget {
        position: fixed;
        inset: 0;
        z-index: 55;
        pointer-events: none;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif;
      }

      .pdc-goji-trigger {
        position: absolute;
        right: 0;
        top: 50%;
        display: inline-flex;
        align-items: center;
        gap: 9px;
        min-height: 52px;
        padding: 0 17px 0 13px;
        border: 1px solid rgba(11, 18, 32, 0.1);
        border-right: 0;
        border-radius: 18px 0 0 18px;
        background: rgba(255, 255, 255, 0.86);
        color: #0b1220;
        box-shadow: 0 14px 38px rgba(11, 18, 32, 0.16), inset 0 1px rgba(255, 255, 255, 0.8);
        backdrop-filter: blur(22px) saturate(180%);
        -webkit-backdrop-filter: blur(22px) saturate(180%);
        transform: translateY(-50%);
        cursor: pointer;
        pointer-events: auto;
        transition: background 160ms ease, box-shadow 160ms ease, transform 120ms ease;
      }

      .pdc-goji-trigger:hover {
        background: rgba(255, 255, 255, 0.96);
        box-shadow: 0 16px 42px rgba(11, 18, 32, 0.2), inset 0 1px rgba(255, 255, 255, 0.9);
      }

      .pdc-goji-trigger:active {
        transform: translateY(-50%) scale(0.97);
      }

      .pdc-goji-trigger:focus-visible,
      .pdc-goji-icon-button:focus-visible,
      .pdc-goji-open-link:focus-visible {
        outline: 3px solid rgba(0, 102, 255, 0.32);
        outline-offset: 2px;
      }

      .pdc-goji-mark {
        display: grid;
        width: 30px;
        height: 30px;
        place-items: center;
        border-radius: 10px;
        background: linear-gradient(145deg, #111d33, #061126);
        color: white;
        font-size: 15px;
        font-weight: 700;
        letter-spacing: -0.04em;
        box-shadow: 0 7px 18px rgba(6, 17, 38, 0.24);
      }

      .pdc-goji-trigger-label {
        font-size: 14px;
        font-weight: 650;
        letter-spacing: -0.01em;
      }

      .pdc-goji-panel {
        position: absolute;
        right: 20px;
        top: 86px;
        bottom: 20px;
        display: flex;
        width: min(520px, calc(100vw - 40px));
        overflow: hidden;
        flex-direction: column;
        border: 1px solid rgba(11, 18, 32, 0.1);
        border-radius: 24px;
        background: rgba(255, 255, 255, 0.92);
        box-shadow: 0 28px 90px rgba(11, 18, 32, 0.2), inset 0 1px rgba(255, 255, 255, 0.92);
        backdrop-filter: blur(26px) saturate(175%);
        -webkit-backdrop-filter: blur(26px) saturate(175%);
        opacity: 0;
        transform: translateX(calc(100% + 32px)) scale(0.985);
        transform-origin: right center;
        pointer-events: none;
        visibility: hidden;
        transition: transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease, visibility 0s linear 320ms;
      }

      .pdc-goji-widget[data-open="true"] .pdc-goji-trigger {
        opacity: 0;
        transform: translate(18px, -50%) scale(0.94);
        pointer-events: none;
      }

      .pdc-goji-widget[data-open="true"] .pdc-goji-panel {
        opacity: 1;
        transform: translateX(0) scale(1);
        pointer-events: auto;
        visibility: visible;
        transition: transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease, visibility 0s;
      }

      .pdc-goji-header {
        display: flex;
        min-height: 66px;
        align-items: center;
        gap: 12px;
        padding: 12px 14px 12px 16px;
        border-bottom: 1px solid rgba(11, 18, 32, 0.07);
        background: rgba(255, 255, 255, 0.78);
      }

      .pdc-goji-heading {
        min-width: 0;
        flex: 1;
      }

      .pdc-goji-title {
        margin: 0;
        color: #0b1220;
        font-size: 15px;
        font-weight: 670;
        letter-spacing: -0.015em;
      }

      .pdc-goji-status {
        display: flex;
        align-items: center;
        gap: 6px;
        margin: 3px 0 0;
        color: #748098;
        font-size: 11.5px;
      }

      .pdc-goji-status-dot {
        width: 6px;
        height: 6px;
        border-radius: 999px;
        background: #22b573;
        box-shadow: 0 0 0 3px rgba(34, 181, 115, 0.1);
      }

      .pdc-goji-actions {
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .pdc-goji-open-link,
      .pdc-goji-icon-button {
        display: grid;
        height: 36px;
        place-items: center;
        border: 0;
        border-radius: 12px;
        background: rgba(243, 246, 251, 0.92);
        color: #536078;
        text-decoration: none;
        cursor: pointer;
        transition: background 150ms ease, color 150ms ease, transform 100ms ease;
      }

      .pdc-goji-open-link {
        width: 36px;
      }

      .pdc-goji-icon-button {
        width: 36px;
        padding: 0;
      }

      .pdc-goji-open-link:hover,
      .pdc-goji-icon-button:hover {
        background: #e9eef6;
        color: #0b1220;
      }

      .pdc-goji-open-link:active,
      .pdc-goji-icon-button:active {
        transform: scale(0.94);
      }

      .pdc-goji-frame-wrap {
        position: relative;
        min-height: 0;
        flex: 1;
        background: #f7f9fc;
      }

      .pdc-goji-loading {
        position: absolute;
        inset: 0;
        display: grid;
        place-items: center;
        color: #748098;
        font-size: 13px;
        transition: opacity 180ms ease;
      }

      .pdc-goji-frame-wrap[data-loaded="true"] .pdc-goji-loading {
        opacity: 0;
        pointer-events: none;
      }

      .pdc-goji-frame {
        position: relative;
        z-index: 1;
        display: block;
        width: 100%;
        height: 100%;
        border: 0;
        background: white;
      }

      @media (max-width: 640px) {
        .pdc-goji-trigger {
          top: auto;
          bottom: 26px;
          min-height: 50px;
          transform: none;
        }

        .pdc-goji-trigger:active {
          transform: scale(0.97);
        }

        .pdc-goji-widget[data-open="true"] .pdc-goji-trigger {
          transform: translateX(18px) scale(0.94);
        }

        .pdc-goji-panel {
          inset: 80px 10px 10px;
          width: auto;
          border-radius: 22px;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .pdc-goji-trigger,
        .pdc-goji-panel {
          transition-duration: 120ms;
          transform: none;
        }

        .pdc-goji-widget[data-open="true"] .pdc-goji-trigger {
          transform: none;
        }
      }

      @media (prefers-reduced-transparency: reduce) {
        .pdc-goji-trigger,
        .pdc-goji-panel,
        .pdc-goji-header {
          background: #ffffff;
          backdrop-filter: none;
          -webkit-backdrop-filter: none;
        }
      }
    `;
    document.head.appendChild(style);
  }

  var root = document.createElement("div");
  root.className = "pdc-goji-widget";
  root.dataset.open = "false";
  root.innerHTML = `
    <button class="pdc-goji-trigger" type="button" aria-label="Open Goji" aria-expanded="false">
      <span class="pdc-goji-mark" aria-hidden="true">G</span>
      <span class="pdc-goji-trigger-label">Goji</span>
    </button>
    <section class="pdc-goji-panel" role="dialog" aria-label="Goji assistant" aria-hidden="true">
      <header class="pdc-goji-header">
        <span class="pdc-goji-mark" aria-hidden="true">G</span>
        <div class="pdc-goji-heading">
          <p class="pdc-goji-title">Goji</p>
          <p class="pdc-goji-status"><span class="pdc-goji-status-dot" aria-hidden="true"></span>Connected service</p>
        </div>
        <div class="pdc-goji-actions">
          <a class="pdc-goji-open-link" href="${GOJI_URL}" target="_blank" rel="noopener noreferrer" aria-label="Open Goji in a new window" title="Open in new window">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14 5h5v5M13 11l6-6M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </a>
          <button class="pdc-goji-icon-button" type="button" aria-label="Close Goji" title="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m15 6-6 6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        </div>
      </header>
      <div class="pdc-goji-frame-wrap" data-loaded="false">
        <div class="pdc-goji-loading">Loading Goji…</div>
        <iframe class="pdc-goji-frame" title="Goji chat" data-src="${GOJI_URL}" allow="clipboard-read; clipboard-write; microphone" referrerpolicy="strict-origin-when-cross-origin"></iframe>
      </div>
    </section>
  `;

  document.body.appendChild(root);

  var trigger = root.querySelector(".pdc-goji-trigger");
  var closeButton = root.querySelector(".pdc-goji-icon-button");
  var panel = root.querySelector(".pdc-goji-panel");
  var frameWrap = root.querySelector(".pdc-goji-frame-wrap");
  var frame = root.querySelector(".pdc-goji-frame");
  var frameStarted = false;

  function setOpen(open) {
    root.dataset.open = open ? "true" : "false";
    trigger.setAttribute("aria-expanded", open ? "true" : "false");
    panel.setAttribute("aria-hidden", open ? "false" : "true");

    if (open) {
      if (!frameStarted) {
        frameStarted = true;
        frame.src = frame.dataset.src;
      }
      window.setTimeout(function () { closeButton.focus(); }, 120);
    } else {
      trigger.focus();
    }
  }

  trigger.addEventListener("click", function () { setOpen(true); });
  closeButton.addEventListener("click", function () { setOpen(false); });
  frame.addEventListener("load", function () { frameWrap.dataset.loaded = "true"; });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && root.dataset.open === "true") setOpen(false);
  });
})();
