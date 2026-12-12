'use client';

import {useId, useState} from 'react';
import {motion, useReducedMotion, type MotionProps} from 'framer-motion';

const ease = [.22, 1, .36, 1] as const;
export const shiftTransition = {duration: .22, ease};

export function panelShift(direction: number, reduced: boolean | null): MotionProps {
  return {
    initial: direction && !reduced ? {x: direction * 16, opacity: .45} : false,
    animate: {x: 0, opacity: 1},
    transition: reduced ? {duration: 0} : shiftTransition,
  };
}

// Switching immediately keeps the active panel interactive, even during rapid clicks.
export function usePanelSwitch(items: readonly string[]) {
  const reduced = useReducedMotion();
  const [{active, direction}, update] = useState({active: items[0], direction: 0});
  function select(next: string) {
    update(current => next === current.active ? current : {
      active: next,
      direction: Math.sign(items.indexOf(next) - items.indexOf(current.active)),
    });
  }
  return {active, select, shift: panelShift(direction, reduced)};
}

type SwitchButtonsProps = {
  items: readonly string[];
  active: string;
  onSelect: (value: string) => void;
  navigation?: boolean;
};

export function SwitchButtons({items, active, onSelect, navigation}: SwitchButtonsProps) {
  const indicator = useId();
  const reduced = useReducedMotion();
  return items.map(item => {
    const selected = item === active;
    return (
      <button key={item} type="button" onClick={() => onSelect(item)}
        className={selected ? (navigation ? 'nav-active' : 'active') : undefined}
        aria-current={navigation && selected ? 'page' : undefined}
        aria-pressed={navigation ? undefined : selected}>
        {selected && <motion.span aria-hidden="true" className="switch-indicator"
          layoutId={reduced ? undefined : indicator} transition={shiftTransition} />}
        {item}
      </button>
    );
  });
}

export function cardMotion(index: number, reduced: boolean | null): MotionProps {
  if (reduced) return {initial: false, animate: {opacity: 1, y: 0}, transition: {duration: 0}};
  return {
    layout: 'position',
    initial: {opacity: 0, y: 10},
    animate: {opacity: 1, y: 0},
    exit: {opacity: 0, y: -5, transition: {duration: .12, ease: 'easeOut'}},
    transition: {
      ...shiftTransition,
      delay: Math.min(index, 4) * .025,
      layout: {duration: .28, ease},
    },
  };
}
