import { useEffect, useState } from 'react';
import InputBase from '@mui/material/InputBase';
import type { SxProps, Theme } from '@mui/material/styles';

interface QtyInputProps {
  value: number;
  /** Appelé avec une quantité entière valide (≥ min, ≤ max). */
  onChange: (qty: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  ariaLabel?: string;
  sx?: SxProps<Theme>;
}

/**
 * Champ quantité saisissable au clavier, à placer entre les boutons − / +.
 * Évite de cliquer 200 fois sur « + » : on tape directement le nombre.
 * La valeur est appliquée à chaque frappe valide ; un champ vide ou invalide
 * reprend la dernière quantité au moment où il perd le focus.
 */
export default function QtyInput({ value, onChange, min = 1, max = Infinity, disabled, ariaLabel, sx }: QtyInputProps) {
  const [text, setText] = useState(String(value));
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!editing) setText(String(value));
  }, [value, editing]);

  const commit = (raw: string) => {
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n) || n < min) return false;
    const clamped = Math.min(max, n);
    if (clamped !== value) onChange(clamped);
    return true;
  };

  const width = `${Math.max(2, String(text).length) + 1.5}ch`;

  return (
    <InputBase
      value={text}
      disabled={disabled}
      onClick={(e) => e.stopPropagation()}
      onFocus={(e) => {
        setEditing(true);
        e.target.select();
      }}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^0-9]/g, '').slice(0, 6);
        setText(raw);
        commit(raw);
      }}
      onBlur={() => {
        setEditing(false);
        if (!commit(text)) setText(String(value));
        else setText(String(Math.min(max, parseInt(text, 10))));
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
      }}
      inputProps={{
        inputMode: 'numeric',
        pattern: '[0-9]*',
        'aria-label': ariaLabel ?? 'Quantité',
        style: { textAlign: 'center', padding: 0, width, minWidth: '3ch', maxWidth: '7ch' },
      }}
      sx={[
        {
          fontWeight: 700,
          fontSize: 'inherit',
          color: 'inherit',
          borderRadius: 1,
          px: 0.25,
          '&.Mui-focused': { bgcolor: 'rgba(0,0,0,0.06)' },
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    />
  );
}
