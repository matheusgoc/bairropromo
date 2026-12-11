import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { FC, useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import CodeInput from '@/components/form/code-input';
import { formatCountdown } from '@/helpers';
import useAppTheme from '@/hooks/use-app-theme';
import { useCountdown } from '@/hooks/use-countdown';
import { profileQuery } from '@/hooks/use-profile';
import AlertService from '@/services/alert.service';
import AuthService, {
  describeEmailChangeError,
  EXPIRED_CODE_ERROR,
  isSessionEndedError,
  isTooManyAttemptsError,
} from '@/services/auth.service';
import ProfileService from '@/services/profile.service';
import SessionService from '@/services/session.service';
import ToastService from '@/services/toast.service';
import { DefaultTheme } from '@/types';

const CODE_LENGTH = 6;
const RESEND_AFTER_SECONDS = 60;

interface CodeForm {
  code: string;
}

/**
 * Confirms an email change with the code Cognito sent to the new email (`profile-email`)
 *
 * once confirmed, the new email is the account's: the profile and the session only catch up,
 * so their failures don't undo the success (`useSyncProfileEmail` finishes the profile)
 */
const ProfileEmailCode: FC = () => {
  const theme = useAppTheme();
  const styles = useStyles(theme);
  const queryClient = useQueryClient();
  const { remaining, isDone, restart } = useCountdown(RESEND_AFTER_SECONDS);

  // the new email, from the request screen
  const { email } = useLocalSearchParams<{ email?: string }>();

  const { control, handleSubmit, resetField } = useForm<CodeForm>({
    defaultValues: { code: '' },
  });
  const code = useWatch({ control, name: 'code' });

  const clearCode = () => resetField('code');

  useEffect(() => {
    if (!email) router.back();
  }, [email]);

  const expire = () => {
    // signs out; the root layout opens the sign-in sheet
    void SessionService.expire();
  };

  // requesting the same change again sends a new code to the new email
  const resend = useMutation({
    mutationFn: AuthService.requestEmailChange,
  });

  const showResendError = (
    error: Error,
    title = 'Não foi possível enviar um novo código.',
    message = 'Tente novamente.',
  ) => {
    if (isSessionEndedError(error)) return expire();
    if (isTooManyAttemptsError(error)) {
      const described = describeEmailChangeError(error);
      return ToastService.error(described.title, described.message);
    }
    ToastService.error(title, message);
  };

  const confirm = useMutation({
    mutationFn: async ({
      email: newEmail,
      code: typed,
    }: CodeForm & { email: string }) => {
      await AuthService.confirmEmailChange(typed);

      // the new email is the account's from here: what follows only catches up
      try {
        // first, so the renewed token finds the profile already saved (no sync request)
        const profile = await ProfileService.updateEmail(newEmail);
        queryClient.setQueryData(profileQuery.queryKey, profile);
      } catch {
        // useSyncProfileEmail saves it once the token carries the new email
      }
      try {
        // the ID token keeps the old email until it's renewed
        await SessionService.refresh();
      } catch {
        // renewed later, before it expires; an ended session already signed out
      }
    },
    onSuccess: () => {
      ToastService.success(
        'E-mail alterado!',
        'Use o novo e-mail para entrar.',
      );
      router.dismiss(2); // this screen and the request one
    },
    onError: (error, { email: newEmail }) => {
      clearCode();
      if (isSessionEndedError(error)) return expire();
      if (error.name !== EXPIRED_CODE_ERROR) {
        const { title, message } = describeEmailChangeError(error);
        ToastService.error(title, message);
        return;
      }
      resend.mutate(newEmail, {
        onSuccess: () => {
          AlertService.error(
            'Código expirado',
            'Enviamos um novo código para o seu e-mail.',
            4,
          );
          restart();
        },
        onError: (resendError) =>
          showResendError(
            resendError,
            'Código expirado',
            'Não foi possível enviar um novo código. Tente novamente.',
          ),
      });
    },
  });

  const onResend = () => {
    if (!email) return;
    resend.mutate(email, {
      onSuccess: () => {
        ToastService.success('Enviamos um novo código para o seu e-mail.');
        clearCode();
        restart();
      },
      onError: (error) => showResendError(error),
    });
  };

  const submit = handleSubmit(({ code: typed }) => {
    if (email) confirm.mutate({ email, code: typed });
  });

  const isConfirmed = confirm.isSuccess;
  const isBusy = confirm.isPending || resend.isPending;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['bottom']}>
      <KeyboardAwareScrollView
        bottomOffset={20}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          <Text variant="bodyLarge" style={styles.description}>
            Digite o código de {CODE_LENGTH} dígitos que enviamos para{' '}
            <Text style={styles.email}>{email}</Text>.
          </Text>
          <Text variant="bodyMedium" style={styles.description}>
            Até você confirmar, seu e-mail atual continua valendo.
          </Text>

          <CodeInput
            name="code"
            control={control}
            cellCount={CODE_LENGTH}
            editable={!isBusy && !isConfirmed}
            onFulfill={() => submit()}
            rules={{
              validate: (value) =>
                value.length === CODE_LENGTH ||
                `Informe os ${CODE_LENGTH} dígitos.`,
            }}
            testID="email-code-input"
          />

          {!isConfirmed && (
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
        </View>
      </KeyboardAwareScrollView>
      <View style={styles.buttons}>
        <Button
          mode="contained"
          onPress={() => submit()}
          loading={confirm.isPending}
          disabled={code.length < CODE_LENGTH || isBusy || isConfirmed}
        >
          Confirmar
        </Button>
        <Button onPress={() => router.back()} disabled={isBusy || isConfirmed}>
          Corrigir e-mail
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
    },
    content: {
      flex: 1,
      justifyContent: 'center',
      gap: 20,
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

export default ProfileEmailCode;
