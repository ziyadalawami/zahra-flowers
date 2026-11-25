"use client";

import { useEffect } from "react";

type CategoryTabsScrollProps = {
  /** The id of the scrolling tab list. */
  listId: string;
};

/** Rounding can leave a row that fits a pixel or two "wider" than its box; that isn't overflow. */
const OVERFLOW_TOLERANCE_PX = 4;

/**
 * Helps the shop's category tab row when it is wider than the screen (redesign 2026-11-25):
 * marks the row `data-overflow` so the edge fades show only then, and brings the current tab
 * into view once, so "Gift boxes" isn't hidden past the fade on a phone. It only scrolls the row
 * itself, never the page. Without JavaScript the row simply scrolls, starting at "All".
 */
export function CategoryTabsScroll({ listId }: CategoryTabsScrollProps) {
  useEffect(() => {
    const list = document.getElementById(listId);
    if (!list) return;
    const overflows = () => list.scrollWidth - list.clientWidth > OVERFLOW_TOLERANCE_PX;
    const mark = () => list.toggleAttribute("data-overflow", overflows());
    mark();

    const current = list.querySelector<HTMLElement>('[aria-current="page"]');
    if (current && overflows()) {
      const listBox = list.getBoundingClientRect();
      const tabBox = current.getBoundingClientRect();
      // Centre the tab inside the row; a relative offset, so it works in both directions.
      list.scrollBy({ left: tabBox.left + tabBox.width / 2 - (listBox.left + listBox.width / 2), behavior: "instant" });
    }

    const observer = new ResizeObserver(mark);
    observer.observe(list);
    return () => observer.disconnect();
  }, [listId]);
  return null;
}
