import React, { useState } from 'react';
import { Box, IconButton, List, ListItemButton, ListItemText, Typography } from '@mui/material';
import { KeyLeftArrowIcon, KeyRightArrowIcon, colors } from '@insurance-poc/ui';

export interface DualListItem {
  id: string;
  label: string;
}

interface DualListBoxProps {
  items: DualListItem[];
  selectedIds: Set<string>;
  onChange: (next: Set<string>) => void;
  availableTitle?: string;
  selectedTitle?: string;
}

interface PaneProps {
  title: string;
  items: DualListItem[];
  picked: Set<string>;
  onToggle: (id: string) => void;
}

const Pane: React.FC<PaneProps> = ({ title, items, picked, onToggle }) => (
  <Box sx={{ flex: 1, minWidth: 0 }}>
    <Typography sx={{ fontSize: 12, fontWeight: 700, color: colors.brandRed, mb: '4px' }}>
      {title} ({items.length})
    </Typography>
    <List
      dense
      disablePadding
      role="listbox"
      aria-multiselectable="true"
      aria-label={title}
      sx={{
        height: 220,
        overflowY: 'auto',
        bgcolor: colors.white,
        border: `1px solid ${colors.borderAccent}`,
        borderRadius: '8px',
      }}
    >
      {items.map((item) => (
        <ListItemButton
          key={item.id}
          role="option"
          aria-selected={picked.has(item.id)}
          selected={picked.has(item.id)}
          onClick={() => onToggle(item.id)}
          sx={{
            '&.Mui-selected, &.Mui-selected:hover': { bgcolor: colors.primary, color: colors.white },
          }}
        >
          <ListItemText
            primary={item.label}
            slotProps={{ primary: { sx: { fontSize: 12 } } }}
          />
        </ListItemButton>
      ))}
    </List>
  </Box>
);

const DoubleRight: React.FC = () => (
  <Box component="span" sx={{ display: 'flex' }}>
    <KeyRightArrowIcon />
    <Box component="span" sx={{ display: 'flex', ml: '-9px' }}><KeyRightArrowIcon /></Box>
  </Box>
);

const DoubleLeft: React.FC = () => (
  <Box component="span" sx={{ display: 'flex' }}>
    <KeyLeftArrowIcon />
    <Box component="span" sx={{ display: 'flex', ml: '-9px' }}><KeyLeftArrowIcon /></Box>
  </Box>
);

const toggleIn = (prev: Set<string>, id: string): Set<string> => {
  const next = new Set(prev);
  if (next.has(id)) next.delete(id); else next.add(id);
  return next;
};

const arrowBtnSx = { border: `1px solid ${colors.borderAccent}`, color: colors.brandRed, borderRadius: '8px' };

const DualListBox: React.FC<DualListBoxProps> = ({
  items,
  selectedIds,
  onChange,
  availableTitle = 'Available Child Roles',
  selectedTitle = 'Selected Child Roles',
}) => {
  const [leftPick, setLeftPick] = useState<Set<string>>(new Set());
  const [rightPick, setRightPick] = useState<Set<string>>(new Set());

  const available = items.filter((i) => !selectedIds.has(i.id));
  const chosen = items.filter((i) => selectedIds.has(i.id));

  const moveRight = (): void => {
    onChange(new Set([...selectedIds, ...leftPick]));
    setLeftPick(new Set());
  };
  const moveLeft = (): void => {
    onChange(new Set([...selectedIds].filter((id) => !rightPick.has(id))));
    setRightPick(new Set());
  };
  const moveAllRight = (): void => {
    onChange(new Set(items.map((i) => i.id)));
    setLeftPick(new Set());
  };
  const moveAllLeft = (): void => {
    onChange(new Set());
    setRightPick(new Set());
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <Pane
        title={availableTitle}
        items={available}
        picked={leftPick}
        onToggle={(id) => setLeftPick((p) => toggleIn(p, id))}
      />
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <IconButton aria-label="Move selected to selected roles" size="small" sx={arrowBtnSx} disabled={leftPick.size === 0} onClick={moveRight}>
          <KeyRightArrowIcon />
        </IconButton>
        <IconButton aria-label="Move all to selected roles" size="small" sx={arrowBtnSx} disabled={available.length === 0} onClick={moveAllRight}>
          <DoubleRight />
        </IconButton>
        <IconButton aria-label="Move selected back to available roles" size="small" sx={arrowBtnSx} disabled={rightPick.size === 0} onClick={moveLeft}>
          <KeyLeftArrowIcon />
        </IconButton>
        <IconButton aria-label="Move all back to available roles" size="small" sx={arrowBtnSx} disabled={chosen.length === 0} onClick={moveAllLeft}>
          <DoubleLeft />
        </IconButton>
      </Box>
      <Pane
        title={selectedTitle}
        items={chosen}
        picked={rightPick}
        onToggle={(id) => setRightPick((p) => toggleIn(p, id))}
      />
    </Box>
  );
};

export default DualListBox;
