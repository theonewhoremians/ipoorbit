'use client';

import {Select} from 'radix-ui';
import {Check, ChevronDown, type LucideIcon} from 'lucide-react';

type OrbitSelectProps = {
  label: string;
  icon: LucideIcon;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
};

export default function OrbitSelect({label, icon: Icon, options, value, onChange}: OrbitSelectProps) {
  return (
    <Select.Root value={value} onValueChange={onChange}>
      <Select.Trigger className="orbit-select" aria-label={label}>
        <Icon size={15} aria-hidden="true"/>
        <Select.Value/>
        <Select.Icon asChild>
          <ChevronDown className="orbit-chevron" size={14} aria-hidden="true"/>
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="orbit-menu" position="popper" align="end" sideOffset={6} collisionPadding={10}>
          <Select.Viewport className="orbit-options">
            {options.map(option=>(
              <Select.Item key={option} className="orbit-option" value={option}>
                <Select.ItemText>{option}</Select.ItemText>
                <Select.ItemIndicator><Check size={15} aria-hidden="true"/></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
