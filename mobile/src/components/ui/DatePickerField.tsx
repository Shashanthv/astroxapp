import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CalendarBlank, CaretLeft, CaretRight, Clock, X } from 'phosphor-react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';

interface DatePickerFieldProps {
  label?: string;
  value: string; // YYYY-MM-DD or ''
  onChange: (dateStr: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  minimumDate?: string;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseIsoDate(val: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val.trim());
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  return new Date();
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function DatePickerField({
  label,
  value,
  onChange,
  placeholder = 'Select date...',
  allowClear = false,
  minimumDate,
}: DatePickerFieldProps) {
  const { theme } = useAppTheme();
  const [open, setOpen] = useState(false);

  const initial = useMemo(() => parseIsoDate(value), [value]);
  const [viewYear, setViewYear] = useState(initial.getFullYear());
  const [viewMonth, setViewMonth] = useState(initial.getMonth());

  const openModal = () => {
    const d = parseIsoDate(value);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setOpen(true);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: (number | null)[] = [];
    for (let i = 0; i < firstDay; i++) list.push(null);
    for (let d = 1; d <= daysInMonth; d++) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [viewYear, viewMonth]);

  const todayIso = toIsoDate(new Date());

  return (
    <View style={styles.fieldWrap}>
      {label ? (
        <Text style={[typography.micro, { color: theme.textMuted, marginBottom: 4 }]}>{label}</Text>
      ) : null}
      <Pressable
        onPress={openModal}
        style={[
          styles.trigger,
          { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
        ]}
      >
        <CalendarBlank size={16} color={value ? theme.brand.primary : theme.textMuted} />
        <Text
          style={[
            typography.body,
            { color: value ? theme.textPrimary : theme.textMuted, flex: 1 },
          ]}
          numberOfLines={1}
        >
          {value || placeholder}
        </Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.card, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.headerRow}>
              <Text style={[typography.h3, { color: theme.textPrimary }]}>Select Date</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={8}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>

            <View style={styles.monthBar}>
              <Pressable onPress={prevMonth} style={[styles.navBtn, { borderColor: theme.border }]}>
                <CaretLeft size={16} color={theme.textPrimary} />
              </Pressable>
              <Text style={[typography.h3, { color: theme.textPrimary }]}>
                {MONTHS[viewMonth]} {viewYear}
              </Text>
              <Pressable onPress={nextMonth} style={[styles.navBtn, { borderColor: theme.border }]}>
                <CaretRight size={16} color={theme.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.weekRow}>
              {WEEKDAYS.map((w) => (
                <Text key={w} style={[styles.weekCell, typography.micro, { color: theme.textMuted }]}>
                  {w}
                </Text>
              ))}
            </View>

            <View style={styles.grid}>
              {cells.map((day, idx) => {
                if (!day) return <View key={`e-${idx}`} style={styles.dayCell} />;
                const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const selected = value === iso;
                const isToday = todayIso === iso;
                const disabled = Boolean(minimumDate && iso < minimumDate);
                return (
                  <Pressable
                    key={iso}
                    disabled={disabled}
                    onPress={() => {
                      onChange(iso);
                      setOpen(false);
                    }}
                    style={[
                      styles.dayCell,
                      selected && { backgroundColor: theme.brand.primary },
                      !selected && isToday && { borderWidth: 1, borderColor: theme.brand.accent },
                    ]}
                  >
                    <Text
                      style={[
                        typography.caption,
                        {
                          color: disabled
                            ? theme.textMuted
                            : selected
                            ? '#FFFFFF'
                            : theme.textPrimary,
                          opacity: disabled ? 0.35 : 1,
                        },
                      ]}
                    >
                      {day}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.footerRow}>
              <Pressable
                onPress={() => {
                  onChange(todayIso);
                  setOpen(false);
                }}
                style={[styles.footerBtn, { backgroundColor: theme.surfaceMuted }]}
              >
                <Text style={[typography.caption, { color: theme.textPrimary }]}>Today</Text>
              </Pressable>
              {allowClear && value ? (
                <Pressable
                  onPress={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  style={[styles.footerBtn, { backgroundColor: theme.dangerSoft }]}
                >
                  <Text style={[typography.caption, { color: theme.danger }]}>Clear</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

interface TimePickerFieldProps {
  label?: string;
  value: string; // HH:mm
  onChange: (timeStr: string) => void;
}

const TIME_SLOTS = Array.from({ length: 48 }, (_, i) => {
  const h = String(Math.floor(i / 2)).padStart(2, '0');
  const m = i % 2 === 0 ? '00' : '30';
  return `${h}:${m}`;
});

export function TimePickerField({ label, value, onChange }: TimePickerFieldProps) {
  const { theme } = useAppTheme();
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.fieldWrap}>
      {label ? (
        <Text style={[typography.micro, { color: theme.textMuted, marginBottom: 4 }]}>{label}</Text>
      ) : null}
      <Pressable
        onPress={() => setOpen(true)}
        style={[styles.trigger, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
      >
        <Clock size={16} color={theme.brand.primary} />
        <Text style={[typography.body, { color: theme.textPrimary, flex: 1 }]}>{value || '09:00'}</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.card, { backgroundColor: theme.surfaceElevated, borderColor: theme.border, maxHeight: '65%' }]}>
            <View style={styles.headerRow}>
              <Text style={[typography.h3, { color: theme.textPrimary }]}>Select Time</Text>
              <Pressable onPress={() => setOpen(false)} hitSlop={8}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <ScrollView style={{ marginTop: spacing.sm }}>
              <View style={styles.timeGrid}>
                {TIME_SLOTS.map((slot) => {
                  const active = value === slot;
                  return (
                    <Pressable
                      key={slot}
                      onPress={() => {
                        onChange(slot);
                        setOpen(false);
                      }}
                      style={[
                        styles.timeSlot,
                        {
                          backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                          borderColor: active ? theme.brand.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textPrimary }]}>
                        {slot}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldWrap: { flex: 1 },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 8, 18, 0.72)',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  card: {
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  monthBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekRow: { flexDirection: 'row', marginBottom: 6 },
  weekCell: { flex: 1, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  footerBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.full,
  },
  timeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  timeSlot: {
    width: '22.8%',
    paddingVertical: 10,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
  },
});
