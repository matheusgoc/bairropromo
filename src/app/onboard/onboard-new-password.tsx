import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { FC } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import CodeInput from '@/components/form/code-input';
import PasswordFields, {
  PasswordFieldValues,
} from '@/components/form/password-fields';
import { formatCountdown, getPasswordStrength } from '@/helpers';
import useAppTheme from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { useCountdown } from '@/hooks/use-countdown';
import { leaveTo, useLoadProfileAfterSignIn } from '@/hooks/use-sign-in';
import AlertService from '@/services/alert.service';
import AuthService, {
  CODE_MISMATCH_ERROR,
  EXPIRED_CODE_ERROR,
  INVALID_PASSWORD_ERROR,
  TOO_MANY_ATTEMPTS_ERRORS,
} from '@/services/auth.service';
import ToastService from '@/services/toast.service';
import { DefaultTheme } from '@/types';

const CODE_LENGTH = 6;
const RESEND_AFTER_SECONDS = 60;

interface NewPasswordForm extends PasswordFieldValues {
  code: string;
}

const tooManyAttempts = () =>
  ToastService.error(
    'Muitas tentativas.',
    'Aguarde alguns minutos e tente novamente.',
  );

// closes this screen and the email screen, then navigates from
// the screen a regular sign-in leaves to (e.g. the gate, or the current tab)
const leave = (navigate: () => void) => leaveTo(navigate, 2);

/**
 * Code from the reset email and the new password, checked by Cognito in one call
 *
 * then signs in with the new password and continues as after a regular sign-in
 */
const OnboardNewPassword: FC = () => {
  const theme = useAppTheme();
  const styles = useStyles(theme);
  const { setSession } = useAuth();
  const { email } = useLocalSearchParams<{ email?: string }>();
  const { remaining, isDone, restart } = useCountdown(RESEND_AFTER_SECONDS);

  const { control, handleSubmit, resetField } = useForm<NewPasswordForm>({
    defaultValues: { code: '', password: '', confirmPassword: '' },
  });
  const code = useWatch({ control, name: 'code' });
  const password = useWatch({ control, name: 'password' });
  const { canSubmit } = getPasswordStrength(password);

  const clearCode = () => resetField('code');

  const missingEmail = () => {
    ToastService.error('Informe seu e-mail novamente.');
    router.back();
  };

  const loadProfile = useLoadProfileAfterSignIn(leave);

  // password changed, but not signed in: sign in by hand
  const goToSignIn = () => {
    ToastService.success('Senha alterada!', 'Entre com sua nova senha.');
    leave(() =>
      router.push({ pathname: '/onboard/onboard-signin', params: { email } }),
    );
  };

  const signIn = useMutation({
    mutationFn: AuthService.signIn,
    onSuccess: (result) => {
      if (!result.isSignedIn) return goToSignIn();
      setSession(result.session);
      ToastService.success('Senha alterada!');
      loadProfile.mutate();
    },
    onError: () => goToSignIn(),
  });

  const resend = useMutation({ mutationFn: AuthService.resetPassword });

  const changePassword = useMutation({
    mutationFn: AuthService.confirmResetPassword,
    // the new password is only kept in memory, to sign in right away
    onSuccess: (_, { email: changedEmail, password: newPassword }) =>
      signIn.mutate({ email: changedEmail, password: newPassword }),
    onError: (error, { email: changedEmail }) => {
      // also an email without an account (preventUserExistenceErrors)
      if (error.name === CODE_MISMATCH_ERROR) {
        clearCode();
        ToastService.error('Código inválido. Verifique e tente novamente.');
        return;
      }
      if (error.name === INVALID_PASSWORD_ERROR) {
        AlertService.error(
          'Senha inválida.',
          'Use ao menos 8 caracteres e uma letra minúscula.',
        );
        return;
      }
      if (TOO_MANY_ATTEMPTS_ERRORS.includes(error.name)) {
        tooManyAttempts();
        return;
      }
      if (error.name !== EXPIRED_CODE_ERROR) {
        ToastService.error(
          'Não foi possível alterar sua senha.',
          'Tente novamente.',
        );
        return;
      }
      clearCode();
      resend.mutate(changedEmail, {
        onSuccess: () => {
          AlertService.error(
            'Código expirado',
            'Enviamos um novo código para o seu e-mail.',
            4,
          );
          restart();
        },
        onError: () =>
          ToastService.error(
            'Código expirado',
            'Não foi possível enviar um novo código. Tente novamente.',
          ),
      });
    },
  });

  const onResend = () => {
    if (!email) return missingEmail();
    resend.mutate(email, {
      onSuccess: () => {
        ToastService.success('Enviamos um novo código para o seu e-mail.');
        clearCode();
        restart();
      },
      onError: (error) =>
        TOO_MANY_ATTEMPTS_ERRORS.includes(error.name)
          ? tooManyAttempts()
          : ToastService.error(
              'Não foi possível enviar um novo código. Tente novamente.',
            ),
    });
  };

  const submit = handleSubmit(({ code: typed, password: newPassword }) => {
    if (!email) return missingEmail();
    changePassword.mutate({ email, code: typed, password: newPassword });
  });

  // the code is used: only signing in is left
  const isChanged = changePassword.isSuccess;
  const isBusy =
    changePassword.isPending ||
    resend.isPending ||
    signIn.isPending ||
    loadProfile.isPending;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <KeyboardAwareScrollView
        bottomOffset={20}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Text variant="headlineMedium">Redefina sua senha</Text>

        <Text variant="bodyLarge" style={styles.description}>
          Digite o código de {CODE_LENGTH} dígitos que enviamos para{' '}
          {email ? <Text style={styles.email}>{email}</Text> : 'o seu e-mail'} e
          crie sua nova senha.
        </Text>

        <CodeInput
          name="code"
          control={control}
          cellCount={CODE_LENGTH}
          editable={!isBusy && !isChanged}
          rules={{
            validate: (value) =>
              value.length === CODE_LENGTH ||
              `Informe os ${CODE_LENGTH} dígitos.`,
          }}
          testID="reset-code-input"
        />

        {!isChanged && (
          <View style={styles.resend}>
            {isDone ? (
              <Button
                mode="text"
                icon="email-sync-outline"
                onPress={onResend}
                loading={resend.isPending}
                disabled={isBusy}
              >
                Reenviar código
              </Button>
            ) : (
              <Text variant="bodyMedium" style={styles.description}>
                Reenviar código em {formatCountdown(remaining)}
              </Text>
            )}
          </View>
        )}

        <PasswordFields control={control} disabled={isBusy || isChanged} />
      </KeyboardAwareScrollView>
      <View style={styles.buttons}>
        {loadProfile.isError ? (
          // signed in already: only the profile is left to load
          <Button
            mode="contained"
            icon="refresh"
            onPress={() => loadProfile.mutate()}
            loading={loadProfile.isPending}
            disabled={isBusy}
          >
            Tentar novamente
          </Button>
        ) : (
          <Button
            mode="contained"
            onPress={() => submit()}
            loading={isBusy && !resend.isPending}
            disabled={
              code.length < CODE_LENGTH || !canSubmit || isBusy || isChanged
            }
          >
            Redefinir Senha
          </Button>
        )}
        <Button onPress={() => router.back()} disabled={isBusy || isChanged}>
          Voltar
        </Button>
      </View>
    </SafeAreaView>
  );
};

const useStyles = (theme: DefaultTheme) =>
  StyleSheet.create({
    container: {
      flexGrow: 1,
      padding: 16,
      gap: 16,
    },
    description: {
      color: theme.colors.onSurfaceVariant,
    },
    email: {
      fontWeight: 'bold',
      color: theme.colors.onSurface,
    },
    resend: {
      minHeight: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttons: {
      gap: 8,
      padding: 16,
    },
  });

export default OnboardNewPassword;
