import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FC } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button, Text } from 'react-native-paper';

import PasswordFields, {
  PasswordFieldValues,
} from '@/components/form/password-fields';
import TextInput from '@/components/form/text-input';
import { getPasswordStrength } from '@/helpers';
import useAppTheme from '@/hooks/use-app-theme';
import AlertService from '@/services/alert.service';
import AuthService, {
  INVALID_PASSWORD_ERROR,
  isSessionEndedError,
  isTooManyAttemptsError,
  NOT_AUTHORIZED_ERROR,
} from '@/services/auth.service';
import SessionService from '@/services/session.service';
import ToastService from '@/services/toast.service';

interface ChangePasswordForm extends PasswordFieldValues {
  currentPassword: string;
}

/**
 * Changes the signed-in user's password
 *
 * Cognito checks the current password,
 * so an unlocked phone isn't enough to change it
 */
const ProfilePassword: FC = () => {
  const theme = useAppTheme();

  const { control, handleSubmit, resetField, setError } =
    useForm<ChangePasswordForm>({
      defaultValues: { currentPassword: '', password: '', confirmPassword: '' },
    });
  const currentPassword = useWatch({ control, name: 'currentPassword' });
  const password = useWatch({ control, name: 'password' });
  const { canSubmit } = getPasswordStrength(password);

  const { mutate, isPending } = useMutation({
    mutationFn: AuthService.changePassword,
    onSuccess: () => {
      ToastService.success('Senha alterada!');
      router.back();
    },
    onError: (error) => {
      // first: a revoked token is also a NotAuthorizedException
      if (isSessionEndedError(error)) {
        // signs out; the root layout opens the sign-in sheet
        void SessionService.expire();
        return;
      }
      // before a wrong password: too many attempts may be a NotAuthorizedException
      if (isTooManyAttemptsError(error)) {
        ToastService.error(
          'Muitas tentativas.',
          'Aguarde alguns minutos e tente novamente.',
        );
        return;
      }
      if (error.name === NOT_AUTHORIZED_ERROR) {
        resetField('currentPassword');
        ToastService.error(
          'Senha atual incorreta.',
          'Verifique e tente novamente.',
        );
        return;
      }
      if (error.name === INVALID_PASSWORD_ERROR) {
        AlertService.error(
          'Senha inválida.',
          'Use ao menos 8 caracteres e uma letra minúscula.',
        );
        return;
      }
      ToastService.error(
        'Não foi possível alterar sua senha.',
        'Tente novamente.',
      );
    },
  });

  const submit = handleSubmit(
    ({ currentPassword: current, password: next }) => {
      // Cognito would accept it, but nothing would change
      if (next === current) {
        setError('password', {
          message: 'A nova senha deve ser diferente da atual.',
        });
        return;
      }
      mutate({ currentPassword: current, newPassword: next });
    },
  );

  const inputStyle = { backgroundColor: theme.colors.surface };

  return (
    <KeyboardAwareScrollView
      bottomOffset={20}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text
        variant="bodyLarge"
        style={{ color: theme.colors.onSurfaceVariant }}
      >
        Para sua segurança, informe sua senha atual antes de criar a nova.
      </Text>
      <TextInput
        name="currentPassword"
        control={control}
        rules={{ required: 'Informe sua senha atual.' }}
        label="Senha Atual"
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        disabled={isPending}
        style={inputStyle}
      />
      <PasswordFields
        control={control}
        disabled={isPending}
        passwordLabel="Nova Senha"
      />
      <Button
        mode="contained"
        onPress={() => submit()}
        loading={isPending}
        disabled={!currentPassword || !canSubmit || isPending}
        style={{ marginTop: 4 }}
        labelStyle={{ fontSize: 16, fontWeight: 'bold' }}
      >
        Alterar Senha
      </Button>
    </KeyboardAwareScrollView>
  );
};

export default ProfilePassword;
