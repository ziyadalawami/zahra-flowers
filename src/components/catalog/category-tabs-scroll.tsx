"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type CategoryTabsScrollProps = {
  /** The id of the scrolling tab list. */
  listId: string;
  /** Translated labels of the two arrow buttons. */
  previousLabel: string;
  nextLabel: string;
};

/** Rounding can leave a row that fits a pixel or two "wider" than its box; that isn't overflow. */
const EDGE_TOLERANCE_PX = 2;
/** How many links one arrow click moves the row. */
const LINKS_PER_STEP = 2;

/**
 * Each arrow is a chevron in a small hairline circle on the page colour (2026-11-30, "hairline
 * circle"); the ring turns rose on hover and the chevron dips on press (`press-icon`). The button
 * itself is 44 px square for touch; the circle inside it is 36 px. A short fade beside it keeps a
 * cut-off word from ending abruptly.
 */
const ARROW_CLASSES =
  "press-icon group absolute inset-y-0 z-10 my-auto grid size-11 cursor-pointer place-items-center bg-background text-primary before:pointer-events-none before:absolute before:inset-y-0 before:-z-10 before:w-6 [&_svg]:size-[1.125rem] [&_svg]:rtl:-scale-x-100";

/** The visible circle inside each arrow. */
const RING_CLASSES =
  "grid size-9 place-items-center rounded-full inset-ring inset-ring-border transition-[box-shadow] duration-150 group-hover:inset-ring-primary";

/**
 * The arrows of a category tab row that is wider than its box (brand round 2026-11-27; it
 * replaces the faded edges, which were hard to notice over white space). A ‹ or › button shows
 * only on a side that has more links, and each click moves the row by two links; swipes
 * settle on a link too (`scroll-snap` in globals.css). On load it brings the current link into
 * view, so a later occasion isn't hidden. It only scrolls the row itself, never the page.
 * Without JavaScript the arrows stay hidden and the row simply scrolls.
 */
export function CategoryTabsScroll({ listId, previousLabel, nextLabel }: CategoryTabsScrollProps) {
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoOn, setCanGoOn] = useState(false);
  const listRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const list = document.getElementById(listId);
    if (!list) return;
    listRef.current = list;

    const update = () => {
      const max = list.scrollWidth - list.clientWidth;
      // scrollLeft runs negative in Arabic (RTL) rows; its size is the distance from the start.
      const position = Math.abs(list.scrollLeft);
      setCanGoBack(max > EDGE_TOLERANCE_PX && position > EDGE_TOLERANCE_PX);
      setCanGoOn(max > EDGE_TOLERANCE_PX && position < max - EDGE_TOLERANCE_PX);
    };

    const current = list.querySelector<HTMLElement>('[aria-current="page"]');
    if (current && list.scrollWidth - list.clientWidth > EDGE_TOLERANCE_PX) {
      const rtl = getComputedStyle(list).direction === "rtl";
      const listBox = list.getBoundingClientRect();
      const tabBox = current.getBoundingClientRect();
      // Line the tab's start up beside the back arrow, as an arrow click does, so it shows whole;
      // centring it left it cut by the edges on phones. The first link stays at the very start.
      const padding = Number.parseFloat(getComputedStyle(list).scrollPaddingInlineStart) || 0;
      const offset = rtl ? listBox.right - tabBox.right : tabBox.left - listBox.left;
      const move = current.closest("li") === list.firstElementChild ? offset : offset - padding;
      list.scrollBy({ left: rtl ? -move : move, behavior: "instant" });
    }
    update();

    list.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(list);
    return () => {
      list.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [listId]);

  /** Moves the row `LINKS_PER_STEP` links toward its end (`1`) or its start (`-1`). */
  function step(direction: 1 | -1) {
    const list = listRef.current;
    if (!list) return;
    const items = Array.from(list.children).filter((item): item is HTMLElement => item instanceof HTMLElement);
    if (items.length === 0) return;
    const rtl = getComputedStyle(list).direction === "rtl";
    const listBox = list.getBoundingClientRect();
    const padding = Number.parseFloat(getComputedStyle(list).scrollPaddingInlineStart) || 0;
    // Distances in reading order: how far the row can still move forward and back.
    const position = Math.abs(list.scrollLeft);
    const ahead = list.scrollWidth - list.clientWidth - position;
    // For each link, the move (in reading order) that lines its start up beside the back arrow;
    // the first link lines up with the row's very start instead.
    const moves = items.map((item, index) => {
      const box = item.getBoundingClientRect();
      const offset = rtl ? listBox.right - box.right : box.left - listBox.left;
      return index === 0 ? offset : offset - padding;
    });
    // The stops further along, nearest first: each link really further along (a short first
    // link can need almost no move, which would leave the click doing nothing), then the row's
    // end. A click goes two stops, which felt quicker than one (2026-11-27).
    const stops =
      direction === 1
        ? [
            ...moves.filter((move) => move > EDGE_TOLERANCE_PX && move < ahead - EDGE_TOLERANCE_PX).sort((a, b) => a - b),
            ahead,
          ]
        : [
            ...moves.filter((move) => move < -EDGE_TOLERANCE_PX && -move < position - EDGE_TOLERANCE_PX).sort((a, b) => b - a),
            -position,
          ];
    const distance = stops[Math.min(LINKS_PER_STEP, stops.length) - 1];
    list.scrollBy({ left: rtl ? -distance : distance });
  }

  return (
    <>
      <button
        type="button"
        aria-label={previousLabel}
        aria-controls={listId}
        hidden={!canGoBack}
        onClick={() => step(-1)}
        className={`${ARROW_CLASSES} tabs-arrow-back start-0 before:start-full`}
      >
        <span className={RING_CLASSES}>
          <ChevronLeftIcon aria-hidden="true" strokeWidth={1.25} />
        </span>
      </button>
      <button
        type="button"
        aria-label={nextLabel}
        aria-controls={listId}
        hidden={!canGoOn}
        onClick={() => step(1)}
        className={`${ARROW_CLASSES} tabs-arrow-on end-0 before:end-full`}
      >
        <span className={RING_CLASSES}>
          <ChevronRightIcon aria-hidden="true" strokeWidth={1.25} />
        </span>
      </button>
    </>
  );
}
