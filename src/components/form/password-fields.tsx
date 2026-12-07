import { Control, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import { Icon, Text } from 'react-native-paper';

import TextInput from '@/components/form/text-input';
import { getPasswordStrength, PASSWORD_CRITERIA } from '@/helpers';
import useAppTheme from '@/hooks/use-app-theme';
import { DefaultTheme } from '@/types';

export interface PasswordFieldValues {
  password: string;
  confirmPassword: string;
}

interface PasswordFieldsProps<T extends PasswordFieldValues> {
  control: Control<T>;
  disabled?: boolean;
  passwordLabel?: string; // Label of the password input, e.g. "Nova Senha" next to a current password
}

const getStrengthColor = (count: number) => {
  if (count <= 2) return '#EF4444';
  if (count <= 3) return '#F97316';
  if (count <= 4) return '#EAB308';
  return '#22C55E';
};

const getStrengthLabel = (count: number) => {
  if (count === 0) return '';
  if (count <= 2) return 'Fraca';
  if (count === 3) return 'Média';
  if (count === 4) return 'Forte';
  return 'Muito Forte';
};

/**
 * New password and its confirmation, with the strength bar and the criteria
 *
 * works in any form holding `password` and `confirmPassword`;
 * the parent enables its submit with `getPasswordStrength(password).canSubmit`
 */
const PasswordFields = <T extends PasswordFieldValues>({
  control,
  disabled = false,
  passwordLabel = 'Senha',
}: PasswordFieldsProps<T>) => {
  const theme = useAppTheme();
  const styles = useStyles(theme);

  // react-hook-form can't resolve these field names on a generic form
  const passwordControl = control as unknown as Control<PasswordFieldValues>;

  const password = useWatch({ control: passwordControl, name: 'password' });
  const { criteria, metCount } = getPasswordStrength(password);

  const strengthColor = getStrengthColor(metCount);
  const strengthLabel = getStrengthLabel(metCount);

  return (
    <>
      <TextInput
        name="password"
        control={passwordControl}
        rules={{ required: 'Senha não informada.' }}
        label={passwordLabel}
        secureTextEntry
        disabled={disabled}
        style={styles.input}
      />
      <TextInput
        name="confirmPassword"
        control={passwordControl}
        rules={{
          required: 'Confirmação de senha não informada.',
          validate: (value, values) =>
            value === values.password ||
            'As senha e confirmação não coincidem.',
        }}
        label="Confirmar Senha"
        secureTextEntry
        disabled={disabled}
        style={styles.input}
      />

      <View style={styles.strengthBarTrack}>
        <View
          style={[
            styles.strengthBarFill,
            {
              width: `${(metCount / PASSWORD_CRITERIA.length) * 100}%`,
              backgroundColor:
                password.length > 0 ? strengthColor : 'transparent',
            },
          ]}
        />
      </View>
      {password.length > 0 && (
        <Text variant="labelLarge" style={{ color: strengthColor }}>
          {strengthLabel}
        </Text>
      )}

      <View style={styles.criteriaContainer}>
        <Text variant="labelLarge" style={styles.criteriaTitle}>
          Sua senha deve conter:
        </Text>
        {criteria.map((criterion) => (
          <View key={criterion.label} style={styles.criterionRow}>
            <Icon
              source={criterion.met ? 'check-circle' : 'circle-outline'}
              size={18}
              color={
                criterion.met
                  ? theme.colors.success
                  : theme.colors.onSurfaceVariant
              }
            />
            <Text
              variant="bodyMedium"
              style={{
                color: criterion.met
                  ? theme.colors.success
                  : theme.colors.onSurfaceVariant,
              }}
            >
              {criterion.label}
            </Text>
          </View>
        ))}
      </View>
    </>
  );
};

const useStyles = (theme: DefaultTheme) =>
  StyleSheet.create({
    input: {
      backgroundColor: theme.colors.surface,
    },
    strengthBarTrack: {
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.surfaceVariant,
      overflow: 'hidden',
    },
    strengthBarFill: {
      height: 8,
      borderRadius: 4,
    },
    criteriaContainer: {
      gap: 6,
    },
    criteriaTitle: {
      marginBottom: 4,
      color: theme.colors.onSurface,
    },
    criterionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 2,
    },
  });

export default PasswordFields;
