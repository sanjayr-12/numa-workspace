import { useEffect, useRef } from 'react';
import { Platform, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { usePreviewScale } from './preview-context';

const DRAG_THRESHOLD_PX = 14;
const SNAP_RATIO = 0.18;
const FLICK_VELOCITY = 0.35;

type Options = {
  pagerRef: React.RefObject<ScrollViewInstance | null>;
  width: number;
  pageRef: React.RefObject<number>;
  enabled: boolean;
  onSnapPage: (page: 0 | 1) => void;
};

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  startTime: number;
  startPage: number;
  active: boolean;
};

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
}

export function useWebPagerDrag({ pagerRef, width, pageRef, enabled, onSnapPage }: Options) {
  const containerRef = useRef<ViewInstance>(null);
  const scale = usePreviewScale();

  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled) return;
    const node = containerRef.current as unknown as HTMLElement | null;
    if (!node || typeof node.addEventListener !== 'function') return;

    let drag: DragState | null = null;
    let suppressClick = false;
    const previousUserSelect = node.style.userSelect;

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0 || isEditableTarget(event.target)) {
        return;
      }
      drag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startTime: Date.now(),
        startPage: pageRef.current === 1 ? 1 : 0,
        active: false,
      };
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const dx = (event.clientX - drag.startX) / (scale || 1);
      const dy = (event.clientY - drag.startY) / (scale || 1);
      if (!drag.active) {
        if (Math.abs(dx) < DRAG_THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy)) return;
        drag.active = true;
        node.style.userSelect = 'none';
      }
      const nextX = Math.max(0, Math.min(width, drag.startPage * width - dx));
      pagerRef.current?.scrollTo({ x: nextX, animated: false });
    };

    const finishDrag = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const current = drag;
      drag = null;
      node.style.userSelect = previousUserSelect;
      if (!current.active) return;

      suppressClick = true;
      const dx = (event.clientX - current.startX) / (scale || 1);
      const elapsed = Math.max(1, Date.now() - current.startTime);
      const velocity = dx / elapsed;
      let target: 0 | 1 = current.startPage === 1 ? 1 : 0;
      if (target === 0 && (dx < -width * SNAP_RATIO || velocity < -FLICK_VELOCITY)) target = 1;
      else if (target === 1 && (dx > width * SNAP_RATIO || velocity > FLICK_VELOCITY)) target = 0;

      pagerRef.current?.scrollTo({ x: target * width, animated: true });
      onSnapPage(target);
      setTimeout(() => {
        suppressClick = false;
      }, 0);
    };

    const onClickCapture = (event: MouseEvent) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    };

    node.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    node.addEventListener('click', onClickCapture, true);

    return () => {
      node.style.userSelect = previousUserSelect;
      node.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
      node.removeEventListener('click', onClickCapture, true);
    };
  }, [enabled, onSnapPage, pageRef, pagerRef, scale, width]);

  return containerRef;
}
