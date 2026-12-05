'use client';

import {Select} from 'radix-ui';
import {Check, ChevronDown, ChevronUp} from 'lucide-react';
import {CrmContent} from '@/components/crm-language';

type Props = {
  label: string;
  value: string;
  options: string[];
  disabled?: boolean;
  onChange: (value: string) => void;
};

// Render the popup inside the page so the selected appearance also controls
// its background, text and checkmark on browsers and Android WebView.
export default function ProjectStatusSelect({label, value, options, disabled, onChange}: Props) {
  return <CrmContent><Select.Root value={value} disabled={disabled} onValueChange={onChange}>
    <Select.Trigger className="project-status-trigger" aria-label={label}>
      <Select.Value>{value}</Select.Value>
      <Select.Icon><ChevronDown size={16} aria-hidden="true"/></Select.Icon>
    </Select.Trigger>
    <Select.Portal>
      <Select.Content className="project-status-menu" position="popper" align="end" sideOffset={6} collisionPadding={8}>
        <Select.ScrollUpButton className="project-status-scroll"><ChevronUp size={16} aria-hidden="true"/></Select.ScrollUpButton>
        <Select.Viewport className="project-status-options">
          {options.map(option => <Select.Item className="project-status-option" key={option} value={option}>
            <Select.ItemText>{option}</Select.ItemText>
            <Select.ItemIndicator className="project-status-check"><Check size={17} aria-hidden="true"/></Select.ItemIndicator>
          </Select.Item>)}
        </Select.Viewport>
        <Select.ScrollDownButton className="project-status-scroll"><ChevronDown size={16} aria-hidden="true"/></Select.ScrollDownButton>
      </Select.Content>
    </Select.Portal>
  </Select.Root></CrmContent>;
}
