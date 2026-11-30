import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FC } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Button, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import CodeInput from '@/components/form/code-input';
import { formatCountdown } from '@/helpers';
import useAppTheme from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { useCountdown } from '@/hooks/use-countdown';
import ProfileModel from '@/models/profile.model';
import AlertService from '@/services/alert.service';
import AuthService, {
  CODE_MISMATCH_ERROR,
  EXPIRED_CODE_ERROR,
} from '@/services/auth.service';
import { HttpError } from '@/services/http.service';
import ProfileService from '@/services/profile.service';
import ToastService from '@/services/toast.service';
import { useSignupStore } from '@/stores/signup.store';
import { DefaultTheme } from '@/types';

const CODE_LENGTH = 6;
const RESEND_AFTER_SECONDS = 60;

interface CodeForm {
  code: string;
}

const OnboardConfirmation: FC = () => {
  const theme = useAppTheme();
  const styles = useStyles(theme);
  const queryClient = useQueryClient();
  const { setSession } = useAuth();
  const { remaining, isDone, restart } = useCountdown(RESEND_AFTER_SECONDS);

  const form = useSignupStore((s) => s.form);
  const pendingEmail = useSignupStore((s) => s.pendingEmail);
  const setStep = useSignupStore((s) => s.setStep);
  const clearSignup = useSignupStore((s) => s.clear);

  // set by the password screen, or by sign-in for an unconfirmed account
  // (which may have no stored form, e.g. signed up on another device)
  const email = pendingEmail ?? form?.email ?? null;

  const { control, handleSubmit, resetField } = useForm<CodeForm>({
    defaultValues: { code: '' },
  });
  const code = useWatch({ control, name: 'code' });

  const clearCode = () => resetField('code');

  const missingForm = () => {
    ToastService.error('Preencha seus dados novamente.');
    router.back();
  };

  const finish = (profile?: ProfileModel) => {
    if (profile) queryClient.setQueryData(['profile'], profile);
    clearSignup();
    ToastService.success('Seu cadastro foi realizado com sucesso!');
    router.push('/onboard/onboard-apply');
  };

  // Runs once the user is signed in: the API needs the Cognito token.
  const createProfile = useMutation({
    mutationFn: ProfileService.signup,
    onSuccess: (profile) => finish(profile),
    onError: (error) => {
      // 409: the profile already exists (e.g. an earlier retry got through).
      if (error instanceof HttpError && error.status === 409) {
        finish();
        return;
      }
      ToastService.error(
        'Não foi possível concluir seu cadastro.',
        'Tente novamente.',
      );
    },
  });

  const resend = useMutation({
    mutationFn: AuthService.resendSignUpCode,
  });

  const confirm = useMutation({
    mutationFn: async ({
      email,
      code: confirmationCode,
    }: CodeForm & { email: string }) => {
      const { autoSignIn } = await AuthService.confirmSignUp({
        email,
        code: confirmationCode,
      });
      if (!autoSignIn) return null;
      try {
        return await AuthService.autoSignIn();
      } catch {
        return null; // confirmed but not signed in: same as auto sign-in being gone
      }
    },
    onSuccess: (session, { email: confirmedEmail }) => {
      // only the profile is left; it needs a signed-in session
      setStep('profile', confirmedEmail);

      // sign-in only lasts 3 minutes after sign-up, in this app session
      // sign-in creates the profile, from the stored form or the ID token
      if (!session) {
        ToastService.success(
          'E-mail confirmado!',
          'Entre com sua senha para continuar.',
        );
        router.push('/onboard/onboard-signin');

        return;
      }
      setSession(session);
      if (form) createProfile.mutate(form);
      else missingForm();
    },
    onError: (error, { email }) => {
      clearCode();
      if (error.name === CODE_MISMATCH_ERROR) {
        ToastService.error('Código inválido. Verifique e tente novamente.');
        return;
      }
      if (error.name !== EXPIRED_CODE_ERROR) {
        ToastService.error(
          'Não foi possível confirmar o código.',
          'Tente novamente.',
        );
        return;
      }
      resend.mutate(email, {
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
    if (!email) return missingForm();
    resend.mutate(email, {
      onSuccess: () => {
        ToastService.success('Enviamos um novo código para o seu e-mail.');
        clearCode();
        restart();
      },
      onError: () =>
        ToastService.error(
          'Não foi possível enviar um novo código. Tente novamente.',
        ),
    });
  };

  const submit = handleSubmit(({ code: typed }) => {
    if (!email) return missingForm();
    confirm.mutate({ email, code: typed });
  });

  // Confirmed and signed in: the code is used, only the profile is left.
  const isConfirmed = confirm.isSuccess && !!confirm.data;
  const isBusy =
    confirm.isPending || resend.isPending || createProfile.isPending;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
      <KeyboardAwareScrollView
        bottomOffset={20}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Text variant="headlineMedium">Confirme seu e-mail</Text>

        <View style={styles.content}>
          <Text variant="bodyLarge" style={styles.description}>
            Digite o código de {CODE_LENGTH} dígitos que enviamos para{' '}
            {email ? <Text style={styles.email}>{email}</Text> : 'o seu e-mail'}
            .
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
            testID="confirmation-code-input"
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
        {createProfile.isError ? (
          <Button
            mode="contained"
            onPress={() => (form ? createProfile.mutate(form) : missingForm())}
            loading={createProfile.isPending}
            disabled={isBusy}
          >
            Tentar novamente
          </Button>
        ) : (
          <Button
            mode="contained"
            onPress={() => submit()}
            loading={confirm.isPending || createProfile.isPending}
            disabled={code.length < CODE_LENGTH || isBusy || isConfirmed}
          >
            Confirmar
          </Button>
        )}
        <Button onPress={() => router.back()} disabled={isBusy || isConfirmed}>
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

export default OnboardConfirmation;
