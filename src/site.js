// The landing page demo: change >= to > and back, and show what the build says.
for (const demo of document.querySelectorAll(".demo")) {
  const button = demo.querySelector(".flip-button");
  const mark = demo.querySelector("mark.flip");
  const ok = demo.querySelector(".ok-output");
  const broken = demo.querySelector(".broken-output");
  button.addEventListener("click", () => {
    const breaking = demo.dataset.state === "ok";
    demo.dataset.state = breaking ? "broken" : "ok";
    mark.textContent = breaking ? mark.dataset.broken : mark.dataset.ok;
    ok.hidden = breaking;
    broken.hidden = !breaking;
    button.setAttribute("aria-pressed", String(breaking));
    // On a narrow screen the operator can be scrolled out of view; bring it in.
    const pre = mark.closest("pre");
    const left = mark.offsetLeft - pre.clientWidth / 2;
    if (mark.offsetLeft < pre.scrollLeft || mark.offsetLeft > pre.scrollLeft + pre.clientWidth - 24) pre.scrollLeft = left;
    button.innerHTML = breaking
      ? "Change <code>&gt;</code> back to <code>&gt;=</code>"
      : "Change <code>&gt;=</code> to <code>&gt;</code>";
  });
}

// Tabs, with arrow keys between them.
for (const tabs of document.querySelectorAll("[data-tabs]")) {
  const list = [...tabs.querySelectorAll('[role="tab"]')];
  const select = (tab) => {
    for (const t of list) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    }
  };
  list.forEach((tab, i) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      const next = list[(i + step + list.length) % list.length];
      select(next);
      next.focus();
    });
  });
}

// A copy button on every code block in the docs. For a console session, copy
// only the commands, without the prompt or the output.
for (const pre of document.querySelectorAll(".prose pre")) {
  const wrap = document.createElement("div");
  wrap.className = "code";
  pre.replaceWith(wrap);
  wrap.append(pre);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "copy-button";
  button.textContent = "Copy";
  button.addEventListener("click", async () => {
    let text = pre.innerText;
    if (pre.dataset.lang === "console") {
      text = text.split("\n").filter((l) => l.startsWith("$ ")).map((l) => l.slice(2)).join("\n");
    }
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Select and copy";
    }
    button.dataset.done = "";
    setTimeout(() => { button.textContent = "Copy"; delete button.dataset.done; }, 1600);
  });
  wrap.append(button);
}
