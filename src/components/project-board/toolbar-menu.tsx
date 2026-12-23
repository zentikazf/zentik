'use client';

import { useState, type ReactNode } from 'react';
import { RiArrowDownSLine, RiCheckLine } from '@remixicon/react';
import { buttonStyles } from '@/components/base/buttons/button';
import { Dropdown, DropdownItem, DropdownPopover, DropdownTrigger } from '@/components/base/dropdown/dropdown';
import { cx } from '@/utils/cx';

/** A small secondary BoardUI button that opens a compact menu; `children` gets `close`. */
export function ToolbarMenu({
  icon: Icon,
  label,
  caret = true,
  menuLabel,
  children,
}: {
  icon: typeof RiArrowDownSLine;
  label: string;
  caret?: boolean;
  menuLabel: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dropdown isOpen={open} onOpenChange={setOpen}>
      <DropdownTrigger className={cx(buttonStyles.base, buttonStyles.size.small, buttonStyles.variant.secondary, 'shrink-0')}>
        <Icon className={buttonStyles.icon.small} aria-hidden />
        <span className={cx(buttonStyles.label.small, 'max-w-48 truncate')}>{label}</span>
        {caret && <RiArrowDownSLine className={buttonStyles.icon.small} aria-hidden />}
      </DropdownTrigger>
      <DropdownPopover aria-label={menuLabel} variant="compact" className="max-h-80 w-56">
        {children(() => setOpen(false))}
      </DropdownPopover>
    </Dropdown>
  );
}

export function ToolbarOption({ selected, onSelect, children }: { selected?: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <DropdownItem selected={selected} onSelect={onSelect}>
      <span className="min-w-0 flex-1 truncate text-body-medium">{children}</span>
      {selected && <RiCheckLine className="size-4 shrink-0 text-accent-600" aria-hidden />}
    </DropdownItem>
  );
}
