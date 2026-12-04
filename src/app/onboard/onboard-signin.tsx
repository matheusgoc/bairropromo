import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useForm } from 'react-hook-form';
import { View } from 'react-native';
import { Button, Divider, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import TextInput from '@/components/form/text-input';
import { useAuth } from '@/hooks/use-auth';
import {
  leaveTo,
  useConfirmEmail,
  useLoadProfileAfterSignIn,
} from '@/hooks/use-sign-in';
import AuthService, {
  LIMIT_EXCEEDED_ERROR,
  NOT_AUTHORIZED_ERROR,
  SignInPayload,
  TOO_MANY_REQUESTS_ERROR,
  USER_NOT_FOUND_ERROR,
} from '@/services/auth.service';
import ToastService from '@/services/toast.service';
import { useSignupStore } from '@/stores/signup.store';

// toast title and message for a failed sign-in
const signInError = (error: Error): [string, string?] => {
  const tooManyAttempts =
    error.name === TOO_MANY_REQUESTS_ERROR ||
    error.name === LIMIT_EXCEEDED_ERROR ||
    (error.name === NOT_AUTHORIZED_ERROR &&
      /attempts exceeded/i.test(error.message));
  if (tooManyAttempts) {
    return ['Muitas tentativas.', 'Aguarde alguns minutos e tente novamente.'];
  }
  if (
    error.name === NOT_AUTHORIZED_ERROR ||
    error.name === USER_NOT_FOUND_ERROR
  ) {
    return ['E-mail ou senha incorretos.', 'Verifique e tente novamente.'];
  }

  return ['Não foi possível entrar.', 'Tente novamente.'];
};

const OnboardSignin = () => {
  const { setSession } = useAuth();
  // e.g. after a password reset whose sign-in failed
  const params = useLocalSearchParams<{ email?: string }>();

  const form = useSignupStore((s) => s.form);
  const step = useSignupStore((s) => s.step);
  const pendingEmail = useSignupStore((s) => s.pendingEmail);

  const { control, handleSubmit } = useForm<SignInPayload>({
    defaultValues: {
      email: params.email ?? pendingEmail ?? form?.email ?? '',
      password: '',
    },
  });

  const loadProfile = useLoadProfileAfterSignIn((navigate) =>
    leaveTo(navigate),
  );

  // right password, unconfirmed email: continue the sign-up from the code screen
  const { confirmEmail, isPending: isConfirmPending } = useConfirmEmail();

  const signIn = useMutation({
    mutationFn: AuthService.signIn,
    onSuccess: (result, { email }) => {
      if (!result.isSignedIn) {
        return confirmEmail(email.trim(), () =>
          leaveTo(() => router.push('/onboard/onboard-confirmation')),
        );
      }
      setSession(result.session);
      loadProfile.mutate();
    },
    onError: (error) => ToastService.error(...signInError(error)),
  });

  const onSignup = () => leaveTo(() => router.push('/onboard/onboard-signup'));

  const isPending =
    signIn.isPending || loadProfile.isPending || isConfirmPending;

  return (
    <SafeAreaView
      style={{
        gap: 10,
        marginTop: 24,
        marginHorizontal: 30,
      }}
    >
      <View style={{ gap: 4 }}>
        {step === 'profile' && (
          <Text
            variant="bodyMedium"
            style={{ textAlign: 'center', marginBottom: 8 }}
          >
            Entre para concluir seu cadastro.
          </Text>
        )}
        <TextInput
          control={control}
          name="email"
          label="E-mail"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="username"
          rules={{ required: 'Informe seu e-mail' }}
        />
        <TextInput
          control={control}
          name="password"
          label="Senha"
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          rules={{ required: 'Informe sua senha' }}
        />
        {loadProfile.isError ? (
          // signed in already: only the profile is left to load
          <Button
            mode="contained"
            icon="refresh"
            onPress={() => loadProfile.mutate()}
            loading={loadProfile.isPending}
            disabled={isPending}
            style={{ marginTop: 16 }}
            labelStyle={{ fontSize: 16 }}
          >
            Tentar novamente
          </Button>
        ) : (
          <Button
            mode="contained"
            icon="login"
            onPress={() =>
              handleSubmit(
                (data) => signIn.mutate(data),
                () => ToastService.error('Dados incorretos!'),
              )()
            }
            loading={isPending}
            disabled={isPending}
            style={{ marginTop: 16 }}
            labelStyle={{ fontSize: 16 }}
          >
            Acessar
          </Button>
        )}
        <Button
          onPress={() => leaveTo(() => router.push('/onboard/onboard-reset'))}
          disabled={isPending}
          style={{ marginTop: 16 }}
        >
          Esqueci minha Senha!
        </Button>
        <Button
          onPress={onSignup}
          disabled={isPending}
          style={{ marginTop: 8 }}
        >
          Não tenho Cadastro
        </Button>
        <Divider style={{ marginVertical: 12 }} />
        <Text
          variant="bodyLarge"
          style={{ textAlign: 'center', marginBottom: 8 }}
        >
          Ou
        </Text>
        <Button
          mode="outlined"
          icon="google"
          onPress={() => {}}
          disabled={isPending}
          labelStyle={{ fontSize: 16 }}
        >
          Acesse com Google
        </Button>
        <Button
          mode="outlined"
          icon="apple"
          onPress={() => {}}
          disabled={isPending}
          style={{ marginTop: 12 }}
          labelStyle={{ fontSize: 16 }}
        >
          Acesse com Apple
        </Button>
      </View>
    </SafeAreaView>
  );
};

export default OnboardSignin;
