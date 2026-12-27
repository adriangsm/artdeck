import { useState } from 'react';
import { Field } from '@/components/ui';

/** Campo numérico que guarda al salir (así se puede escribir «12,5» sin que se corrija a medias). */
export function NumberField({
  label,
  value,
  onCommit,
  placeholder,
}: {
  label: string;
  value?: number;
  onCommit: (t: string) => void;
  placeholder: string;
}) {
  const [text, setText] = useState(value !== undefined ? String(value).replace('.', ',') : '');
  return (
    <Field
      label={label}
      value={text}
      onChangeText={setText}
      onBlur={() => onCommit(text)}
      onSubmitEditing={() => onCommit(text)}
      placeholder={placeholder}
      keyboardType="decimal-pad"
    />
  );
}

/** «12,5» → 12.5; vacío o no válido → undefined. */
export function parseAmount(t: string): number | undefined {
  const v = parseFloat(t.replace(',', '.'));
  return Number.isFinite(v) && v >= 0 ? v : undefined;
}

/** Campo de texto que guarda al salir de él (o al pulsar «Intro»). */
export function CommitField({
  label,
  value,
  onCommit,
  placeholder,
  numeric,
}: {
  label: string;
  value?: string | number;
  onCommit: (t: string) => void;
  placeholder?: string;
  numeric?: boolean;
}) {
  const [text, setText] = useState(value === undefined ? '' : typeof value === 'number' ? String(value).replace('.', ',') : value);
  return (
    <Field
      label={label}
      value={text}
      onChangeText={setText}
      onBlur={() => onCommit(text.trim())}
      onSubmitEditing={() => onCommit(text.trim())}
      placeholder={placeholder}
      keyboardType={numeric ? 'decimal-pad' : 'default'}
    />
  );
}
