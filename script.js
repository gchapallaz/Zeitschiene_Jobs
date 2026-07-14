(() => {
  "use strict";

  const CONFIG = {
    dataUrl: "./data/timeline.tsv",
    imageBaseUrl: "./images/",
    yearStep: 2,
    topPaddingMonths: 2,
    bottomPaddingMonths: 1,
    compactBarHeight: 58,
    hoverCloseDelayMs: 320,
  };

  const timeline = document.querySelector("#timeline");
  const timelineStatus = document.querySelector("#timelineStatus");
  const timelineScroll = document.querySelector("#timelineScroll");
  const popover = document.querySelector("#timelinePopover");
  const popoverImages = document.querySelector("#popoverImages");
  const popoverCompanyLink = document.querySelector("#popoverCompanyLink");
  const popoverPeriod = document.querySelector("#popoverPeriod");
  const popoverDescription = document.querySelector("#popoverDescription");

  let activeBar = null;
  let isPinned = false;
  let resizeFrame = null;
  let hideTimer = null;
  let records = [];

  init().catch((error) => {
    console.error(error);
    timelineStatus.textContent = `Die Zeitschiene konnte nicht geladen werden: ${error.message}`;
  });

  async function init() {
    const response = await fetch(CONFIG.dataUrl, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`TSV-Datei nicht gefunden (${response.status})`);
    }

    const text = await response.text();
    const parsedRows = parseDelimited(text, "\t");
    records = normalizeRecords(parsedRows);

    if (!records.length) {
      throw new Error("Die TSV-Datei enthält keine gültigen Einträge.");
    }

    renderTimeline(records);
    bindGlobalEvents();
  }

  function normalizeRecords(rows) {
    return rows
      .map((row, index) => {
        const start = parseDate(row.Start);
        const end = row.End?.trim() ? parseDate(row.End) : new Date();
        const companyName = (row.CompanyFullname || row.CompanyName || "").trim();
        const companyShort = (
          row.CompanyShort
          || row.CompanyShortname
          || row.CompanyShortName
          || row.ShortName
          || companyName
        ).trim();
        const image = (row.Image || row.Images || "")
          .split("|")[0]
          .trim();

        if (!start || !end || !companyName) {
          console.warn("Ungültiger Datensatz übersprungen:", row);
          return null;
        }

        return {
          id: (row.ID || `item-${index + 1}`).trim(),
          column: Math.max(1, Number.parseInt(row.Column, 10) || 1),
          type: (row.Type || "").trim(),
          companyName,
          companyShort: companyShort || companyName,
          start,
          end,
          isCurrent: !row.End?.trim(),
          description: (row.Description || "").trim(),
          image,
          url: normalizeExternalUrl(row.URL),
        };
      })
      .filter(Boolean)
      .filter((record) => record.end >= record.start);
  }

  function renderTimeline(items) {
    const styles = getComputedStyle(document.documentElement);
    const pixelsPerMonth = cssNumber(styles, "--timeline-pixels-per-month", 5.5);
    const barMinWidth = cssNumber(styles, "--timeline-bar-min-width", 72);
    const barMaxWidth = cssNumber(styles, "--timeline-bar-max-width", 156);
    const trackGap = cssNumber(styles, "--timeline-track-gap", 5);
    const columnGap = cssNumber(styles, "--timeline-column-gap", 11);
    const axisWidth = cssNumber(styles, "--timeline-axis-width", 62);

    const earliestStart = new Date(Math.min(...items.map((item) => item.start.getTime())));
    const latestEnd = new Date(Math.max(...items.map((item) => item.end.getTime()), Date.now()));
    const bottomDate = addMonths(startOfYear(earliestStart), -CONFIG.bottomPaddingMonths);
    const topDate = addMonths(latestEnd, CONFIG.topPaddingMonths);

    const topMonth = dateToMonthValue(topDate);
    const bottomMonth = dateToMonthValue(bottomDate);
    const timelineHeight = Math.ceil((topMonth - bottomMonth) * pixelsPerMonth);

    const columnGroups = buildTracks(items);
    const totalTracks = columnGroups.reduce((sum, group) => sum + group.trackCount, 0);
    const internalTrackGaps = Math.max(0, totalTracks - columnGroups.length);
    const scrollWidth = timelineScroll.clientWidth || 900;
    const fixedHorizontalSpace = axisWidth
      + columnGap * (columnGroups.length + 1)
      + trackGap * internalTrackGaps;
    const widthThatFillsViewport = (scrollWidth - fixedHorizontalSpace) / Math.max(1, totalTracks);
    const barWidth = clamp(widthThatFillsViewport, barMinWidth, barMaxWidth);

    timeline.style.setProperty("--timeline-computed-bar-width", `${barWidth}px`);

    let xCursor = columnGap;
    const xPositions = new Map();

    columnGroups.forEach((group, groupIndex) => {
      group.items.forEach((item) => {
        const x = xCursor + item.track * (barWidth + trackGap);
        xPositions.set(item.id, x);
      });

      const groupWidth = group.trackCount * barWidth + Math.max(0, group.trackCount - 1) * trackGap;
      xCursor += groupWidth;

      if (groupIndex < columnGroups.length - 1) {
        xCursor += columnGap;
      }
    });

    const canvasWidth = Math.ceil(xCursor + columnGap);

    timeline.innerHTML = "";
    timeline.style.width = `${axisWidth + canvasWidth}px`;
    timeline.style.height = `${timelineHeight}px`;

    const axis = document.createElement("div");
    axis.className = "timeline__axis";
    timeline.append(axis);

    const canvas = document.createElement("div");
    canvas.className = "timeline__canvas";
    canvas.style.width = `${canvasWidth}px`;
    canvas.style.height = `${timelineHeight}px`;
    timeline.append(canvas);

    renderYearScale({
      axis,
      topDate,
      bottomDate,
      topMonth,
      pixelsPerMonth,
      timelineHeight,
    });

    items.forEach((item) => {
      const endMonth = dateToMonthValue(item.end);
      const startMonth = dateToMonthValue(item.start);
      const top = Math.max(0, (topMonth - endMonth) * pixelsPerMonth);
      const exactHeight = Math.max(1, (endMonth - startMonth) * pixelsPerMonth);
      const height = Math.max(exactHeight, cssNumber(styles, "--timeline-min-bar-height", 18));

      const bar = document.createElement("button");
      bar.type = "button";
      bar.className = "timeline-bar";
      if (height < CONFIG.compactBarHeight) {
        bar.classList.add("timeline-bar--compact");
      }

      bar.dataset.id = item.id;
      bar.dataset.type = item.type;
      bar.setAttribute("aria-label", `${item.companyName}, ${formatPeriod(item)}`);
      bar.setAttribute("aria-expanded", "false");
      bar.style.left = `${xPositions.get(item.id)}px`;
      bar.style.top = `${top}px`;
      bar.style.height = `${height}px`;

      const label = document.createElement("span");
      label.className = "timeline-bar__label";
      label.textContent = item.companyShort;
      label.title = item.companyName;
      bar.append(label);

      bindBarEvents(bar, item);
      canvas.append(bar);
      fitVerticalLabel(label, item.companyShort, height);
    });
  }

  function renderYearScale({ axis, topDate, bottomDate, topMonth, pixelsPerMonth, timelineHeight }) {
    const firstYear = Math.floor(topDate.getFullYear() / CONFIG.yearStep) * CONFIG.yearStep;
    const lastYear = Math.ceil(bottomDate.getFullYear() / CONFIG.yearStep) * CONFIG.yearStep;

    for (let year = firstYear; year >= lastYear; year -= CONFIG.yearStep) {
      const date = new Date(year, 0, 1);
      const y = (topMonth - dateToMonthValue(date)) * pixelsPerMonth;

      if (y < 0 || y > timelineHeight) continue;

      const label = document.createElement("span");
      label.className = "timeline__year-label";
      label.style.top = `${y}px`;
      label.textContent = String(year);
      axis.append(label);

      const line = document.createElement("span");
      line.className = "timeline__grid-line";
      line.style.top = `${y}px`;
      timeline.append(line);
    }
  }

  /**
   * Verteilt sich überschneidende Einträge auf parallele Spuren.
   * Neuere Einträge (höheres Enddatum) werden zuerst verteilt und liegen
   * dadurch bei einer Überschneidung immer weiter links.
   */
  function buildTracks(items) {
    const byColumn = new Map();

    items.forEach((item) => {
      if (!byColumn.has(item.column)) byColumn.set(item.column, []);
      byColumn.get(item.column).push(item);
    });

    return [...byColumn.entries()]
      .sort(([columnA], [columnB]) => columnA - columnB)
      .map(([column, columnItems]) => {
        const tracks = [];
        const sorted = [...columnItems].sort((a, b) => (
          b.end - a.end
          || b.start - a.start
          || a.companyName.localeCompare(b.companyName, "de")
        ));

        sorted.forEach((item) => {
          let track = tracks.findIndex((trackItems) => (
            trackItems.every((placedItem) => !intervalsOverlap(item, placedItem))
          ));

          if (track === -1) {
            track = tracks.length;
            tracks.push([]);
          }

          tracks[track].push(item);
          item.track = track;
        });

        return {
          column,
          items: sorted,
          trackCount: Math.max(1, tracks.length),
        };
      });
  }

  function intervalsOverlap(a, b) {
    return a.start < b.end && b.start < a.end;
  }

  function bindBarEvents(bar, item) {
    bar.addEventListener("mouseenter", () => {
      cancelScheduledHide();
      if (!isPinned) showPopover(bar, item);
    });

    bar.addEventListener("mousemove", () => {
      if (!isPinned && activeBar === bar) positionPopover(bar);
    });

    bar.addEventListener("mouseleave", () => {
      if (!isPinned) scheduleHide();
    });

    bar.addEventListener("focus", () => {
      cancelScheduledHide();
      showPopover(bar, item);
    });

    bar.addEventListener("blur", () => {
      if (!isPinned) scheduleHide();
    });

    bar.addEventListener("click", (event) => {
      event.stopPropagation();
      cancelScheduledHide();
      const sameBar = activeBar === bar;

      if (sameBar && isPinned) {
        hidePopover();
        return;
      }

      isPinned = true;
      showPopover(bar, item);
    });
  }

  function bindGlobalEvents() {
    popover.addEventListener("mouseenter", cancelScheduledHide);
    popover.addEventListener("mouseleave", () => {
      if (!isPinned) scheduleHide();
    });

    popover.addEventListener("focusin", cancelScheduledHide);
    popover.addEventListener("focusout", (event) => {
      if (!isPinned && !popover.contains(event.relatedTarget)) scheduleHide();
    });

    document.addEventListener("click", (event) => {
      if (!isPinned) return;
      if (popover.contains(event.target) || event.target.closest(".timeline-bar")) return;
      hidePopover();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") hidePopover();
    });

    window.addEventListener("resize", () => {
      window.cancelAnimationFrame(resizeFrame);
      resizeFrame = window.requestAnimationFrame(() => {
        hidePopover();
        renderTimeline(records);
      });
    });

    timelineScroll.addEventListener("scroll", repositionActivePopover, { passive: true });
    window.addEventListener("scroll", repositionActivePopover, { passive: true });
  }

  function repositionActivePopover() {
    if (activeBar) positionPopover(activeBar);
  }

  function showPopover(bar, item) {
    cancelScheduledHide();

    if (activeBar && activeBar !== bar) {
      activeBar.setAttribute("aria-expanded", "false");
    }

    activeBar = bar;
    bar.setAttribute("aria-expanded", "true");

    popoverImages.replaceChildren();
    if (item.image) {
      popoverImages.append(createImageTile(item.image, item.companyName, item.url));
    }

    popoverCompanyLink.textContent = item.companyName;
    configureExternalLink(popoverCompanyLink, item.url);
    popoverPeriod.textContent = formatPeriod(item);
    popoverDescription.textContent = item.description || "";
    popoverDescription.hidden = !item.description;

    popover.classList.add("is-visible");
    popover.setAttribute("aria-hidden", "false");
    positionPopover(bar);
  }

  function hidePopover() {
    cancelScheduledHide();
    if (activeBar) activeBar.setAttribute("aria-expanded", "false");
    activeBar = null;
    isPinned = false;
    popover.classList.remove("is-visible");
    popover.setAttribute("aria-hidden", "true");
  }

  function scheduleHide() {
    cancelScheduledHide();
    hideTimer = window.setTimeout(() => {
      if (!isPinned && !popover.matches(":hover") && !popover.contains(document.activeElement)) {
        hidePopover();
      }
    }, CONFIG.hoverCloseDelayMs);
  }

  function cancelScheduledHide() {
    if (hideTimer !== null) {
      window.clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  /**
   * Das Popover überdeckt bewusst den rechten Teil des Balkens.
   * Links bleibt ein schmaler Streifen mit dem vertikalen Firmennamen sichtbar.
   */
  function positionPopover(bar) {
    const styles = getComputedStyle(document.documentElement);
    const margin = 12;
    const labelReveal = cssNumber(styles, "--popover-bar-label-reveal", 30);
    const barRect = bar.getBoundingClientRect();
    const popoverRect = popover.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    const overlapLeft = barRect.left + Math.min(labelReveal, Math.max(12, barRect.width - 12));
    const leftOutside = barRect.left - popoverRect.width - margin;

    let left = overlapLeft;
    if (left + popoverRect.width > viewportWidth - margin && leftOutside >= margin) {
      left = leftOutside;
    }
    left = clamp(left, margin, viewportWidth - popoverRect.width - margin);

    let top = barRect.top + Math.min(14, Math.max(0, barRect.height * 0.12));
    if (top + popoverRect.height > viewportHeight - margin) {
      top = viewportHeight - popoverRect.height - margin;
    }
    top = clamp(top, margin, viewportHeight - popoverRect.height - margin);

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  function fitVerticalLabel(label, fullText, barHeight) {
    const availableLength = Math.max(0, barHeight - 12);
    const context = fitVerticalLabel.context
      || (fitVerticalLabel.context = document.createElement("canvas").getContext("2d"));
    const computed = getComputedStyle(label);
    context.font = computed.font;

    if (context.measureText(fullText).width <= availableLength) {
      label.textContent = fullText;
      return;
    }

    const ellipsis = "…";
    let low = 0;
    let high = fullText.length;

    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      const candidate = `${fullText.slice(0, middle).trimEnd()}${ellipsis}`;
      if (context.measureText(candidate).width <= availableLength) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }

    label.textContent = low > 0 ? `${fullText.slice(0, low).trimEnd()}${ellipsis}` : ellipsis;
  }

  function createImageTile(filename, companyName, url) {
    const tile = url ? document.createElement("a") : document.createElement("div");
    tile.className = "timeline-popover__image";

    if (url) {
      configureExternalLink(tile, url);
      tile.setAttribute("aria-label", `${companyName} in neuem Tab öffnen`);
    }

    const image = document.createElement("img");
    image.src = `${CONFIG.imageBaseUrl}${encodeURIComponent(filename).replaceAll("%2F", "/")}`;
    image.alt = companyName;
    image.loading = "lazy";

    const missingText = document.createElement("span");
    missingText.className = "timeline-popover__image-missing";
    missingText.textContent = "Bild nicht verfügbar";
    missingText.hidden = true;

    image.addEventListener("load", () => {
      tile.classList.remove("is-missing");
      missingText.hidden = true;
    });

    image.addEventListener("error", () => {
      image.remove();
      tile.classList.add("is-missing");
      missingText.hidden = false;
    });

    tile.append(image, missingText);
    return tile;
  }

  function configureExternalLink(element, url) {
    if (url) {
      element.href = url;
      element.target = "_blank";
      element.rel = "noopener noreferrer";
      element.classList.add("is-link");
      element.removeAttribute("aria-disabled");
    } else {
      element.removeAttribute("href");
      element.removeAttribute("target");
      element.removeAttribute("rel");
      element.classList.remove("is-link");
      element.setAttribute("aria-disabled", "true");
    }
  }

  function normalizeExternalUrl(value) {
    let candidate = (value || "").trim();
    if (!candidate) return "";

    if (!/^[a-z][a-z\d+.-]*:/i.test(candidate)) {
      candidate = `https://${candidate}`;
    }

    try {
      const parsed = new URL(candidate);
      return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : "";
    } catch {
      console.warn("Ungültige URL ignoriert:", value);
      return "";
    }
  }

  function formatPeriod(item) {
    const start = formatMonthYear(item.start);
    const end = item.isCurrent ? "heute" : formatMonthYear(item.end);
    return `${start} – ${end}`;
  }

  function formatMonthYear(date) {
    return new Intl.DateTimeFormat("de-CH", {
      month: "2-digit",
      year: "2-digit",
    }).format(date);
  }

  function parseDate(value) {
    if (!value) return null;
    const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;

    const [, year, month, day] = match.map(Number);
    const date = new Date(year, month - 1, day);

    if (
      Number.isNaN(date.getTime())
      || date.getFullYear() !== year
      || date.getMonth() !== month - 1
      || date.getDate() !== day
    ) {
      return null;
    }

    return date;
  }

  function dateToMonthValue(date) {
    const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    const monthFraction = (date.getDate() - 1) / daysInMonth;
    return date.getFullYear() * 12 + date.getMonth() + monthFraction;
  }

  function startOfYear(date) {
    return new Date(date.getFullYear(), 0, 1);
  }

  function addMonths(date, amount) {
    const result = new Date(date);
    result.setMonth(result.getMonth() + amount);
    return result;
  }

  function cssNumber(styles, propertyName, fallback) {
    const parsed = Number.parseFloat(styles.getPropertyValue(propertyName));
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), Math.max(min, max));
  }

  /**
   * Robuster CSV/TSV-Parser mit Unterstützung für:
   * - Anführungszeichen
   * - escaped quotes ("")
   * - Zeilenumbrüche innerhalb eines Feldes
   */
  function parseDelimited(input, delimiter) {
    const text = input.replace(/^\uFEFF/, "");
    const matrix = [];
    let row = [];
    let field = "";
    let quoted = false;

    for (let index = 0; index < text.length; index += 1) {
      const character = text[index];
      const next = text[index + 1];

      if (character === '"') {
        if (quoted && next === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = !quoted;
        }
      } else if (character === delimiter && !quoted) {
        row.push(field);
        field = "";
      } else if ((character === "\n" || character === "\r") && !quoted) {
        if (character === "\r" && next === "\n") index += 1;
        row.push(field);
        if (row.some((cell) => cell.trim() !== "")) matrix.push(row);
        row = [];
        field = "";
      } else {
        field += character;
      }
    }

    row.push(field);
    if (row.some((cell) => cell.trim() !== "")) matrix.push(row);

    if (!matrix.length) return [];

    const headers = matrix[0].map((header) => header.trim());
    return matrix.slice(1).map((cells) => Object.fromEntries(
      headers.map((header, index) => [header, cells[index] ?? ""]),
    ));
  }
})();
