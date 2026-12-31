import type { ReactNode } from 'react';
import { Tab, Tabs } from '@mui/material';

export interface PillNavTabItem {
  key: string;
  label: string;
  icon?: ReactNode;
}

export function PillNavTabs({
  items,
  selectedKey,
  onSelectionChange,
  ariaLabel,
  className,
  size = 'sm',
  surface = 'glass',
}: {
  items: PillNavTabItem[];
  selectedKey: string;
  onSelectionChange: (key: string) => void;
  ariaLabel: string;
  className?: string;
  collapse?: 'auto' | 'always' | 'never';
  size?: 'sm' | 'md' | 'lg';
  surface?: 'glass' | 'solid' | 'none';
}) {
  return (
    <Tabs
      value={selectedKey}
      onChange={(_, key: string) => onSelectionChange(key)}
      variant="scrollable"
      scrollButtons="auto"
      allowScrollButtonsMobile
      aria-label={ariaLabel}
      className={className}
      sx={{
        minHeight: size === 'lg' ? 44 : size === 'md' ? 40 : 36,
        bgcolor: surface === 'solid' ? 'background.paper' : 'transparent',
        '& .MuiTabs-flexContainer': { gap: 0.5 },
        '& .MuiTabs-indicator': { height: 2 },
        '& .MuiTab-root': {
          minWidth: 0,
          minHeight: size === 'lg' ? 44 : size === 'md' ? 40 : 36,
          px: size === 'lg' ? 2 : 1.5,
          py: 1,
          fontSize: size === 'lg' ? 14 : 13,
        },
      }}
    >
      {items.map((item) => (
        <Tab
          key={item.key}
          value={item.key}
          label={
            item.icon ? (
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="inline-flex">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </span>
            ) : (
              item.label
            )
          }
        />
      ))}
    </Tabs>
  );
}
