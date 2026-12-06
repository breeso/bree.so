// Keep the shipping label and the adjacent build output in the same state.
for (const section of document.querySelectorAll(".story-proof")) {
  const demo = section.querySelector("[data-diff-demo]");
  const receipt = section.querySelector("[data-receipt]");
  const diffButton = demo.querySelector("[data-diff-toggle]");
  const receiptButton = receipt.querySelector("[data-receipt-toggle]");
  const operator = receipt.querySelector("[data-receipt-operator]");
  const result = receipt.querySelector("[data-receipt-result]");

  const toggleRule = () => {
    const edited = demo.dataset.state === "passed";
    const state = edited ? "failed" : "passed";
    demo.dataset.state = receipt.dataset.state = state;
    for (const part of demo.querySelectorAll("[data-diff-state]")) {
      part.hidden = part.dataset.diffState !== state;
    }
    operator.textContent = edited ? ">" : ">=";
    result.textContent = edited ? "Shipping due" : "Free shipping";
    receiptButton.textContent = edited ? "Restore >=" : "Try > instead";
    diffButton.textContent = edited ? "Revert change" : "Apply change";
  };

  for (const button of [receiptButton, diffButton]) {
    button.hidden = false;
    button.addEventListener("click", toggleRule);
  }
}

for (const group of document.querySelectorAll("[data-tabs]")) {
  const tabs = [...group.querySelectorAll('[role="tab"]')].filter(tab => tab.closest("[data-tabs]") === group);
  const select = selected => {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !active;
    }
  };
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", event => {
      let next;
      switch (event.key) {
        case "ArrowRight": next = tabs[(index + 1) % tabs.length]; break;
        case "ArrowLeft": next = tabs[(index - 1 + tabs.length) % tabs.length]; break;
        case "Home": next = tabs[0]; break;
        case "End": next = tabs[tabs.length - 1]; break;
        default: return;
      }
      event.preventDefault();
      select(next);
      next.focus();
    });
  });
}

// Resolve the source on click: a tab or the rule operator may have changed.
function enableCopy(button, getPre) {
  const label = button.querySelector("[data-copy-label]") || button;
  const original = label.textContent;
  label.setAttribute("aria-live", "polite");
  let reset;
  button.addEventListener("click", async () => {
    const pre = getPre();
    if (!pre) return;
    let text = pre.innerText;
    if (pre.dataset.lang === "console") {
      text = text.split("\n").filter(line => line.startsWith("$ ")).map(line => line.slice(2)).join("\n");
    }
    try {
      await navigator.clipboard.writeText(text);
      label.textContent = "Copied";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(pre);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      label.textContent = "Selected. Copy it manually";
    }
    button.dataset.done = "";
    clearTimeout(reset);
    reset = setTimeout(() => {
      label.textContent = original;
      delete button.dataset.done;
    }, 2200);
  });
}

for (const button of document.querySelectorAll("[data-copy]")) {
  enableCopy(button, () => {
    const target = document.getElementById(button.dataset.copy);
    if (!target) return null;
    if (target.matches("pre")) return target;
    return [...target.querySelectorAll("pre")].find(pre => pre.getClientRects().length > 0);
  });
}

for (const pre of document.querySelectorAll(".prose pre")) {
  const wrap = document.createElement("div");
  wrap.className = "code";
  pre.replaceWith(wrap);
  wrap.append(pre);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "copy-button";
  button.textContent = "Copy";
  enableCopy(button, () => pre);
  wrap.append(button);
}

const portraitHeader = document.querySelector("[data-portrait-header]");
if (portraitHeader) {
  const disclosures = [...portraitHeader.querySelectorAll("details")];

  function closeOutside(event) {
    for (const item of disclosures) {
      if (item.open && !item.contains(event.target)) item.open = false;
    }
  }

  document.addEventListener("pointerdown", closeOutside);
  document.addEventListener("focusin", closeOutside);

  portraitHeader.addEventListener("click", event => {
    const link = event.target.closest(".portrait-nav-panel a");
    if (link) link.closest("details").open = false;
  });

  portraitHeader.addEventListener("keydown", event => {
    const item = event.target.closest("details");
    if (!item) return;
    const trigger = item.querySelector("summary");
    if (event.key === "Escape" && item.open) {
      item.open = false;
      trigger.focus();
      event.preventDefault();
    } else if (event.key === "ArrowDown" && event.target === trigger) {
      event.preventDefault();
      item.open = true;
      item.querySelector(".portrait-nav-panel a").focus();
    }
  });
}

// A pair of glyph fields registered to the portrait, in source-image coordinates.
(() => {
  const hero = document.getElementById("signal-hero");
  if (!hero) return;

  const canvas = hero.querySelector("[data-signal-canvas]");
  const portrait = hero.querySelector("[data-signal-portrait]");
  const ctx = canvas?.getContext("2d");
  if (!ctx || !portrait) return;

  const sourceWidth = 1400;
  const symbols = [".", ":", "/", "−", "+", "=", ">", "*", "0", "1", "2"];
  const fields = [
    { x: .57, y: .365, rx: .10, ry: .15, lean: -.29, color: "#f2ffbf" },
    { x: .31, y: .91, rx: .108, ry: .20, lean: -.46, color: "#d5f7fa" }
  ];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let visible = false;
  let frame = 0;
  let lastPaint = 0;
  let elapsed = 0;
  let sourceHeight, scale, originX, originY, ratio;
  let layers = [];

  const halos = [
    { x: .552, y: .426, rx: .105, ry: .074, colour: "235,168,62", opacity: .64, angle: -.16 },
    { x: .561, y: .433, rx: .062, ry: .065, colour: "196,243,113", opacity: .57, angle: -.10 },
    { x: .598, y: .286, rx: .070, ry: .057, colour: "226,233,108", opacity: .58, angle: -.15 },
    { x: .640, y: .344, rx: .045, ry: .088, colour: "147,208,248", opacity: .32, angle: -.25 },
    { x: .312, y: .918, rx: .13, ry: .215, colour: "171,223,226", opacity: .49, angle: .74 }
  ];
  // Store gradients as small textures; only their brightness and position change.
  for (const halo of halos) {
    halo.texture = document.createElement("canvas");
    halo.texture.width = halo.texture.height = 128;
    const brush = halo.texture.getContext("2d");
    const light = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
    light.addColorStop(0, `rgba(${halo.colour}, .96)`);
    light.addColorStop(.25, `rgba(${halo.colour}, .67)`);
    light.addColorStop(.7, `rgba(${halo.colour}, .11)`);
    light.addColorStop(1, `rgba(${halo.colour}, 0)`);
    brush.fillStyle = light;
    brush.fillRect(0, 0, 128, 128);
  }

  // Keep cell density consistent from frame to frame; movement comes from
  // the light travelling across the surface rather than random blinking.
  function noise(x, y) {
    const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  function makeLayer(field, fine) {
    const step = fine ? 7 : 17.5;
    const width = sourceWidth * field.rx * (fine ? 1.7 : 1);
    const height = sourceHeight * field.ry * (fine ? 1.22 : 1);
    const centerX = sourceWidth * field.x - (fine ? width * .19 : 0);
    const centerY = sourceHeight * field.y;
    const cells = [];
    for (let y = Math.floor((centerY - height * 1.4) / step) * step; y < centerY + height * 1.4; y += step) {
      const dy = (y - centerY) / height;
      const rowX = centerX + dy * width * field.lean + Math.sin(dy * 3) * width * .12;
      for (let x = Math.floor((rowX - width * 1.6) / step) * step; x < rowX + width * 1.6; x += step) {
        const dx = (x - rowX) / width;
        const edge = 1 - dx * dx * .88 - dy * dy;
        const grain = noise(x, y);
        if (edge < -.25 || (fine && grain < .19)) continue;
        cells.push({ x, y, dx, dy, edge, grain });
      }
    }

    // Rasterise glyphs once. Rendering a few hundred atlas fragments per frame
    // avoids shaping the same small pieces of text throughout the animation.
    const stampSize = fine ? 14 : 30;
    const atlas = document.createElement("canvas");
    atlas.width = stampSize * 2 * symbols.length;
    atlas.height = stampSize * 2;
    const brush = atlas.getContext("2d");
    brush.scale(2, 2);
    brush.font = (fine ? "6" : "17") + "px ui-monospace, Menlo, Consolas, monospace";
    brush.fillStyle = field.color;
    brush.textAlign = "center";
    brush.textBaseline = "middle";
    symbols.forEach((s, i) => brush.fillText(s, stampSize * (i + .5), stampSize / 2));
    return { fine, cells, atlas, stampSize, seed: field.y * 7 };
  }

  function paint() {
    if (!scale || !layers.length) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale * ratio, 0, 0, scale * ratio, originX * ratio, originY * ratio);
    const time = elapsed / 1000;
    ctx.globalCompositeOperation = "screen";
    for (const halo of halos) {
      const breath = Math.sin(time * .66 + halo.x * 28);
      const width = halo.rx * sourceWidth * (1 + breath * .09);
      const height = halo.ry * sourceHeight;
      ctx.save();
      ctx.translate(halo.x * sourceWidth + 4 * breath, halo.y * sourceHeight + 2 * Math.cos(time * .5));
      ctx.rotate(halo.angle);
      ctx.globalAlpha = halo.opacity * (.94 + .06 * breath);
      ctx.drawImage(halo.texture, -width, -height, width * 2, height * 2);
      ctx.restore();
    }
    for (const { fine, cells, atlas, stampSize, seed } of layers) {
      for (const cell of cells) {
        const wave = Math.sin(cell.dx * 4.2 + cell.dy * 5.4 - time * .86 + seed);
        const folds = Math.cos(cell.dy * 7.3 - cell.dx * 1.4 + time * .49 + seed);
        const intensity = cell.edge + .15 * wave + .16 * folds;
        if (intensity <= .04) continue;
        const light = (.65 + .35 * wave) * (.55 + .45 * cell.grain);
        ctx.globalAlpha = Math.min(1, intensity) * light * (fine ? .39 : .97);
        const pattern = .5 + .5 * Math.sin(cell.dx * 3 + folds * 1.65 + time * .68 + cell.grain * 2.4);
        const symbol = Math.min(symbols.length - 1, Math.floor(pattern * symbols.length));
        ctx.drawImage(atlas, symbol * stampSize * 2, 0, stampSize * 2, stampSize * 2,
          cell.x - stampSize / 2, cell.y - stampSize / 2, stampSize, stampSize);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function size() {
    const rect = canvas.getBoundingClientRect();
    const image = portrait.getBoundingClientRect();
    if (!rect.width || !rect.height || !image.width || !image.height) return;
    sourceHeight = sourceWidth * (portrait.naturalHeight / portrait.naturalWidth || 9 / 16);
    const position = getComputedStyle(portrait).objectPosition.split(/\s+/);
    const fraction = value => value?.endsWith("%") ? parseFloat(value) / 100 : .5;
    scale = Math.max(image.width / sourceWidth, image.height / sourceHeight);
    originX = image.left - rect.left + (image.width - sourceWidth * scale) * fraction(position[0]);
    originY = image.top - rect.top + (image.height - sourceHeight * scale) * fraction(position[1]);
    ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    layers = fields.flatMap(field => [makeLayer(field, true), makeLayer(field, false)]);
    paint();
  }

  function tick(now) {
    if (lastPaint === 0 || now - lastPaint >= 55) {
      if (lastPaint) elapsed += Math.min(now - lastPaint, 120);
      lastPaint = now;
      paint();
    }
    frame = requestAnimationFrame(tick);
  }

  function update() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastPaint = 0;
    if (hero.dataset.paused !== "true" && !reduced.matches && visible && !document.hidden) {
      frame = requestAnimationFrame(tick);
    }
  }

  const toggle = hero.querySelector("[data-signal-pause]");
  if (toggle) {
    toggle.hidden = false;
    toggle.addEventListener("click", () => {
      const paused = hero.dataset.paused !== "true";
      hero.dataset.paused = String(paused);
      const action = paused ? "Play animation" : "Pause animation";
      toggle.setAttribute("aria-label", action);
      toggle.title = action;
      update();
    });
  }
  reduced.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  new IntersectionObserver(entries => { visible = entries[0].isIntersecting; update(); }).observe(hero);
  new ResizeObserver(size).observe(canvas);
  portrait.addEventListener("load", size);
  size();
  update();
})();
