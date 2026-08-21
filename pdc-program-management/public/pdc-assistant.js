(function () {
  "use strict";

  var OWNER_EMAIL = "yuanyl10@motorola.com";
  var ROOT_ID = "pdc-assistant-root";
  var STORAGE_KEY = "pdc-assistant-session-v1";
  if (document.getElementById(ROOT_ID)) return;

  fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" })
    .then(function (response) { return response.ok ? response.json() : null; })
    .then(function (session) {
      var email = session && session.user && session.user.email;
      if (!email || email.toLowerCase() !== OWNER_EMAIL) return;
      mountAssistant();
    })
    .catch(function () {});

  function mountAssistant() {
    if (document.getElementById(ROOT_ID)) return;
    var host = document.createElement("div");
    host.id = ROOT_ID;
    host.setAttribute("data-owner-only", "true");
    document.body.appendChild(host);
    var root = host.attachShadow({ mode: "open" });

    var style = document.createElement("style");
    style.textContent = [
      ":host{all:initial;font-family:-apple-system,BlinkMacSystemFont,\"SF Pro Text\",Inter,Arial,sans-serif;color:#0B1220}",
      "*{box-sizing:border-box}",
      ".panel{position:fixed;right:18px;top:50%;z-index:2147483001;display:flex;width:min(460px,calc(100vw - 36px));height:min(680px,calc(100vh - 104px));overflow:hidden;flex-direction:column;transform:translateY(-50%);border:1px solid rgba(0,102,255,.18);border-radius:24px;background:rgba(255,255,255,.94);box-shadow:0 30px 90px -28px rgba(11,18,32,.38);backdrop-filter:blur(30px) saturate(170%);-webkit-backdrop-filter:blur(30px) saturate(170%);transform-origin:right center}",
      ".panel[hidden]{display:none}",
      ".panel.is-opening{animation:panel-in .32s cubic-bezier(.22,1,.36,1)}",
      "@keyframes panel-in{from{opacity:0;transform:translateY(-50%) translateX(28px) scale(.98)}to{opacity:1;transform:translateY(-50%) translateX(0) scale(1)}}",
      ".header{display:flex;align-items:center;gap:12px;padding:18px 18px 16px;border-bottom:1px solid rgba(11,18,32,.07)}",
      ".mark{display:grid;width:42px;height:42px;flex:0 0 42px;place-items:center;border-radius:50%;background:#071B3B;color:white;box-shadow:0 8px 20px rgba(7,27,59,.22)}",
      ".mark svg{width:23px;height:23px}",
      ".identity{min-width:0;flex:1}",
      ".identity strong{display:block;font-size:16px;line-height:1.25;letter-spacing:-.01em}",
      ".status{display:flex;align-items:center;gap:6px;margin-top:4px;font-size:11.5px;color:#7A88A0}",
      ".dot{width:7px;height:7px;border-radius:50%;background:#16B364;box-shadow:0 0 0 3px rgba(22,179,100,.10)}",
      ".close{display:grid;width:34px;height:34px;place-items:center;border:0;border-radius:50%;background:#F1F4F9;color:#53617A;cursor:pointer;transition:transform .14s ease,background .14s ease}",
      ".close:hover{background:#E8EDF5}.close:active{transform:scale(.94)}.close svg{width:17px;height:17px}",
      ".intro{padding:18px 18px 10px}",
      ".intro h2{margin:0;font-size:19px;line-height:1.3;letter-spacing:-.02em}",
      ".intro p{margin:7px 0 0;font-size:12.5px;line-height:1.55;color:#71809A}",
      ".prompts{display:flex;gap:7px;overflow-x:auto;padding:4px 18px 14px;scrollbar-width:none}",
      ".prompts::-webkit-scrollbar{display:none}",
      ".prompt{flex:0 0 auto;border:1px solid rgba(0,102,255,.14);border-radius:999px;background:#F8FBFF;padding:8px 11px;color:#0758D5;font:500 11.5px inherit;cursor:pointer;transition:transform .14s ease,background .14s ease}",
      ".prompt:hover{background:#EEF6FF}.prompt:active{transform:scale(.97)}",
      ".messages{display:flex;min-height:0;flex:1;flex-direction:column;gap:14px;overflow-y:auto;padding:14px 18px 18px;scroll-behavior:smooth}",
      ".empty{margin:auto 0;padding:24px;text-align:center;color:#8A96AA;font-size:12.5px;line-height:1.55}",
      ".message{display:flex;gap:9px;align-items:flex-start}",
      ".message.user{justify-content:flex-end}",
      ".bubble{max-width:84%;white-space:pre-wrap;overflow-wrap:anywhere;border-radius:15px;padding:10px 12px;font-size:12.5px;line-height:1.55}",
      ".assistant .bubble{background:#F3F6FA;color:#34425B;border-top-left-radius:5px}",
      ".user .bubble{background:#EAF3FF;color:#173A68;border:1px solid rgba(0,102,255,.10);border-top-right-radius:5px}",
      ".thinking{display:inline-flex;align-items:center;gap:5px}.thinking i{width:5px;height:5px;border-radius:50%;background:#72819A;animation:pulse 1s infinite ease-in-out}.thinking i:nth-child(2){animation-delay:.12s}.thinking i:nth-child(3){animation-delay:.24s}",
      "@keyframes pulse{0%,80%,100%{opacity:.28;transform:scale(.8)}40%{opacity:1;transform:scale(1)}}",
      ".composer{padding:12px 14px 14px;border-top:1px solid rgba(11,18,32,.07);background:rgba(255,255,255,.72)}",
      ".input-shell{display:flex;align-items:flex-end;gap:8px;border:1px solid rgba(11,18,32,.10);border-radius:16px;background:white;padding:7px 7px 7px 12px;box-shadow:0 4px 14px rgba(11,18,32,.04)}",
      "textarea{min-height:34px;max-height:112px;flex:1;resize:none;border:0;outline:0;background:transparent;padding:7px 0;color:#172238;font:13px/1.45 inherit}",
      "textarea::placeholder{color:#9AA6B9}",
      ".send{display:grid;width:36px;height:36px;flex:0 0 36px;place-items:center;border:0;border-radius:11px;background:#071B3B;color:white;cursor:pointer;transition:transform .14s ease,opacity .14s ease}",
      ".send:hover{transform:translateY(-1px)}.send:active{transform:scale(.95)}.send:disabled{opacity:.38;cursor:not-allowed;transform:none}.send svg{width:17px;height:17px}",
      ".hint{margin:7px 4px 0;color:#9AA6B9;font-size:10px;text-align:center}",
      "@media(max-width:640px){.panel{right:10px;width:calc(100vw - 20px);height:calc(100vh - 84px);border-radius:20px}}",
      "@media(prefers-reduced-motion:reduce){.panel.is-opening,.thinking i{animation:none}.close,.prompt,.send{transition:none}}",
      "@media(prefers-reduced-transparency:reduce){.panel{background:#fff;backdrop-filter:none;-webkit-backdrop-filter:none}}"
    ].join("");
    root.appendChild(style);

    var panel = element("section", "panel");
    panel.hidden = true;
    panel.setAttribute("aria-label", "PDC Assistant");

    var header = element("header", "header");
    var mark = element("div", "mark");
    mark.innerHTML = icon("sparkles");
    var identity = element("div", "identity");
    var title = document.createElement("strong");
    title.textContent = "PDC Assistant";
    var online = element("div", "status");
    online.appendChild(element("span", "dot"));
    online.appendChild(document.createTextNode("Online"));
    identity.appendChild(title);
    identity.appendChild(online);
    var close = element("button", "close");
    close.type = "button";
    close.setAttribute("aria-label", "Collapse PDC Assistant");
    close.innerHTML = icon("chevron-right");
    header.appendChild(mark);
    header.appendChild(identity);
    header.appendChild(close);

    var intro = element("div", "intro");
    var greeting = document.createElement("h2");
    greeting.textContent = "Hi Yuanyi — how can I help?";
    var introCopy = document.createElement("p");
    introCopy.textContent = "Ask about schedules, risks, roadmaps, or turn rough notes into an executive-ready update.";
    intro.appendChild(greeting);
    intro.appendChild(introCopy);

    var prompts = element("div", "prompts");
    [
      ["Summarize project risks", "Help me summarize the key project risks and propose a concise mitigation plan."],
      ["Find schedule changes", "Help me compare schedule changes. Ask me for the planned and current milestone dates you need."],
      ["Create a status update", "Turn my notes into a concise executive project status update. Ask me for the source notes first."]
    ].forEach(function (item) {
      var button = element("button", "prompt");
      button.type = "button";
      button.textContent = item[0];
      button.addEventListener("click", function () {
        input.value = item[1];
        resizeInput();
        input.focus();
      });
      prompts.appendChild(button);
    });

    var messagesRoot = element("div", "messages");
    messagesRoot.setAttribute("aria-live", "polite");
    var composer = element("form", "composer");
    var inputShell = element("div", "input-shell");
    var input = document.createElement("textarea");
    input.rows = 1;
    input.maxLength = 4000;
    input.placeholder = "Ask about projects, schedules or risks…";
    input.setAttribute("aria-label", "Message PDC Assistant");
    var send = element("button", "send");
    send.type = "submit";
    send.setAttribute("aria-label", "Send message");
    send.innerHTML = icon("send");
    inputShell.appendChild(input);
    inputShell.appendChild(send);
    composer.appendChild(inputShell);
    var hint = element("p", "hint");
    hint.textContent = "AI can make mistakes. Review important project decisions.";
    composer.appendChild(hint);

    panel.appendChild(header);
    panel.appendChild(intro);
    panel.appendChild(prompts);
    panel.appendChild(messagesRoot);
    panel.appendChild(composer);
    root.appendChild(panel);

    var messages = restoreMessages();
    var busy = false;
    renderMessages();

    close.addEventListener("click", closePanel);
    window.addEventListener("pdc-assistant:open", openPanel);
    input.addEventListener("input", resizeInput);
    input.addEventListener("keydown", function (event) {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        composer.requestSubmit();
      }
    });
    composer.addEventListener("submit", function (event) {
      event.preventDefault();
      submitMessage();
    });

    function openPanel() {
      panel.hidden = false;
      panel.classList.remove("is-opening");
      void panel.offsetWidth;
      panel.classList.add("is-opening");
      setTimeout(function () { input.focus(); }, 120);
      sessionStorage.setItem(STORAGE_KEY + ":open", "1");
    }

    function closePanel() {
      panel.hidden = true;
      sessionStorage.removeItem(STORAGE_KEY + ":open");
    }

    function resizeInput() {
      input.style.height = "auto";
      input.style.height = Math.min(input.scrollHeight, 112) + "px";
    }

    function renderMessages() {
      messagesRoot.replaceChildren();
      if (!messages.length) {
        var empty = element("div", "empty");
        empty.textContent = "Start a conversation or choose a suggested task above.";
        messagesRoot.appendChild(empty);
        return;
      }
      messages.forEach(function (message) { appendMessage(message.role, message.content); });
      messagesRoot.scrollTop = messagesRoot.scrollHeight;
    }

    function appendMessage(role, content, thinking) {
      var row = element("div", "message " + role);
      var bubble = element("div", "bubble");
      if (thinking) {
        var dots = element("span", "thinking");
        dots.innerHTML = "<i></i><i></i><i></i>";
        bubble.appendChild(dots);
      } else {
        bubble.textContent = content;
      }
      row.appendChild(bubble);
      messagesRoot.appendChild(row);
      messagesRoot.scrollTop = messagesRoot.scrollHeight;
      return row;
    }

    function submitMessage() {
      var content = input.value.trim();
      if (!content || busy) return;
      busy = true;
      send.disabled = true;
      input.disabled = true;
      messages.push({ role: "user", content: content });
      persistMessages();
      input.value = "";
      resizeInput();
      renderMessages();
      var thinkingRow = appendMessage("assistant", "", true);

      fetch("/api/ai/chat", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: messages, pathname: window.location.pathname })
      })
        .then(function (response) {
          return response.json().then(function (payload) {
            if (!response.ok) throw new Error(payload.error || "AI request failed");
            return payload;
          });
        })
        .then(function (payload) {
          thinkingRow.remove();
          messages.push({ role: "assistant", content: payload.message });
          persistMessages();
          appendMessage("assistant", payload.message);
        })
        .catch(function (error) {
          thinkingRow.remove();
          appendMessage("assistant", error.message || "AI service is unavailable. Please try again.");
        })
        .finally(function () {
          busy = false;
          send.disabled = false;
          input.disabled = false;
          input.focus();
        });
    }

    function restoreMessages() {
      try {
        var parsed = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "[]");
        if (!Array.isArray(parsed)) return [];
        return parsed.slice(-16).filter(function (item) {
          return item && (item.role === "user" || item.role === "assistant") && typeof item.content === "string";
        });
      } catch (_) { return []; }
    }

    function persistMessages() {
      try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-16))); } catch (_) {}
    }

    if (sessionStorage.getItem(STORAGE_KEY + ":open") === "1") openPanel();
  }

  function element(tag, className) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  }

  function icon(name) {
    if (name === "chevron-right") return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9.5 5.5 6.5 6.5-6.5 6.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    if (name === "send") return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m4 5 16 7-16 7 3-7-3-7Z" fill="currentColor"/><path d="M7 12h8" stroke="white" stroke-width="1.5" stroke-linecap="round"/></svg>';
    return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.8c.6 4.3 2.9 6.6 7.2 7.2-4.3.6-6.6 2.9-7.2 7.2-.6-4.3-2.9-6.6-7.2-7.2 4.3-.6 6.6-2.9 7.2-7.2Z" fill="currentColor"/><path d="M18.5 15.5c.25 1.75 1.25 2.75 3 3-1.75.25-2.75 1.25-3 3-.25-1.75-1.25-2.75-3-3 1.75-.25 2.75-1.25 3-3Z" fill="currentColor" opacity=".75"/></svg>';
  }
})();
