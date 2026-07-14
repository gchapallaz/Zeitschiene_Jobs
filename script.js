(() => {
  "use strict";

  const CONFIG = {
    dataUrl: "./data/timeline.tsv",
    imageBaseUrl: "./images/",
    yearStep: 2,
    topPaddingMonths: 2,
    bottomPaddingMonths: 1,
    hoverCloseDelayMs: 260,
  };

  const timeline = document.querySelector("#timeline");
  const timelineScroll = document.querySelector("#timelineScroll");
  const timelineStatus = document.querySelector("#timelineStatus");
  const popover = document.querySelector("#timelinePopover");
  const popoverImageLink = document.querySelector("#popoverImageLink");
  const popoverImage = document.querySelector("#popoverImage");
  const popoverImagePlaceholder = document.querySelector("#popoverImagePlaceholder");
  const popoverCompanyLink = document.querySelector("#popoverCompanyLink");
  const popoverPeriod = document.querySelector("#popoverPeriod");
  const popoverDescription = document.querySelector("#popoverDescription");

  let records = [];
  let activeBar = null;
  let activeItem = null;
  let isPinned = false;
  let hideTimer = null;
  let resizeFrame = null;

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
    records = normalizeRecords(parseDelimited(text, "\t"));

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
        const isCurrent = !row.End?.trim();
        const end = isCurrent ? new Date() : parseDate(row.End);
        const companyName = (row.CompanyFullname || row.CompanyName || "").trim();
        const companyShort = (row.CompanyShort || companyName).trim();
        const image = (row.Images || row.Image || "")
          .split("|")
          .map((name) => name.trim())
          .find(Boolean) || "";

        if (!start || !end || !companyName) {
          console.warn("Ungültiger Datensatz übersprungen:", row);
          return null;
        }

        return {
          id: (row.ID || `item-${index + 1}`).trim(),
          column: Math.max(1, Number.parseInt(row.Column, 10) || 1),
          type: (row.Type || "").trim(),
          companyName,
          companyShort,
          start,
          end,
          isCurrent,
          description: (row.Description || "").trim(),
          image,
          url: normalizeUrl(row.URL),
          track: 0,
        };
      })
      .filter(Boolean)
      .filter((record) => record.end >= record.start);
  }

  function renderTimeline(items) {
    closePopover();

    const styles = getComputedStyle(document.documentElement);
    const pixelsPerMonth = cssNumber(styles, "--timeline-pixels-per-month", 5.5);
    const barMinWidth = cssNumber(styles, "--timeline-bar-min-width", 72);
    const barMaxWidth = cssNumber(styles, "--timeline-bar-max-width", 156);
    const trackGap = cssNumber(styles, "--timeline-track-gap", 5);
    const columnGap = cssNumber(styles, "--timeline-column-gap", 11);
    const axisWidth = cssNumber(styles, "--timeline-axis-width", 62);
    const minBarHeight = cssNumber(styles, "--timeline-min-bar-height", 18);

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
    const fillWidth = (scrollWidth - fixedHorizontalSpace) / Math.max(1, totalTracks);
    const barWidth = clamp(fillWidth, barMinWidth, barMaxWidth);

    timeline.style.setProperty("--timeline-computed-bar-width", `${barWidth}px`);

    let xCursor = columnGap;
    const xPositions = new Map();

    columnGroups.forEach((group, groupIndex) => {
      group.items.forEach((item) => {
        xPositions.set(item.id, xCursor + item.track * (barWidth + trackGap));
      });

      const groupWidth = group.trackCount * barWidth
        + Math.max(0, group.trackCount - 1) * trackGap;
      xCursor += groupWidth;

      if (groupIndex < columnGroups.length - 1) {
        xCursor += columnGap;
      }
    });

    const canvasWidth = Math.ceil(xCursor + columnGap);

    timeline.replaceChildren();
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
      const height = Math.max(exactHeight, minBarHeight);

      const bar = document.createElement("button");
      bar.type = "button";
      bar.className = "timeline-bar";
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

        /*
         * Neueste Enddaten werden zuerst verarbeitet und erhalten damit
         * bei einer Überlappung immer die weiter links liegende Spur.
         */
        const sorted = [...columnItems].sort((a, b) => {
          const endDifference = b.end.getTime() - a.end.getTime();
          if (endDifference) return endDifference;
          const startDifference = b.start.getTime() - a.start.getTime();
          if (startDifference) return startDifference;
          return a.companyName.localeCompare(b.companyName, "de");
        });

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

  function bindBarEvents(bar, item) {
    bar.addEventListener("mouseenter", () => {
      cancelScheduledHide();
      if (!isPinned) openPopover(bar, item);
    });

    bar.addEventListener("mouseleave", () => {
      if (!isPinned) scheduleHide();
    });

    bar.addEventListener("focus", () => {
      cancelScheduledHide();
      openPopover(bar, item);
    });

    bar.addEventListener("blur", () => {
      if (!isPinned) scheduleHide();
    });

    bar.addEventListener("click", (event) => {
      event.stopPropagation();
      cancelScheduledHide();

      if (activeBar === bar && isPinned) {
        closePopover();
        return;
      }

      isPinned = true;
      openPopover(bar, item);
    });
  }

  function bindGlobalEvents() {
    popover.addEventListener("mouseenter", cancelScheduledHide);
    popover.addEventListener("mouseleave", () => {
      if (!isPinned) scheduleHide();
    });

    document.addEventListener("click", (event) => {
      if (popover.contains(event.target) || event.target.closest(".timeline-bar")) return;
      closePopover();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closePopover();
    });

    timelineScroll.addEventListener("scroll", () => {
      if (activeBar) positionPopover(activeBar);
    }, { passive: true });

    window.addEventListener("resize", () => {
      window.cancelAnimationFrame(resizeFrame);
      resizeFrame = window.requestAnimationFrame(() => renderTimeline(records));
    });
  }

  function openPopover(bar, item) {
    cancelScheduledHide();

    if (activeBar && activeBar !== bar) {
      activeBar.setAttribute("aria-expanded", "false");
    }

    activeBar = bar;
    activeItem = item;
    activeBar.setAttribute("aria-expanded", "true");

    setPopoverLink(popoverCompanyLink, item.url);
    setPopoverLink(popoverImageLink, item.url);
    popoverCompanyLink.textContent = item.companyName;
    popoverPeriod.textContent = formatPeriod(item);
    popoverDescription.textContent = item.description;

    renderPopoverImage(item);

    popover.classList.add("is-visible");
    popover.setAttribute("aria-hidden", "false");

    window.requestAnimationFrame(() => positionPopover(bar));
  }

  function renderPopoverImage(item) {
    popoverImage.removeAttribute("src");
    popoverImage.hidden = true;
    popoverImagePlaceholder.hidden = false;
    popoverImagePlaceholder.textContent = item.image ? "Bild wird geladen …" : "Kein Bild";

    if (!item.image) return;

    const imageUrl = `${CONFIG.imageBaseUrl}${encodePath(item.image)}`;
    popoverImage.alt = `${item.companyName}`;

    popoverImage.onload = () => {
      if (activeItem !== item) return;
      popoverImage.hidden = false;
      popoverImagePlaceholder.hidden = true;
      if (activeBar) positionPopover(activeBar);
    };

    popoverImage.onerror = () => {
      if (activeItem !== item) return;
      popoverImage.hidden = true;
      popoverImagePlaceholder.hidden = false;
      popoverImagePlaceholder.textContent = "Bild nicht gefunden";
    };

    popoverImage.src = imageUrl;
  }

  function setPopoverLink(element, url) {
    if (url) {
      element.href = url;
      element.setAttribute("aria-disabled", "false");
    } else {
      element.removeAttribute("href");
      element.setAttribute("aria-disabled", "true");
    }
  }

  function scheduleHide() {
    cancelScheduledHide();
    hideTimer = window.setTimeout(() => {
      if (!isPinned) closePopover();
    }, CONFIG.hoverCloseDelayMs);
  }

  function cancelScheduledHide() {
    if (hideTimer !== null) {
      window.clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function closePopover() {
    cancelScheduledHide();
    if (activeBar) activeBar.setAttribute("aria-expanded", "false");
    activeBar = null;
    activeItem = null;
    isPinned = false;
    popover.classList.remove("is-visible");
    popover.setAttribute("aria-hidden", "true");
  }

  function positionPopover(bar) {
    if (!bar || !popover.classList.contains("is-visible")) return;

    const margin = 12;
    const visibleStrip = cssNumber(
      getComputedStyle(document.documentElement),
      "--timeline-popover-visible-bar-strip",
      28,
    );
    const barRect = bar.getBoundingClientRect();
    const popoverRect = popover.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    /*
     * Das Popover liegt leicht über dem Balken, beginnt aber erst nach
     * dem linken Namensstreifen. Falls rechts kein Platz ist, steht es
     * vollständig links neben dem Balken, damit der Name sichtbar bleibt.
     */
    const overlappingLeft = barRect.left + visibleStrip;
    const fitsOnRight = overlappingLeft + popoverRect.width <= viewportWidth - margin;
    let left = fitsOnRight
      ? overlappingLeft
      : barRect.left - popoverRect.width - margin;

    left = clamp(left, margin, viewportWidth - popoverRect.width - margin);

    let top = barRect.top + Math.min(16, Math.max(0, barRect.height * 0.18));
    if (top + popoverRect.height > viewportHeight - margin) {
      top = viewportHeight - popoverRect.height - margin;
    }
    top = clamp(top, margin, viewportHeight - popoverRect.height - margin);

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  function fitVerticalLabel(label, fullText, barHeight) {
    const availableLength = Math.max(0, barHeight - 16);
    const context = fitVerticalLabel.context
      || (fitVerticalLabel.context = document.createElement("canvas").getContext("2d"));
    const computed = getComputedStyle(label);
    context.font = computed.font;

    if (context.measureText(fullText).width <= availableLength) {
      label.textContent = fullText;
      return;
    }

    const ellipsis = "…";
    if (context.measureText(ellipsis).width > availableLength) {
      label.textContent = "";
      return;
    }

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

    label.textContent = low > 0
      ? `${fullText.slice(0, low).trimEnd()}${ellipsis}`
      : ellipsis;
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

  function normalizeUrl(value) {
    const raw = (value || "").trim();
    if (!raw) return "";

    const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(raw)
      ? raw
      : `https://${raw}`;

    try {
      const url = new URL(candidate);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch {
      console.warn("Ungültige URL ignoriert:", raw);
      return "";
    }
  }

  function parseDate(value) {
    if (!value) return null;
    const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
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

  function encodePath(path) {
    return path
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/");
  }

  function cssNumber(styles, propertyName, fallback) {
    const parsed = Number.parseFloat(styles.getPropertyValue(propertyName));
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), Math.max(min, max));
  }

  /**
   * CSV-/TSV-Parser mit Unterstützung für:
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
