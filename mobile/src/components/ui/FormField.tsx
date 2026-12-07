import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { Control, Controller, FieldValues, Path } from 'react-hook-form';
import { Eye, EyeSlash } from 'phosphor-react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';

interface FormFieldProps<T extends FieldValues> extends Omit<TextInputProps, 'value' | 'onChangeText'> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  leftIcon?: React.ReactNode;
  isPassword?: boolean;
}

export function FormField<T extends FieldValues>({
  control,
  name,
  label,
  leftIcon,
  isPassword = false,
  ...inputProps
}: FormFieldProps<T>) {
  const { theme } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(isPassword);

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, onBlur, value }, fieldState: { error } }) => (
        <View style={styles.container}>
          <Text style={[typography.caption, { color: theme.textSecondary, marginBottom: 6 }]}>
            {label}
          </Text>
          <View
            style={[
              styles.inputWrapper,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: error
                  ? theme.danger
                  : focused
                  ? theme.brand.primary
                  : theme.border,
              },
            ]}
          >
            {leftIcon ? <View style={styles.leftIcon}>{leftIcon}</View> : null}
            <TextInput
              {...inputProps}
              value={value ?? ''}
              onChangeText={onChange}
              onFocus={(e) => {
                setFocused(true);
                inputProps.onFocus?.(e);
              }}
              onBlur={(e) => {
                setFocused(false);
                onBlur();
                inputProps.onBlur?.(e);
              }}
              secureTextEntry={hidden}
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary }]}
            />
            {isPassword ? (
              <Pressable onPress={() => setHidden((prev) => !prev)} style={styles.eyeButton} hitSlop={8}>
                {hidden ? (
                  <Eye size={18} color={theme.textMuted} />
                ) : (
                  <EyeSlash size={18} color={theme.textMuted} />
                )}
              </Pressable>
            ) : null}
          </View>
          {error?.message ? (
            <Text style={[typography.caption, { color: theme.danger, marginTop: 4 }]}>
              {error.message}
            </Text>
          ) : null}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.md,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1.25,
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  leftIcon: {
    marginRight: spacing.sm,
  },
  input: {
    flex: 1,
    paddingVertical: spacing.sm,
  },
  eyeButton: {
    paddingLeft: spacing.sm,
  },
});
