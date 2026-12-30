/** Controls for the leaves of a generator's state (`state[group][key]`), each with its reset button. */
import { colorField, segmented, slider, toggle, type UiControl } from '../ui';
import { numberField } from './numberField';
import type { createBinder } from './binder';

type Groups<S> = { [K in keyof S]: object };

export function createFields<S extends Groups<S>>(state: S, initial: S, bind: ReturnType<typeof createBinder>['bind'], changed: () => void) {
  const leaf = <V>(group: keyof S) => state[group] as unknown as Record<string, V>;
  /** Ties any control to a leaf, reset to the leaf's default. */
  const tie = <V>(c: UiControl<V>, group: keyof S, key: string) =>
    bind(c, () => leaf<V>(group)[key], (initial[group] as unknown as Record<string, V>)[key], (v) => { leaf<V>(group)[key] = v; });
  const write = <V>(group: keyof S, key: string) => (v: V) => { leaf<V>(group)[key] = v; changed(); };
  return {
    tie,
    num: <G extends keyof S>(group: G, key: keyof S[G] & string, label: string, min: number, max: number, step: number, format: (v: number) => string) =>
      tie(slider({ label, min, max, step, value: leaf<number>(group)[key], format, onChange: write<number>(group, key) }), group, key),
    flag: <G extends keyof S>(group: G, key: keyof S[G] & string, label: string) =>
      tie(toggle({ label, value: leaf<boolean>(group)[key], onChange: write<boolean>(group, key) }), group, key),
    color: <G extends keyof S>(group: G, key: keyof S[G] & string, label: string) =>
      tie(colorField({ label, value: leaf<string>(group)[key], onChange: write<string>(group, key) }), group, key),
    /** A typed millimetre value. */
    typed: <G extends keyof S>(group: G, key: keyof S[G] & string, label: string, min: number, max: number, step: number) =>
      tie(numberField({ label, unit: 'mm', min, max, step, value: leaf<number>(group)[key], onChange: write<number>(group, key) }), group, key),
    /** One of a few named values. */
    choice: <G extends keyof S, V extends string>(group: G, key: keyof S[G] & string, label: string, options: { value: V; label: string }[]) =>
      tie(segmented<V>({ label, options, value: leaf<V>(group)[key], onChange: write<V>(group, key) }), group, key),
  };
}
